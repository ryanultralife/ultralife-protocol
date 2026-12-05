/**
 * In-memory, read-only Lucid-Evolution provider for OFFLINE evaluation.
 *
 * Holds a fixed UTxO set supplied by the caller (synthetic test vectors).
 * `complete()` evaluates Plutus scripts locally (Lucid-Evolution UPLC), so
 * nothing here touches a chain. `submitTx` always throws: this provider can
 * never submit, and it holds no keys.
 */

import type {
  Address,
  Credential,
  Datum,
  DatumHash,
  Delegation,
  EvalRedeemer,
  OutRef,
  ProtocolParameters,
  Provider,
  RewardAddress,
  Transaction,
  TxHash,
  Unit,
  UTxO,
} from '@lucid-evolution/lucid';
import { getAddressDetails } from '@lucid-evolution/lucid';

/**
 * Fixed budget for building an UNEVALUATED tx (complete({ localUPLCEval:
 * false })) so a separate evaluator (aiken tx simulate, Ogmios) can judge it.
 * Not a measurement. One mint redeemer at index 0.
 */
export const BUILD_ONLY_MINT_BUDGET: EvalRedeemer[] = [
  { ex_units: { mem: 14_000_000, steps: 10_000_000_000 }, redeemer_index: 0, redeemer_tag: 'mint' },
];

export class MemoryProvider implements Provider {
  constructor(
    private readonly params: ProtocolParameters,
    private readonly utxos: UTxO[],
    private readonly buildOnlyBudget?: EvalRedeemer[]
  ) {}

  async getProtocolParameters(): Promise<ProtocolParameters> {
    return this.params;
  }

  private matches(u: UTxO, addressOrCredential: Address | Credential): boolean {
    if (typeof addressOrCredential === 'string') return u.address === addressOrCredential;
    const cred = getAddressDetails(u.address).paymentCredential;
    return !!cred && cred.hash === addressOrCredential.hash && cred.type === addressOrCredential.type;
  }

  async getUtxos(addressOrCredential: Address | Credential): Promise<UTxO[]> {
    return this.utxos.filter((u) => this.matches(u, addressOrCredential));
  }

  async getUtxosWithUnit(addressOrCredential: Address | Credential, unit: Unit): Promise<UTxO[]> {
    return (await this.getUtxos(addressOrCredential)).filter((u) => (u.assets[unit] ?? 0n) > 0n);
  }

  async getUtxoByUnit(unit: Unit): Promise<UTxO> {
    const u = this.utxos.find((x) => (x.assets[unit] ?? 0n) > 0n);
    if (!u) throw new Error(`MemoryProvider: no UTxO holds ${unit}`);
    return u;
  }

  async getUtxosByOutRef(outRefs: OutRef[]): Promise<UTxO[]> {
    return this.utxos.filter((u) =>
      outRefs.some((r) => r.txHash === u.txHash && r.outputIndex === u.outputIndex)
    );
  }

  async getDelegation(_rewardAddress: RewardAddress): Promise<Delegation> {
    return { poolId: null, rewards: 0n };
  }

  async getDatum(_datumHash: DatumHash): Promise<Datum> {
    throw new Error('MemoryProvider: datum lookup not supported (use inline datums)');
  }

  async awaitTx(_txHash: TxHash): Promise<boolean> {
    return false;
  }

  async submitTx(_tx: Transaction): Promise<TxHash> {
    throw new Error('MemoryProvider never submits (offline evaluation only)');
  }

  async evaluateTx(_tx: Transaction, _additionalUTxOs?: UTxO[]): Promise<EvalRedeemer[]> {
    if (this.buildOnlyBudget) return this.buildOnlyBudget;
    throw new Error('MemoryProvider: use local UPLC evaluation (complete() default)');
  }
}

/**
 * Read-only overlay: answers out-ref lookups from `extra` UTxOs first, and
 * everything else from `base` (e.g. Koios). Used only by the evaluation
 * harness to stand in for a reference script that is not deployed yet; the
 * same UTxO is passed to the evaluator as `additionalUtxo`. Never submits.
 */
export class OverlayProvider implements Provider {
  constructor(
    private readonly base: Provider,
    private readonly extra: UTxO[],
    private readonly buildOnlyBudget?: EvalRedeemer[]
  ) {}

  getProtocolParameters(): Promise<ProtocolParameters> {
    return this.base.getProtocolParameters();
  }
  getUtxos(a: Address | Credential): Promise<UTxO[]> {
    return this.base.getUtxos(a);
  }
  getUtxosWithUnit(a: Address | Credential, unit: Unit): Promise<UTxO[]> {
    return this.base.getUtxosWithUnit(a, unit);
  }
  getUtxoByUnit(unit: Unit): Promise<UTxO> {
    return this.base.getUtxoByUnit(unit);
  }
  async getUtxosByOutRef(outRefs: OutRef[]): Promise<UTxO[]> {
    const hit = this.extra.filter((u) =>
      outRefs.some((r) => r.txHash === u.txHash && r.outputIndex === u.outputIndex)
    );
    const rest = outRefs.filter((r) => !hit.some((u) => u.txHash === r.txHash && u.outputIndex === r.outputIndex));
    return rest.length ? [...hit, ...(await this.base.getUtxosByOutRef(rest))] : hit;
  }
  getDelegation(r: RewardAddress): Promise<Delegation> {
    return this.base.getDelegation(r);
  }
  getDatum(h: DatumHash): Promise<Datum> {
    return this.base.getDatum(h);
  }
  async awaitTx(_txHash: TxHash): Promise<boolean> {
    return false;
  }
  async submitTx(_tx: Transaction): Promise<TxHash> {
    throw new Error('OverlayProvider never submits (evaluation only)');
  }
  evaluateTx(tx: Transaction, additionalUTxOs?: UTxO[]): Promise<EvalRedeemer[]> {
    if (this.buildOnlyBudget) return Promise.resolve(this.buildOnlyBudget);
    return this.base.evaluateTx(tx, [...this.extra, ...(additionalUTxOs ?? [])]);
  }
}
