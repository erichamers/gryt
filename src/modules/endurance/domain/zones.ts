// Zonas de treino calculadas a partir do perfil do atleta, como no TrainingPeaks.
// Fontes:
// - Joe Friel (corrida), FC e pace: trainingpeaks.com/learn/articles/joe-friel-s-quick-guide-to-setting-zones
// - Jack Daniels (VDOT): equações de Daniels & Gilbert (custo de O2 e fração sustentável) e as
//   intensidades de treino E/M/T/I/R do livro Daniels' Running Formula.
// - % FC de limiar: 5 zonas de Andy Coggan (as mesmas do TrainingPeaks).
// - % FC máxima: modelo clássico de 5 zonas.

export type Zone = {
  id: string;
  name: string;
  /** FC em bpm (low = menor FC) ou pace em s/km (low = pace mais lento). null = sem limite desse lado. */
  low: number | null;
  high: number | null;
};

export type ZoneResult = { zones: Zone[] } | { missing: 'max_hr' | 'threshold_hr' | 'threshold_pace' };

export type HrZoneMethod = 'friel_run' | 'pct_threshold_hr' | 'pct_max_hr' | 'daniels_hr';
export type PaceZoneMethod = 'friel_run' | 'pct_threshold_pace' | 'daniels_vdot';

export const HR_METHODS: { id: HrZoneMethod; label: string }[] = [
  { id: 'friel_run', label: 'Friel' },
  { id: 'pct_threshold_hr', label: '% Lim.' },
  { id: 'pct_max_hr', label: '% Máx.' },
  { id: 'daniels_hr', label: 'Daniels' },
];

export const PACE_METHODS: { id: PaceZoneMethod; label: string }[] = [
  { id: 'friel_run', label: 'Friel' },
  { id: 'pct_threshold_pace', label: '% Lim.' },
  { id: 'daniels_vdot', label: 'Daniels' },
];

export const DEFAULT_HR_METHOD: HrZoneMethod = 'friel_run';
export const DEFAULT_PACE_METHOD: PaceZoneMethod = 'friel_run';

type Inputs = { maxHr: number | null; thresholdHr: number | null; thresholdPaceSPerKm: number | null };

// ---------- FC ----------

/** Zonas contíguas a partir de fronteiras em fração da referência. A última zona vai até `cap`. */
function contiguous(ref: number, bounds: number[], names: [string, string][], cap: number | null): Zone[] {
  return names.map(([id, name], i) => {
    const low = i === 0 ? null : Math.round(ref * bounds[i - 1]);
    let high = i === names.length - 1 ? cap : Math.round(ref * bounds[i]) - 1;
    if (high !== null && low !== null && high < low) high = null;
    return { id, name, low, high };
  });
}

export function hrZones(method: HrZoneMethod, p: Inputs): ZoneResult {
  switch (method) {
    case 'friel_run': {
      // % da FC de limiar: Z1 <85, Z2 85–89, Z3 90–94, Z4 95–99, Z5a 100–102, Z5b 103–106, Z5c >106
      if (!p.thresholdHr) return { missing: 'threshold_hr' };
      return {
        zones: contiguous(
          p.thresholdHr,
          [0.85, 0.9, 0.95, 1.0, 1.03, 1.07],
          [
            ['Z1', 'Recuperação'],
            ['Z2', 'Aeróbico'],
            ['Z3', 'Tempo'],
            ['Z4', 'Sublimiar'],
            ['Z5a', 'Supralimiar'],
            ['Z5b', 'Capacidade aeróbica'],
            ['Z5c', 'Capacidade anaeróbica'],
          ],
          p.maxHr,
        ),
      };
    }
    case 'pct_threshold_hr': {
      // % da FC de limiar, 5 zonas (Andy Coggan): Z1 <69, Z2 69–83, Z3 84–94, Z4 95–105, Z5 >105
      if (!p.thresholdHr) return { missing: 'threshold_hr' };
      return {
        zones: contiguous(
          p.thresholdHr,
          [0.69, 0.84, 0.95, 1.06],
          [
            ['Z1', 'Recuperação ativa'],
            ['Z2', 'Resistência'],
            ['Z3', 'Tempo'],
            ['Z4', 'Limiar'],
            ['Z5', 'VO2máx'],
          ],
          p.maxHr,
        ),
      };
    }
    case 'pct_max_hr': {
      // % da FC máxima: 50–60, 60–70, 70–80, 80–90, 90–100
      if (!p.maxHr) return { missing: 'max_hr' };
      const z = contiguous(
        p.maxHr,
        [0.6, 0.7, 0.8, 0.9],
        [
          ['Z1', 'Muito leve'],
          ['Z2', 'Leve'],
          ['Z3', 'Moderado'],
          ['Z4', 'Forte'],
          ['Z5', 'Máximo'],
        ],
        p.maxHr,
      );
      z[0].low = Math.round(p.maxHr * 0.5);
      return { zones: z };
    }
    case 'daniels_hr': {
      // % da FC máxima (Daniels' Running Formula): E 65–79, M 80–90, T 88–92, I 98–100
      if (!p.maxHr) return { missing: 'max_hr' };
      const r = (f: number) => Math.round(p.maxHr! * f);
      return {
        zones: [
          { id: 'E', name: 'Leve', low: r(0.65), high: r(0.79) },
          { id: 'M', name: 'Maratona', low: r(0.8), high: r(0.9) },
          { id: 'T', name: 'Limiar', low: r(0.88), high: r(0.92) },
          { id: 'I', name: 'Intervalado', low: r(0.98), high: p.maxHr },
        ],
      };
    }
  }
}

// ---------- Pace ----------

/** Custo de O2 (ml/kg/min) a uma velocidade em m/min (Daniels & Gilbert). */
const vo2AtSpeed = (v: number) => -4.6 + 0.182258 * v + 0.000104 * v * v;

/** Velocidade (m/min) que custa um dado VO2: inversa da equação acima. */
const speedAtVo2 = (vo2: number) =>
  (-0.182258 + Math.sqrt(0.182258 ** 2 + 4 * 0.000104 * (4.6 + vo2))) / (2 * 0.000104);

/** Fração do VO2máx sustentável por `minutes` minutos (Daniels & Gilbert). */
const sustainableFraction = (minutes: number) =>
  0.8 + 0.1894393 * Math.exp(-0.012778 * minutes) + 0.2989558 * Math.exp(-0.1932605 * minutes);

const paceFromSpeed = (mPerMin: number) => 60_000 / mPerMin; // s/km

export function paceZones(method: PaceZoneMethod, p: Inputs): ZoneResult {
  const t = p.thresholdPaceSPerKm;
  if (!t) return { missing: 'threshold_pace' };
  switch (method) {
    case 'friel_run': {
      // % do pace de limiar (tempo por km; maior = mais lento):
      // Z1 >129, Z2 114–129, Z3 106–113, Z4 100–105, Z5a 97–100, Z5b 90–96, Z5c <90
      const b = [1.29, 1.14, 1.06, 1.0, 0.97, 0.9].map((f) => Math.round(t * f));
      const names: [string, string][] = [
        ['Z1', 'Recuperação'],
        ['Z2', 'Aeróbico'],
        ['Z3', 'Tempo'],
        ['Z4', 'Sublimiar'],
        ['Z5a', 'Supralimiar'],
        ['Z5b', 'Capacidade aeróbica'],
        ['Z5c', 'Capacidade anaeróbica'],
      ];
      // low = pace mais lento, high = pace mais rápido
      return {
        zones: names.map(([id, name], i) => ({
          id,
          name,
          low: i === 0 ? null : b[i - 1] - 1,
          high: i === names.length - 1 ? null : b[i],
        })),
      };
    }
    case 'pct_threshold_pace': {
      // % da velocidade de limiar, 5 zonas, com as faixas que o TrainingPeaks usa no construtor de treinos:
      // Z1 <78, Z2 78–88, Z3 88–94, Z4 94–101, Z5 >101 (100% = pace de limiar).
      const b = [0.78, 0.88, 0.94, 1.01].map((f) => Math.round(t / f));
      const names: [string, string][] = [
        ['Z1', 'Recuperação'],
        ['Z2', 'Aeróbico'],
        ['Z3', 'Tempo'],
        ['Z4', 'Limiar'],
        ['Z5', 'Acima do limiar'],
      ];
      return {
        zones: names.map(([id, name], i) => ({
          id,
          name,
          low: i === 0 ? null : b[i - 1] - 1,
          high: i === names.length - 1 ? null : b[i],
        })),
      };
    }
    case 'daniels_vdot': {
      // VDOT a partir do pace de limiar (≈ ritmo sustentável por 60 min).
      const vT = 60_000 / t;
      const vdot = vo2AtSpeed(vT) / sustainableFraction(60);
      const at = (fraction: number) => Math.round(paceFromSpeed(speedAtVo2(vdot * fraction)));
      return {
        zones: [
          { id: 'E', name: 'Leve', low: at(0.59), high: at(0.74) },
          { id: 'M', name: 'Maratona', low: at(0.75), high: at(0.84) },
          { id: 'T', name: 'Limiar', low: at(0.83), high: at(0.88) },
          { id: 'I', name: 'Intervalado', low: at(0.95), high: at(1.0) },
          { id: 'R', name: 'Repetição', low: at(1.05), high: at(1.1) },
        ],
      };
    }
  }
}

/** VDOT estimado a partir do pace de limiar (exibido junto das zonas de Daniels). */
export function vdotFromThresholdPace(sPerKm: number): number {
  return Math.round((vo2AtSpeed(60_000 / sPerKm) / sustainableFraction(60)) * 10) / 10;
}
