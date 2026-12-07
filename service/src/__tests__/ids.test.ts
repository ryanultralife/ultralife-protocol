/**
 * UP-9: hex ByteArray fields (issue #28 / #30). #29 moved generated ids to
 * fromText. The remaining fromHex(x) calls on caller-supplied hex fields also
 * failed: Lucid-Evolution Data takes hex strings, and fromHex returns a
 * Uint8Array that Data.to() cannot serialize.
 */
import { describe, it, expect } from '@jest/globals';
import { Constr, Data, fromHex } from '@lucid-evolution/lucid';
import { generateId, hexBytes } from '../builder/ids.js';

describe('hexBytes', () => {
  it('passes valid hex through (lowercased)', () => {
    expect(hexBytes('ABcd', 'f')).toBe('abcd');
    expect(hexBytes('', 'f')).toBe('');
    expect(hexBytes('ab'.repeat(28), 'owner', 28)).toBe('ab'.repeat(28));
  });

  it('rejects generated text ids and other non-hex input with the field name', () => {
    expect(() => hexBytes(generateId('offering'), 'params.offeringId')).toThrow('params.offeringId must be hex-encoded bytes');
    expect(() => hexBytes('abc', 'odd')).toThrow(/hex-encoded/);
    expect(() => hexBytes(undefined, 'missing')).toThrow(/hex-encoded/);
    expect(() => hexBytes('ab', 'owner', 28)).toThrow('owner must be 28 bytes (got 1)');
  });

  it('regression: fromHex() output is not serializable as Plutus Data; hexBytes is', () => {
    expect(() => Data.to(new Constr(0, [fromHex('abcd')]) as unknown as Data)).toThrow();
    expect(Data.to(new Constr(0, [hexBytes('abcd', 'x')]))).toBe('d8799f42abcdff');
  });
});
