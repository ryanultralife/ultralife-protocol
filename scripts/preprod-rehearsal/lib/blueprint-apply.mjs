/**
 * Apply parameters with the real Aiken CLI (`aiken blueprint apply`) in
 * dependency order, and cross-check each script hash in JS:
 *   script_hash = blake2b_224(0x03 || compiledCode)   (Plutus V3)
 * Never edits plutus.json in place: applies into a temp blueprint.
 */
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { B, I, L, C, toCborHex, utf8Hex } from './plutus-data.mjs';
import { blake2b224 } from './provenance-offchain.mjs';

export const v3Hash = (compiledCode) => blake2b224('03' + compiledCode);

const ZERO28 = '00'.repeat(28);
const isHex28 = (h) => typeof h === 'string' && /^[0-9a-f]{56}$/i.test(h);

/** Resolve a profile value: a literal hex, or a reference like "@pnft_policy". */
function ref(v, hashes, label) {
  if (typeof v === 'string' && v.startsWith('@')) {
    const h = hashes[v.slice(1)];
    if (!h) throw new Error(`${label}: unresolved ${v}`);
    return h;
  }
  if (v === 'UNDECIDED') return ZERO28;
  return v;
}

export function paramCbors(profile, hashes) {
  const p = profile;
  return {
    pnft: toCborHex(C(0, [
      B(p.pnft.bioregion_registry),
      L(p.pnft.dna_oracle.map(B)),
      I(p.pnft.oracle_threshold),
    ])),
    provenance_anchor: () => toCborHex(B(ref(p.provenance_anchor.pnft_policy, hashes, 'provenance_anchor'))),
    records: () => toCborHex(C(0, [
      B(ref(p.records.token_policy, hashes, 'records.token_policy')),
      B(ref(p.records.pnft_policy, hashes, 'records.pnft_policy')),
      B(ref(p.records.bioregion_policy, hashes, 'records.bioregion_policy')),
    ])),
    memory: () => toCborHex(C(0, [
      B(ref(p.memory.token_policy, hashes, 'memory.token_policy')),
      B(p.memory.token_name_utf8 != null ? utf8Hex(p.memory.token_name_utf8) : p.memory.token_name),
      B(ref(p.memory.pnft_policy, hashes, 'memory.pnft_policy')),
      I(p.memory.initial_vitality),
      B(p.memory.resonance_pool),
    ])),
  };
}

/** Order matters: later params reference earlier hashes. */
export const APPLY_ORDER = [
  { key: 'pnft_policy', module: 'pnft', validator: 'pnft_policy', param: 'pnft' },
  { key: 'pnft_spend', module: 'pnft', validator: 'pnft_spend', param: 'pnft' },
  { key: 'provenance_anchor', module: 'provenance_anchor', validator: 'provenance_anchor', param: 'provenance_anchor' },
  { key: 'records', module: 'records', validator: 'records', param: 'records' },
  { key: 'memory', module: 'memory', validator: 'memory', param: 'memory' },
];

export function applyAll(root, profile, { aiken = 'aiken' } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ulp-apply-'));
  const src = path.join(root, 'plutus.json');
  const unapplied = JSON.parse(fs.readFileSync(src, 'utf8'));
  let cur = path.join(tmp, 'bp0.json');
  fs.copyFileSync(src, cur);
  const hashes = {};
  const results = [];
  const cbors = paramCbors(profile, hashes);
  let n = 0;
  for (const step of APPLY_ORDER) {
    const cbor = typeof cbors[step.param] === 'function' ? cbors[step.param]() : cbors[step.param];
    const next = path.join(tmp, `bp${++n}.json`);
    execFileSync(aiken, ['blueprint', 'apply', '-i', cur, '-o', next, '-m', step.module, '-v', step.validator, cbor],
      { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
    cur = next;
    const bp = JSON.parse(fs.readFileSync(cur, 'utf8'));
    const prefix = `${step.module}.${step.validator}.`;
    const vs = bp.validators.filter((v) => v.title.startsWith(prefix));
    const before = unapplied.validators.find((v) => v.title.startsWith(prefix));
    const code = vs[0].compiledCode;
    if (vs.some((v) => v.compiledCode !== code)) throw new Error(`${step.key}: handlers disagree`);
    if (vs.some((v) => v.parameters && v.parameters.length)) throw new Error(`${step.key}: parameters remain`);
    const jsHash = v3Hash(code);
    const cliHash = execFileSync(aiken, ['blueprint', 'hash', '-i', cur, '-m', step.module, '-v', step.validator],
      { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
    hashes[step.key] = jsHash;
    results.push({
      key: step.key, module: step.module, validator: step.validator,
      paramCbor: cbor, unappliedHash: before.hash, unappliedBytes: before.compiledCode.length / 2,
      appliedHash: vs[0].hash, cliHash, jsHash, hashAgree: jsHash === vs[0].hash && jsHash === cliHash,
      scriptBytes: code.length / 2, compiledCode: code,
    });
  }
  // JS check of the unapplied hashes too (proves the hashing rule on known values).
  const unappliedCheck = APPLY_ORDER.map((s) => {
    const v = unapplied.validators.find((x) => x.title.startsWith(`${s.module}.${s.validator}.`));
    return { key: s.key, ok: v3Hash(v.compiledCode) === v.hash };
  });
  fs.rmSync(tmp, { recursive: true, force: true });
  return { results, hashes, unappliedCheck };
}

export { isHex28, ZERO28 };
