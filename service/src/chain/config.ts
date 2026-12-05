/**
 * Chain provider selection for the service (MCP server, indexer, builders, deploy scripts).
 *
 *   CHAIN_PROVIDER=koios        (default)  keyless, free public tier, no signup
 *   CHAIN_PROVIDER=blockfrost   optional fallback; needs BLOCKFROST_API_KEY.
 *                               Blockfrost preview closes 2026-12-15, preprod + IPFS 2026-12-30,
 *                               mainnet 2027-01-31.
 *
 *   KOIOS_API_TOKEN             optional Koios bearer token (registered free tier = higher daily
 *                               limit). Env only; never logged or written to disk by this code.
 *   KOIOS_URL                   optional override of the Koios base URL (e.g. a self-hosted mirror).
 *
 * Future swaps (not wired here): self-hosted Ogmios + Kupo / Dolos, Demeter. Each would add one
 * env-selected branch; callers only depend on the returned provider objects.
 */

export type ChainProviderName = 'koios' | 'blockfrost';
export type CardanoNetwork = 'mainnet' | 'preprod' | 'preview';

const KOIOS_HOSTS: Record<CardanoNetwork, string> = {
  mainnet: 'api',
  preprod: 'preprod',
  preview: 'preview',
};

export function getNetwork(): CardanoNetwork {
  const n = (process.env.NETWORK || 'preprod').toLowerCase();
  if (n === 'mainnet' || n === 'preprod' || n === 'preview') return n;
  throw new Error(`Unknown NETWORK "${n}" (use mainnet | preprod | preview)`);
}

export function getChainProviderName(): ChainProviderName {
  const raw = (process.env.CHAIN_PROVIDER || 'koios').trim().toLowerCase();
  if (raw === 'koios' || raw === 'blockfrost') return raw;
  throw new Error(`Unknown CHAIN_PROVIDER "${raw}" (use koios | blockfrost)`);
}

/**
 * KOIOS_API_TOKEN is sent as a Bearer header to whatever base URL is used, so an
 * override must be https (or a loopback http mirror for local development).
 */
export function validateKoiosOverride(url: string): string {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    throw new Error('KOIOS_URL is not a valid URL');
  }
  const loopback = u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '[::1]';
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && loopback)) {
    throw new Error('KOIOS_URL must be https:// (http:// is allowed only for localhost)');
  }
  return url.replace(/\/+$/, '');
}

export function koiosBaseUrl(network: CardanoNetwork = getNetwork()): string {
  const override = (process.env.KOIOS_URL || '').trim();
  if (override) return validateKoiosOverride(override);
  return `https://${KOIOS_HOSTS[network]}.koios.rest/api/v1`;
}

export function koiosToken(): string | undefined {
  const t = (process.env.KOIOS_API_TOKEN || '').trim();
  return t || undefined;
}

export function blockfrostKey(configKey?: string): string | undefined {
  const k = (configKey || process.env.BLOCKFROST_API_KEY || '').trim();
  if (!k || k.includes('your_api_key') || k.includes('your_blockfrost') || /[<>]/.test(k)) return undefined;
  return k;
}

/** Label for logs / BLOCKED messages. Contains no secrets. */
export function chainProviderLabel(network: CardanoNetwork = getNetwork()): string {
  const name = getChainProviderName();
  if (name === 'blockfrost') return `blockfrost-${network} (fallback; shuts down)`;
  return `koios-${network}${koiosToken() ? ' (token)' : ' (keyless)'}`;
}

/**
 * True when the selected provider can be used. Koios needs nothing; Blockfrost needs a key.
 * Used by honest-BLOCKED checks that previously required BLOCKFROST_API_KEY.
 */
export function chainProviderReady(configKey?: string): boolean {
  if (getChainProviderName() === 'blockfrost') return Boolean(blockfrostKey(configKey));
  return true;
}
