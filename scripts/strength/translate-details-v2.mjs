// translate-details.mjs
// Traduz os campos instructions e secondaryMuscles do exercises.json para PT-BR.
// Roda dentro da pasta do projeto (onde está src/data/exercises.json).
//
// Uso:
//   ANTHROPIC_API_KEY="sk-..." node translate-details.mjs

import { readFile, writeFile, copyFile } from 'node:fs/promises';

const API_KEY = process.env.ANTHROPIC_API_KEY;
if (!API_KEY) { console.error('Faltou ANTHROPIC_API_KEY'); process.exit(1); }

const INPUT = './src/modules/strength/data/exercises.json';
const BACKUP = './src/modules/strength/data/exercises-pre-details.json.bak';
const BATCH_SIZE = 20; // menor porque cada exercício tem várias frases

async function callClaude(prompt) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': API_KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: 'claude-sonnet-4-5', max_tokens: 4096, messages: [{ role: 'user', content: prompt }] }),
  });
  const data = await res.json();
  if (data.error) throw new Error(JSON.stringify(data.error));
  const text = data.content[0].text.trim().replace(/```json|```/g, '').trim();
  return JSON.parse(text);
}

async function translateInstructions(batch) {
  // batch = array de arrays de strings
  const prompt = `Traduza as instruções de exercício abaixo para português brasileiro.
Regras:
- Linguagem clara e direta, no imperativo (ex: "Deite...", "Coloque...")
- Mantenha termos anatômicos corretos em PT-BR
- Retorne SOMENTE um JSON array de arrays, mesma estrutura da entrada, sem texto adicional

${JSON.stringify(batch)}`;
  return callClaude(prompt);
}

async function translateMuscles(batch) {
  // batch = array de arrays de strings (nomes de músculos)
  const prompt = `Traduza os nomes dos músculos abaixo para português brasileiro.
Regras:
- Use terminologia anatômica padrão em PT-BR
- Ex: "hip flexors" → "flexores do quadril", "lower back" → "lombar", "forearms" → "antebraços"
- Retorne SOMENTE um JSON array de arrays, mesma estrutura, sem texto adicional

${JSON.stringify(batch)}`;
  return callClaude(prompt);
}

async function main() {
  console.log('Lendo exercises.json...');
  const raw = await readFile(INPUT, 'utf8');
  const exercises = JSON.parse(raw);
  console.log(`${exercises.length} exercícios.`);

  await copyFile(INPUT, BACKUP);
  console.log(`Backup salvo em ${BACKUP}`);

  // --- Traduz instructions ---
  console.log('\nTraduzindo instructions...');
  const instrArrays = exercises.map((e) => e.instructions ?? []);
  const translatedInstr = new Array(exercises.length);

  for (let i = 0; i < instrArrays.length; i += BATCH_SIZE) {
    const batch = instrArrays.slice(i, i + BATCH_SIZE);
    const batchN = Math.floor(i / BATCH_SIZE) + 1;
    const total = Math.ceil(instrArrays.length / BATCH_SIZE);
    console.log(`  batch ${batchN}/${total}...`);
    try {
      const result = await translateInstructions(batch);
      result.forEach((arr, j) => { translatedInstr[i + j] = arr; });
    } catch (err) {
      console.warn(`  ! erro batch ${batchN}: ${err.message} — mantendo original`);
      batch.forEach((arr, j) => { translatedInstr[i + j] = arr; });
    }
    if (i + BATCH_SIZE < instrArrays.length) await new Promise((r) => setTimeout(r, 300));
  }

  // --- Traduz secondaryMuscles ---
  console.log('\nTraduzindo secondaryMuscles...');
  const muscleArrays = exercises.map((e) => e.secondaryMuscles ?? []);
  const translatedMuscles = new Array(exercises.length);

  for (let i = 0; i < muscleArrays.length; i += BATCH_SIZE) {
    const batch = muscleArrays.slice(i, i + BATCH_SIZE);
    const batchN = Math.floor(i / BATCH_SIZE) + 1;
    const total = Math.ceil(muscleArrays.length / BATCH_SIZE);
    console.log(`  batch ${batchN}/${total}...`);
    try {
      const result = await translateMuscles(batch);
      result.forEach((arr, j) => { translatedMuscles[i + j] = arr; });
    } catch (err) {
      console.warn(`  ! erro batch ${batchN}: ${err.message} — mantendo original`);
      batch.forEach((arr, j) => { translatedMuscles[i + j] = arr; });
    }
    if (i + BATCH_SIZE < muscleArrays.length) await new Promise((r) => setTimeout(r, 300));
  }

  // --- Aplica ---
  const updated = exercises.map((ex, i) => ({
    ...ex,
    instructions: translatedInstr[i] ?? ex.instructions,
    secondaryMuscles: translatedMuscles[i] ?? ex.secondaryMuscles,
  }));

  await writeFile(INPUT, JSON.stringify(updated, null, 2), 'utf8');
  console.log(`\nPronto. ${INPUT} atualizado.`);
}

main().catch((e) => { console.error(e); process.exit(1); });
