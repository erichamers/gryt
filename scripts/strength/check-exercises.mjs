// check-exercises.mjs
// Verifica se os exercícios mais comuns de academia BR estão no dataset
// Roda na raiz do projeto: node check-exercises.mjs

import { readFile } from 'node:fs/promises';

const data = JSON.parse(await readFile('./src/modules/strength/data/exercises.json', 'utf8'));

const checks = [
  // Peito
  { name: 'Supino reto', terms: ['bench press', 'supino reto'] },
  { name: 'Supino inclinado', terms: ['incline bench', 'supino inclinado'] },
  { name: 'Supino declinado', terms: ['decline bench', 'supino declinado'] },
  { name: 'Crucifixo / Voador', terms: ['fly', 'crucifixo', 'voador'] },
  { name: 'Crossover', terms: ['crossover', 'cable fly', 'cross over'] },

  // Costas
  { name: 'Puxada alta', terms: ['lat pulldown', 'puxada alta', 'puxada na polia'] },
  { name: 'Remada curvada', terms: ['bent over row', 'remada curvada', 'remada cavalinho'] },
  { name: 'Remada unilateral', terms: ['one arm row', 'dumbbell row', 'remada unilateral', 'serrote'] },
  { name: 'Remada cavalinho', terms: ['t-bar', 'remada cavalinho'] },

  // Ombro
  { name: 'Desenvolvimento', terms: ['overhead press', 'shoulder press', 'desenvolvimento'] },
  { name: 'Elevação lateral', terms: ['lateral raise', 'elevação lateral'] },
  { name: 'Elevação frontal', terms: ['front raise', 'elevação frontal'] },
  { name: 'Face Pull', terms: ['face pull', 'rear delt row with rope'] },

  // Perna
  { name: 'Agachamento livre', terms: ['squat', 'agachamento'] },
  { name: 'Leg press', terms: ['leg press'] },
  { name: 'Mesa flexora deitada', terms: ['lying leg curl', 'lying curl'] },
  { name: 'Mesa flexora sentada', terms: ['seated leg curl', 'seated curl'] },
  { name: 'Cadeira extensora', terms: ['leg extension', 'extensão de perna', 'cadeira extensora'] },
  { name: 'Stiff / Terra romeno', terms: ['romanian deadlift', 'stiff', 'rdl'] },
  { name: 'Levantamento terra', terms: ['deadlift', 'levantamento terra'] },
  { name: 'Panturrilha em pé', terms: ['standing calf', 'panturrilha em pé'] },
  { name: 'Panturrilha sentado', terms: ['seated calf', 'panturrilha sentado'] },

  // Braço
  { name: 'Rosca direta barra', terms: ['barbell curl', 'rosca direta'] },
  { name: 'Rosca haltere', terms: ['dumbbell curl', 'rosca haltere'] },
  { name: 'Rosca martelo', terms: ['hammer curl', 'rosca martelo'] },
  { name: 'Rosca scott', terms: ['preacher curl', 'scott'] },
  { name: 'Tríceps pulley corda', terms: ['tricep pushdown', 'tricep pulldown', 'tríceps pulley', 'corda'] },
  { name: 'Tríceps testa', terms: ['skull crusher', 'lying tricep', 'tríceps testa', 'francês'] },
  { name: 'Tríceps coice', terms: ['tricep kickback', 'coice'] },

  // Abdômen
  { name: 'Abdominal / Crunch', terms: ['crunch', 'sit up', 'abdominal'] },
  { name: 'Prancha', terms: ['plank', 'prancha'] },
  { name: 'Abdominal na polia', terms: ['cable crunch', 'abdominal na polia'] },
];

console.log('\n=== VERIFICAÇÃO DE EXERCÍCIOS ===\n');

for (const check of checks) {
  const found = data.filter(e => {
    const haystack = `${e.name} ${e.nameOriginal}`.toLowerCase();
    return check.terms.some(t => haystack.includes(t.toLowerCase()));
  });

  if (found.length === 0) {
    console.log(`❌ ${check.name} — NÃO ENCONTRADO`);
  } else {
    console.log(`✅ ${check.name} — ${found[0].name} (${found.length} variações)`);
  }
}
