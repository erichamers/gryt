import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../../core/supabase';
import { onActivitiesChanged } from './activityEvents';
import { decodeFit } from '../domain/fit';
import {
  RECORD_DISTANCES,
  computeBestEfforts,
  pointsFromFit,
  pointsFromKmLaps,
  type BestEfforts,
  type Effort,
  type RecordDistance,
} from '../domain/bestEfforts';

// Recordes pessoais: o melhor trecho de cada distância entre todas as corridas (não excluídas).
// Corridas do Saúde/Health Connect já chegam com activities.best_efforts (calculado das amostras ao gravar).
// Garmin e Polar: o celular baixa o .FIT uma vez, calcula e guarda no aparelho (CACHE_KEY).
// Sem .FIT nem amostras (prints, Saúde antigo): estimativa pelos laps de 1 km.

/** Uma marca: o melhor trecho de uma distância numa corrida. */
export type Mark = {
  activityId: string;
  name: string | null;
  startTime: string;
  utcOffsetS: number | null;
  effort: Effort;
  /** Tempo do recorde anterior quando esta marca o bateu; null na primeira marca. */
  previousS: number | null;
};

export type RecordsData = {
  /** Recorde atual por distância (ausente = sem marca). */
  current: Partial<Record<RecordDistance, Mark>>;
  /** Vezes em que o recorde caiu, da mais recente para a mais antiga. */
  history: Record<RecordDistance, Mark[]>;
  /** Recordes que cada corrida bateu quando foi feita. */
  byActivity: Record<string, { distance: RecordDistance; mark: Mark }[]>;
};

type Row = {
  id: string;
  name: string | null;
  start_time: string;
  utc_offset_s: number | null;
  best_efforts: BestEfforts | null;
  fit_path?: string | null;
  laps?: { distance_m?: number | null; duration_s?: number | null }[] | null;
};

const EMPTY: RecordsData = {
  current: {},
  history: { 1000: [], 5000: [], 10000: [], 21097.5: [], 42195: [] },
  byActivity: {},
};

/** Junta as marcas em ordem de data: cada vez que um trecho é mais rápido que o recorde até ali, vira recorde. */
export function buildRecords(rows: Row[]): RecordsData {
  const data: RecordsData = { current: {}, history: { 1000: [], 5000: [], 10000: [], 21097.5: [], 42195: [] }, byActivity: {} };
  const sorted = [...rows].sort((a, b) => a.start_time.localeCompare(b.start_time));
  for (const r of sorted) {
    const efforts = r.best_efforts?.e ?? {};
    for (const dist of RECORD_DISTANCES) {
      const effort = efforts[String(dist)];
      if (!effort) continue;
      const prev = data.current[dist];
      if (prev && effort.s >= prev.effort.s) continue;
      const mark: Mark = {
        activityId: r.id,
        name: r.name,
        startTime: r.start_time,
        utcOffsetS: r.utc_offset_s,
        effort,
        previousS: prev ? prev.effort.s : null,
      };
      data.current[dist] = mark;
      data.history[dist].unshift(mark);
      (data.byActivity[r.id] ??= []).push({ distance: dist, mark });
    }
  }
  return data;
}

async function fetchRows(): Promise<Row[]> {
  const { data, error } = await supabase
    .from('activities')
    .select('id, name, start_time, utc_offset_s, best_efforts, fit_path, laps')
    .is('deleted_at', null)
    .ilike('sport', '%running%')
    .order('start_time', { ascending: true });
  if (error) throw error;
  return (data ?? []) as Row[];
}

/** Trechos calculados do .FIT, guardados no aparelho por corrida (o .FIT de uma corrida não muda). */
const CACHE_KEY = 'gryt.bestEfforts.v1';
type Cache = Record<string, { fit: string; be: BestEfforts }>;

async function readCache(): Promise<Cache> {
  try {
    return JSON.parse((await AsyncStorage.getItem(CACHE_KEY)) ?? '{}') as Cache;
  } catch {
    return {};
  }
}

async function fromFit(path: string): Promise<BestEfforts> {
  const { data, error } = await supabase.storage.from('activity-files').createSignedUrl(path, 60);
  if (error) throw error;
  const res = await fetch(data.signedUrl);
  if (!res.ok) throw new Error(`download FIT ${res.status}`);
  const msgs = decodeFit(new Uint8Array(await res.arrayBuffer()), [20, 21]);
  return computeBestEfforts(pointsFromFit(msgs[20], msgs[21]), 'fit');
}

function fromLaps(r: Row): BestEfforts {
  const pts = Array.isArray(r.laps) ? pointsFromKmLaps(r.laps) : null;
  return pts ? computeBestEfforts(pts, 'laps') : { src: 'none', e: {} };
}

/** Completa best_efforts de cada corrida: do banco, do cache do aparelho, do .FIT (baixa) ou dos laps. */
async function withEfforts(rows: Row[]): Promise<Row[]> {
  const cache = await readCache();
  let changed = false;
  const todo = rows.filter((r) => !r.best_efforts || r.best_efforts.src === 'none' || r.best_efforts.src === 'laps');
  // Baixa até 3 .FIT por vez.
  const queue = [...todo];
  const work = async () => {
    for (let r = queue.shift(); r; r = queue.shift()) {
      const hit = r.fit_path ? cache[r.id] : undefined;
      if (r.fit_path && hit && hit.fit === r.fit_path) {
        r.best_efforts = hit.be;
        continue;
      }
      if (r.fit_path) {
        try {
          r.best_efforts = await fromFit(r.fit_path);
          cache[r.id] = { fit: r.fit_path, be: r.best_efforts };
          changed = true;
          continue;
        } catch (e) {
          console.warn('recordes: .FIT falhou', r.id, e);
        }
      }
      if (!r.best_efforts) r.best_efforts = fromLaps(r);
    }
  };
  await Promise.all([work(), work(), work()]);
  if (changed) await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(cache)).catch(() => {});
  return rows;
}

let cache: RecordsData | null = null;
let loadedAt = 0;
let inflight: Promise<RecordsData> | null = null;
const listeners = new Set<(d: RecordsData) => void>();

async function load(): Promise<RecordsData> {
  return buildRecords(await withEfforts(await fetchRows()));
}

/** Recarrega os recordes (corrida nova, excluída ou restaurada) e avisa quem está ouvindo. */
export function refreshRecords(): Promise<RecordsData> {
  if (!inflight) {
    inflight = load()
      .then((d) => {
        cache = d;
        loadedAt = Date.now();
        listeners.forEach((fn) => fn(d));
        return d;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

onActivitiesChanged(() => {
  refreshRecords().catch((e) => console.warn('recordes: recarregar falhou', e));
});

/**
 * Recordes do atleta logado. Começa com o que está em memória; busca de novo só se tiver mais de 1 minuto
 * (muitos cards usam ao mesmo tempo). Corrida excluída ou restaurada recarrega na hora (onActivitiesChanged).
 */
export function useRecords(): RecordsData | null {
  const [data, setData] = useState<RecordsData | null>(cache);
  useEffect(() => {
    listeners.add(setData);
    if (!cache || Date.now() - loadedAt > 60000) {
      refreshRecords().catch((e) => console.warn('recordes: carregar falhou', e));
    } else setData(cache);
    return () => {
      listeners.delete(setData);
    };
  }, []);
  return data;
}

export const NO_RECORDS = EMPTY;
