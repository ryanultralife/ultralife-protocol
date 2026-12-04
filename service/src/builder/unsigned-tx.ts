/**
 * Unsigned transaction view returned by UltraLifeTxBuilder.
 *
 * lucid-cardano's `TxComplete` exposed `toString()` (unsigned CBOR hex) and
 * `toHash()`. Lucid-Evolution's `TxSignBuilder` exposes `toCBOR()` and
 * `toHash()` but no `toString()`, so `tx.toString()` would fall back to
 * Object.prototype.toString ("[object Object]"). MCP tools serialize
 * `result.tx.toString()` as `unsigned_cbor`, so this wrapper keeps the old
 * `toString()` / `toHash()` contract and adds `toCBOR()`.
 *
 * It deliberately exposes no signing or submit methods: the LLM/MCP builds
 * unsigned CBOR only; the user's own wallet signs.
 */

import type { TxSignBuilder } from '@lucid-evolution/lucid';
import type { TxSummary } from './index.js';

export interface UnsignedTx {
  /** Unsigned transaction CBOR, hex encoded. */
  toString(): string;
  /** Unsigned transaction CBOR, hex encoded (Lucid-Evolution name). */
  toCBOR(): string;
  /** Hash of the transaction body (computed locally; not a submitted tx id). */
  toHash(): string;
}

export interface UnsignedBuildResult {
  tx: UnsignedTx;
  summary: TxSummary;
}

export function asUnsignedTx(tx: TxSignBuilder): UnsignedTx {
  return {
    toString: () => tx.toCBOR(),
    toCBOR: () => tx.toCBOR(),
    toHash: () => tx.toHash(),
  };
}
