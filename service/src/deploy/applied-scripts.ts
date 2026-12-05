/**
 * Re-apply the preprod rehearsal parameters to the committed plutus.json and
 * return the applied pnft_policy / pnft_spend / provenance_anchor scripts.
 *
 * Pure and offline (Lucid-Evolution UPLC apply). Used by tests and by the
 * MintBasic evaluation harness to prove that the hashes in
 * ./preprod-applied.ts come from current source + the committed profile.
 */
import fs from 'fs';
import path from 'path';
import { Constr, applyParamsToScript, validatorToScriptHash } from '@lucid-evolution/lucid';
import type { Script } from '@lucid-evolution/lucid';

export interface AppliedScript {
  script: Script;
  hash: string;
  /** Applied flat program size in bytes. */
  bytes: number;
}

interface Blueprint {
  validators: Array<{ title: string; compiledCode: string }>;
}

export function repoRoot(from: string = process.cwd()): string {
  let dir = path.resolve(from);
  for (let i = 0; i < 6; i++) {
    if (fs.existsSync(path.join(dir, 'plutus.json')) && fs.existsSync(path.join(dir, 'aiken.toml'))) return dir;
    dir = path.dirname(dir);
  }
  throw new Error('repo root (plutus.json + aiken.toml) not found');
}

function compiled(bp: Blueprint, title: string): string {
  const v = bp.validators.find((x) => x.title === title);
  if (!v) throw new Error(`validator ${title} not in plutus.json`);
  return v.compiledCode;
}

function applied(code: string, params: unknown[]): AppliedScript {
  const script: Script = { type: 'PlutusV3', script: applyParamsToScript(code, params as never) };
  // applyParamsToScript returns the CBOR-wrapped program; strip the
  // bytestring header to report the flat size.
  const hex = script.script;
  const hdr = hex.startsWith('59') ? 6 : hex.startsWith('58') ? 4 : 2;
  return { script, hash: validatorToScriptHash(script), bytes: (hex.length - hdr) / 2 };
}

export function applyPreprodRehearsal(root: string = repoRoot()): {
  pnft_policy: AppliedScript;
  pnft_spend: AppliedScript;
  provenance_anchor: AppliedScript;
} {
  const bp = JSON.parse(fs.readFileSync(path.join(root, 'plutus.json'), 'utf8')) as Blueprint;
  const profile = JSON.parse(
    fs.readFileSync(path.join(root, 'scripts/preprod-rehearsal/rehearsal-params.preprod.json'), 'utf8')
  );
  const p = profile.pnft as { bioregion_registry: string; dna_oracle: string[]; oracle_threshold: number };
  const pnftConfig = new Constr(0, [p.bioregion_registry, p.dna_oracle, BigInt(p.oracle_threshold)]);
  const pnft_policy = applied(compiled(bp, 'pnft.pnft_policy.mint'), [pnftConfig]);
  const pnft_spend = applied(compiled(bp, 'pnft.pnft_spend.spend'), [pnftConfig]);
  if (profile.provenance_anchor?.pnft_policy !== '@pnft_policy') {
    throw new Error('profile provenance_anchor.pnft_policy must be @pnft_policy');
  }
  const provenance_anchor = applied(compiled(bp, 'provenance_anchor.provenance_anchor.spend'), [pnft_policy.hash]);
  return { pnft_policy, pnft_spend, provenance_anchor };
}
