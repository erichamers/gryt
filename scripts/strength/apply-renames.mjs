// apply-renames.mjs
// Aplica as renomeações do exercises-renames.json no exercises.json
// Rode depois de revisar o exercises-renames.json
//
// Uso: node apply-renames.mjs

import { readFile, writeFile, copyFile } from 'node:fs/promises';

const INPUT = './src/modules/strength/data/exercises.json';
const RENAMES = './scripts/strength/exercises-renames.json';
const BACKUP = './src/modules/strength/data/exercises-pre-renames.json.bak';

async function main() {
  const raw = await readFile(INPUT, 'utf8');
  const exercises = JSON.parse(raw);
  const renames = JSON.parse(await readFile(RENAMES, 'utf8'));

  await copyFile(INPUT, BACKUP);
  console.log(`Backup salvo em ${BACKUP}`);

  const renameMap = new Map(renames.map(r => [r.id, r.nameAfter]));
  let count = 0;

  const updated = exercises.map(e => {
    if (renameMap.has(e.id)) {
      count++;
      return { ...e, name: renameMap.get(e.id) };
    }
    return e;
  });

  await writeFile(INPUT, JSON.stringify(updated, null, 2), 'utf8');
  console.log(`${count} exercícios renomeados.`);
}

main().catch(e => { console.error(e); process.exit(1); });
