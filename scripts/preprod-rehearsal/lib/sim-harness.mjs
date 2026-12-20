/**
 * Shared offline simulation harness for UltraLife Protocol unsigned-CBOR
 * rehearsal & adversarial chaos suites.
 *
 * SAFETY
 *   - Builds UNSIGNED CBOR only. Never holds keys, never signs.
 *   - Refuses to run if WALLET_SEED_PHRASE is set in the environment.
 *   - Preprod slot config only. Refuses NETWORK=mainnet.
 *   - All UTxOs and actors are SYNTHETIC (constant bytes, not wallets).
 *   - records and memory script hashes are REHEARSAL-ONLY (UNDECIDED params,
 *     not deployed preprod scripts).
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { applyAll } from './blueprint-apply.mjs';
import { hexToBytes, bytesToHex } from './plutus-data.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REHEARSAL_DIR = path.join(__dirname, '..');
export const ROOT = path.join(REHEARSAL_DIR, '..', '..');
export const PROFILE_FILE = path.join(REHEARSAL_DIR, 'rehearsal-params.preprod.json');

export const PREPROD_SLOT = { zeroTime: 1655769600000, zeroSlot: 86400, slotLength: 1000 };
export const slotToMs = (slot) => PREPROD_SLOT.zeroTime + (slot - PREPROD_SLOT.zeroSlot) * PREPROD_SLOT.slotLength;
export const DEFAULT_VALIDITY_SLOTS = 3500; // <= 3_600_000 ms (1 hour)
export const DUMMY_EX_UNITS = { mem: 1_500_000, steps: 500_000_000 };

export function enforceSafetyGuards() {
  if (process.env.WALLET_SEED_PHRASE) {
    console.error('REFUSED: WALLET_SEED_PHRASE is set in this environment. This harness never signs. Unset it.');
    process.exit(2);
  }
  if ((process.env.NETWORK || 'preprod') !== 'preprod') {
    console.error('REFUSED: preprod only.');
    process.exit(2);
  }
}

let _csl, _mesh;
export const csl = async () => (_csl ??= await import('@emurgo/cardano-serialization-lib-nodejs'));
export const mesh = async () => (_mesh ??= await import('@meshsdk/core'));

export const gitSha = () => {
  try {
    return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT }).toString().trim();
  } catch {
    return 'unknown';
  }
};

/** Apply rehearsal-params.preprod.json to plutus.json via Aiken CLI. */
export async function loadRehearsalScripts() {
  const M = await mesh();
  const profile = JSON.parse(fs.readFileSync(PROFILE_FILE, 'utf8'));
  const applied = applyAll(ROOT, profile);
  const byKey = Object.fromEntries(applied.results.map((r) => [r.key, r]));
  const scripts = {};
  for (const [k, r] of Object.entries(byKey)) {
    const meshCbor = M.applyCborEncoding(r.compiledCode);
    const rehearsalOnly = k === 'records' || k === 'memory';
    scripts[k] = {
      key: k,
      hash: r.appliedHash,
      bytes: r.scriptBytes,
      compiledCode: r.compiledCode,
      meshCbor,
      rehearsalOnly,
    };
  }
  return { profile, applied, byKey, scripts };
}

/** Preprod enterprise address from a 28-byte payment key or script hash. */
export async function enterpriseAddr(hashHex, isScript = false) {
  const C = await csl();
  const cred = isScript
    ? C.Credential.from_scripthash(C.ScriptHash.from_hex(hashHex))
    : C.Credential.from_keyhash(C.Ed25519KeyHash.from_hex(hashHex));
  return C.EnterpriseAddress.new(0, cred).to_address().to_bech32();
}

/** Convert a CSL TransactionOutput into a Mesh UTxO + raw CBOR hex for aiken tx simulate. */
export async function toMeshUtxo(txHash, outputIndex, out) {
  const amount = [{ unit: 'lovelace', quantity: out.amount().coin().to_str() }];
  const ma = out.amount().multiasset();
  if (ma) {
    const policies = ma.keys();
    for (let i = 0; i < policies.len(); i++) {
      const p = policies.get(i);
      const assets = ma.get(p);
      const names = assets.keys();
      for (let j = 0; j < names.len(); j++) {
        const n = names.get(j);
        amount.push({
          unit: p.to_hex() + bytesToHex(n.name()),
          quantity: assets.get(n).to_str(),
        });
      }
    }
  }
  const d = out.plutus_data();
  const s = out.script_ref();
  return {
    input: { txHash, outputIndex },
    output: {
      address: out.address().to_bech32(),
      amount,
      plutusData: d ? d.to_hex() : undefined,
      scriptRef: s ? s.to_hex() : undefined,
    },
    raw: out.to_hex(),
  };
}

/** Build a synthetic CSL TransactionOutput -> Mesh UTxO with optional multi-assets and inline datum. */
export async function makeSyntheticUtxo({ txHash, index = 0, address, lovelace = 10_000_000n, assets = [], datumCbor = null }) {
  const C = await csl();
  const val = C.Value.new(C.BigNum.from_str(String(lovelace)));
  if (assets.length > 0) {
    const ma = C.MultiAsset.new();
    const byPolicy = new Map();
    for (const a of assets) {
      if (!byPolicy.has(a.policy)) byPolicy.set(a.policy, []);
      byPolicy.get(a.policy).push(a);
    }
    for (const [policyHex, items] of byPolicy.entries()) {
      const sh = C.ScriptHash.from_hex(policyHex);
      const am = C.Assets.new();
      for (const item of items) {
        am.insert(C.AssetName.new(hexToBytes(item.name || '')), C.BigNum.from_str(String(item.qty)));
      }
      ma.insert(sh, am);
    }
    val.set_multiasset(ma);
  }
  const out = C.TransactionOutput.new(C.Address.from_bech32(address), val);
  if (datumCbor) {
    out.set_plutus_data(C.PlutusData.from_hex(datumCbor));
  }
  return toMeshUtxo(txHash, index, out);
}

export async function parseTx(txHex) {
  const C = await csl();
  const tx = C.FixedTransaction.from_hex(txHex);
  const body = tx.body();
  const outs = body.outputs();
  const outputs = [];
  for (let i = 0; i < outs.len(); i++) outputs.push({ index: i, out: outs.get(i) });
  return { txHash: tx.transaction_hash().to_hex(), body, outputs };
}

/** Evaluate an unsigned CBOR tx locally via `aiken tx simulate` with preprod slot config. */
export async function simulateTx(txHex, resolvedUtxos) {
  const C = await csl();
  const tx = C.FixedTransaction.from_hex(txHex);
  const body = tx.body();
  const refs = [];
  const ins = body.inputs();
  for (let i = 0; i < ins.len(); i++) refs.push(ins.get(i));
  const ri = body.reference_inputs();
  if (ri) for (let i = 0; i < ri.len(); i++) refs.push(ri.get(i));

  const find = (inp) =>
    resolvedUtxos.find(
      (u) => u.input.txHash === inp.transaction_id().to_hex() && u.input.outputIndex === inp.index(),
    );
  const arrHead = (n) => (n < 24 ? (0x80 + n).toString(16) : '98' + n.toString(16).padStart(2, '0'));
  const insHex = arrHead(refs.length) + refs.map((r) => r.to_hex()).join('');
  const outsHex =
    arrHead(refs.length) +
    refs
      .map((r) => {
        const u = find(r);
        if (!u) throw new Error('simulateTx: unresolved input ' + r.to_hex());
        return u.raw;
      })
      .join('');

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ulp-sim-'));
  fs.writeFileSync(path.join(tmp, 'tx'), txHex);
  fs.writeFileSync(path.join(tmp, 'ins'), insHex);
  fs.writeFileSync(path.join(tmp, 'outs'), outsHex);
  let res;
  try {
    const out = execFileSync(
      'aiken',
      [
        'tx',
        'simulate',
        path.join(tmp, 'tx'),
        path.join(tmp, 'ins'),
        path.join(tmp, 'outs'),
        '--zero-time',
        String(PREPROD_SLOT.zeroTime),
        '--zero-slot',
        String(PREPROD_SLOT.zeroSlot),
        '--slot-length',
        String(PREPROD_SLOT.slotLength),
      ],
      { stdio: ['ignore', 'pipe', 'pipe'] },
    ).toString();
    res = { ok: true, raw: out };
  } catch (e) {
    res = { ok: false, raw: (e.stdout || '').toString() + (e.stderr || '').toString() };
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  try {
    const idx = res.raw.indexOf('[');
    if (idx >= 0) res.parsed = JSON.parse(res.raw.slice(idx));
  } catch {
    /* keep raw */
  }
  const hasEvalErr = !res.ok || (res.parsed || []).some((r) => r.error || r.err);
  res.accepted = !hasEvalErr;
  res.exUnits = res.parsed
    ? res.parsed.map((r) =>
        r.ok
          ? {
              tag: r.ok.redeemer?.tag ?? r.ok.tag,
              index: r.ok.redeemer?.index ?? r.ok.index,
              ex_units: r.ok.ex_units || r.ok.redeemer?.ex_units,
            }
          : r,
      )
    : null;
  return res;
}

/** Create a MeshTxBuilder configured with OfflineFetcher for the provided synthetic UTxO set. */
export async function newOfflineBuilder(allUtxos) {
  const M = await mesh();
  const fetcher = new M.OfflineFetcher('preprod');
  fetcher.addUTxOs(allUtxos.map(({ raw, ...u }) => u));
  if (M.DEFAULT_V3_COST_MODEL_LIST) {
    fetcher.fetchCostModels = async () => [
      M.DEFAULT_V1_COST_MODEL_LIST || [],
      M.DEFAULT_V2_COST_MODEL_LIST || [],
      M.DEFAULT_V3_COST_MODEL_LIST,
    ];
  }
  const tb = new M.MeshTxBuilder({
    fetcher,
    evaluator: null,
    params: { ...M.DEFAULT_PROTOCOL_PARAMETERS },
    verbose: false,
  });
  tb.setNetwork('preprod');
  return tb;
}

/** Helper to format first line of an aiken tx simulate error cleanly. */
export function shortSimError(sim) {
  if (!sim || !sim.raw) return '';
  const clean = sim.raw.replace(/\x1b\[[0-9;]*m/g, '');
  const lines = clean.trim().split('\n').map((l) => l.trim()).filter(Boolean);
  const interesting = lines.filter((l) => !l.startsWith('Parsing script context') && !l.startsWith('Simulating '));
  return (interesting.length ? interesting : lines).slice(0, 3).join(' | ').slice(0, 260);
}
