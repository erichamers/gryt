// rename-final.mjs
// Renomeia todos os exercícios com prompt melhorado.
// Gera exercises-renames-final.json e aplica direto.
//
// Uso: ANTHROPIC_API_KEY="sk-..." node rename-final.mjs

import { readFile, writeFile, copyFile } from 'node:fs/promises';

const API_KEY = process.env.ANTHROPIC_API_KEY;
if (!API_KEY) { console.error('Faltou ANTHROPIC_API_KEY'); process.exit(1); }

const INPUT = './src/modules/strength/data/exercises.json';
const BACKUP = './src/modules/strength/data/exercises-pre-final-rename.json.bak';
const BATCH_SIZE = 30;

async function renameBatch(exercises) {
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
   - fly = "Crucifixo" ou "Voador" (+ equipamento)
   - curl = "Rosca" (+ tipo: "Direta", "Martelo", "Scott", "Inclinada", "Concentrada")
   - triceps pushdown = "Tríceps Pulley" (+ acessório: "Corda", "Barra", "Barra V")
   - skull crusher / lying triceps extension = "Tríceps Testa" (deitado, barra/haltere desce até a testa)
   - overhead triceps extension = "Tríceps Acima da Cabeça" (braços levantados acima da cabeça)
   - triceps kickback = "Tríceps Coice"
   - face pull (rear delt row with rope) = "Face Pull no Cabo com Corda"
   - calf raise = "Elevação de Panturrilha" (+ posição)
   - hip thrust = "Hip Thrust"
   - lunge = "Afundo"
   - plank = "Prancha"
   - crunch / sit-up = "Abdominal" (+ variação)
   - cable crunch = "Abdominal na Polia"
   - push-up = "Flexão" (+ variação)
   - pull-up = "Barra Fixa" (+ pegada)
   - dip = "Paralela" (+ variação)
   - shrug = "Encolhimento" (+ equipamento)
   - lateral raise = "Elevação Lateral" (+ equipamento)
   - front raise = "Elevação Frontal" (+ equipamento)
   - reverse fly = "Crucifixo Inverso" (+ equipamento)
   - upright row = "Remada Alta" (+ equipamento)
   - hack squat = "Hack Squat"
   - glute bridge = "Ponte de Glúteo"
   - good morning = "Good Morning com Barra"
   - hyperextension = "Hiperextensão"
   - pull through = "Pull Through no Cabo"
4. NÃO abrevie — nome completo é obrigatório
5. NÃO invente nomes — use apenas terminologia real de academia BR
6. Para exercícios com elástico: "com Elástico" no final
7. Para exercícios assistidos por máquina: "na Máquina" ou nome específico da máquina
8. Preserve números e graus: "45°", "3/4"

Retorne SOMENTE um JSON array com objetos {id, name}, mesma ordem da entrada, sem texto adicional.

Exercícios:
${JSON.stringify(exercises.map(e => ({ id: e.id, nameOriginal: e.nameOriginal, nameCurrent: e.name })))}`;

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

  await copyFile(INPUT, BACKUP);
  console.log(`Backup salvo em ${BACKUP}`);

  const updated = [...exercises];
  let totalChanged = 0;

  for (let i = 0; i < exercises.length; i += BATCH_SIZE) {
    const batch = exercises.slice(i, i + BATCH_SIZE);
    const batchN = Math.floor(i / BATCH_SIZE) + 1;
    const total = Math.ceil(exercises.length / BATCH_SIZE);
    process.stdout.write(`Batch ${batchN}/${total}... `);

    try {
      const result = await renameBatch(batch);
      let changed = 0;
      for (const r of result) {
        const idx = updated.findIndex(e => e.id === r.id);
        if (idx !== -1 && r.name && r.name !== updated[idx].name) {
          updated[idx] = { ...updated[idx], name: r.name };
          changed++;
          totalChanged++;
        }
      }
      console.log(`${changed} renomeados`);
    } catch (err) {
      console.log(`ERRO: ${err.message} — mantendo originais`);
    }

    if (i + BATCH_SIZE < exercises.length) await new Promise(r => setTimeout(r, 400));
  }

  await writeFile(INPUT, JSON.stringify(updated, null, 2), 'utf8');
  console.log(`\nPronto. ${totalChanged} exercícios renomeados.`);
}

main().catch(e => { console.error(e); process.exit(1); });
