/**
 * Chain read adapter for the UltraLife indexer.
 *
 * Presents the small subset of the Blockfrost API the indexer uses, in the Blockfrost
 * response shape (amount: [{unit, quantity}], inline_datum: hex), backed by the provider
 * selected with CHAIN_PROVIDER (default: Koios, keyless).
 *
 *   addressesUtxos(address)        -> UTxOs at an address
 *   assetsAddresses(unit)          -> addresses holding a unit (unit = policyId + assetNameHex)
 *   assetsPolicyByIdAll(policyId)  -> all assets minted under a policy
 */

import { BlockFrostAPI } from '@blockfrost/blockfrost-js';
import type { UltraLifeConfig } from '../types/index.js';
import { blockfrostKey, getChainProviderName } from './config.js';
import { KoiosRest, KoiosUtxo } from './koios.js';

export interface ChainAmount {
  unit: string;
  quantity: string;
}

/** Blockfrost-shaped UTxO (subset used by the indexer). */
export interface ChainUtxo {
  tx_hash: string;
  tx_index: number;
  output_index: number;
  address: string;
  amount: ChainAmount[];
  inline_datum: string | null;
  data_hash: string | null;
}

export interface ChainAssetAddress {
  address: string;
  quantity: string;
}

export interface ChainPolicyAsset {
  asset: string;
  quantity?: string;
}

export interface ChainReadApi {
  readonly providerName: string;
  addressesUtxos(address: string): Promise<ChainUtxo[]>;
  assetsAddresses(unit: string): Promise<ChainAssetAddress[]>;
  assetsPolicyByIdAll(policyId: string): Promise<ChainPolicyAsset[]>;
}

export function koiosUtxoToChainUtxo(u: KoiosUtxo): ChainUtxo {
  const address = u.address || u.payment_addr?.bech32 || '';
  return {
    tx_hash: u.tx_hash,
    tx_index: u.tx_index,
    output_index: u.tx_index,
    address,
    amount: [
      { unit: 'lovelace', quantity: String(u.value) },
      ...(u.asset_list || []).map((a) => ({
        unit: `${a.policy_id}${a.asset_name}`,
        quantity: String(a.quantity),
      })),
    ],
    inline_datum: u.inline_datum?.bytes ?? null,
    data_hash: u.datum_hash ?? null,
  };
}

export class KoiosChainReadApi implements ChainReadApi {
  readonly providerName: string;
  private koios: KoiosRest;

  constructor(network: UltraLifeConfig['network']) {
    this.koios = new KoiosRest(network);
    this.providerName = `koios-${network}`;
  }

  async addressesUtxos(address: string): Promise<ChainUtxo[]> {
    const rows = await this.koios.addressUtxos(address);
    return rows.map(koiosUtxoToChainUtxo);
  }

  async assetsAddresses(unit: string): Promise<ChainAssetAddress[]> {
    const rows = await this.koios.assetUtxos(unit.slice(0, 56), unit.slice(56));
    const byAddr = new Map<string, bigint>();
    for (const r of rows) {
      const addr = r.address || r.payment_addr?.bech32;
      if (!addr) continue;
      const qty = (r.asset_list || [])
        .filter((a) => `${a.policy_id}${a.asset_name}` === unit)
        .reduce((s, a) => s + BigInt(a.quantity), 0n);
      byAddr.set(addr, (byAddr.get(addr) || 0n) + qty);
    }
    return [...byAddr.entries()].map(([address, quantity]) => ({ address, quantity: quantity.toString() }));
  }

  async assetsPolicyByIdAll(policyId: string): Promise<ChainPolicyAsset[]> {
    const rows = await this.koios.policyAssets(policyId);
    return rows.map((r) => ({ asset: `${policyId}${r.asset_name}` }));
  }
}

/** Optional Blockfrost fallback (CHAIN_PROVIDER=blockfrost). Blockfrost preprod closes 2026-12-30. */
export class BlockfrostChainReadApi implements ChainReadApi {
  readonly providerName: string;
  private api: BlockFrostAPI;

  constructor(config: UltraLifeConfig) {
    const key = blockfrostKey(config.blockfrostApiKey);
    if (!key) {
      throw new Error('CHAIN_PROVIDER=blockfrost requires BLOCKFROST_API_KEY (default CHAIN_PROVIDER=koios needs no key)');
    }
    this.api = new BlockFrostAPI({
      projectId: key,
      network: config.network === 'mainnet' ? 'mainnet' : config.network === 'preview' ? 'preview' : 'preprod',
    });
    this.providerName = `blockfrost-${config.network}`;
  }

  async addressesUtxos(address: string): Promise<ChainUtxo[]> {
    const out: ChainUtxo[] = [];
    for (let page = 1; ; page++) {
      let rows: Array<Record<string, unknown>>;
      try {
        rows = (await this.api.addressesUtxos(address, { page, count: 100 })) as unknown as Array<Record<string, unknown>>;
      } catch (e) {
        if ((e as { status_code?: number }).status_code === 404) break;
        throw e;
      }
      for (const r of rows) {
        out.push({
          tx_hash: String(r.tx_hash),
          tx_index: Number(r.output_index ?? 0),
          output_index: Number(r.output_index ?? 0),
          address: String(r.address ?? address),
          amount: (r.amount as ChainAmount[]) || [],
          inline_datum: (r.inline_datum as string | null) ?? null,
          data_hash: (r.data_hash as string | null) ?? null,
        });
      }
      if (rows.length < 100) break;
    }
    return out;
  }

  async assetsAddresses(unit: string): Promise<ChainAssetAddress[]> {
    try {
      return (await this.api.assetsAddresses(unit)) as unknown as ChainAssetAddress[];
    } catch (e) {
      if ((e as { status_code?: number }).status_code === 404) return [];
      throw e;
    }
  }

  async assetsPolicyByIdAll(policyId: string): Promise<ChainPolicyAsset[]> {
    return (await this.api.assetsPolicyByIdAll(policyId)) as unknown as ChainPolicyAsset[];
  }
}

export function createChainReadApi(config: UltraLifeConfig): ChainReadApi {
  if (getChainProviderName() === 'blockfrost') return new BlockfrostChainReadApi(config);
  return new KoiosChainReadApi(config.network);
}
