/**
 * UltraLife Protocol — chain provider selection for Mesh-based scripts.
 *
 * Default provider: Koios (keyless, free public tier, no signup).
 *   CHAIN_PROVIDER=koios        (default)  https://<network>.koios.rest/api/v1
 *   CHAIN_PROVIDER=blockfrost   optional fallback; needs BLOCKFROST_API_KEY (or BLOCKFROST_KEY).
 *                               Blockfrost preprod + IPFS close 2026-12-30; mainnet closes 2027-01-31.
 * Future swaps (not wired in v1 of this module): self-hosted Ogmios + Kupo or Dolos
 * (Mini-Blockfrost), or a Demeter endpoint. They would add one branch here, env-selected.
 *
 * Optional: KOIOS_API_TOKEN — Koios bearer token (free registered tier = higher daily
 * limits). Read from env only; never logged.
 *
 * The returned provider is a Mesh IFetcher/ISubmitter and additionally exposes:
 *   - provider.fetchBlockchainTip()  -> { slot, height, hash, epoch }   (Koios /tip)
 *   - provider.fetchCostModels()     -> [V1, V2, V3]                    (Koios cli_protocol_params)
 *   - provider.evaluateTx(cbor)      -> Koios /ogmios evaluateTransaction (IEvaluator)
 *   - provider.chainProviderName     -> human label, no secrets
 *
 * No signing happens here. Scripts still build unsigned transactions; the user's wallet signs.
 */

import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load scripts/.env if present (same file the individual scripts load).
const envPath = path.join(__dirname, '..', '.env');
if (fs.existsSync(envPath)) dotenv.config({ path: envPath });

export const SUPPORTED_PROVIDERS = ['koios', 'blockfrost'];

const KOIOS_HOSTS = { mainnet: 'api', preprod: 'preprod', preview: 'preview' };
const BLOCKFROST_URLS = {
  mainnet: 'https://cardano-mainnet.blockfrost.io/api/v0',
  preprod: 'https://cardano-preprod.blockfrost.io/api/v0',
  preview: 'https://cardano-preview.blockfrost.io/api/v0',
};

export function getNetwork() {
  const n = (process.env.NETWORK || 'preprod').toLowerCase();
  if (!KOIOS_HOSTS[n]) throw new Error(`Unknown NETWORK "${n}" (use mainnet | preprod | preview)`);
  return n;
}

export function getChainProviderName() {
  const raw = (process.env.CHAIN_PROVIDER || 'koios').trim().toLowerCase();
  if (!SUPPORTED_PROVIDERS.includes(raw)) {
    throw new Error(`Unknown CHAIN_PROVIDER "${raw}" (use ${SUPPORTED_PROVIDERS.join(' | ')})`);
  }
  return raw;
}

// KOIOS_API_TOKEN is sent as a Bearer header to the base URL, so an override must be
// https (or a loopback http mirror for local development).
export function validateKoiosOverride(url) {
  let u;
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

export function koiosBaseUrl(network = getNetwork()) {
  const override = (process.env.KOIOS_URL || '').trim();
  if (override) return validateKoiosOverride(override);
  return `https://${KOIOS_HOSTS[network]}.koios.rest/api/v1`;
}

function koiosToken() {
  const t = (process.env.KOIOS_API_TOKEN || '').trim();
  return t || undefined;
}

function blockfrostKey() {
  const k = (process.env.BLOCKFROST_API_KEY || process.env.BLOCKFROST_KEY || '').trim();
  if (!k || k.startsWith('your_')) return undefined;
  return k;
}

/** True when the selected provider has everything it needs to talk to the chain (Koios needs nothing). */
export function hasChainProvider() {
  const name = getChainProviderName();
  if (name === 'blockfrost') return Boolean(blockfrostKey());
  return true;
}

/** Human-readable description of what is missing for the selected provider (no secrets). */
export function chainProviderRequirement() {
  const name = getChainProviderName();
  if (name === 'blockfrost' && !blockfrostKey()) {
    return 'CHAIN_PROVIDER=blockfrost needs BLOCKFROST_API_KEY (Blockfrost preprod closes 2026-12-30; default CHAIN_PROVIDER=koios needs no key)';
  }
  return null;
}

function koiosHeaders(extra = {}) {
  const t = koiosToken();
  return { Accept: 'application/json', ...(t ? { Authorization: `Bearer ${t}` } : {}), ...extra };
}

/** Minimal Koios REST client (read + submit) shared by the Mesh wrappers. */
export class KoiosRest {
  constructor(network = getNetwork()) {
    this.baseUrl = koiosBaseUrl(network);
    this.network = network;
  }

  async get(pathname) {
    const r = await fetch(`${this.baseUrl}/${pathname}`, { headers: koiosHeaders(), signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error(`koios GET ${pathname.split('?')[0]} HTTP ${r.status}`);
    return r.json();
  }

  async post(pathname, body) {
    const r = await fetch(`${this.baseUrl}/${pathname}`, {
      method: 'POST',
      headers: koiosHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30000),
    });
    const text = await r.text();
    let json;
    try { json = JSON.parse(text); } catch { json = undefined; }
    // Ogmios JSON-RPC reports evaluation failures as HTTP 400 with an error body; return it to the caller.
    if (!r.ok && !(pathname === 'ogmios' && json)) {
      throw new Error(`koios POST ${pathname.split('?')[0]} HTTP ${r.status}`);
    }
    return json !== undefined ? json : text;
  }

  async tip() {
    const [t] = await this.get('tip');
    return { slot: t.abs_slot, height: t.block_height, hash: t.hash, epoch: t.epoch_no };
  }

  /** cardano-cli style protocol params -> [PlutusV1, PlutusV2, PlutusV3] cost model arrays. */
  async costModels() {
    const p = await this.get('cli_protocol_params');
    const c = p.costModels || {};
    return [c.PlutusV1 || [], c.PlutusV2 || [], c.PlutusV3 || []];
  }

  async txInfo(txHash) {
    const rows = await this.post('tx_info', { _tx_hashes: [txHash], _assets: true });
    return rows[0] || null;
  }

  /** Evaluate a tx through Koios' Ogmios proxy. Returns Mesh-style [{ index, tag, budget: { mem, steps } }]. */
  async evaluateTx(txCbor) {
    const res = await this.post('ogmios', {
      jsonrpc: '2.0',
      method: 'evaluateTransaction',
      params: { transaction: { cbor: txCbor } },
      id: null,
    });
    if (res.error) {
      const detail = res.error.data ? ` ${JSON.stringify(res.error.data).slice(0, 300)}` : '';
      throw new Error(`koios ogmios evaluateTransaction error: ${res.error.message || JSON.stringify(res.error)}${detail}`);
    }
    const result = res.result;
    if (result && !Array.isArray(result) && Array.isArray(result.error)) {
      throw new Error(`koios ogmios evaluation failed: ${JSON.stringify(result.error).slice(0, 400)}`);
    }
    const list = Array.isArray(result) ? result : [];
    return list.map((item) => ({
      index: item.validator?.index ?? item.index,
      tag: item.validator?.purpose ?? item.tag,
      budget: { mem: item.budget?.memory ?? item.budget?.mem, steps: item.budget?.cpu ?? item.budget?.steps },
    }));
  }
}

function extendMeshKoios(provider, koios) {
  // Mesh 1.8.x KoiosProvider.fetchAddressUTxOs reads /address_info and returns [] on any error,
  // which can silently look like an empty wallet. Read /address_utxos (extended) instead,
  // convert with Mesh's own Koios->Mesh mapping, and surface errors.
  const toMesh = (u, address) => provider.toUTxO({ ...u, asset_list: u.asset_list || [] }, u.address || address);
  provider.fetchAddressUTxOs = async (address, asset) => {
    // Paged: Koios caps a response at 1000 rows; one call silently truncated big wallets.
    const rows = [];
    for (let offset = 0; ; offset += 1000) {
      const page = await koios.post(`address_utxos?limit=1000&offset=${offset}`, { _addresses: [address], _extended: true });
      rows.push(...page);
      if (page.length < 1000) break;
    }
    const utxos = rows.map((u) => toMesh(u, address));
    return asset ? utxos.filter((x) => x.output.amount.some((a) => a.unit === asset)) : utxos;
  };
  // Mesh 1.8.x KoiosProvider has no fetchUTxOs(hash, index); scripts use it to confirm outputs.
  provider.fetchUTxOs = async (hash, index) => {
    const info = await koios.txInfo(hash);
    if (!info) return [];
    const outs = (info.outputs || []).map((o) =>
      toMesh({ ...o, tx_hash: o.tx_hash || hash, tx_index: o.tx_index }, o.payment_addr?.bech32)
    );
    return index !== undefined ? outs.filter((x) => x.input.outputIndex === index) : outs;
  };
  // Blockfrost-style tip used by the slot helpers.
  provider.fetchBlockchainTip = async () => {
    const t = await koios.tip();
    return { slot: t.slot, height: t.height, hash: t.hash, epoch: t.epoch };
  };
  // Live Plutus cost models so script_data_hash matches the ledger (same as the UP-5 harness).
  provider.fetchCostModels = async () => koios.costModels();
  // IEvaluator through Koios' Ogmios proxy.
  provider.evaluateTx = async (txCbor) => koios.evaluateTx(txCbor);
  provider.chainProviderName = `koios-${koios.network}${koiosToken() ? ' (token)' : ' (keyless)'}`;
  return provider;
}

/**
 * Create the Mesh provider selected by CHAIN_PROVIDER (default koios).
 * @param {{ mesh?: object, network?: string }} [opts] pass an already-imported @meshsdk/core to avoid a second import.
 */
export async function createMeshProvider(opts = {}) {
  const M = opts.mesh || (await import('@meshsdk/core'));
  const network = opts.network || getNetwork();
  const name = getChainProviderName();

  if (name === 'blockfrost') {
    // Optional fallback. Blockfrost preprod + IPFS close 2026-12-30; mainnet closes 2027-01-31.
    const key = blockfrostKey();
    if (!key) throw new Error(chainProviderRequirement());
    const provider = new M.BlockfrostProvider(key);
    provider.chainProviderName = `blockfrost-${network} (fallback; shuts down)`;
    return provider;
  }

  const token = koiosToken();
  const override = (process.env.KOIOS_URL || '').trim();
  let provider;
  if (token || override) {
    // URL form (honours KOIOS_URL; Mesh labels this "api", which only affects $handle lookups).
    provider = new M.KoiosProvider(koiosBaseUrl(network), token);
    // Mesh sends "Bearer undefined" when no token is given; drop the header.
    if (!token) {
      try { delete provider._axiosInstance.defaults.headers.common.Authorization; delete provider._axiosInstance.defaults.headers.Authorization; } catch { /* best effort */ }
    }
  } else {
    provider = new M.KoiosProvider(KOIOS_HOSTS[network], undefined);
  }
  return extendMeshKoios(provider, new KoiosRest(network));
}
