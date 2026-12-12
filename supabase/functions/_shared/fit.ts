// Cópia de src/modules/endurance/domain/fit.ts (o app e as Edge Functions não compartilham código).
// Leitor mínimo de arquivos .FIT (protocolo aberto da Garmin), sem dependências.
// Lê só as mensagens pedidas e devolve os valores crus (sem escala) por número de campo.
// Números de campo e escalas: perfil FIT (session 18, lap 19, record 20).

export type FitFields = Record<number, number | number[]>;
export type FitMessages = Record<number, FitFields[]>;

/** Segundos entre 1970-01-01 e a época FIT (1989-12-31 00:00 UTC). */
export const FIT_EPOCH_OFFSET_S = 631065600;

type FieldDef = { num: number; size: number; baseType: number };
type Def = { global: number; little: boolean; fields: FieldDef[]; devBytes: number };

// Tamanho e valor inválido de cada tipo base (id = 5 bits baixos).
const BASE: Record<number, { size: number; read: (v: DataView, o: number, le: boolean) => number; invalid: number }> = {
  0x00: { size: 1, read: (v, o) => v.getUint8(o), invalid: 0xff }, // enum
  0x01: { size: 1, read: (v, o) => v.getInt8(o), invalid: 0x7f }, // sint8
  0x02: { size: 1, read: (v, o) => v.getUint8(o), invalid: 0xff }, // uint8
  0x03: { size: 2, read: (v, o, le) => v.getInt16(o, le), invalid: 0x7fff }, // sint16
  0x04: { size: 2, read: (v, o, le) => v.getUint16(o, le), invalid: 0xffff }, // uint16
  0x05: { size: 4, read: (v, o, le) => v.getInt32(o, le), invalid: 0x7fffffff }, // sint32
  0x06: { size: 4, read: (v, o, le) => v.getUint32(o, le), invalid: 0xffffffff }, // uint32
  0x08: { size: 4, read: (v, o, le) => v.getFloat32(o, le), invalid: NaN }, // float32
  0x09: { size: 8, read: (v, o, le) => v.getFloat64(o, le), invalid: NaN }, // float64
  0x0a: { size: 1, read: (v, o) => v.getUint8(o), invalid: 0 }, // uint8z
  0x0b: { size: 2, read: (v, o, le) => v.getUint16(o, le), invalid: 0 }, // uint16z
  0x0c: { size: 4, read: (v, o, le) => v.getUint32(o, le), invalid: 0 }, // uint32z
  0x0d: { size: 1, read: (v, o) => v.getUint8(o), invalid: 0xff }, // byte
};

/** Decodifica o arquivo e devolve só as mensagens globais em `wanted`. */
export function decodeFit(bytes: Uint8Array, wanted: number[]): FitMessages {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out: FitMessages = {};
  for (const w of wanted) out[w] = [];
  const want = new Set(wanted);

  let pos = 0;
  // Um arquivo pode ter vários FIT encadeados; lê todos.
  while (pos + 12 <= bytes.length) {
    const headerSize = view.getUint8(pos);
    const dataSize = view.getUint32(pos + 4, true);
    const magic = String.fromCharCode(bytes[pos + 8], bytes[pos + 9], bytes[pos + 10], bytes[pos + 11]);
    if (magic !== '.FIT' || headerSize < 12) break;
    const end = Math.min(bytes.length, pos + headerSize + dataSize);
    readRecords(view, pos + headerSize, end, want, out);
    pos = end + 2; // CRC
  }
  return out;
}

function readRecords(view: DataView, start: number, end: number, want: Set<number>, out: FitMessages) {
  const defs: (Def | undefined)[] = [];
  let lastTs = 0;
  let pos = start;

  while (pos < end) {
    const header = view.getUint8(pos++);
    let local: number;
    let compressedTs: number | null = null;

    if (header & 0x80) {
      // Cabeçalho com timestamp comprimido (5 bits de offset).
      local = (header >> 5) & 0x03;
      const offset = header & 0x1f;
      compressedTs = lastTs + ((offset - (lastTs & 0x1f)) & 0x1f);
      lastTs = compressedTs;
    } else if (header & 0x40) {
      // Mensagem de definição.
      local = header & 0x0f;
      const hasDev = (header & 0x20) !== 0;
      const little = view.getUint8(pos + 1) === 0;
      const global = view.getUint16(pos + 2, little);
      const n = view.getUint8(pos + 4);
      pos += 5;
      const fields: FieldDef[] = [];
      for (let i = 0; i < n; i++) {
        fields.push({ num: view.getUint8(pos), size: view.getUint8(pos + 1), baseType: view.getUint8(pos + 2) & 0x1f });
        pos += 3;
      }
      let devBytes = 0;
      if (hasDev) {
        const nd = view.getUint8(pos++);
        for (let i = 0; i < nd; i++) {
          devBytes += view.getUint8(pos + 1);
          pos += 3;
        }
      }
      defs[local] = { global, little, fields, devBytes };
      continue;
    } else {
      local = header & 0x0f;
    }

    const def = defs[local];
    if (!def) throw new Error('FIT: mensagem sem definição');
    const keep = want.has(def.global);
    const msg: FitFields = {};
    for (const f of def.fields) {
      if (keep || f.num === 253) {
        const value = readField(view, pos, f, def.little);
        if (value !== null) msg[f.num] = value;
      }
      pos += f.size;
    }
    pos += def.devBytes;

    const ts = msg[253];
    if (typeof ts === 'number') lastTs = ts;
    else if (compressedTs !== null) msg[253] = compressedTs;
    if (keep) out[def.global].push(msg);
  }
}

function readField(view: DataView, pos: number, f: FieldDef, little: boolean): number | number[] | null {
  const base = BASE[f.baseType];
  if (!base || f.size < base.size) return null; // strings e tipos de 64 bits: não usados aqui
  const count = Math.floor(f.size / base.size);
  const values: number[] = [];
  for (let i = 0; i < count; i++) values.push(base.read(view, pos + i * base.size, little));
  const valid = (v: number) => !(Number.isNaN(v) || v === base.invalid);
  if (count === 1) return valid(values[0]) ? values[0] : null;
  return values.some(valid) ? values.map((v) => (valid(v) ? v : NaN)) : null;
}
