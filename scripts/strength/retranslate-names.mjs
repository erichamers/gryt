// retranslate-names.mjs
// Refaz a tradução dos nomes dos exercícios com prompt melhor,
// usando nomenclatura real de academia brasileira.
// Usa o nameOriginal (nome em inglês) como fonte, não o name atual.
//
// Uso:
//   ANTHROPIC_API_KEY="sk-..." node retranslate-names.mjs

import { readFile, writeFile, copyFile } from 'node:fs/promises';

const API_KEY = process.env.ANTHROPIC_API_KEY;
if (!API_KEY) { console.error('Faltou ANTHROPIC_API_KEY'); process.exit(1); }

const INPUT = './src/modules/strength/data/exercises.json';
const BACKUP = './src/modules/strength/data/exercises-pre-retranslate.json.bak';
const BATCH_SIZE = 30;

async function translateBatch(names) {
  const prompt = `Você é um personal trainer brasileiro experiente. Traduza os nomes dos exercícios abaixo para o português brasileiro, usando a nomenclatura exata como é falada nas academias do Brasil.

Regras importantes:
- Use os nomes como são ditos em academia BR (ex: "Lat Pulldown" → "Puxada Alta", "Bench Press" → "Supino Reto", "Squat" → "Agachamento", "Deadlift" → "Levantamento Terra")
- Equipamentos: "barbell" → "barra", "dumbbell" → "haltere", "cable" → "polia" ou "cabo", "machine" → "máquina", "kettlebell" → "kettlebell", "smith machine" → "Smith", "ez bar" → "barra EZ", "body weight" → omita ou use "livre"
- Variações de pegada/posição: "wide grip" → "pegada aberta", "close grip" → "pegada fechada", "reverse grip" → "pegada inversa", "incline" → "inclinado", "decline" → "declinado", "seated" → "sentado", "standing" → "em pé", "lying" → "deitado"
- Movimentos clássicos com nome próprio: "Romanian Deadlift" → "Levantamento Terra Romeno", "Hack Squat" → "Hack Squat", "Leg Press" → "Leg Press", "Leg Curl" → "Flexão de Pernas", "Leg Extension" → "Extensão de Pernas"
- Exercícios de ombro: "Lateral Raise" → "Elevação Lateral", "Front Raise" → "Elevação Frontal", "Overhead Press" → "Desenvolvimento", "Upright Row" → "Remada Alta", "Face Pull" → "Face Pull"
- Exercícios de costas: "Pulldown" → "Puxada", "Row" → "Remada", "Pull Up" → "Barra Fixa", "Chin Up" → "Barra Fixa (supinada)"
- Exercícios de peito: "Fly" → "Crucifixo", "Push Up" → "Flexão", "Chest Press" → "Supino"
- Exercícios de braço: "Curl" → "Rosca", "Tricep Pushdown" → "Tríceps Pulley", "Skull Crusher" → "Tríceps Testa", "Hammer Curl" → "Rosca Martelo"
- Exercícios de perna: "Lunge" → "Avanço", "Calf Raise" → "Elevação de Panturrilha", "Hip Thrust" → "Hip Thrust", "Glute Bridge" → "Ponte de Glúteo"
- Abdômen: "Crunch" → "Abdominal", "Plank" → "Prancha", "Sit Up" → "Abdominal"
- Seja conciso — nome curto é melhor que nome longo
- Quando houver ambiguidade, prefira o nome mais usado no Brasil

Retorne SOMENTE um JSON array com as traduções na mesma ordem, sem texto adicional, sem markdown.

Nomes para traduzir:
${JSON.stringify(names)}`;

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

async function main() {
  console.log('Lendo exercises.json...');
  const raw = await readFile(INPUT, 'utf8');
  const exercises = JSON.parse(raw);
  console.log(`${exercises.length} exercícios.`);

  // verifica se tem nameOriginal
  if (!exercises[0].nameOriginal) {
    console.error('Campo nameOriginal não encontrado. O script translate-names.mjs foi executado antes?');
    process.exit(1);
  }

  await copyFile(INPUT, BACKUP);
  console.log(`Backup salvo em ${BACKUP}`);

  // usa nameOriginal como fonte
  const originalNames = exercises.map((e) => e.nameOriginal);
  const translated = new Array(exercises.length);

  for (let i = 0; i < originalNames.length; i += BATCH_SIZE) {
    const batch = originalNames.slice(i, i + BATCH_SIZE);
    const batchN = Math.floor(i / BATCH_SIZE) + 1;
    const total = Math.ceil(originalNames.length / BATCH_SIZE);
    console.log(`Batch ${batchN}/${total} (${i + 1}-${Math.min(i + BATCH_SIZE, originalNames.length)})...`);

    try {
      const result = await translateBatch(batch);
      if (result.length !== batch.length) throw new Error(`Esperava ${batch.length}, recebeu ${result.length}`);
      result.forEach((name, j) => { translated[i + j] = name; });
      // mostra amostra do batch
      console.log(`  ex: "${batch[0]}" → "${result[0]}"`);
    } catch (err) {
      console.warn(`  ! erro: ${err.message} — mantendo original`);
      batch.forEach((name, j) => { translated[i + j] = name; });
    }

    if (i + BATCH_SIZE < originalNames.length) await new Promise((r) => setTimeout(r, 400));
  }

  const updated = exercises.map((ex, i) => ({
    ...ex,
    name: translated[i] ?? ex.name,
  }));

  await writeFile(INPUT, JSON.stringify(updated, null, 2), 'utf8');
  console.log(`\nPronto. ${INPUT} atualizado com nomes revisados.`);
}

main().catch((e) => { console.error(e); process.exit(1); });
