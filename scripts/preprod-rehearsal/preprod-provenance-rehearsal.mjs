#!/usr/bin/env node
/**
 * UltraLife Protocol — Preprod provenance rehearsal harness (docs/PREPROD_TEST_PLAN.md, steps 1–3).
 *
 * SAFETY
 *   - Builds UNSIGNED CBOR only. This script holds no keys and never signs.
 *     The user's own wallet signs (CIP-30 in the portal, or cardano-cli on the user's machine).
 *   - Never reads WALLET_SEED_PHRASE. Refuses to run if it is set.
 *   - Preprod only. Refuses mainnet addresses / NETWORK=mainnet.
 *   - Prints no secrets. A Blockfrost key is read from env or flag and never echoed.
 *
 * MODES
 *   --mode=dry-run          Local only (Koios read of preprod params if reachable).
 *                           Applies params with `aiken blueprint apply`, checks script hashes,
 *                           sizes, min-ADA of reference-script UTxOs, Merkle/CBOR self-tests
 *                           for seq 0→1→2, and stream-id / pnft-id derivation.
 *   --mode=offline-sim      Builds the full step-2/3 tx chain against SYNTHETIC UTxOs and
 *                           evaluates every tx with `aiken tx simulate` (local Plutus machine,
 *                           preprod slot config). Nothing touches the chain. Numbers are local.
 *   --mode=build-unsigned --step <s> --address <addr_test1...>
 *                           Reads live preprod UTxOs (keyless Koios by default; Blockfrost only if
 *                           CHAIN_PROVIDER=blockfrost and BLOCKFROST_API_KEY / --blockfrost-key), builds one unsigned tx, evaluates ExUnits with the
 *                           provider, prints size / fee / min-ADA, writes the unsigned CBOR file.
 *                           Steps: deploy-refs | mint-pnft | open-stream | anchor | rotate-auth | close-stream
 *   --mode=submit --signed-cbor <file>
 *                           Submits a tx the user signed, waits for confirmation, checks the
 *                           expected inline datum, and records the real tx hash in the state file.
 *
 * STATE  scripts/preprod-rehearsal/deployment-preprod-rehearsal.json (gitignored).
 */
import fs from 'fs';
import path from 'path';
import os from 'os';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import * as P from './lib/provenance-offchain.mjs';
import { toCborHex, hexToBytes, bytesToHex, utf8Hex } from './lib/plutus-data.mjs';
import { applyAll } from './lib/blueprint-apply.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..', '..');
const STATE_FILE = path.join(__dirname, 'deployment-preprod-rehearsal.json');
const OUT_DIR = path.join(__dirname, 'rehearsal-out');
const PROFILE_FILE = path.join(__dirname, 'rehearsal-params.preprod.json');

const argv = process.argv.slice(2);
const arg = (name, dflt) => {
  const eq = argv.find((a) => a.startsWith(`--${name}=`));
  if (eq) return eq.slice(name.length + 3);
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : dflt;
};
const flag = (name) => argv.includes(`--${name}`);
const MODE = arg('mode', 'dry-run');
const JSON_OUT = flag('json');

if (process.env.WALLET_SEED_PHRASE) {
  console.error('REFUSED: WALLET_SEED_PHRASE is set in this environment. This harness never signs. Unset it.');
  process.exit(2);
}
if ((process.env.NETWORK || 'preprod') !== 'preprod') {
  console.error('REFUSED: preprod only.');
  process.exit(2);
}

const PREPROD_SLOT = { zeroTime: 1655769600000, zeroSlot: 86400, slotLength: 1000 };
const slotToMs = (slot) => PREPROD_SLOT.zeroTime + (slot - PREPROD_SLOT.zeroSlot) * PREPROD_SLOT.slotLength;
const MAX_VALIDITY_SLOTS = 3500; // validators accept hi - lo <= 3_600_000 ms
const KOIOS = 'https://preprod.koios.rest/api/v1';

const log = (...a) => { if (!JSON_OUT) console.log(...a); };
const report = { mode: MODE, network: 'preprod', startedAt: new Date().toISOString(), checks: [], txs: [] };
const check = (name, ok, detail) => {
  report.checks.push({ name, ok: !!ok, ...(detail ? { detail } : {}) });
  log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`);
  return ok;
};

const loadJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const saveState = (s) => fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2) + '\n');
const gitSha = () => { try { return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT }).toString().trim(); } catch { return null; } };

// ---------------------------------------------------------------- scripts
function loadScripts() {
  const profile = loadJson(PROFILE_FILE);
  if (!profile) throw new Error('missing rehearsal-params.preprod.json');
  const applied = applyAll(ROOT, profile);
  const byKey = Object.fromEntries(applied.results.map((r) => [r.key, r]));
  return { profile, applied, byKey };
}

async function mesh() { return import('@meshsdk/core'); }
async function csl() { return import('@emurgo/cardano-serialization-lib-nodejs'); }

async function liveParams() {
  try {
    const r = await fetch(`${KOIOS}/cli_protocol_params`, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const d = await r.json();
    return { source: 'koios preprod cli_protocol_params (live read)', coinsPerUtxoByte: d.utxoCostPerByte, maxTxSize: d.maxTxSize,
      minFeeA: d.txFeePerByte, minFeeB: d.txFeeFixed, refScriptCostPerByte: d.minFeeRefScriptCostPerByte,
      maxTxExUnits: d.maxTxExecutionUnits, priceMem: d.executionUnitPrices.priceMemory, priceStep: d.executionUnitPrices.priceSteps,
      collateralPercent: d.collateralPercentage };
  } catch (e) {
    return { source: `UNAVAILABLE (${e.message})`, coinsPerUtxoByte: null };
  }
}

/** Live preprod cost models [V1, V2, V3] from Koios (keyless). Needed so script_data_hash matches the ledger. */
async function koiosCostModels() {
  const r = await fetch(`${KOIOS}/cli_protocol_params`, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`koios cost models HTTP ${r.status}`);
  const c = (await r.json()).costModels;
  return [c.PlutusV1, c.PlutusV2, c.PlutusV3];
}

/** Blockfrost is an optional fallback only (CHAIN_PROVIDER=blockfrost). Preprod closes 2026-12-30. */
function useBlockfrostFallback() {
  return (process.env.CHAIN_PROVIDER || 'koios').trim().toLowerCase() === 'blockfrost';
}

async function tipSlot(provider) {
  const key = useBlockfrostFallback() ? (process.env.BLOCKFROST_API_KEY || arg('blockfrost-key')) : null;
  if (key) {
    const r = await fetch('https://cardano-preprod.blockfrost.io/api/v0/blocks/latest', { headers: { project_id: key } });
    if (!r.ok) throw new Error(`blockfrost tip HTTP ${r.status}`);
    return (await r.json()).slot;
  }
  const r = await fetch(`${KOIOS}/tip`, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`koios tip HTTP ${r.status}`);
  return (await r.json())[0].abs_slot;
}

/** min-ADA for an output (Babbage+ rule: (160 + |output|) * coinsPerUTxOByte), via CSL. */
async function minAdaFor({ addressBech32, assets = [], datumCbor = null, scriptCompiledCode = null, coinsPerByte }) {
  const C = await csl();
  const addr = C.Address.from_bech32(addressBech32);
  const ma = C.MultiAsset.new();
  for (const a of assets) {
    const pid = C.ScriptHash.from_hex(a.policy);
    const as = ma.get(pid) || C.Assets.new();
    as.insert(C.AssetName.new(Buffer.from(a.name, 'hex')), C.BigNum.from_str(String(a.qty)));
    ma.insert(pid, as);
  }
  const value = C.Value.new(C.BigNum.from_str('1000000'));
  if (assets.length) value.set_multiasset(ma);
  const out = C.TransactionOutput.new(addr, value);
  if (datumCbor) out.set_plutus_data(C.PlutusData.from_hex(datumCbor));
  if (scriptCompiledCode) out.set_script_ref(C.ScriptRef.new_plutus_script(C.PlutusScript.from_bytes_v3(Buffer.from(scriptCompiledCode, 'hex'))));
  const min = C.min_ada_for_output(out, C.DataCost.new_coins_per_byte(C.BigNum.from_str(String(coinsPerByte))));
  return Number(min.to_str());
}

async function enterpriseAddr(credHex, isScript) {
  const C = await csl();
  const cred = isScript ? C.Credential.from_scripthash(C.ScriptHash.from_hex(credHex)) : C.Credential.from_keyhash(C.Ed25519KeyHash.from_hex(credHex));
  return C.EnterpriseAddress.new(0, cred).to_address().to_bech32('addr_test');
}
async function baseAddr(payHex, stakeHex) {
  const C = await csl();
  return C.BaseAddress.new(0, C.Credential.from_keyhash(C.Ed25519KeyHash.from_hex(payHex)), C.Credential.from_keyhash(C.Ed25519KeyHash.from_hex(stakeHex))).to_address().to_bech32('addr_test');
}

// ---------------------------------------------------------------- synthetic batches
/** Synthetic, non-PII leaves for batch k. Salts are derived, so anyone can re-check. */
function syntheticBatch(streamId, k, n, domain = { kind: P.Domain.Lineage }, alg = P.HashAlg.Blake2b256) {
  const items = [];
  for (let j = 0; j < n; j++) {
    const claim = utf8Hex(`ULP preprod rehearsal synthetic claim seq=${k} i=${j} (no PII)`);
    const salt = P.hashWith(P.HashAlg.Blake2b256, utf8Hex('ULP/rehearsal/salt') + streamId + k.toString(16).padStart(8, '0') + j.toString(16).padStart(8, '0'));
    items.push({ index: j, salt, claim, leaf: P.leafHash(alg, domain, salt, claim) });
  }
  const leaves = items.map((x) => x.leaf);
  return { seq: k, alg, domain, items, root: P.merkleRoot(alg, leaves), leafCount: n };
}

function proofChecks(batch, label) {
  const leaves = batch.items.map((x) => x.leaf);
  let allOk = true;
  for (let i = 0; i < leaves.length; i++) {
    const pr = P.buildProof(batch.alg, leaves, i);
    allOk = allOk && P.verifyProof(batch.alg, batch.root, batch.leafCount, i, leaves[i], pr);
  }
  check(`${label}: every leaf proof verifies against root (n=${leaves.length})`, allOk);
  const i = Math.min(1, leaves.length - 1);
  const pr = P.buildProof(batch.alg, leaves, i);
  const forged = P.leafHash(batch.alg, batch.domain, batch.items[i].salt, utf8Hex('tampered'));
  check(`${label}: tampered leaf rejected`, !P.verifyProof(batch.alg, batch.root, batch.leafCount, i, forged, pr));
  if (pr.length) {
    const bad = pr.map((s, j) => (j === 0 ? { ...s, sibling: 'ff'.repeat(32) } : s));
    check(`${label}: tampered sibling rejected`, !P.verifyProof(batch.alg, batch.root, batch.leafCount, i, leaves[i], bad));
    const flipped = pr.map((s, j) => (j === 0 ? { ...s, siblingIsRight: !s.siblingIsRight } : s));
    check(`${label}: flipped direction rejected`, !P.verifyProof(batch.alg, batch.root, batch.leafCount, i, leaves[i], flipped));
  }
  if (leaves.length > 1) {
    const j = (i + 1) % leaves.length;
    check(`${label}: wrong index rejected`, !P.verifyProof(batch.alg, batch.root, batch.leafCount, j, leaves[i], pr));
  }
  check(`${label}: proof against another root rejected`, !P.verifyProof(batch.alg, P.hashWith(batch.alg, batch.root), batch.leafCount, i, leaves[i], pr));
}

// ---------------------------------------------------------------- dry-run
async function dryRun() {
  log('== DRY RUN (local; no chain writes; no keys) ==');
  report.gitSha = gitSha();
  const { applied, byKey } = loadScripts();
  for (const u of applied.unappliedCheck) check(`JS v3 hash rule matches plutus.json (unapplied ${u.key})`, u.ok);
  for (const r of applied.results) {
    check(`aiken blueprint apply ${r.key}: CLI hash == blueprint hash == JS hash`, r.hashAgree, `${r.jsHash} (${r.scriptBytes} bytes)`);
  }
  check('provenance_anchor param == applied pnft_policy hash', byKey.provenance_anchor.paramCbor === '581c' + byKey.pnft_policy.jsHash);
  report.scripts = applied.results.map(({ compiledCode, ...r }) => r);

  const pp = await liveParams();
  report.protocolParams = pp;
  log(`protocol params: ${pp.source}`);
  if (pp.coinsPerUtxoByte) {
    const sizingAddr = await baseAddr('00'.repeat(28), '00'.repeat(28));
    report.minAdaModel = { note: 'Sizing address = base address with all-zero key hashes (57 bytes). Not a wallet. A real base address has the same length.', coinsPerUtxoByte: pp.coinsPerUtxoByte, refScriptUtxos: {} };
    let total = 0;
    for (const r of applied.results) {
      const m = await minAdaFor({ addressBech32: sizingAddr, scriptCompiledCode: r.compiledCode, coinsPerByte: pp.coinsPerUtxoByte });
      report.minAdaModel.refScriptUtxos[r.key] = m;
      total += m;
      log(`  min-ADA ref-script UTxO ${r.key.padEnd(18)} ${(m / 1e6).toFixed(6)} tADA  (script ${r.scriptBytes} B)`);
    }
    report.minAdaModel.refScriptTotalLovelace = total;
    // Lifecycle UTxOs
    const head = await enterpriseAddr(byKey.provenance_anchor.jsHash, true);
    const pnftIdEx = P.pnftIdFromSeed({ txHash: 'ab'.repeat(32), index: 0 });
    const streamEx = P.deriveStreamId(pnftIdEx, { kind: P.Domain.Lineage }, { txHash: 'cd'.repeat(32), index: 0 });
    const headDatum = toCborHex(P.anchorDatum({ streamId: streamEx, pnftId: pnftIdEx, owner: P.authEd25519('00'.repeat(28)), delegate: P.authEd25519('00'.repeat(28)), leafSigner: P.leafEd25519('00'.repeat(28)), domain: { kind: P.Domain.Lineage }, hashAlg: 0, envelopeSchema: 1, root: 'ff'.repeat(32), leafCount: 4, seq: 2, prevRoot: 'ee'.repeat(32), prevAnchor: { txHash: 'cd'.repeat(32), index: 0 }, storageHint: null, anchoredAt: 1796015662000 }));
    report.minAdaModel.streamHead = await minAdaFor({ addressBech32: head, assets: [{ policy: byKey.provenance_anchor.jsHash, name: streamEx, qty: 1 }], datumCbor: headDatum, coinsPerByte: pp.coinsPerUtxoByte });
    const pdat = toCborHex(P.pnftBasicDatum({ pnftId: pnftIdEx, ownerVkh: '00'.repeat(28), createdAt: 1796015662000 }));
    report.minAdaModel.pnftUtxo = await minAdaFor({ addressBech32: sizingAddr, assets: [{ policy: byKey.pnft_policy.jsHash, name: pnftIdEx, qty: 1 }], datumCbor: pdat, coinsPerByte: pp.coinsPerUtxoByte });
    log(`  min-ADA stream head UTxO (seq 2, delegate set)  ${(report.minAdaModel.streamHead / 1e6).toFixed(6)} tADA`);
    log(`  min-ADA Basic pNFT UTxO                         ${(report.minAdaModel.pnftUtxo / 1e6).toFixed(6)} tADA`);
    // Deploy tx size check vs maxTxSize
    report.deployFit = applied.results.map((r) => ({ key: r.key, scriptBytes: r.scriptBytes, fitsAloneUnder: pp.maxTxSize, headroom: pp.maxTxSize - r.scriptBytes }));
  }

  // pnft id + stream id derivation (synthetic seeds)
  const seed = { txHash: '5e'.repeat(32), index: 1 };
  const pid = P.pnftIdFromSeed(seed);
  check('pnft_id = "pn" || tx_id[0..28] || u16be(index) is 32 bytes', pid.length === 64 && pid.startsWith('706e') && pid.endsWith('0001'));
  const sid = P.deriveStreamId(pid, { kind: P.Domain.Lineage }, { txHash: '6f'.repeat(32), index: 0 });
  check('stream_id is 32 bytes and changes with the seed', sid.length === 64 && sid !== P.deriveStreamId(pid, { kind: P.Domain.Lineage }, { txHash: '6f'.repeat(32), index: 1 }));

  // seq 0 -> 1 -> 2 off-chain lifecycle with datum transitions mirrored from provenance_anchor.ak
  const b1 = syntheticBatch(sid, 1, 4);
  const b2 = syntheticBatch(sid, 2, 5);
  proofChecks(b1, 'batch seq1');
  proofChecks(b2, 'batch seq2');
  check('batch roots differ and are not empty_root', b1.root !== b2.root && b1.root !== P.EMPTY_ROOT && b2.root !== P.EMPTY_ROOT);
  check('cross-batch: seq1 leaf does not verify against seq2 root', !P.verifyProof(b1.alg, b2.root, b2.leafCount, 0, b1.items[0].leaf, P.buildProof(b1.alg, b1.items.map((x) => x.leaf), 0)));
  report.dryRunBatches = [b1, b2].map((b) => ({ seq: b.seq, root: b.root, leafCount: b.leafCount }));

  log('\nParity with lib/ultralife/provenance.ak is pinned by lib/ultralife/provenance_vectors.ak:');
  log('  aiken check -m "ultralife/provenance_vectors.{..}"');
  return report;
}

// ---------------------------------------------------------------- tx building (shared by offline-sim and build-unsigned)
async function parseTx(txHex) {
  const C = await csl();
  const tx = C.FixedTransaction.from_hex(txHex);
  const body = tx.body();
  const outs = body.outputs();
  const txHash = tx.transaction_hash().to_hex();
  const outputs = [];
  for (let i = 0; i < outs.len(); i++) outputs.push({ index: i, raw: outs.get(i).to_hex(), out: outs.get(i) });
  return { C, tx, body, txHash, outputs, size: txHex.length / 2 };
}

/** Convert a CSL output into a Mesh UTxO (keeps the raw output CBOR for aiken tx simulate). */
async function toMeshUtxo(txHash, index, out) {
  const amount = [{ unit: 'lovelace', quantity: out.amount().coin().to_str() }];
  const ma = out.amount().multiasset();
  if (ma) {
    const keys = ma.keys();
    for (let i = 0; i < keys.len(); i++) {
      const pid = keys.get(i); const as = ma.get(pid); const names = as.keys();
      for (let j = 0; j < names.len(); j++) amount.push({ unit: pid.to_hex() + Buffer.from(names.get(j).name()).toString('hex'), quantity: as.get(names.get(j)).to_str() });
    }
  }
  const pd = out.plutus_data();
  const sr = out.script_ref();
  let scriptRef, scriptHash;
  if (sr && sr.is_plutus_script()) {
    const ps = sr.plutus_script();
    scriptHash = ps.hash().to_hex();
    scriptRef = (await mesh()).applyCborEncoding(Buffer.from(ps.bytes()).toString('hex'));
  }
  return { input: { txHash, outputIndex: index }, output: { address: out.address().to_bech32('addr_test'), amount, plutusData: pd ? pd.to_hex() : undefined, scriptRef, scriptHash }, raw: out.to_hex() };
}

function ctxScripts(byKey, M) {
  const s = {};
  for (const [k, r] of Object.entries(byKey)) s[k] = { hash: r.jsHash, code: r.compiledCode, meshCbor: M.applyCborEncoding(r.compiledCode), bytes: r.scriptBytes };
  return s;
}

const lovelaceOf = (u) => BigInt(u.output.amount.find((a) => a.unit === 'lovelace').quantity);
const pureAda = (u) => u.output.amount.length === 1;

/**
 * Build one step. env = { M, fetcher, evaluator, params, scripts, wallet:{address,vkh,utxos}, slot, state, refs, signerVkh }
 * Returns { txHex, expect: { headDatumCbor?, pnftDatumCbor? }, notes }
 */
async function buildStep(step, env) {
  const { M, scripts, wallet, state } = env;
  const tb = new M.MeshTxBuilder({ fetcher: env.fetcher, evaluator: env.evaluator, params: env.params, verbose: false });
  tb.setNetwork('preprod');
  const lo = env.slot - 60;
  const hi = lo + MAX_VALIDITY_SLOTS;
  const loMs = slotToMs(lo);
  // Coin selection only ever touches ADA-only UTxOs without a reference script, so the pNFT
  // (and its inline datum) and any reference-script UTxO at the same address are never spent as fee inputs.
  const utxos = wallet.utxos.filter((u) => pureAda(u) && !u.output.scriptRef && !(env.exclude || []).includes(`${u.input.txHash}#${u.input.outputIndex}`));
  const ada = utxos.filter(pureAda).sort((a, b) => Number(lovelaceOf(b) - lovelaceOf(a)));
  const collateral = ada.find((u) => lovelaceOf(u) >= 5000000n);
  const needCollateral = step !== 'deploy-refs';
  if (needCollateral && !collateral) throw new Error('BLOCKED: need an ADA-only UTxO with >= 5 tADA for collateral at --address');
  const addCollateral = () => tb.txInCollateral(collateral.input.txHash, collateral.input.outputIndex, collateral.output.amount, collateral.output.address);
  const refOf = (k) => env.refs && env.refs[k];
  const out = { expect: {}, notes: [] };
  const pnftPolicy = scripts.pnft_policy.hash;
  const anchorHash = scripts.provenance_anchor.hash;
  const headAddr = await enterpriseAddr(anchorHash, true);
  const exUnits = env.evaluator ? undefined : { mem: 7000000, steps: 3000000000 };

  const findPnft = async () => {
    if (!state.pnft?.id) throw new Error('BLOCKED: no pNFT in state. Run --step mint-pnft and submit it first.');
    const unit = pnftPolicy + state.pnft.id;
    const u = (env.pnftUtxos || utxos).find((x) => x.output.amount.some((a) => a.unit === unit));
    if (!u) throw new Error(`BLOCKED: pNFT ${unit} not found at the owner address`);
    return u;
  };
  const findHead = async () => {
    if (!state.stream?.id) throw new Error('BLOCKED: no stream in state. Run --step open-stream and submit it first.');
    const unit = anchorHash + state.stream.id;
    const list = env.headUtxos || [];
    const u = list.find((x) => x.output.amount.some((a) => a.unit === unit));
    if (!u) throw new Error(`BLOCKED: stream head ${unit} not found at ${headAddr}`);
    return u;
  };

  if (step === 'deploy-refs') {
    // One big script per tx: pnft_policy (9,981 B) + provenance_anchor (8,191 B) together exceed maxTxSize (16,384 B).
    const keys = (arg('scripts') || 'pnft_policy').split(',');
    const totalBytes = keys.reduce((a, k) => a + (scripts[k]?.bytes || 0), 0);
    if (totalBytes + 1200 > Number(env.params.maxTxSize || 16384)) throw new Error(`deploy-refs: ${keys.join('+')} = ${totalBytes} B of scripts will not fit one tx (maxTxSize ${env.params.maxTxSize}). Deploy fewer scripts per tx.`);
    const refAddr = arg('ref-address') || wallet.address;
    for (const k of keys) {
      const s = scripts[k]; if (!s) throw new Error(`unknown script ${k}`);
      const minAda = await minAdaFor({ addressBech32: refAddr, scriptCompiledCode: s.code, coinsPerByte: env.params.coinsPerUtxoSize });
      tb.txOut(refAddr, [{ unit: 'lovelace', quantity: String(minAda) }]).txOutReferenceScript(s.meshCbor, 'V3');
      out.notes.push(`ref ${k} -> ${refAddr} with ${minAda} lovelace (min-ADA)`);
      out.expect[`ref_${k}`] = { hash: s.hash, minAda };
    }
  } else if (step === 'mint-pnft') {
    const seedU = arg('seed') ? utxos.find((u) => `${u.input.txHash}#${u.input.outputIndex}` === arg('seed')) : ada[ada.length > 1 ? 1 : 0];
    if (!seedU) throw new Error('BLOCKED: no seed UTxO');
    const seed = { txHash: seedU.input.txHash, index: seedU.input.outputIndex };
    const pnftId = P.pnftIdFromSeed(seed);
    const datum = toCborHex(P.pnftBasicDatum({ pnftId, ownerVkh: wallet.vkh, createdAt: loMs }));
    const minAda = await minAdaFor({ addressBech32: wallet.address, assets: [{ policy: pnftPolicy, name: pnftId, qty: 1 }], datumCbor: datum, coinsPerByte: env.params.coinsPerUtxoSize });
    tb.txIn(seed.txHash, seed.index, seedU.output.amount, seedU.output.address);
    tb.mintPlutusScriptV3().mint('1', pnftPolicy, pnftId);
    if (refOf('pnft_policy')) tb.mintTxInReference(refOf('pnft_policy').txHash, refOf('pnft_policy').index, String(scripts.pnft_policy.bytes), pnftPolicy);
    else tb.mintingScript(scripts.pnft_policy.meshCbor);
    tb.mintRedeemerValue(toCborHex(P.pnftMintBasicRedeemer({ ownerVkh: wallet.vkh, seed })), 'CBOR', exUnits);
    tb.txOut(wallet.address, [{ unit: 'lovelace', quantity: String(minAda) }, { unit: pnftPolicy + pnftId, quantity: '1' }]).txOutInlineDatumValue(datum, 'CBOR');
    tb.requiredSignerHash(wallet.vkh);
    addCollateral();
    out.expect = { pnftId, pnftDatumCbor: datum, pnftMinAda: minAda, seed };
  } else if (step === 'open-stream') {
    const pnftU = await findPnft();
    const seedU = arg('seed') ? utxos.find((u) => `${u.input.txHash}#${u.input.outputIndex}` === arg('seed')) : ada.find((u) => u !== pnftU) || ada[0];
    const seed = { txHash: seedU.input.txHash, index: seedU.input.outputIndex };
    const domain = { kind: P.Domain.Lineage };
    const streamId = P.deriveStreamId(state.pnft.id, domain, seed);
    const leafSigner = arg('leaf-signer-pkh') || wallet.vkh; // default: owner's own payment key hash (blake2b_224 of an Ed25519 pk)
    const delegate = arg('delegate-pkh') || null;
    const datum = toCborHex(P.anchorDatum({ streamId, pnftId: state.pnft.id, owner: P.authEd25519(wallet.vkh), delegate: delegate ? P.authEd25519(delegate) : null,
      leafSigner: P.leafEd25519(leafSigner), domain, hashAlg: P.HashAlg.Blake2b256, envelopeSchema: 1, root: P.EMPTY_ROOT, leafCount: 0, seq: 0, prevRoot: '', prevAnchor: null, storageHint: null, anchoredAt: loMs }));
    const minAda = await minAdaFor({ addressBech32: headAddr, assets: [{ policy: anchorHash, name: streamId, qty: 1 }], datumCbor: datum, coinsPerByte: env.params.coinsPerUtxoSize });
    tb.txIn(seed.txHash, seed.index, seedU.output.amount, seedU.output.address);
    tb.readOnlyTxInReference(pnftU.input.txHash, pnftU.input.outputIndex);
    tb.mintPlutusScriptV3().mint('1', anchorHash, streamId);
    if (refOf('provenance_anchor')) tb.mintTxInReference(refOf('provenance_anchor').txHash, refOf('provenance_anchor').index, String(scripts.provenance_anchor.bytes), anchorHash);
    else tb.mintingScript(scripts.provenance_anchor.meshCbor);
    tb.mintRedeemerValue(toCborHex(P.openStreamRedeemer({ pnftId: state.pnft.id, domain, seed })), 'CBOR', exUnits);
    tb.txOut(headAddr, [{ unit: 'lovelace', quantity: String(minAda) }, { unit: anchorHash + streamId, quantity: '1' }]).txOutInlineDatumValue(datum, 'CBOR');
    tb.requiredSignerHash(wallet.vkh);
    out.expect = { streamId, headDatumCbor: datum, headMinAda: minAda, seq: 0, leafSigner, delegate, seed };
  } else if (step === 'anchor' || step === 'rotate-auth' || step === 'close-stream') {
    const pnftU = await findPnft();
    const headU = await findHead();
    const cur = state.stream.head; // decoded fields we keep in state (what we built + confirmed)
    tb.spendingPlutusScriptV3().txIn(headU.input.txHash, headU.input.outputIndex, headU.output.amount, headU.output.address).txInInlineDatumPresent();
    const signer = arg('signer-pkh') || wallet.vkh;
    let redeemer; let next = null;
    if (step === 'anchor') {
      const k = cur.seq + 1;
      const n = Number(arg('leaves', k === 1 ? 4 : 5));
      const batch = syntheticBatch(state.stream.id, k, n);
      redeemer = P.anchorRedeemer({ root: batch.root, leafCount: n, hashAlg: P.HashAlg.Blake2b256, envelopeSchema: 1, storageHint: null });
      next = { ...cur, root: batch.root, leafCount: n, seq: k, prevRoot: cur.root, prevAnchor: { txHash: headU.input.txHash, index: headU.input.outputIndex }, storageHint: null, anchoredAt: loMs };
      out.expect.batch = batch;
    } else if (step === 'rotate-auth') {
      const newLeaf = arg('new-leaf-signer-pkh'); if (!newLeaf) throw new Error('rotate-auth needs --new-leaf-signer-pkh <28-byte hex> (blake2b_224 of the new leaf Ed25519 pk)');
      const newDel = arg('new-delegate-pkh') || null;
      redeemer = P.rotateAuthRedeemer({ newOwner: P.authEd25519(wallet.vkh), newDelegate: newDel ? P.authEd25519(newDel) : null, newLeafSigner: P.leafEd25519(newLeaf) });
      next = { ...cur, ownerVkh: wallet.vkh, delegate: newDel, leafSigner: newLeaf, prevAnchor: { txHash: headU.input.txHash, index: headU.input.outputIndex }, anchoredAt: loMs };
    } else {
      redeemer = P.closeStreamRedeemer();
    }
    if (refOf('provenance_anchor')) tb.spendingTxInReference(refOf('provenance_anchor').txHash, refOf('provenance_anchor').index, String(scripts.provenance_anchor.bytes), anchorHash);
    else tb.txInScript(scripts.provenance_anchor.meshCbor);
    tb.txInRedeemerValue(toCborHex(redeemer), 'CBOR', exUnits);
    tb.readOnlyTxInReference(pnftU.input.txHash, pnftU.input.outputIndex);
    if (next) {
      const datum = toCborHex(P.anchorDatum({ streamId: state.stream.id, pnftId: state.pnft.id, owner: P.authEd25519(next.ownerVkh), delegate: next.delegate ? P.authEd25519(next.delegate) : null,
        leafSigner: P.leafEd25519(next.leafSigner), domain: { kind: P.Domain.Lineage }, hashAlg: P.HashAlg.Blake2b256, envelopeSchema: 1, root: next.root, leafCount: next.leafCount, seq: next.seq,
        prevRoot: next.prevRoot, prevAnchor: next.prevAnchor, storageHint: null, anchoredAt: next.anchoredAt }));
      const minAda = await minAdaFor({ addressBech32: headAddr, assets: [{ policy: anchorHash, name: state.stream.id, qty: 1 }], datumCbor: datum, coinsPerByte: env.params.coinsPerUtxoSize });
      const keep = lovelaceOf(headU) > BigInt(minAda) ? lovelaceOf(headU) : BigInt(minAda);
      tb.txOut(headAddr, [{ unit: 'lovelace', quantity: String(keep) }, { unit: anchorHash + state.stream.id, quantity: '1' }]).txOutInlineDatumValue(datum, 'CBOR');
      out.expect.headDatumCbor = datum; out.expect.headMinAda = minAda; out.expect.next = next;
    } else {
      tb.mintPlutusScriptV3().mint('-1', anchorHash, state.stream.id);
      if (refOf('provenance_anchor')) tb.mintTxInReference(refOf('provenance_anchor').txHash, refOf('provenance_anchor').index, String(scripts.provenance_anchor.bytes), anchorHash);
      else tb.mintingScript(scripts.provenance_anchor.meshCbor);
      tb.mintRedeemerValue(toCborHex(P.burnStreamRedeemer()), 'CBOR', exUnits);
      out.expect.closed = true;
    }
    tb.requiredSignerHash(signer);
  } else {
    throw new Error(`unknown step ${step}`);
  }

  if (step !== 'deploy-refs' && step !== 'mint-pnft') addCollateral();
  if (step !== 'deploy-refs') tb.invalidBefore(lo).invalidHereafter(hi);
  tb.changeAddress(wallet.address).selectUtxosFrom(utxos);
  const txHex = await tb.complete();
  out.txHex = txHex;
  out.validity = { loSlot: lo, hiSlot: hi, loMs, hiMs: slotToMs(hi), windowMs: slotToMs(hi) - loMs };
  return out;
}

// ---------------------------------------------------------------- aiken tx simulate
async function simulate(txHex, resolvedUtxos) {
  const C = await csl();
  const tx = C.FixedTransaction.from_hex(txHex);
  const body = tx.body();
  const refs = [];
  const ins = body.inputs(); for (let i = 0; i < ins.len(); i++) refs.push(ins.get(i));
  const ri = body.reference_inputs(); if (ri) for (let i = 0; i < ri.len(); i++) refs.push(ri.get(i));
  const find = (inp) => resolvedUtxos.find((u) => u.input.txHash === inp.transaction_id().to_hex() && u.input.outputIndex === inp.index());
  const arrHead = (n) => (n < 24 ? (0x80 + n).toString(16) : '98' + n.toString(16).padStart(2, '0'));
  const insHex = arrHead(refs.length) + refs.map((r) => r.to_hex()).join('');
  const outsHex = arrHead(refs.length) + refs.map((r) => { const u = find(r); if (!u) throw new Error('simulate: unresolved input ' + r.to_hex()); return u.raw; }).join('');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ulp-sim-'));
  fs.writeFileSync(path.join(tmp, 'tx'), txHex); fs.writeFileSync(path.join(tmp, 'ins'), insHex); fs.writeFileSync(path.join(tmp, 'outs'), outsHex);
  let res;
  try {
    const o = execFileSync('aiken', ['tx', 'simulate', path.join(tmp, 'tx'), path.join(tmp, 'ins'), path.join(tmp, 'outs'),
      '--zero-time', String(PREPROD_SLOT.zeroTime), '--zero-slot', String(PREPROD_SLOT.zeroSlot), '--slot-length', String(PREPROD_SLOT.slotLength)],
    { stdio: ['ignore', 'pipe', 'pipe'] }).toString();
    res = { ok: true, raw: o };
  } catch (e) {
    res = { ok: false, raw: (e.stdout || '').toString() + (e.stderr || '').toString() };
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  try { res.parsed = JSON.parse(res.raw.slice(res.raw.indexOf('['))); } catch { /* keep raw */ }
  return res;
}

// ---------------------------------------------------------------- offline sim
async function offlineSim() {
  log('== OFFLINE SIM (synthetic UTxOs, local aiken tx simulate; nothing touches the chain) ==');
  const M = await mesh();
  const C = await csl();
  report.gitSha = gitSha();
  const { byKey } = loadScripts();
  const scripts = ctxScripts(byKey, M);
  const pp = await liveParams();
  report.protocolParams = pp;
  const params = { ...M.DEFAULT_PROTOCOL_PARAMETERS };
  if (pp.coinsPerUtxoByte) Object.assign(params, { coinsPerUtxoSize: pp.coinsPerUtxoByte, minFeeA: pp.minFeeA, minFeeB: pp.minFeeB, maxTxSize: pp.maxTxSize, minFeeRefScriptCostPerByte: pp.refScriptCostPerByte, priceMem: pp.priceMem, priceStep: pp.priceStep, collateralPercent: pp.collateralPercent });
  let slot; try { slot = await tipSlot(); } catch { slot = 140000000; }
  report.simSlot = slot;
  let costModels = null; try { costModels = await koiosCostModels(); report.costModels = 'live preprod (koios)'; } catch (e) { report.costModels = `Mesh defaults (koios unavailable: ${e.message})`; }
  // Synthetic actors (NOT wallets): key hashes are constant bytes, no private keys exist.
  const ownerVkh = '0a'.repeat(28), strangerVkh = '0b'.repeat(28), delegateVkh = '0c'.repeat(28), newLeaf = '1f'.repeat(28);
  const address = await enterpriseAddr(ownerVkh, false);
  report.synthetic = { note: 'SYNTHETIC: constant key hashes, synthetic funding tx ids. Not wallets. Not preprod data.', ownerVkh, address };
  const mkUtxo = (txHash, index, lovelace) => {
    const out = C.TransactionOutput.new(C.Address.from_bech32(address), C.Value.new(C.BigNum.from_str(String(lovelace))));
    return toMeshUtxo(txHash, index, out);
  };
  let utxos = [await mkUtxo('aa'.repeat(32), 0, 40000000), await mkUtxo('aa'.repeat(32), 1, 20000000), await mkUtxo('aa'.repeat(32), 2, 10000000), await mkUtxo('aa'.repeat(32), 3, 10000000)];
  const all = [...utxos];
  const state = { pnft: null, stream: null };
  const results = [];
  const runStep = async (step, opts = {}) => {
    const fetcher = new M.OfflineFetcher('preprod'); fetcher.addUTxOs(all.map(({ raw, ...u }) => u));
    if (costModels) fetcher.fetchCostModels = async () => costModels;
    const headAddr = await enterpriseAddr(scripts.provenance_anchor.hash, true);
    for (const [k, v] of Object.entries(opts.args || {})) { argv.push(`--${k}=${v}`); }
    let built, sim, err;
    try {
      built = await buildStep(step, { M, fetcher, params, scripts, wallet: { address, vkh: ownerVkh, utxos }, slot, state,
        headUtxos: all.filter((u) => u.output.address === headAddr), pnftUtxos: utxos, signerVkh: opts.signer });
      sim = await simulate(built.txHex, all);
    } catch (e) { err = e.message; }
    for (const k of Object.keys(opts.args || {})) { const i = argv.findIndex((a) => a.startsWith(`--${k}=`)); if (i >= 0) argv.splice(i, 1); }
    const expectFail = !!opts.expectFail;
    const units = sim?.parsed ? sim.parsed.map((r) => r.ok ? { tag: r.ok.redeemer?.tag ?? r.ok.tag, index: r.ok.redeemer?.index ?? r.ok.index, ex_units: r.ok.ex_units || r.ok.redeemer?.ex_units } : r) : null;
    const ok = err ? false : sim.ok && !(sim.parsed || []).some((r) => r.error || r.err);
    const label = `${opts.label || step}`;
    results.push({ step: label, built: !!built, simulateOk: ok, expectFail, size: built ? built.txHex.length / 2 : null, exUnits: units, validity: built?.validity, error: err || (ok ? undefined : (sim?.raw || '').slice(0, 600)) });
    check(`${label}: ${expectFail ? 'rejected as expected' : 'built + validators accept (aiken tx simulate)'}`, expectFail ? !ok : ok, built ? `${built.txHex.length / 2} B unsigned` : err);
    if (ok && !expectFail) {
      const parsed = await parseTx(built.txHex);
      const spent = new Set();
      const ins = parsed.body.inputs(); for (let i = 0; i < ins.len(); i++) spent.add(`${ins.get(i).transaction_id().to_hex()}#${ins.get(i).index()}`);
      utxos = utxos.filter((u) => !spent.has(`${u.input.txHash}#${u.input.outputIndex}`));
      for (const o of parsed.outputs) {
        const mu = await toMeshUtxo(parsed.txHash, o.index, o.out);
        all.push(mu);
        if (mu.output.address === address) utxos.push(mu);
      }
      for (const s of spent) { const i = all.findIndex((u) => `${u.input.txHash}#${u.input.outputIndex}` === s); if (i >= 0 && !utxos.includes(all[i]) && all[i].output.address !== address) { /* keep spent script UTxOs out of head lookups */ all.splice(i, 1); } }
      slot += 120;
      return { built, parsed };
    }
    return { built };
  };

  const m = await runStep('mint-pnft');
  if (m.parsed) state.pnft = { id: m.built.expect.pnftId };
  check('minted asset name == pnft_id_from_seed(seed)', !!state.pnft && state.pnft.id === P.pnftIdFromSeed(m.built.expect.seed));
  const o = await runStep('open-stream', { args: { 'delegate-pkh': delegateVkh } });
  if (o.parsed) {
    state.stream = { id: o.built.expect.streamId, head: { ownerVkh, delegate: delegateVkh, leafSigner: ownerVkh, root: P.EMPTY_ROOT, leafCount: 0, seq: 0, prevRoot: '' } };
    check('off-chain stream_id == minted state-token name', o.built.expect.streamId === P.deriveStreamId(state.pnft.id, { kind: P.Domain.Lineage }, o.built.expect.seed));
  }
  const a1 = await runStep('anchor', { label: 'anchor seq0->1 (owner)' });
  if (a1.parsed) { state.stream.head = a1.built.expect.next; proofChecks(a1.built.expect.batch, 'seq1 batch vs built root'); state.stream.leafSignerAtSeq = { 1: ownerVkh }; }
  const a2 = await runStep('anchor', { label: 'anchor seq1->2 (delegate)', args: { 'signer-pkh': delegateVkh } });
  if (a2.parsed) { state.stream.head = a2.built.expect.next; proofChecks(a2.built.expect.batch, 'seq2 batch vs built root'); state.stream.leafSignerAtSeq[2] = state.stream.head.leafSigner; }
  await runStep('rotate-auth', { label: 'NEG rotate-auth signed by delegate', expectFail: true, args: { 'signer-pkh': delegateVkh, 'new-leaf-signer-pkh': newLeaf } });
  const r = await runStep('rotate-auth', { label: 'rotate-auth (owner)', args: { 'new-leaf-signer-pkh': newLeaf, 'new-delegate-pkh': strangerVkh } });
  if (r.parsed) {
    state.stream.head = r.built.expect.next;
    check('rotate-auth kept seq == 2', state.stream.head.seq === 2);
    check('verifier rule: seq-2 batch keyed to leaf_signer recorded at seq-2 Anchor, not the rotated key', state.stream.leafSignerAtSeq[2] === ownerVkh && state.stream.head.leafSigner === newLeaf);
  }
  await runStep('close-stream', { label: 'NEG close-stream signed by stranger', expectFail: true, args: { 'signer-pkh': strangerVkh } });
  await runStep('close-stream', { label: 'close-stream (pNFT owner, burn state token)' });
  // Plumbing check for the CIP-30 path: an EPHEMERAL in-memory key (never stored, holds nothing)
  // signs the mint tx body; the witness set is merged back; the tx hash must not change.
  if (m.built) {
    const fx = C.FixedTransaction.from_hex(m.built.txHex);
    const sk = C.PrivateKey.generate_ed25519();
    const ws = C.TransactionWitnessSet.new(); const vks = C.Vkeywitnesses.new();
    vks.add(C.make_vkey_witness(fx.transaction_hash(), sk)); ws.set_vkeys(vks);
    const merged = await assembleSigned(m.built.txHex, ws.to_hex());
    const mf = C.FixedTransaction.from_hex(merged);
    check('CIP-30 witness merge keeps tx hash and adds 1 vkey witness', mf.transaction_hash().to_hex() === fx.transaction_hash().to_hex() && mf.witness_set().vkeys().len() === 1, `signed size ${merged.length / 2} B (+${(merged.length - m.built.txHex.length) / 2} B per vkey witness)`);
  }
  report.txs = results;
  return report;
}

// ---------------------------------------------------------------- live build-unsigned
async function liveEnv() {
  const M = await mesh();
  const key = useBlockfrostFallback() ? (process.env.BLOCKFROST_API_KEY || arg('blockfrost-key')) : null;
  if (useBlockfrostFallback() && !key) throw new Error('CHAIN_PROVIDER=blockfrost needs BLOCKFROST_API_KEY (default Koios needs no key)');
  const provider = key ? new M.BlockfrostProvider(key) : new M.KoiosProvider('preprod');
  if (!key) { const cm = await koiosCostModels(); provider.fetchCostModels = async () => cm; }
  return { M, provider, providerName: key ? 'blockfrost-preprod' : 'koios-preprod (keyless)' };
}

async function buildUnsigned() {
  const step = arg('step');
  const address = arg('address');
  if (!step || !address) throw new Error('need --step and --address addr_test1...');
  if (!address.startsWith('addr_test1')) throw new Error('REFUSED: preprod addr_test1... only');
  const { M, provider, providerName } = await liveEnv();
  const state = loadJson(STATE_FILE, { network: 'preprod', txs: [] });
  const { byKey } = loadScripts();
  const scripts = ctxScripts(byKey, M);
  const vkh = M.deserializeAddress(address).pubKeyHash;
  if (!vkh) throw new Error('--address must have a key (not script) payment credential');
  const utxos = await provider.fetchAddressUTxOs(address);
  const params = await provider.fetchProtocolParameters();
  const slot = await tipSlot();
  const headAddr = await enterpriseAddr(scripts.provenance_anchor.hash, true);
  const headUtxos = state.stream?.id ? await provider.fetchAddressUTxOs(headAddr) : [];
  const total = utxos.reduce((a, u) => a + lovelaceOf(u), 0n);
  log(`provider: ${providerName}; address UTxOs: ${utxos.length}; balance ${(Number(total) / 1e6).toFixed(6)} tADA; tip slot ${slot}`);
  const built = await buildStep(step, { M, fetcher: provider, evaluator: provider, params, scripts, wallet: { address, vkh, utxos }, slot, state, refs: state.refs, headUtxos, pnftUtxos: utxos });
  const parsed = await parseTx(built.txHex);
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const file = path.join(OUT_DIR, `${step}-${parsed.txHash.slice(0, 12)}.unsigned.cbor.hex`);
  fs.writeFileSync(file, built.txHex + '\n');
  const fee = parsed.body.fee().to_str();
  const reds = [];
  const ws = parsed.tx.witness_set().redeemers();
  if (ws) for (let i = 0; i < ws.len(); i++) { const r = ws.get(i); reds.push({ tag: r.tag().kind(), index: Number(r.index().to_str()), mem: r.ex_units().mem().to_str(), steps: r.ex_units().steps().to_str() }); }
  const entry = { step, builtAt: new Date().toISOString(), gitSha: gitSha(), txHash: parsed.txHash, status: 'built-unsigned (NOT submitted)', sizeUnsigned: parsed.size, fee, redeemers: reds, validity: built.validity, file: path.relative(ROOT, file), expect: { ...built.expect, batch: built.expect.batch ? { seq: built.expect.batch.seq, root: built.expect.batch.root, leafCount: built.expect.batch.leafCount, items: built.expect.batch.items } : undefined } };
  state.txs.push(entry);
  saveState(state);
  log(JSON.stringify({ ...entry, expect: undefined }, null, 2));
  log(`\nUnsigned CBOR written: ${entry.file}\nSign it with your own wallet (CIP-30 signTx(partial=false) or cardano-cli), then:\n  node scripts/preprod-rehearsal/preprod-provenance-rehearsal.mjs --mode=submit --signed-cbor <signed.hex>`);
  log(`Validity window closes at slot ${built.validity.hiSlot} (~${Math.round(built.validity.windowMs / 60000)} min after build). Rebuild if it expires.`);
  report.txs.push(entry);
  return report;
}

/** Accepts raw hex or a cardano-cli text envelope ({ cborHex }). */
function readTxHex(f) {
  const t = fs.readFileSync(f, 'utf8').trim();
  try { const j = JSON.parse(t); if (j.cborHex) return j.cborHex; } catch { /* raw hex */ }
  return t;
}

/** CIP-30 signTx returns a witness set, not a tx. Merge its vkey witnesses; body bytes stay identical. */
async function assembleSigned(unsignedHex, witnessHex) {
  const C = await csl();
  const tx = C.FixedTransaction.from_hex(unsignedHex);
  const before = tx.transaction_hash().to_hex();
  const ws = C.TransactionWitnessSet.from_hex(witnessHex);
  const vk = ws.vkeys();
  if (!vk || vk.len() === 0) throw new Error('witness set has no vkey witnesses');
  for (let i = 0; i < vk.len(); i++) tx.add_vkey_witness(vk.get(i));
  if (tx.transaction_hash().to_hex() !== before) throw new Error('tx body changed while adding witnesses');
  return tx.to_hex();
}

async function submit() {
  let hex;
  if (arg('signed-cbor')) hex = readTxHex(arg('signed-cbor'));
  else if (arg('unsigned') && arg('witness')) hex = await assembleSigned(readTxHex(arg('unsigned')), readTxHex(arg('witness')));
  else throw new Error('need --signed-cbor <full signed tx>  or  --unsigned <file> --witness <CIP-30 witness set>');
  const { provider, providerName } = await liveEnv();
  const state = loadJson(STATE_FILE, null);
  if (!state) throw new Error('no state file');
  const parsed = await parseTx(hex);
  const entry = [...state.txs].reverse().find((t) => t.txHash === parsed.txHash);
  if (!entry) throw new Error(`signed tx ${parsed.txHash} does not match any built tx in state (body changed?)`);
  const txHash = await provider.submitTx(hex);
  log(`submitted via ${providerName}: ${txHash}`);
  entry.status = 'submitted';
  entry.sizeSigned = parsed.size;
  saveState(state);
  for (let i = 0; i < 60; i++) {
    try { const info = await provider.fetchTxInfo(txHash); if (info) { entry.status = 'confirmed'; entry.block = info.block; entry.slot = info.slot; break; } } catch { /* not yet */ }
    await new Promise((r) => setTimeout(r, 10000));
  }
  if (entry.status === 'confirmed') {
    const utxos = await provider.fetchUTxOs(txHash);
    const ex = entry.expect || {};
    const want = ex.headDatumCbor || ex.pnftDatumCbor;
    if (want) {
      const got = utxos.find((u) => u.output.plutusData === want);
      entry.datumCheck = got ? 'inline datum bytes match the built datum' : 'MISMATCH or datum not found — inspect manually';
    }
    if (entry.step === 'mint-pnft') state.pnft = { id: ex.pnftId, mintTx: txHash };
    if (entry.step === 'open-stream') state.stream = { id: ex.streamId, openTx: txHash, head: { ownerVkh: null, delegate: ex.delegate, leafSigner: ex.leafSigner, root: P.EMPTY_ROOT, leafCount: 0, seq: 0, prevRoot: '' }, leafSignerAtSeq: {} };
    if (entry.step === 'open-stream') { const owner = (await (await mesh()).deserializeAddress(utxos.find((u) => !u.output.plutusData)?.output.address || '')).pubKeyHash; state.stream.head.ownerVkh = owner || null; }
    if ((entry.step === 'anchor' || entry.step === 'rotate-auth') && ex.next) {
      state.stream.head = ex.next;
      if (entry.step === 'anchor') { state.stream.leafSignerAtSeq[ex.next.seq] = ex.next.leafSigner; state.stream.batches = [...(state.stream.batches || []), ex.batch]; }
    }
    if (entry.step === 'close-stream') state.stream.closedTx = txHash;
    if (entry.step === 'deploy-refs') { state.refs = state.refs || {}; let i = 0; for (const k of Object.keys(ex)) if (k.startsWith('ref_')) state.refs[k.slice(4)] = { txHash, index: i++, hash: ex[k].hash }; }
  }
  saveState(state);
  log(JSON.stringify({ txHash, status: entry.status, datumCheck: entry.datumCheck }, null, 2));
  report.txs.push({ txHash, status: entry.status });
  return report;
}

const MODES = { 'dry-run': dryRun, 'offline-sim': offlineSim, 'build-unsigned': buildUnsigned, submit };
if (!MODES[MODE]) { console.error(`unknown --mode ${MODE}`); process.exit(2); }
MODES[MODE]().then((r) => {
  const failed = r.checks.filter((c) => !c.ok).length;
  if (JSON_OUT) console.log(JSON.stringify(r, (k, v) => (typeof v === 'bigint' ? v.toString() : v), 2));
  else log(`\n${r.checks.length - failed}/${r.checks.length} checks passed.`);
  if (arg('report')) fs.writeFileSync(arg('report'), JSON.stringify(r, (k, v) => (typeof v === 'bigint' ? v.toString() : v), 2) + '\n');
  process.exit(failed ? 1 : 0);
}).catch((e) => { console.error(`ERROR: ${e.message}`); process.exit(1); });
