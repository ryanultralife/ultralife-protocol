/**
 * Provider factories for the two Lucid stacks used by the service.
 *
 *   lucid-cardano 0.10.x        -> builder/index.ts, scripts/seed-testnet.ts
 *   @lucid-evolution/lucid 0.5  -> builder/composable.ts, web/build.ts, scripts/deploy-reference-scripts.ts
 *
 * Selected by CHAIN_PROVIDER (default koios). See ./config.ts.
 */

import { Blockfrost as LucidCardanoBlockfrost } from 'lucid-cardano';
import type { Provider as LucidCardanoProvider } from 'lucid-cardano';
import { Blockfrost as EvolutionBlockfrost, Koios as EvolutionKoios } from '@lucid-evolution/lucid';
import type { Provider as EvolutionProvider } from '@lucid-evolution/lucid';
import { blockfrostKey, CardanoNetwork, getChainProviderName, koiosBaseUrl, koiosToken } from './config.js';
import { KoiosLucidCardano } from './lucid-cardano-koios.js';

function blockfrostUrl(network: CardanoNetwork): string {
  return `https://cardano-${network}.blockfrost.io/api`;
}

/** Provider for lucid-cardano builders. */
export function createLucidCardanoProvider(
  network: CardanoNetwork,
  configBlockfrostKey?: string
): LucidCardanoProvider {
  if (getChainProviderName() === 'blockfrost') {
    // Optional fallback. Blockfrost preprod closes 2026-12-30.
    const key = blockfrostKey(configBlockfrostKey);
    if (!key) throw new Error('CHAIN_PROVIDER=blockfrost requires BLOCKFROST_API_KEY (default Koios needs no key)');
    return new LucidCardanoBlockfrost(blockfrostUrl(network), key);
  }
  return new KoiosLucidCardano(network);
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
