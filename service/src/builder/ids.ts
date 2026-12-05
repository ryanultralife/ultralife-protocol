/**
 * Off-chain identifier helpers shared by the builders.
 *
 * generateId() returns a readable id such as `offering_18c3f2a1b2c4d5e6`. It is
 * NOT hex (the prefix contains non-hex characters), so on-chain it must be
 * encoded as text bytes with `fromText`, never `fromHex`. Callers that read an
 * id back from the indexer get the bytes as hex, which `fromHex` handles.
 *
 * Randomness comes from node:crypto, not Math.random().
 */

import { createHash, randomBytes } from 'node:crypto';

export function generateId(prefix: string): string {
  const timestamp = Date.now().toString(16);
  const random = randomBytes(4).toString('hex');
  return `${prefix}_${timestamp}${random}`;
}

/** SHA-256 (hex) of a UTF-8 string, for description / purpose hashes. */
export function sha256Hex(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex');
}

const HEX_BYTES = /^(?:[0-9a-fA-F]{2})*$/;

/**
 * Validate a caller-supplied hex ByteArray field and return it lowercased.
 *
 * Lucid-Evolution Plutus Data takes ByteArrays as HEX STRINGS. `fromHex()`
 * returns a Uint8Array, which `Data.to()` cannot serialize ("Unsupported
 * type"), so every `fromHex(x)` inside a Constr failed even for valid hex.
 * Generated ids are text (see generateId) and use `fromText`, not this.
 */
export function hexBytes(value: unknown, field: string, bytes?: number): string {
  if (typeof value !== 'string' || !HEX_BYTES.test(value)) {
    throw new Error(`${field} must be hex-encoded bytes`);
  }
  if (bytes !== undefined && value.length !== bytes * 2) {
    throw new Error(`${field} must be ${bytes} bytes (got ${value.length / 2})`);
  }
  return value.toLowerCase();
}
