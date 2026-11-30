/**
 * Minimal Plutus Data model + CBOR encoder matching the ledger's
 * serialiseData (and Aiken's cbor.serialise), byte for byte:
 *   - bytes > 64 are split into 64-byte chunks (indefinite bytestring)
 *   - non-empty lists / constructor fields use indefinite-length arrays
 *   - empty lists encode as 0x80
 *   - constructor tags: 0..6 -> 121..127, 7..127 -> 1280.., else tag 102
 *   - ints beyond 64 bits use bignum tags 2 / 3
 *
 * Data values (plain JS):
 *   { int: bigint|number } | { bytes: hex } | { list: Data[] }
 *   | { map: [Data, Data][] } | { constructor: n, fields: Data[] }
 *
 * Parity with Aiken is checked by lib/ultralife/provenance_vectors.ak.
 */

const hexToBytes = (h) => {
  if (typeof h !== 'string' || h.length % 2 !== 0 || /[^0-9a-fA-F]/.test(h)) {
    throw new Error(`bad hex: ${String(h).slice(0, 40)}`);
  }
  return Uint8Array.from(h.match(/../g) || [], (b) => parseInt(b, 16));
};
const bytesToHex = (b) => Buffer.from(b).toString('hex');

export { hexToBytes, bytesToHex };

function head(major, n) {
  n = BigInt(n);
  const m = major << 5;
  if (n < 24n) return Uint8Array.of(m | Number(n));
  if (n < 0x100n) return Uint8Array.of(m | 24, Number(n));
  if (n < 0x10000n) return Uint8Array.of(m | 25, Number(n >> 8n), Number(n & 0xffn));
  if (n < 0x100000000n) {
    const b = new Uint8Array(5); b[0] = m | 26;
    for (let i = 0; i < 4; i++) b[4 - i] = Number((n >> BigInt(8 * i)) & 0xffn);
    return b;
  }
  const b = new Uint8Array(9); b[0] = m | 27;
  for (let i = 0; i < 8; i++) b[8 - i] = Number((n >> BigInt(8 * i)) & 0xffn);
  return b;
}

const concat = (parts) => {
  const len = parts.reduce((a, p) => a + p.length, 0);
  const out = new Uint8Array(len); let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};

function encBytes(b) {
  if (b.length <= 64) return concat([head(2, b.length), b]);
  const parts = [Uint8Array.of(0x5f)];
  for (let i = 0; i < b.length; i += 64) {
    const c = b.slice(i, i + 64);
    parts.push(head(2, c.length), c);
  }
  parts.push(Uint8Array.of(0xff));
  return concat(parts);
}

function bigToBytes(n) {
  let h = n.toString(16); if (h.length % 2) h = '0' + h;
  return hexToBytes(h);
}

function encInt(v) {
  const n = BigInt(v);
  const MAX = 0xffffffffffffffffn;
  if (n >= 0n) return n <= MAX ? head(0, n) : concat([head(6, 2), encBytes(bigToBytes(n))]);
  const m = -1n - n;
  return m <= MAX ? head(1, m) : concat([head(6, 3), encBytes(bigToBytes(m))]);
}

function encList(items) {
  if (items.length === 0) return Uint8Array.of(0x80);
  return concat([Uint8Array.of(0x9f), ...items.map(encode), Uint8Array.of(0xff)]);
}

export function encode(d) {
  if (d == null || typeof d !== 'object') throw new Error('bad Data');
  if ('int' in d) return encInt(d.int);
  if ('bytes' in d) return encBytes(hexToBytes(d.bytes));
  if ('list' in d) return encList(d.list);
  if ('map' in d) return concat([head(5, d.map.length), ...d.map.flatMap(([k, v]) => [encode(k), encode(v)])]);
  if ('constructor' in d) {
    const i = Number(d.constructor);
    const fields = encList(d.fields || []);
    if (i >= 0 && i <= 6) return concat([head(6, 121 + i), fields]);
    if (i >= 7 && i <= 127) return concat([head(6, 1280 + i - 7), fields]);
    return concat([head(6, 102), Uint8Array.of(0x82), encInt(i), fields]);
  }
  throw new Error('bad Data: ' + JSON.stringify(d).slice(0, 80));
}

export const toCborHex = (d) => bytesToHex(encode(d));

// Constructors / helpers
export const B = (hex) => ({ bytes: hex });
export const I = (n) => ({ int: BigInt(n) });
export const L = (xs) => ({ list: xs });
export const C = (n, fields = []) => ({ constructor: n, fields });
export const None = C(1);
export const Some = (x) => C(0, [x]);
export const Bool = (b) => C(b ? 1 : 0);
export const utf8Hex = (s) => Buffer.from(s, 'utf8').toString('hex');
/** OutputReference { transaction_id, output_index } (stdlib v3). */
export const OutRef = (txId, index) => C(0, [B(txId), I(index)]);
