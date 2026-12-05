/**
 * UP-9: MintBasic builder vs pnft.ak, evaluated OFFLINE (issue #28).
 *
 * Synthetic UTxOs (test vectors, no real wallet). The pnft_policy is applied
 * from the committed plutus.json + rehearsal profile; Lucid-Evolution runs the
 * script locally (UPLC) inside complete(). Nothing is signed or submitted.
 */
import fs from 'fs';
import path from 'path';
import { describe, it, expect, beforeAll } from '@jest/globals';
import {
  CML,
  Constr,
  Data,
  Lucid,
  PROTOCOL_PARAMETERS_DEFAULT,
  credentialToAddress,
  type ProtocolParameters,
  type UTxO,
} from '@lucid-evolution/lucid';
import { applyDoubleCborEncoding } from '@lucid-evolution/utils';
import { UltraLifeTxBuilder, basicPnftDatum, mintBasicRedeemer, pnftIdFromSeed } from '../builder/index.js';
import { ComposableTxBuilder, MINT_PNFT_RETIRED_MESSAGE } from '../builder/composable.js';
import { MemoryProvider } from '../chain/memory-provider.js';
import { TESTNET_CONFIG } from '../config.js';
import { applyPreprodRehearsal, repoRoot } from '../deploy/applied-scripts.js';
import type { UltraLifeConfig } from '../types/index.js';

const params = PROTOCOL_PARAMETERS_DEFAULT as unknown as ProtocolParameters;
const OWNER = '0a'.repeat(28);
const ownerAddr = credentialToAddress('Preprod', { type: 'Key', hash: OWNER });
const refAddr = credentialToAddress('Preprod', { type: 'Key', hash: '0b'.repeat(28) });
const SEED_TX = 'e1'.repeat(32);
const OLD_POLICY = '7c9f5578c7d5815c89af5d4f4635b2aa390e3ed06facdb3ecf9971fc';

const fixture = JSON.parse(
  fs.readFileSync(path.join(repoRoot(), 'service/src/__tests__/fixtures/preprod-pnft-policy-7c9f5578.json'), 'utf8')
);

let applied: ReturnType<typeof applyPreprodRehearsal>;
let walletUtxos: UTxO[];
let newRef: UTxO;
let oldRef: UTxO;

function cfg(policy: string, ref: UTxO | null): UltraLifeConfig {
  const c = structuredClone(TESTNET_CONFIG);
  c.contracts.pnft_policy = policy;
  if (ref) c.referenceScripts.pnft_mint = { txHash: ref.txHash, outputIndex: ref.outputIndex };
  return c;
}

async function builderFor(c: UltraLifeConfig, utxos: UTxO[]) {
  const b = new UltraLifeTxBuilder(c, {} as never);
  await b.initialize(params, new MemoryProvider(params, utxos));
  await b.selectPayer(ownerAddr);
  return b;
}

beforeAll(() => {
  applied = applyPreprodRehearsal();
  walletUtxos = [
    { txHash: SEED_TX, outputIndex: 0, address: ownerAddr, assets: { lovelace: 20_000_000n } },
    { txHash: SEED_TX, outputIndex: 1, address: ownerAddr, assets: { lovelace: 10_000_000n } },
  ];
  newRef = { txHash: 'e2'.repeat(32), outputIndex: 0, address: refAddr, assets: { lovelace: 50_000_000n }, scriptRef: applied.pnft_policy.script };
  oldRef = {
    txHash: 'e3'.repeat(32), outputIndex: 0, address: refAddr, assets: { lovelace: 50_000_000n },
    scriptRef: { type: 'PlutusV3', script: applyDoubleCborEncoding(fixture.koiosBytes) },
  };
});

describe('MintBasic encoding matches pnft.ak (current source)', () => {
  it('redeemer = Constr 0 [owner, Constr 0 [seed_tx_id, seed_index]]', () => {
    expect(mintBasicRedeemer(OWNER, SEED_TX, 1)).toBe(
      Data.to(new Constr(0, [OWNER, new Constr(0, [SEED_TX, 1n])]))
    );
    expect(() => mintBasicRedeemer('pnft_owner', SEED_TX, 0)).toThrow(/owner must be hex/);
  });

  it('Basic datum has the 11 PnftDatum fields with Basic level and no DNA', () => {
    const id = pnftIdFromSeed(SEED_TX, 0);
    const d = Data.from(basicPnftDatum(id, OWNER, 5n)) as Constr<unknown>;
    expect(d.index).toBe(0);
    expect(d.fields).toHaveLength(11);
    expect(d.fields[0]).toBe(id);
    expect(d.fields[1]).toBe(OWNER);
    expect((d.fields[2] as Constr<unknown>).index).toBe(0); // Basic
    expect((d.fields[4] as Constr<unknown>).index).toBe(1); // dna_hash None
  });

  it('the fixture is the deployed preprod policy (old source)', () => {
    expect(fixture.scriptHash).toBe(OLD_POLICY);
  });
});

describe('buildMintPnft, offline UPLC evaluation', () => {
  it('passes against the pnft_policy applied from current source (9e0b09f3…)', async () => {
    const b = await builderFor(cfg(applied.pnft_policy.hash, newRef), [...walletUtxos, newRef]);
    const r = await b.buildMintPnft({ userAddress: ownerAddr });
    const pnftId = pnftIdFromSeed(SEED_TX, 0);
    expect(r.summary.pnftId).toBe(pnftId);

    const body = CML.Transaction.from_cbor_hex(r.tx.toString()).body();
    // Seed spent
    const ins = body.inputs();
    const spent = Array.from({ length: ins.len() }, (_, i) => `${ins.get(i).transaction_id().to_hex()}#${ins.get(i).index()}`);
    expect(spent).toContain(`${SEED_TX}#0`);
    // Owner is a required signer
    const signers = body.required_signers()!;
    expect(Array.from({ length: signers.len() }, (_, i) => signers.get(i).to_hex())).toEqual([OWNER]);
    // Exactly one asset minted under the policy, named by the seed
    const mint = body.mint()!;
    expect(mint.policy_count()).toBe(1);
    // Reference input is the pnft_mint ref script
    const refs = body.reference_inputs()!;
    expect(refs.get(0).transaction_id().to_hex()).toBe(newRef.txHash);
  }, 60_000);

  it('refuses the deployed old policy id (7c9f5578…) with a clear reason', async () => {
    const b = await builderFor(cfg(OLD_POLICY, oldRef), [...walletUtxos, oldRef]);
    await expect(b.buildMintPnft({ userAddress: ownerAddr })).rejects.toThrow(/not supported: preprod pNFT policy from older pnft source/);
  }, 60_000);

  it('refuses a reference script whose hash differs from pnft_policy', async () => {
    const b = await builderFor(cfg(applied.pnft_policy.hash, oldRef), [...walletUtxos, oldRef]);
    await expect(b.buildMintPnft({ userAddress: ownerAddr })).rejects.toThrow(
      `hashes to ${OLD_POLICY}, expected ${applied.pnft_policy.hash}`
    );
  }, 60_000);

  it('root cause: the current MintBasic shape crashes the deployed old policy (Mint[0])', async () => {
    const lucid = await Lucid(new MemoryProvider(params, [...walletUtxos, oldRef]), 'Preprod', { presetProtocolParameters: params });
    lucid.selectWallet.fromAddress(ownerAddr, walletUtxos);
    const id = pnftIdFromSeed(SEED_TX, 0);
    await expect(
      lucid.newTx()
        .collectFrom([walletUtxos[0]])
        .mintAssets({ [OLD_POLICY + id]: 1n }, mintBasicRedeemer(OWNER, SEED_TX, 0))
        .readFrom([oldRef])
        .pay.ToAddressWithData(ownerAddr, { kind: 'inline', value: basicPnftDatum(id, OWNER, 0n) }, { [OLD_POLICY + id]: 1n })
        .addSignerKey(OWNER)
        .complete()
    ).rejects.toThrow(/failed script execution Mint\[0\]/);
  }, 60_000);

  it('default config: mint path stays blocked (not deployed)', async () => {
    const b = await builderFor(TESTNET_CONFIG, walletUtxos);
    await expect(b.buildMintPnft({ userAddress: ownerAddr })).rejects.toThrow(
      /Still unset: contracts\.pnft_policy, referenceScripts\.pnft_mint/
    );
  }, 60_000);
});

describe('other builders no longer pass generated ids through fromHex', () => {
  it('createOffering rejects a non-hex offerer instead of crashing in fromHex', async () => {
    const b = new UltraLifeTxBuilder(TESTNET_CONFIG, { getPnft: async () => ({ level: 'Standard' }) } as never);
    await b.initialize(params, new MemoryProvider(params, walletUtxos));
    await expect(
      b.buildCreateOffering({
        offererPnft: 'pnft_ml361rj3_dcb6eb37787234c8',
        category: { type: 'Registry', code: 'aa' },
        what: { type: 'Service', description: 'x' },
        location: { type: 'Remote' },
        availability: { type: 'Immediate' },
        terms: { price: 1n, currency: 'ULTRA' },
        expectedCompounds: [],
        evidence: [],
      } as never)
    ).rejects.toThrow('params.offererPnft must be hex-encoded bytes');
  });

  it('createCollective still refuses the undecided treasury (from #29)', async () => {
    const b = new UltraLifeTxBuilder(TESTNET_CONFIG, { getPnft: async () => ({ level: 'Standard' }) } as never);
    await b.initialize(params, new MemoryProvider(params, walletUtxos));
    await expect(
      b.buildCreateCollective({ founderPnft: 'ab'.repeat(32), name: 'c', bioregion: 'cd', governanceRules: 'ef' })
    ).rejects.toThrow(/create_collective is not available/);
  });

  it('composable mint_pnft is retired (Standard + DNA shape does not match MintBasic)', async () => {
    const c = new ComposableTxBuilder(TESTNET_CONFIG, {} as never);
    const proc = (c as unknown as { processAction(a: unknown): Promise<unknown> }).processAction.bind(c);
    await expect(
      proc({ id: 'x', priority: 1, action: { type: 'mint_pnft', params: { userAddress: ownerAddr } } })
    ).rejects.toThrow(MINT_PNFT_RETIRED_MESSAGE);
  });
});
