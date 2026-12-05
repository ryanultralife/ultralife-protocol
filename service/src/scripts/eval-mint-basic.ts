/**
 * MintBasic evaluation harness (UP-9). Builds UNSIGNED pNFT mint txs and
 * evaluates them. Never signs, never submits, holds no keys.
 *
 *   npx tsx src/scripts/eval-mint-basic.ts --mode=offline
 *     Synthetic UTxOs (test vectors). UltraLifeTxBuilder.buildMintPnft against
 *     the pnft_policy applied from plutus.json + the rehearsal profile.
 *     Evaluated twice: Lucid-Evolution local UPLC (inside complete()) and
 *     `aiken tx simulate`. Negative control: the same MintBasic shape against
 *     the deployed preprod policy 7c9f5578… (older source) must crash.
 *
 *   npx tsx src/scripts/eval-mint-basic.ts --mode=live --address addr_test1...
 *     Reads the address's real preprod UTxOs and protocol params via Koios.
 *     The applied pnft_policy is NOT deployed as a reference script, so the
 *     harness passes a stand-in reference UTxO (clearly synthetic, never
 *     written to config) to Koios /ogmios evaluateTransaction as
 *     additionalUtxo. Negative control: the same shape against the real
 *     deployed reference script 1e9cad74…#0 (policy 7c9f5578…).
 *     Evaluation does not check signatures; nothing is signed.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import {
  Lucid,
  PROTOCOL_PARAMETERS_DEFAULT,
  credentialToAddress,
  getAddressDetails,
  type ProtocolParameters,
  type Provider,
  type UTxO,
  type LucidEvolution,
} from '@lucid-evolution/lucid';
import { applyDoubleCborEncoding, applySingleCborEncoding, utxoToTransactionInput, utxoToTransactionOutput } from '@lucid-evolution/utils';
import { UltraLifeTxBuilder, basicPnftDatum, mintBasicRedeemer, pnftIdFromSeed } from '../builder/index.js';
import { BUILD_ONLY_MINT_BUDGET, MemoryProvider, OverlayProvider } from '../chain/memory-provider.js';
import { createEvolutionProvider } from '../chain/lucid-providers.js';
import { koiosBaseUrl } from '../chain/config.js';
import { TESTNET_CONFIG } from '../config.js';
import { applyPreprodRehearsal, repoRoot } from '../deploy/applied-scripts.js';
import { PREPROD_APPLIED } from '../deploy/preprod-applied.js';
import type { UltraLifeConfig } from '../types/index.js';

if (process.env.WALLET_SEED_PHRASE) {
  console.error('Refusing to run with WALLET_SEED_PHRASE set. This harness never signs.');
  process.exit(2);
}

const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=').slice(1).join('=');
const mode = arg('mode') ?? 'offline';
const OLD_POLICY = '7c9f5578c7d5815c89af5d4f4635b2aa390e3ed06facdb3ecf9971fc';
const OLD_REF = { txHash: '1e9cad74bddd0665c788437d8ea5c06d2463c2e5945e88afe4da16d6a224f71f', outputIndex: 0 };
/** Stand-in out-ref for the NOT-deployed applied pnft_policy reference script. Synthetic. */
const STANDIN_REF_TX = 'f0'.repeat(32);

const results: Array<{ check: string; ok: boolean; detail: string }> = [];
function record(check: string, ok: boolean, detail: string) {
  results.push({ check, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${check}${detail ? `  ${detail}` : ''}`);
}

function cfgWith(policy: string, ref: { txHash: string; outputIndex: number }): UltraLifeConfig {
  const cfg = structuredClone(TESTNET_CONFIG);
  cfg.contracts.pnft_policy = policy;
  cfg.referenceScripts.pnft_mint = ref;
  return cfg;
}

function cborArray(items: string[]): string {
  const n = items.length;
  const hdr = n < 24 ? (0x80 + n).toString(16) : '98' + n.toString(16).padStart(2, '0');
  return hdr + items.join('');
}

/** `aiken tx simulate` (local Plutus machine) on an unsigned tx + its resolved inputs. */
function aikenSimulate(txHex: string, resolved: UTxO[]): { ok: boolean; out: string } {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ulp-mintbasic-'));
  const ins = cborArray(resolved.map((u) => utxoToTransactionInput(u).to_cbor_hex()));
  const outs = cborArray(resolved.map((u) => utxoToTransactionOutput(u).to_cbor_hex()));
  fs.writeFileSync(path.join(tmp, 'tx'), txHex);
  fs.writeFileSync(path.join(tmp, 'ins'), ins);
  fs.writeFileSync(path.join(tmp, 'outs'), outs);
  try {
    const out = execFileSync('aiken', ['tx', 'simulate', path.join(tmp, 'tx'), path.join(tmp, 'ins'), path.join(tmp, 'outs'),
      '--zero-time', '1655683200000', '--zero-slot', '86400', '--slot-length', '1000'],
      { stdio: ['ignore', 'pipe', 'pipe'] }).toString();
    return { ok: true, out };
  } catch (e) {
    const err = e as { stdout?: Buffer; stderr?: Buffer; message: string };
    return { ok: false, out: `${err.stdout?.toString() ?? ''}${err.stderr?.toString() ?? ''}` || err.message };
  }
}

/**
 * Same MintBasic shape the builder emits, built directly (no policy-id
 * refusal), so it can be evaluated against the OLD deployed policy.
 */
async function buildRawMintBasic(lucid: LucidEvolution, policy: string, ref: UTxO, ownerAddr: string, seed: UTxO, localEval = true) {
  const owner = getAddressDetails(ownerAddr).paymentCredential!.hash;
  const pnftId = pnftIdFromSeed(seed.txHash, seed.outputIndex);
  lucid.selectWallet.fromAddress(ownerAddr, await lucid.utxosAt(ownerAddr));
  return lucid
    .newTx()
    .collectFrom([seed])
    .mintAssets({ [policy + pnftId]: 1n }, mintBasicRedeemer(owner, seed.txHash, seed.outputIndex))
    .readFrom([ref])
    .pay.ToAddressWithData(ownerAddr, { kind: 'inline', value: basicPnftDatum(pnftId, owner, 0n) }, { [policy + pnftId]: 1n })
    .addSignerKey(owner)
    .complete({ localUPLCEval: localEval });
}

function oldScript() {
  const fx = JSON.parse(fs.readFileSync(path.join(repoRoot(), 'service/src/__tests__/fixtures/preprod-pnft-policy-7c9f5578.json'), 'utf8'));
  return { type: 'PlutusV3' as const, script: applyDoubleCborEncoding(fx.koiosBytes) };
}

async function offline() {
  console.log('== OFFLINE (synthetic UTxOs; Lucid-Evolution local UPLC + aiken tx simulate; no chain) ==');
  const applied = applyPreprodRehearsal();
  record('applied pnft_policy hash == PREPROD_APPLIED', applied.pnft_policy.hash === PREPROD_APPLIED.scriptHashes.pnft_policy, applied.pnft_policy.hash);
  const params = PROTOCOL_PARAMETERS_DEFAULT as unknown as ProtocolParameters;
  const ownerAddr = credentialToAddress('Preprod', { type: 'Key', hash: '0a'.repeat(28) });
  const refAddr = credentialToAddress('Preprod', { type: 'Key', hash: '0b'.repeat(28) });
  const seedTx = 'e1'.repeat(32);
  const base: UTxO[] = [
    { txHash: seedTx, outputIndex: 0, address: ownerAddr, assets: { lovelace: 20_000_000n } },
    { txHash: seedTx, outputIndex: 1, address: ownerAddr, assets: { lovelace: 10_000_000n } },
  ];
  const newRef: UTxO = { txHash: 'e2'.repeat(32), outputIndex: 0, address: refAddr, assets: { lovelace: 50_000_000n }, scriptRef: applied.pnft_policy.script };
  const oldRef: UTxO = { txHash: 'e3'.repeat(32), outputIndex: 0, address: refAddr, assets: { lovelace: 50_000_000n }, scriptRef: oldScript() };
  const all = [...base, newRef, oldRef];

  // 1. Builder vs current applied policy
  const b = new UltraLifeTxBuilder(cfgWith(applied.pnft_policy.hash, newRef), {} as never);
  await b.initialize(params, new MemoryProvider(params, all));
  await b.selectPayer(ownerAddr);
  try {
    const r = await b.buildMintPnft({ userAddress: ownerAddr });
    const txHex = r.tx.toString();
    record('builder MintBasic vs applied pnft_policy 9e0b09f3… (Lucid local UPLC)', true, `${txHex.length / 2} B unsigned, pnft_id ${r.summary.pnftId}`);
    const sim = aikenSimulate(txHex, [...base, newRef]);
    record('builder MintBasic vs applied pnft_policy (aiken tx simulate)', sim.ok, sim.ok ? sim.out.replace(/\s+/g, ' ').trim().slice(0, 200) : sim.out.slice(0, 400));
  } catch (e) {
    record('builder MintBasic vs applied pnft_policy 9e0b09f3… (Lucid local UPLC)', false, String((e as Error).message ?? e).slice(0, 400));
  }

  // 2. Builder refuses the old policy id and a mismatched ref script
  const bOld = new UltraLifeTxBuilder(cfgWith(OLD_POLICY, oldRef), {} as never);
  await bOld.initialize(params, new MemoryProvider(params, all));
  await bOld.selectPayer(ownerAddr);
  await bOld.buildMintPnft({ userAddress: ownerAddr }).then(
    () => record('builder refuses deployed old policy 7c9f5578…', false, 'built'),
    (e) => record('builder refuses deployed old policy 7c9f5578…', /not supported/.test(e.message), e.message.slice(0, 160))
  );
  const bMis = new UltraLifeTxBuilder(cfgWith(applied.pnft_policy.hash, oldRef), {} as never);
  await bMis.initialize(params, new MemoryProvider(params, all));
  await bMis.selectPayer(ownerAddr);
  await bMis.buildMintPnft({ userAddress: ownerAddr }).then(
    () => record('builder refuses ref script whose hash != pnft_policy', false, 'built'),
    (e) => record('builder refuses ref script whose hash != pnft_policy', /hashes to/.test(e.message), e.message.slice(0, 160))
  );

  // 3. Negative control: same MintBasic shape vs the OLD deployed script
  const lucid = await Lucid(new MemoryProvider(params, all), 'Preprod', { presetProtocolParameters: params });
  try {
    await buildRawMintBasic(lucid, OLD_POLICY, oldRef, ownerAddr, base[0]);
    record('current MintBasic vs old policy 7c9f5578… crashes (Lucid local UPLC)', false, 'unexpectedly passed');
  } catch (e) {
    const m = String((e as Error).message ?? e);
    record('current MintBasic vs old policy 7c9f5578… crashes (Lucid local UPLC)', /Mint\[0\]/.test(m), m.slice(0, 200));
  }
  try {
    const lucidNoEval = await Lucid(new MemoryProvider(params, all, BUILD_ONLY_MINT_BUDGET), 'Preprod', { presetProtocolParameters: params });
    const tx = await buildRawMintBasic(lucidNoEval, OLD_POLICY, oldRef, ownerAddr, base[0], false);
    const sim = aikenSimulate(tx.toCBOR(), [...base, oldRef]);
    record('current MintBasic vs old policy 7c9f5578… crashes (aiken tx simulate)', !sim.ok, sim.out.replace(/\s+/g, ' ').trim().slice(0, 200));
  } catch (e) {
    record('current MintBasic vs old policy (aiken tx simulate) build without eval', false, String((e as Error).message ?? e).slice(0, 200));
  }
}

async function ogmiosEvaluate(txHex: string, additional: UTxO[]) {
  const additionalUtxo = additional.map((u) => ({
    transaction: { id: u.txHash },
    index: u.outputIndex,
    address: u.address,
    value: { ada: { lovelace: Number(u.assets.lovelace) } },
    ...(u.scriptRef ? { script: { language: 'plutus:v3', cbor: applySingleCborEncoding(u.scriptRef.script) } } : {}),
  }));
  const res = await fetch(`${koiosBaseUrl('preprod')}/ogmios`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      method: 'evaluateTransaction',
      params: { transaction: { cbor: txHex }, ...(additionalUtxo.length ? { additionalUtxo } : {}) },
      id: null,
    }),
  });
  return { status: res.status, body: await res.json().catch(async () => ({ text: await res.text() })) };
}

async function live() {
  const address = arg('address');
  if (!address || !address.startsWith('addr_test1')) throw new Error('--address addr_test1... (preprod) required');
  console.log('== LIVE READ-ONLY (Koios preprod reads + /ogmios evaluateTransaction; unsigned; no submit) ==');
  const applied = applyPreprodRehearsal();
  const koios: Provider = createEvolutionProvider('preprod');
  const params = await koios.getProtocolParameters();
  const standIn: UTxO = {
    txHash: STANDIN_REF_TX,
    outputIndex: 0,
    address,
    assets: { lovelace: 50_000_000n },
    scriptRef: applied.pnft_policy.script,
  };

  // 1. Builder tx vs the applied (not deployed) policy, evaluated by Koios/Ogmios.
  const b = new UltraLifeTxBuilder(cfgWith(applied.pnft_policy.hash, standIn), {} as never);
  await b.initialize(params, new OverlayProvider(koios, [standIn]));
  await b.selectPayer(address);
  try {
    const r = await b.buildMintPnft({ userAddress: address });
    const txHex = r.tx.toString();
    record('builder MintBasic vs applied pnft_policy built on live UTxOs (Lucid local UPLC, live params)', true, `${txHex.length / 2} B unsigned`);
    const ev = await ogmiosEvaluate(txHex, [standIn]);
    const ok = ev.status === 200 && Array.isArray((ev.body as { result?: unknown }).result);
    record('Koios /ogmios evaluateTransaction (applied policy via additionalUtxo)', ok, JSON.stringify(ev.body).slice(0, 400));
  } catch (e) {
    record('builder MintBasic vs applied pnft_policy (live)', false, String((e as Error).message ?? e).slice(0, 400));
  }

  // 2. Negative control: same shape vs the REAL deployed old reference script.
  const lucid = await Lucid(koios, 'Preprod', { presetProtocolParameters: params });
  const [oldRefRaw] = await lucid.utxosByOutRef([OLD_REF]);
  const { withReferenceScripts } = await import('../chain/reference-scripts.js');
  const [oldRef] = await withReferenceScripts([oldRefRaw]);
  const seeds = (await lucid.utxosAt(address)).filter((u) => Object.keys(u.assets).length === 1 && !u.scriptRef && !u.datum && !u.datumHash);
  if (!seeds.length) throw new Error('address has no ADA-only UTxO for a seed');
  const lucidNoEval = await Lucid(new OverlayProvider(koios, [], BUILD_ONLY_MINT_BUDGET), 'Preprod', { presetProtocolParameters: params });
  const tx = await buildRawMintBasic(lucidNoEval, OLD_POLICY, oldRef, address, seeds[0], false);
  const ev = await ogmiosEvaluate(tx.toCBOR(), []);
  const failed = !!(ev.body as { error?: unknown }).error;
  record('Koios /ogmios: current MintBasic vs deployed old policy 7c9f5578… is rejected', failed, JSON.stringify(ev.body).slice(0, 400));
}

(async () => {
  if (mode === 'offline') await offline();
  else if (mode === 'live') await live();
  else throw new Error(`unknown --mode=${mode}`);
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed.`);
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
