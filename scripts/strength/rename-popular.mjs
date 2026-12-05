// rename-popular.mjs
// Pega os nomes originais em inglês e pede pro Claude o nome mais popular
// em academia brasileira. Gera um arquivo de revisão antes de aplicar.
//
// Uso:
//   ANTHROPIC_API_KEY="sk-..." node rename-popular.mjs
//
// Gera: exercises-renames.json (para revisão)
// Depois rodar: node apply-renames.mjs

import { readFile, writeFile } from 'node:fs/promises';

const API_KEY = process.env.ANTHROPIC_API_KEY;
if (!API_KEY) { console.error('Faltou ANTHROPIC_API_KEY'); process.exit(1); }

const INPUT = './src/modules/strength/data/exercises.json';
const OUTPUT = './scripts/strength/exercises-renames.json';
const BATCH_SIZE = 40;

async function getBrazilianNames(exercises) {
  // exercises = [{id, nameOriginal, nameCurrent}]
  const prompt = `Você é um personal trainer brasileiro com 15 anos de experiência em academias do Brasil.

Para cada exercício abaixo, diga qual é o nome MAIS POPULAR como é chamado nas academias brasileiras no dia a dia.

Regras:
- Use o nome que um aluno brasileiro usaria pra pedir o exercício pro professor
- Se o nome atual em PT-BR já estiver correto e popular, mantenha-o
- Equipamentos: "barra" (barbell), "haltere" (dumbbell), "polia/cabo" (cable), "máquina" (machine/lever), "elástico" (band)
- Movimentos clássicos: use o nome consagrado (ex: "Mesa Flexora", "Cadeira Extensora", "Voador", "Peck Deck", "Hack Squat", "Leg Press", "Rosca Scott", "Tríceps Pulley")
- Seja conciso — nome curto é melhor
- Se tiver variação (deitado/sentado/em pé), inclua no nome

Retorne SOMENTE um JSON array com objetos {id, name}, mesma ordem da entrada, sem texto adicional.

Exercícios:
${JSON.stringify(exercises.map(e => ({ id: e.id, nameOriginal: e.nameOriginal, nameCurrent: e.nameCurrent })))}`;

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

  const input = exercises.map(e => ({ id: e.id, nameOriginal: e.nameOriginal, nameCurrent: e.name }));
  const renames = [];

  for (let i = 0; i < input.length; i += BATCH_SIZE) {
    const batch = input.slice(i, i + BATCH_SIZE);
    const batchN = Math.floor(i / BATCH_SIZE) + 1;
    const total = Math.ceil(input.length / BATCH_SIZE);
    console.log(`Batch ${batchN}/${total}...`);

    try {
      const result = await getBrazilianNames(batch);
      for (const r of result) {
        const original = batch.find(e => e.id === r.id);
        if (original && r.name !== original.nameCurrent) {
          renames.push({
            id: r.id,
            nameOriginal: original.nameOriginal,
            nameBefore: original.nameCurrent,
            nameAfter: r.name,
          });
        }
      }
      // mostra amostra
      const changed = result.filter(r => {
        const orig = batch.find(e => e.id === r.id);
        return orig && r.name !== orig.nameCurrent;
      });
      console.log(`  ${changed.length} renomeações neste batch`);
      if (changed.length > 0) console.log(`  ex: "${changed[0].name}"`);
    } catch (err) {
      console.warn(`  ! erro batch ${batchN}: ${err.message}`);
    }

    if (i + BATCH_SIZE < input.length) await new Promise(r => setTimeout(r, 400));
  }

  await writeFile(OUTPUT, JSON.stringify(renames, null, 2), 'utf8');
  console.log(`\nPronto. ${renames.length} renomeações sugeridas salvas em ${OUTPUT}`);
  console.log('Revise o arquivo e depois rode: node apply-renames.mjs');
}

main().catch(e => { console.error(e); process.exit(1); });
