/**
 * Recover reference scripts for out-ref lookups.
 *
 * Lucid-Evolution 0.5.5's Koios provider resolves `utxosByOutRef` through Koios
 * /tx_info, whose output objects carry the reference script hash/type but not
 * its bytes. Lucid-Evolution then leaves `scriptRef` undefined, so a PlutusV3
 * reference script read with `.readFrom()` is added as a reference input but is
 * not registered as a minting/spending script (mint fails with
 * `MISSING_POLICY: No policy found`). Koios /utxo_info (extended) does return
 * the bytes.
 *
 * This helper fills in a missing `scriptRef` from /utxo_info when the Koios
 * provider is selected. It is read-only and never signs or submits.
 */

import { applyDoubleCborEncoding } from '@lucid-evolution/utils';
import type { Script, UTxO } from '@lucid-evolution/lucid';
import { getChainProviderName } from './config.js';
import { KoiosReferenceScript, KoiosRest } from './koios.js';

/** Same mapping Lucid-Evolution's Koios provider uses for address_utxos. */
export function koiosReferenceScriptToScript(
  ref: KoiosReferenceScript | null | undefined
): Script | undefined {
  if (!ref || !ref.bytes || !ref.type) return undefined;
  switch (ref.type) {
    case 'plutusV1':
      return { type: 'PlutusV1', script: applyDoubleCborEncoding(ref.bytes) };
    case 'plutusV2':
      return { type: 'PlutusV2', script: applyDoubleCborEncoding(ref.bytes) };
    case 'plutusV3':
      return { type: 'PlutusV3', script: applyDoubleCborEncoding(ref.bytes) };
    default:
      return undefined;
  }
}

export async function withReferenceScripts(utxos: UTxO[]): Promise<UTxO[]> {
  const missing = utxos.filter((u) => !u.scriptRef);
  if (missing.length === 0 || getChainProviderName() !== 'koios') return utxos;
  let rows;
  try {
    rows = await new KoiosRest().utxoInfo(
      missing.map((u) => ({ txHash: u.txHash, outputIndex: u.outputIndex }))
    );
  } catch (e) {
    // Leave the UTxOs as the provider returned them, but say why: a later
    // MISSING_POLICY otherwise has no visible cause.
    console.warn(
      `[chain] Koios /utxo_info failed; reference-script bytes not recovered: ${e instanceof Error ? e.message : String(e)}`
    );
    return utxos;
  }
  return utxos.map((u) => {
    if (u.scriptRef) return u;
    const row = rows.find((r) => r.tx_hash === u.txHash && r.tx_index === u.outputIndex);
    const scriptRef = koiosReferenceScriptToScript(row?.reference_script);
    return scriptRef ? { ...u, scriptRef } : u;
  });
}
