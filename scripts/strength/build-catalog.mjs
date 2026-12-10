// build-catalog.mjs
// Gera src/modules/strength/data/catalog.json (catálogo enxuto usado pelo app) a partir de
// scripts/strength/source/exercisedb-ptbr.json (ExerciseDB Pro, nomes e instruções em pt-BR).
// Rodar da raiz do repo: node scripts/strength/build-catalog.mjs
import { readFile, writeFile } from 'node:fs/promises';

const src = JSON.parse(await readFile('scripts/strength/source/exercisedb-ptbr.json', 'utf8'));

// Músculo principal (inglês do ExerciseDB) -> região do desenho do corpo.
const TARGET = {
  abs: 'abs', pectorals: 'chest', biceps: 'biceps', glutes: 'gluteal', delts: 'deltoids', triceps: 'triceps',
  'upper back': 'upper-back', lats: 'upper-back', calves: 'calves', quads: 'quadriceps', forearms: 'forearm',
  hamstrings: 'hamstring', spine: 'lower-back', traps: 'trapezius', adductors: 'adductors',
  'serratus anterior': 'obliques', abductors: 'gluteal', 'levator scapulae': 'trapezius',
};
// Músculos secundários (já traduzidos) -> região.
const SECONDARY = {
  ombros: 'deltoids', deltoides: 'deltoids', 'deltoides posteriores': 'deltoids', 'deltoides posterior': 'deltoids',
  'manguito rotador': 'deltoids', isquiotibiais: 'hamstring', antebraços: 'forearm', punhos: 'forearm',
  'flexores do punho': 'forearm', 'extensores do punho': 'forearm', 'músculos da preensão': 'forearm',
  tríceps: 'triceps', bíceps: 'biceps', braquial: 'biceps', quadríceps: 'quadriceps', panturrilhas: 'calves',
  sóleo: 'calves', glúteos: 'gluteal', core: 'abs', abdominais: 'abs', 'abdômen inferior': 'abs',
  oblíquos: 'obliques', peitoral: 'chest', 'peitoral superior': 'chest', trapézio: 'trapezius', trapézios: 'trapezius',
  lombar: 'lower-back', romboides: 'upper-back', 'parte superior das costas': 'upper-back',
  'superior das costas': 'upper-back', 'costas superior': 'upper-back', 'dorsal superior': 'upper-back',
  costas: 'upper-back', dorsal: 'upper-back', dorsais: 'upper-back', 'grande dorsal': 'upper-back',
  adutores: 'adductors', virilha: 'adductors', canelas: 'tibialis',
};
const EQUIPMENT = {
  'body weight': 'Peso corporal', dumbbell: 'Halteres', cable: 'Polia', barbell: 'Barra', 'olympic barbell': 'Barra',
  'trap bar': 'Barra hexagonal', 'leverage machine': 'Máquina', 'sled machine': 'Máquina', 'smith machine': 'Smith',
  band: 'Elástico', 'resistance band': 'Elástico', kettlebell: 'Kettlebell', weighted: 'Com peso',
  'stability ball': 'Bola suíça', 'ez barbell': 'Barra W', assisted: 'Assistido', 'medicine ball': 'Medicine ball',
  rope: 'Corda', roller: 'Rolo', 'wheel roller': 'Roda', 'bosu ball': 'Bosu',
};
const KEEP = new Set(['strength', 'plyometrics']);

const out = [];
for (const e of src) {
  if (!KEEP.has(e.category)) continue;
  const t = TARGET[e.target];
  if (!t) continue;
  const s = [...new Set((e.secondaryMuscles ?? []).map((m) => SECONDARY[m.toLowerCase()]).filter((m) => m && m !== t))];
  const eq = EQUIPMENT[e.equipment] ?? EQUIPMENT[e.equipment.split(/[,(]/)[0].trim()] ?? 'Outro';
  out.push({ id: e.id, n: e.name.trim(), t, s, e: eq, i: e.instructions ?? [] });
}
out.sort((a, b) => a.n.localeCompare(b.n, 'pt-BR'));
// Variações com o mesmo nome e equipamento (outro ângulo da animação): só a primeira aparece na busca;
// as outras ficam marcadas (h) para treinos antigos que já as usam continuarem abrindo.
const seen = new Set();
for (const e of out) {
  const k = `${e.n.toLowerCase()}|${e.e}`;
  // "(visão lateral)" etc.: mesmo exercício filmado de outro ângulo.
  if (seen.has(k) || /\(vis[aã]o /i.test(e.n)) e.h = 1;
  seen.add(k);
}
// Mesmo nome com equipamentos diferentes (ex.: Agachamento Livre com barra e com peso corporal):
// o equipamento entra no nome, como no Hevy: "Agachamento Livre (Barra)".
const byName = new Map();
for (const e of out) if (!e.h) byName.set(e.n.toLowerCase(), (byName.get(e.n.toLowerCase()) ?? 0) + 1);
for (const e of out) if (byName.get(e.n.toLowerCase()) > 1 && !/\(/.test(e.n)) e.n = `${e.n} (${e.e})`;
await writeFile('src/modules/strength/data/catalog.json', JSON.stringify(out));
console.log(out.length, 'exercícios,', out.filter((e) => !e.h).length, 'na busca');

// Lista curta (id|nome) para a IA da importação casar exercícios com o catálogo (supabase/functions/import-workouts).
const list = out.filter((e) => !e.h).map((e) => `${e.id}|${e.n}`).join('\n');
await writeFile(
  'supabase/functions/import-workouts/exercises.ts',
  `// Gerado por scripts/strength/build-catalog.mjs. Não editar à mão.\nexport const EXERCISES = ${JSON.stringify(list)};\n`,
);
