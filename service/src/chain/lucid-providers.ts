/**
 * Provider factory for the Lucid stack used by the service.
 *
 *   @lucid-evolution/lucid 0.5 -> builder/index.ts, builder/work-auction.ts,
 *                                 builder/composable.ts, web/build.ts,
 *                                 scripts/deploy-reference-scripts.ts, scripts/seed-testnet.ts
 *
 * Selected by CHAIN_PROVIDER (default koios). See ./config.ts.
 */

import { Blockfrost as EvolutionBlockfrost, Koios as EvolutionKoios } from '@lucid-evolution/lucid';
import type { Provider as EvolutionProvider } from '@lucid-evolution/lucid';
import { blockfrostKey, CardanoNetwork, getChainProviderName, koiosBaseUrl, koiosToken } from './config.js';

function blockfrostUrl(network: CardanoNetwork): string {
  // Lucid-Evolution appends paths (/epochs/latest/parameters, ...) straight to this
  // base, so it must include the API version.
  return `https://cardano-${network}.blockfrost.io/api/v0`;
}

/** Provider for @lucid-evolution builders. */
export function createEvolutionProvider(
  network: CardanoNetwork,
  configBlockfrostKey?: string
): EvolutionProvider {
  if (getChainProviderName() === 'blockfrost') {
    // Optional fallback. Blockfrost preprod closes 2026-12-30.
    const key = blockfrostKey(configBlockfrostKey);
    if (!key) throw new Error('CHAIN_PROVIDER=blockfrost requires BLOCKFROST_API_KEY (default Koios needs no key)');
    return new EvolutionBlockfrost(blockfrostUrl(network), key);
  }
  return new EvolutionKoios(koiosBaseUrl(network), koiosToken());
}
