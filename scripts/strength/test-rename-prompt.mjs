// test-rename-prompt.mjs
// Testa o prompt de renomeação em 20 exercícios problemáticos
// antes de rodar no dataset inteiro.
//
// Uso: ANTHROPIC_API_KEY="sk-..." node test-rename-prompt.mjs

import { readFile } from 'node:fs/promises';

const API_KEY = process.env.ANTHROPIC_API_KEY;
if (!API_KEY) { console.error('Faltou ANTHROPIC_API_KEY'); process.exit(1); }

const INPUT = './src/modules/strength/data/exercises.json';

// Exercícios problemáticos conhecidos + amostra variada
const TEST_IDS_OR_ORIGINALS = [
  'cable bar lateral pulldown',           // Puxada Aberta → deveria ser Puxada Alta Aberta no Cabo
  'cable overhead triceps extension (rope attachment)', // Tríceps Testa → Tríceps Acima da Cabeça
  'dumbbell lying alternate extension',   // Tríceps Testa Alternado
  'lever lying leg curl',                 // Mesa Flexora Deitado
  'lever seated leg curl',                // Mesa Flexora Sentado
  'cable standing rear delt row (with rope)', // Face Pull
  'lever seated hip abduction',           // Cadeira Abdutora
  'sled 45° leg press',                   // Leg Press 45°
  'barbell bench press',                  // Supino Reto com Barra
  'dumbbell lateral raise',               // Elevação Lateral com Halteres
  'barbell squat',                        // Agachamento com Barra
  'barbell romanian deadlift',            // Levantamento Terra Romeno
  'cable triceps pushdown (v-bar)',       // Tríceps Pulley Barra V
  'dumbbell hammer curl',                 // Rosca Martelo
  'barbell preacher curl',               // Rosca Scott com Barra
  'cable crunch',                         // Abdominal na Polia
  'dumbbell incline curl',               // Rosca Inclinada
  'dumbbell standing triceps extension', // Tríceps Acima da Cabeça
  'barbell standing overhead press',     // Desenvolvimento com Barra
  'cable pull through',                  // Passada no Cabo / Pull Through
];

async function testPrompt(exercises) {
  const prompt = `Você é um personal trainer brasileiro com 15 anos de experiência em academias.

Para cada exercício abaixo, dê o nome EXATO como é chamado nas academias brasileiras.

REGRAS OBRIGATÓRIAS:
1. SEMPRE inclua o equipamento no nome: "com Barra", "com Haltere", "no Cabo", "na Máquina", "com Elástico", "com Kettlebell"
2. SEMPRE inclua a posição quando relevante: "Deitado", "Sentado", "Em Pé", "Inclinado", "Declinado"
3. Nomes consagrados em academia BR (use exatamente assim):
   - lat pulldown = "Puxada Alta" (sempre especifique equipamento e pegada: "Puxada Alta com Barra", "Puxada Alta Aberta no Cabo")
   - leg curl = "Mesa Flexora" (+ posição: "Mesa Flexora Deitado", "Mesa Flexora Sentado")
   - leg extension = "Cadeira Extensora"
   - hip abduction machine = "Cadeira Abdutora"
   - hip adduction machine = "Cadeira Adutora"
   - leg press = "Leg Press" (+ variação: "Leg Press 45°", "Leg Press Horizontal")
   - bench press = "Supino" (+ posição: "Supino Reto", "Supino Inclinado", "Supino Declinado")
   - overhead press = "Desenvolvimento" (+ equipamento)
   - deadlift = "Levantamento Terra" (+ variação: "Romeno", "Sumô")
   - squat = "Agachamento" (+ variação)
   - row = "Remada" (+ tipo: "Curvada", "Unilateral", "Cavalinho", "Alta")
   - pulldown = "Puxada" (+ direção e equipamento)
   - fly/crucifixo = "Crucifixo" ou "Voador" (+ equipamento)
   - curl = "Rosca" (+ tipo: "Direta", "Martelo", "Scott", "Inclinada")
   - triceps pushdown = "Tríceps Pulley" (+ acessório: "Corda", "Barra", "Barra V")
   - skull crusher/lying triceps = "Tríceps Testa" (deitado com barra/haltere descendo até a testa)
   - overhead triceps extension = "Tríceps Acima da Cabeça" (braços levantados)
   - triceps kickback = "Tríceps Coice"
   - face pull = "Face Pull" (sempre)
   - calf raise = "Elevação de Panturrilha" (+ posição)
   - hip thrust = "Hip Thrust"
   - lunge = "Afundo"
   - plank = "Prancha"
   - crunch = "Abdominal"
4. NÃO abrevie — nome completo é obrigatório
5. NÃO invente nomes — use apenas terminologia real de academia BR

Retorne SOMENTE um JSON array com objetos {nameOriginal, nameSuggested}, sem texto adicional.

Exercícios:
${JSON.stringify(exercises.map(e => ({ nameOriginal: e.nameOriginal, nameCurrent: e.name })))}`;

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': API_KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: 'claude-sonnet-4-5', max_tokens: 2048, messages: [{ role: 'user', content: prompt }] }),
  });
  const data = await res.json();
  if (data.error) throw new Error(JSON.stringify(data.error));
  const text = data.content[0].text.trim().replace(/```json|```/g, '').trim();
  return JSON.parse(text);
}

async function main() {
  const raw = await readFile(INPUT, 'utf8');
  const allExercises = JSON.parse(raw);

  const testExercises = TEST_IDS_OR_ORIGINALS
    .map(orig => allExercises.find(e => e.nameOriginal?.toLowerCase() === orig.toLowerCase()))
    .filter(Boolean);

  console.log(`Testando ${testExercises.length} exercícios...\n`);

  const results = await testPrompt(testExercises);

  console.log('RESULTADO DO TESTE:\n');
  console.log('ANTES'.padEnd(45) + ' | ' + 'DEPOIS');
  console.log('-'.repeat(90));

  for (const r of results) {
    const original = testExercises.find(e => e.nameOriginal?.toLowerCase() === r.nameOriginal?.toLowerCase());
    const before = (original?.name ?? '?').padEnd(45);
    const changed = original?.name !== r.nameSuggested ? '✏️' : '✓';
    console.log(`${changed} ${before} | ${r.nameSuggested}`);
  }
}

main().catch(e => { console.error(e); process.exit(1); });
