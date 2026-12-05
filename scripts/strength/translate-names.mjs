// translate-names.mjs
// Traduz os nomes dos exercícios para PT-BR via API do Claude.
// Roda dentro da pasta do projeto (onde está src/data/exercises.json).
//
// Uso:
//   ANTHROPIC_API_KEY="sk-..." node translate-names.mjs
//
// O arquivo src/data/exercises.json é sobrescrito com os nomes traduzidos.
// Um backup é salvo em src/data/exercises.json.bak antes de sobrescrever.

import { readFile, writeFile, copyFile } from 'node:fs/promises';

const API_KEY = process.env.ANTHROPIC_API_KEY;
if (!API_KEY) {
  console.error('Faltou ANTHROPIC_API_KEY no ambiente.');
  process.exit(1);
}

const INPUT = './src/modules/strength/data/exercises.json';
const BACKUP = './src/modules/strength/data/exercises.json.bak';
const BATCH_SIZE = 50;

async function translateBatch(names) {
  const prompt = `Traduza os nomes dos exercícios de musculação abaixo para português brasileiro.
Regras:
- Mantenha nomes de equipamentos em inglês quando forem nomes próprios consolidados (ex: "Smith Machine", "Hack Squat", "Leg Press", "Cable", "Barbell", "Dumbbell", "Kettlebell", "EZ Bar")
- Use terminologia comum em academias brasileiras
- Preserve números, graus e símbolos (ex: "45°", "3/4")
- Retorne SOMENTE um JSON array com as traduções na mesma ordem, sem nenhum texto adicional, sem markdown

Nomes para traduzir:
${JSON.stringify(names)}`;

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-5',
      max_tokens: 4096,
      messages: [{ role: 'user', content: prompt }],
    }),
  });

  const data = await res.json();
  if (data.error) throw new Error(JSON.stringify(data.error));
  const text = data.content[0].text.trim();
  
  // limpa possíveis backticks
  const clean = text.replace(/```json|```/g, '').trim();
  return JSON.parse(clean);
}

async function main() {
  console.log('Lendo exercises.json...');
  const raw = await readFile(INPUT, 'utf8');
  const exercises = JSON.parse(raw);
  console.log(`${exercises.length} exercícios.`);

  // backup
  await copyFile(INPUT, BACKUP);
  console.log(`Backup salvo em ${BACKUP}`);

  const names = exercises.map((e) => e.name);
  const translated = new Array(names.length);

  for (let i = 0; i < names.length; i += BATCH_SIZE) {
    const batch = names.slice(i, i + BATCH_SIZE);
    const batchIndex = Math.floor(i / BATCH_SIZE) + 1;
    const totalBatches = Math.ceil(names.length / BATCH_SIZE);
    console.log(`Traduzindo batch ${batchIndex}/${totalBatches} (${i + 1}-${Math.min(i + BATCH_SIZE, names.length)})...`);
    
    try {
      const result = await translateBatch(batch);
      if (result.length !== batch.length) {
        throw new Error(`Batch retornou ${result.length} itens, esperava ${batch.length}`);
      }
      result.forEach((name, j) => { translated[i + j] = name; });
    } catch (err) {
      console.error(`Erro no batch ${batchIndex}:`, err.message);
      batch.forEach((name, j) => { translated[i + j] = name; });
    }

    // pequena pausa pra não estourar rate limit
    if (i + BATCH_SIZE < names.length) {
      await new Promise((r) => setTimeout(r, 500));
    }
  }

  // aplica as traduções
  const updated = exercises.map((ex, i) => ({
    ...ex,
    name: translated[i] ?? ex.name,
    nameOriginal: ex.name, // guarda o original pra referência
  }));

  await writeFile(INPUT, JSON.stringify(updated, null, 2), 'utf8');
  console.log(`Pronto. ${INPUT} atualizado com nomes em PT-BR.`);
  console.log('Nome original preservado no campo nameOriginal.');
}

main().catch((e) => { console.error(e); process.exit(1); });
