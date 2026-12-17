import { useEffect, useState } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { BleManager as BleManagerT, Device } from 'react-native-ble-plx';

// Cinta de frequência cardíaca Bluetooth (serviço padrão de FC, 0x180D). Opcional: sem ela o treino roda sem FC.

const HR_SERVICE = '0000180d-0000-1000-8000-00805f9b34fb';
const HR_MEASUREMENT = '00002a37-0000-1000-8000-00805f9b34fb';
const KEY = 'gryt.hrStrap';

export type Strap = { id: string; name: string };
export type StrapState = {
  saved: Strap | null;
  status: 'off' | 'searching' | 'connecting' | 'connected';
  bpm: number | null;
  found: Strap[];
};

let manager: BleManagerT | null = null;
function ble(): BleManagerT | null {
  if (manager) return manager;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { BleManager } = require('react-native-ble-plx') as typeof import('react-native-ble-plx');
    manager = new BleManager();
  } catch {
    manager = null;
  }
  return manager;
}

let st: StrapState = { saved: null, status: 'off', bpm: null, found: [] };
const listeners = new Set<(s: StrapState) => void>();
const hrListeners = new Set<(bpm: number) => void>();
function set(p: Partial<StrapState>) {
  st = { ...st, ...p };
  listeners.forEach((l) => l(st));
}

let loaded: Promise<void> | null = null;
function load() {
  loaded ??= AsyncStorage.getItem(KEY)
    .then((raw) => {
      if (raw) set({ saved: JSON.parse(raw) as Strap });
    })
    .catch(() => {});
  return loaded;
}

export function onHeartRate(cb: (bpm: number) => void) {
  hrListeners.add(cb);
  return () => hrListeners.delete(cb);
}

export function useHrStrap(): StrapState {
  const [s, setS] = useState(st);
  useEffect(() => {
    listeners.add(setS);
    void load().then(() => setS(st));
    return () => {
      listeners.delete(setS);
    };
  }, []);
  return s;
}

async function androidPermissions(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  if (Platform.Version >= 31) {
    const r = await PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
    ]);
    return Object.values(r).every((v) => v === PermissionsAndroid.RESULTS.GRANTED);
  }
  return true;
}

/** Medida de FC (bytes em base64): flags no 1º byte, bpm em 8 ou 16 bits. */
export function parseHr(b64: string): number | null {
  const bin = atob(b64);
  if (bin.length < 2) return null;
  const flags = bin.charCodeAt(0);
  return flags & 1 ? bin.charCodeAt(1) | (bin.charCodeAt(2) << 8) : bin.charCodeAt(1);
}

let device: Device | null = null;
/** Reconecta sozinho se a cinta cair (até Desconectar). */
let keep = false;
let scanTimer: ReturnType<typeof setTimeout> | null = null;

/** Procura cintas por 15 s. */
export async function searchStraps() {
  const m = ble();
  if (!m || !(await androidPermissions())) return;
  stopSearch();
  set({ status: st.status === 'connected' ? 'connected' : 'searching', found: [] });
  m.startDeviceScan([HR_SERVICE], null, (err, d) => {
    if (err || !d) return;
    const name = d.name ?? d.localName ?? 'Cinta de FC';
    if (!st.found.some((f) => f.id === d.id)) set({ found: [...st.found, { id: d.id, name }] });
  });
  scanTimer = setTimeout(stopSearch, 15000);
}

export function stopSearch() {
  if (scanTimer) clearTimeout(scanTimer);
  scanTimer = null;
  ble()?.stopDeviceScan();
  if (st.status === 'searching') set({ status: 'off' });
}

/** Conecta à cinta escolhida (ou à salva) e passa a ler a FC. */
export async function connectStrap(strap?: Strap) {
  await load();
  const target = strap ?? st.saved;
  const m = ble();
  if (!target || !m || !(await androidPermissions())) return;
  stopSearch();
  keep = true;
  if (device?.id === target.id && st.status === 'connected') return;
  set({ status: 'connecting' });
  try {
    if (device) await device.cancelConnection().catch(() => {});
    const d = await m.connectToDevice(target.id, { autoConnect: false, timeout: 10000 });
    await d.discoverAllServicesAndCharacteristics();
    device = d;
    if (strap) {
      await AsyncStorage.setItem(KEY, JSON.stringify(strap));
      set({ saved: strap });
    }
    set({ status: 'connected' });
    d.monitorCharacteristicForService(HR_SERVICE, HR_MEASUREMENT, (err, c) => {
      if (err || !c?.value) return;
      const bpm = parseHr(c.value);
      if (bpm === null || bpm <= 0) return;
      set({ bpm });
      hrListeners.forEach((l) => l(bpm));
    });
    d.onDisconnected(() => {
      device = null;
      set({ status: 'off', bpm: null });
      if (keep) setTimeout(() => keep && void connectStrap(), 3000);
    });
  } catch {
    device = null;
    set({ status: 'off', bpm: null });
  }
}

export async function disconnectStrap() {
  keep = false;
  stopSearch();
  if (device) await device.cancelConnection().catch(() => {});
  device = null;
  set({ status: 'off', bpm: null });
}
