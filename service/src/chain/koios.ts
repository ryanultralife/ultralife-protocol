/**
 * Minimal Koios REST client (read + submit) used by the service provider adapters.
 * Docs: https://api.koios.rest/  (preprod: https://preprod.koios.rest/api/v1)
 */

import {
  CardanoNetwork,
  getNetwork,
  koiosBaseUrl,
  koiosToken,
} from './config.js';

export interface KoiosInlineDatum {
  bytes: string;
  value?: unknown;
}

export interface KoiosReferenceScript {
  hash: string;
  size?: number;
  type: string; // 'plutusV1' | 'plutusV2' | 'plutusV3' | 'native' | 'timelock'
  bytes: string;
  value?: unknown;
}

export interface KoiosAsset {
  policy_id: string;
  asset_name: string;
  quantity: string | number;
}

export interface KoiosUtxo {
  tx_hash: string;
  tx_index: number;
  address?: string;
  payment_addr?: { bech32: string; cred?: string };
  value: string | number;
  datum_hash?: string | null;
  inline_datum?: KoiosInlineDatum | null;
  reference_script?: KoiosReferenceScript | null;
  asset_list?: KoiosAsset[] | null;
  is_spent?: boolean;
}

export interface KoiosTxInfo {
  tx_hash: string;
  block_hash: string;
  block_height: number;
  absolute_slot: number;
  epoch_no: number;
  fee: string;
  tx_size: number;
  outputs: KoiosUtxo[];
  inputs: KoiosUtxo[];
}

export interface KoiosTip {
  abs_slot: number;
  block_height: number;
  epoch_no: number;
  hash: string;
}

const PAGE = 1000; // Koios paginates at 1000 records

export class KoiosRest {
  readonly baseUrl: string;
  readonly network: CardanoNetwork;

  constructor(network: CardanoNetwork = getNetwork()) {
    this.network = network;
    this.baseUrl = koiosBaseUrl(network);
  }

  private headers(extra: Record<string, string> = {}): Record<string, string> {
    const t = koiosToken();
    return { Accept: 'application/json', ...(t ? { Authorization: `Bearer ${t}` } : {}), ...extra };
  }

  async get<T = unknown>(pathname: string): Promise<T> {
    const res = await fetch(`${this.baseUrl}/${pathname}`, {
      headers: this.headers(),
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) {
      throw new Error(`Koios GET /${pathname.split('?')[0]} failed: HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  }

  async post<T = unknown>(pathname: string, body: unknown): Promise<T> {
    const res = await fetch(`${this.baseUrl}/${pathname}`, {
      method: 'POST',
      headers: this.headers({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) {
      throw new Error(`Koios POST /${pathname.split('?')[0]} failed: HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  }

  async tip(): Promise<KoiosTip> {
    const [t] = await this.get<KoiosTip[]>('tip');
    if (!t) throw new Error('Koios /tip returned no rows');
    return t;
  }

  /** Extended UTxOs at a bech32 address (paged). */
  async addressUtxos(address: string): Promise<KoiosUtxo[]> {
    const out: KoiosUtxo[] = [];
    for (let offset = 0; ; offset += PAGE) {
      const page = await this.post<KoiosUtxo[]>(
        `address_utxos?limit=${PAGE}&offset=${offset}`,
        { _addresses: [address], _extended: true }
      );
      out.push(...page);
      if (page.length < PAGE) break;
    }
    return out;
  }

  /** Extended UTxOs whose payment credential is the given 28-byte hex hash (paged). */
  async credentialUtxos(paymentCredentialHex: string): Promise<KoiosUtxo[]> {
    const out: KoiosUtxo[] = [];
    for (let offset = 0; ; offset += PAGE) {
      const page = await this.post<KoiosUtxo[]>(
        `credential_utxos?limit=${PAGE}&offset=${offset}`,
        { _payment_credentials: [paymentCredentialHex], _extended: true }
      );
      out.push(...page);
      if (page.length < PAGE) break;
    }
    return out;
  }

  async txInfo(txHashes: string[]): Promise<KoiosTxInfo[]> {
    if (txHashes.length === 0) return [];
    return this.post<KoiosTxInfo[]>('tx_info', {
      _tx_hashes: [...new Set(txHashes)],
      _assets: true,
      _scripts: true,
    });
  }

  /**
   * Extended info for specific output references (Koios /utxo_info). Unlike
   * /tx_info, this includes the reference-script bytes, so PlutusV3 reference
   * scripts can be recovered for out-ref lookups.
   */
  async utxoInfo(outRefs: Array<{ txHash: string; outputIndex: number }>): Promise<KoiosUtxo[]> {
    if (outRefs.length === 0) return [];
    return this.post<KoiosUtxo[]>('utxo_info', {
      _utxo_refs: outRefs.map((o) => `${o.txHash}#${o.outputIndex}`),
      _extended: true,
    });
  }

  /** Unspent outputs holding a unit, with the holding address (Koios asset_utxos). */
  async assetUtxos(policyId: string, assetNameHex: string): Promise<KoiosUtxo[]> {
    // Paged: Koios caps a response at 1000 rows, so a single call silently
    // truncated popular units.
    const out: KoiosUtxo[] = [];
    for (let offset = 0; ; offset += PAGE) {
      const page = await this.post<KoiosUtxo[]>(`asset_utxos?limit=${PAGE}&offset=${offset}`, {
        _asset_list: [[policyId, assetNameHex]],
        _extended: true,
      });
      out.push(...page);
      if (page.length < PAGE) break;
    }
    return out;
  }

  /** All assets minted under a policy (Koios policy_asset_list). */
  async policyAssets(policyId: string): Promise<Array<{ asset_name: string; fingerprint?: string }>> {
    if (!/^[0-9a-fA-F]{56}$/.test(policyId)) throw new Error('policyId must be 28-byte hex');
    const out: Array<{ asset_name: string; fingerprint?: string }> = [];
    for (let offset = 0; ; offset += PAGE) {
      const page = await this.get<Array<{ asset_name: string; fingerprint?: string }>>(
        `policy_asset_list?_asset_policy=${policyId}&limit=${PAGE}&offset=${offset}`
      );
      out.push(...page);
      if (page.length < PAGE) break;
    }
    return out;
  }

  async epochParams(): Promise<Record<string, unknown>> {
    const [p] = await this.get<Record<string, unknown>[]>('epoch_params?limit=1');
    return p;
  }

  async datumBytes(datumHash: string): Promise<string> {
    const rows = await this.post<Array<{ bytes?: string }>>('datum_info', { _datum_hashes: [datumHash] });
    if (!rows[0]?.bytes) throw new Error(`Koios: datum ${datumHash} not found`);
    return rows[0].bytes;
  }

  async accountInfo(stakeAddress: string): Promise<{ delegated_pool: string | null; rewards_available: string } | null> {
    const rows = await this.post<Array<{ delegated_pool: string | null; rewards_available: string }>>(
      'account_info',
      { _stake_addresses: [stakeAddress] }
    );
    return rows[0] ?? null;
  }

  /** Submit a signed tx (CBOR hex). Returns the tx hash. Never called by read-only checks. */
  async submitTx(txHex: string): Promise<string> {
    const res = await fetch(`${this.baseUrl}/submittx`, {
      method: 'POST',
      headers: this.headers({ 'Content-Type': 'application/cbor' }),
      body: Buffer.from(txHex, 'hex'),
      signal: AbortSignal.timeout(30000),
    });
    const text = (await res.text()).trim();
    if (!res.ok) throw new Error(`Koios submit failed: HTTP ${res.status} ${text.slice(0, 300)}`);
    return text.replace(/^"|"$/g, '');
  }
}
