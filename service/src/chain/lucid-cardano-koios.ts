/**
 * Koios provider for lucid-cardano (0.10.x), which ships Blockfrost / Kupmios / Maestro only.
 *
 * Implements lucid-cardano's Provider interface against Koios REST so the lucid-cardano
 * builder (service/src/builder/index.ts, seed-testnet.ts) needs no library change.
 *
 * PlutusV3 reference scripts: lucid-cardano (CSL 11) cannot parse PlutusV3 script refs
 * (its Script type is Native | PlutusV1 | PlutusV2). A UTxO carrying a V3 reference script is
 * returned WITHOUT scriptRef, so read-only balance queries still work, but a transaction that
 * must use that reference script cannot be built with lucid-cardano from this UTxO. The
 * Lucid-Evolution builders (composable.ts, web/build.ts) handle V3 via @lucid-evolution's Koios.
 */

import type { Provider } from 'lucid-cardano';
import { KoiosRest, KoiosUtxo } from './koios.js';

// lucid-cardano does not export its UTxO/ProtocolParameters types by name in all builds,
// so derive them from the Provider interface.
type LucidUtxo = Awaited<ReturnType<Provider['getUtxos']>>[number];
type LucidProtocolParameters = Awaited<ReturnType<Provider['getProtocolParameters']>>;
type LucidCredential = Parameters<Provider['getUtxos']>[0];
type LucidOutRef = Parameters<Provider['getUtxosByOutRef']>[0][number];

const BECH32_CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';

function bech32Polymod(values: number[]): number {
  const GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let chk = 1;
  for (const v of values) {
    const b = chk >> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) if ((b >> i) & 1) chk ^= GEN[i];
  }
  return chk;
}

function hrpExpand(hrp: string): number[] {
  const out: number[] = [];
  for (const c of hrp) out.push(c.charCodeAt(0) >> 5);
  out.push(0);
  for (const c of hrp) out.push(c.charCodeAt(0) & 31);
  return out;
}

function convertBits(data: number[], from: number, to: number, pad: boolean): number[] {
  let acc = 0;
  let bits = 0;
  const out: number[] = [];
  const maxv = (1 << to) - 1;
  for (const value of data) {
    acc = (acc << from) | value;
    bits += from;
    while (bits >= to) {
      bits -= to;
      out.push((acc >> bits) & maxv);
    }
  }
  if (pad && bits > 0) out.push((acc << (to - bits)) & maxv);
  return out;
}

/** Bech32-encode raw bytes (used for payment-credential queries: addr_vkh / script). */
export function bech32Encode(hrp: string, bytes: Uint8Array): string {
  const data = convertBits(Array.from(bytes), 8, 5, true);
  const values = hrpExpand(hrp).concat(data);
  const polymod = bech32Polymod(values.concat([0, 0, 0, 0, 0, 0])) ^ 1;
  const checksum: number[] = [];
  for (let i = 0; i < 6; i++) checksum.push((polymod >> (5 * (5 - i))) & 31);
  return `${hrp}1${data.concat(checksum).map((d) => BECH32_CHARSET[d]).join('')}`;
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

type ScriptRefOut = { type: 'Native' | 'PlutusV1' | 'PlutusV2'; script: string };

function koiosRefToLucidCardano(ref: KoiosUtxo['reference_script']): ScriptRefOut | undefined {
  if (!ref || !ref.bytes) return undefined;
  const t = ref.type.toLowerCase();
  if (t === 'native' || t === 'timelock') return { type: 'Native', script: ref.bytes };
  if (t === 'plutusv1') return { type: 'PlutusV1', script: ref.bytes };
  if (t === 'plutusv2') return { type: 'PlutusV2', script: ref.bytes };
  // PlutusV3: not representable in lucid-cardano (see file header).
  return undefined;
}

export function koiosUtxoToLucidCardano(u: KoiosUtxo, fallbackAddress?: string): LucidUtxo {
  const assets: Record<string, bigint> = { lovelace: BigInt(u.value) };
  for (const a of u.asset_list || []) {
    const unit = `${a.policy_id}${a.asset_name}`;
    assets[unit] = (assets[unit] || 0n) + BigInt(a.quantity);
  }
  const inline = u.inline_datum?.bytes || undefined;
  const out: Record<string, unknown> = {
    txHash: u.tx_hash,
    outputIndex: u.tx_index,
    address: u.address || u.payment_addr?.bech32 || fallbackAddress || '',
    assets,
    datumHash: (!inline && u.datum_hash) || undefined,
    datum: inline,
    scriptRef: koiosRefToLucidCardano(u.reference_script),
  };
  return out as LucidUtxo;
}

export class KoiosLucidCardano implements Provider {
  private koios: KoiosRest;

  constructor(network: 'mainnet' | 'preprod' | 'preview' = 'preprod') {
    this.koios = new KoiosRest(network);
  }

  async getProtocolParameters(): Promise<LucidProtocolParameters> {
    const r = (await this.koios.epochParams()) as Record<string, any>;
    const params = {
      minFeeA: Number(r.min_fee_a),
      minFeeB: Number(r.min_fee_b),
      maxTxSize: Number(r.max_tx_size),
      maxValSize: Number(r.max_val_size),
      keyDeposit: BigInt(r.key_deposit),
      poolDeposit: BigInt(r.pool_deposit),
      priceMem: Number(r.price_mem),
      priceStep: Number(r.price_step),
      maxTxExMem: BigInt(r.max_tx_ex_mem),
      maxTxExSteps: BigInt(r.max_tx_ex_steps),
      coinsPerUtxoByte: BigInt(r.coins_per_utxo_size),
      collateralPercentage: Number(r.collateral_percent),
      maxCollateralInputs: Number(r.max_collateral_inputs),
      costModels: r.cost_models,
      // lucid-cardano 0.10 reads this for the reference-script fee (UnitInterval.from_float);
      // omitting it crashes Lucid.new in CSL. Not in the older ProtocolParameters type.
      minfeeRefscriptCostPerByte: Number(r.min_fee_ref_script_cost_per_byte ?? 15),
    } as LucidProtocolParameters;
    return params;
  }

  private async utxosFor(addressOrCredential: LucidCredential): Promise<LucidUtxo[]> {
    if (typeof addressOrCredential === 'string') {
      const rows = await this.koios.addressUtxos(addressOrCredential);
      return rows.map((u) => koiosUtxoToLucidCardano(u, addressOrCredential));
    }
    const rows = await this.koios.credentialUtxos(addressOrCredential.hash);
    return rows.map((u) => koiosUtxoToLucidCardano(u));
  }

  async getUtxos(addressOrCredential: LucidCredential): Promise<LucidUtxo[]> {
    return this.utxosFor(addressOrCredential);
  }

  async getUtxosWithUnit(addressOrCredential: LucidCredential, unit: string): Promise<LucidUtxo[]> {
    const utxos = await this.utxosFor(addressOrCredential);
    return utxos.filter((u) => unit in u.assets);
  }

  async getUtxoByUnit(unit: string): Promise<LucidUtxo> {
    const rows = await this.koios.assetUtxos(unit.slice(0, 56), unit.slice(56));
    const holders = new Set(rows.map((r) => r.address || r.payment_addr?.bech32));
    if (rows.length === 0) throw new Error('Unit not found.');
    if (holders.size > 1 || rows.length > 1) {
      throw new Error('Unit needs to be an NFT or only held by one address.');
    }
    return koiosUtxoToLucidCardano(rows[0]);
  }

  async getUtxosByOutRef(outRefs: LucidOutRef[]): Promise<LucidUtxo[]> {
    const infos = await this.koios.txInfo(outRefs.map((o) => o.txHash));
    const all: LucidUtxo[] = [];
    for (const info of infos) {
      for (const o of info.outputs || []) {
        all.push(koiosUtxoToLucidCardano({ ...o, tx_hash: o.tx_hash || info.tx_hash }));
      }
    }
    return all.filter((u) => outRefs.some((r) => u.txHash === r.txHash && u.outputIndex === r.outputIndex));
  }

  async getDelegation(rewardAddress: string): Promise<{ poolId: string | null; rewards: bigint }> {
    const a = await this.koios.accountInfo(rewardAddress);
    if (!a) return { poolId: null, rewards: 0n };
    return { poolId: a.delegated_pool || null, rewards: BigInt(a.rewards_available || 0) };
  }

  async getDatum(datumHash: string): Promise<string> {
    return this.koios.datumBytes(datumHash);
  }

  awaitTx(txHash: string, checkInterval = 3000): Promise<boolean> {
    return new Promise((resolve) => {
      const timer = setInterval(async () => {
        try {
          const infos = await this.koios.txInfo([txHash]);
          if (infos.length > 0) {
            clearInterval(timer);
            setTimeout(() => resolve(true), 1000);
          }
        } catch {
          // not yet visible; keep polling
        }
      }, checkInterval);
    });
  }

  async submitTx(tx: string): Promise<string> {
    return this.koios.submitTx(tx);
  }
}
