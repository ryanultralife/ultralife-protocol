/**
 * Shared UltraLife blockchain configuration (preprod).
 *
 * Extracted from the service entry point so BOTH the MCP server (src/index.ts)
 * and the web /build endpoint (src/web/build.ts) consume one source of truth.
 * Importing this module has NO side effects (unlike src/index.ts, which starts
 * a server on import).
 *
 * Every address / reference script is overridable via env var. Until the
 * protocol contracts are deployed (aiken build + deploy-reference-scripts),
 * the placeholders below mean tx building will fail with a clear error — see
 * `findPlaceholders()`.
 */

import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { getAddressDetails } from '@lucid-evolution/lucid';
import type { UltraLifeConfig } from './types/index.js';

export const TESTNET_CONFIG: UltraLifeConfig = {
  network: 'preprod',
  blockfrostApiKey: process.env.BLOCKFROST_API_KEY || 'your_api_key_here',

  // Pilot default: settle in plain tADA (receipt datum inline on the payment
  // output — no protocol contracts required). Set SETTLEMENT_UNIT to the ULTRA
  // token's full asset unit (policyIdHex+assetNameHex) after the token policy
  // is deployed via the parameterization ceremony.
  settlementUnit: process.env.SETTLEMENT_UNIT || 'lovelace',

  contracts: {
    // Identity
    pnft_policy: process.env.PNFT_POLICY || 'TODO_DEPLOY',
    pnft_spend: process.env.PNFT_SPEND || 'addr_test1TODO',
    recovery: process.env.RECOVERY || 'addr_test1TODO',

    // Token
    token_policy: process.env.TOKEN_POLICY || 'TODO_DEPLOY',
    token_spend: process.env.TOKEN_SPEND || 'addr_test1TODO',
    treasury: process.env.TREASURY || 'addr_test1TODO',

    // Marketplace
    marketplace: process.env.MARKETPLACE || 'addr_test1TODO',
    work_auction: process.env.WORK_AUCTION || 'addr_test1TODO',

    // Records & Registry
    records: process.env.RECORDS || 'addr_test1TODO',
    registry: process.env.REGISTRY || 'addr_test1TODO',
    memory: process.env.MEMORY || 'addr_test1TODO',

    // Bioregion & Land
    bioregion: process.env.BIOREGION || 'addr_test1TODO',
    land_rights: process.env.LAND_RIGHTS || 'addr_test1TODO',
    commons: process.env.COMMONS || 'addr_test1TODO',

    // Staking & Governance
    stake_pool: process.env.STAKE_POOL || 'addr_test1TODO',
    governance: process.env.GOVERNANCE || 'addr_test1TODO',
    ubi: process.env.UBI || 'addr_test1TODO',

    // Impact
    impact: process.env.IMPACT || 'addr_test1TODO',
    impact_market: process.env.IMPACT_MARKET || 'addr_test1TODO',
    asset_impact: process.env.ASSET_IMPACT || 'addr_test1TODO',
    remediation: process.env.REMEDIATION || 'addr_test1TODO',
    preservation: process.env.PRESERVATION || 'addr_test1TODO',

    // Collectives & Care
    collective: process.env.COLLECTIVE || 'addr_test1TODO',
    care: process.env.CARE || 'addr_test1TODO',

    // Infrastructure
    energy: process.env.ENERGY || 'addr_test1TODO',
    grants: process.env.GRANTS || 'addr_test1TODO',
    genesis: process.env.GENESIS || 'addr_test1TODO',

    // Hydra
    spending_bucket: process.env.SPENDING_BUCKET || 'addr_test1TODO',
    ultralife_validator: process.env.ULTRALIFE_VALIDATOR || 'addr_test1TODO',
    fee_pool: process.env.FEE_POOL || 'addr_test1TODO',
    // Holdings R&D destination (script hash), not a Mechanical Battery address.
    // Starts with TODO so isPlaceholder / findPlaceholdersForActions treat it as
    // BLOCKED / not deployable. Do not set this to a single admin or founder key.
    holdings_rd_bucket: process.env.HOLDINGS_RD_BUCKET || 'TODO_HOLDINGS_RD_BUCKET_NOT_DEPLOYABLE',
  },

  referenceScripts: {
    // Identity
    pnft_mint: { txHash: 'TODO', outputIndex: 0 },
    pnft_spend: { txHash: 'TODO', outputIndex: 0 },
    recovery: { txHash: 'TODO', outputIndex: 0 },

    // Token
    token: { txHash: 'TODO', outputIndex: 0 },
    treasury: { txHash: 'TODO', outputIndex: 0 },

    // Marketplace
    marketplace: { txHash: 'TODO', outputIndex: 0 },
    work_auction: { txHash: 'TODO', outputIndex: 0 },

    // Records & Registry
    records: { txHash: 'TODO', outputIndex: 0 },
    registry: { txHash: 'TODO', outputIndex: 0 },
    memory: { txHash: 'TODO', outputIndex: 0 },

    // Bioregion & Land
    bioregion: { txHash: 'TODO', outputIndex: 0 },
    land_rights: { txHash: 'TODO', outputIndex: 0 },
    commons: { txHash: 'TODO', outputIndex: 0 },

    // Staking & Governance
    stake_pool: { txHash: 'TODO', outputIndex: 0 },
    governance: { txHash: 'TODO', outputIndex: 0 },
    ubi: { txHash: 'TODO', outputIndex: 0 },

    // Impact
    impact: { txHash: 'TODO', outputIndex: 0 },
    impact_market: { txHash: 'TODO', outputIndex: 0 },
    asset_impact: { txHash: 'TODO', outputIndex: 0 },
    remediation: { txHash: 'TODO', outputIndex: 0 },
    preservation: { txHash: 'TODO', outputIndex: 0 },

    // Collectives & Care
    collective: { txHash: 'TODO', outputIndex: 0 },
    care: { txHash: 'TODO', outputIndex: 0 },

    // Infrastructure
    energy: { txHash: 'TODO', outputIndex: 0 },
    grants: { txHash: 'TODO', outputIndex: 0 },
    genesis: { txHash: 'TODO', outputIndex: 0 },

    // Hydra
    spending_bucket: { txHash: 'TODO', outputIndex: 0 },
    ultralife_validator: { txHash: 'TODO', outputIndex: 0 },
    fee_pool: { txHash: 'TODO', outputIndex: 0 },
  },
};

/**
 * The contracts/reference scripts each ACTION TYPE actually touches, mirrored
 * from ComposableTxBuilder.processAction (composable.ts). Keyed by action type
 * rather than bundle name so the guard covers every bundle automatically —
 * a static per-bundle map proved incomplete (e.g. mint_pnft also pays welcome
 * tokens from token_policy and outputs to pnft_spend).
 */
export const ACTION_REQUIREMENTS: Record<string, { contracts: string[]; refScripts: string[] }> = {
  transfer: { contracts: ['token_policy', 'records'], refScripts: ['token', 'records'] },
  mint_pnft: { contracts: ['pnft_policy', 'pnft_spend', 'token_policy'], refScripts: ['pnft_mint'] },
  // UltraLifeTxBuilder.buildMintPnft (MintBasic, the only supported mint path):
  // needs the applied pnft policy id and the pnft_mint reference script only.
  mint_pnft_basic: { contracts: ['pnft_policy'], refScripts: ['pnft_mint'] },
  record_impact: { contracts: ['impact'], refScripts: ['impact'] },
  // UltraLifeTxBuilder methods behind the MCP build_* tools (src/builder/index.ts).
  accept_offering: { contracts: ['marketplace', 'work_auction', 'token_policy'], refScripts: ['marketplace', 'work_auction'] },
  add_collective_member: { contracts: ['collective'], refScripts: ['collective'] },
  transfer_tokens: { contracts: ['token_policy', 'records'], refScripts: ['token', 'records'] },
  purchase_from_pool: { contracts: ['treasury', 'token_policy'], refScripts: [] },
  spend_bucket: { contracts: ['spending_bucket', 'token_policy'], refScripts: ['spending_bucket'] },
  transfer_between_buckets: { contracts: ['spending_bucket'], refScripts: ['spending_bucket'] },
  claim_grant: { contracts: ['token_policy'], refScripts: ['grants'] },
  // Design/Machine close pays holdings_rd_bucket. The default TODO_* sentinel is not deployable.
  close_ticket: { contracts: ['token_policy', 'grants', 'holdings_rd_bucket'], refScripts: ['grants'] },
  create_bucket: { contracts: ['spending_bucket', 'token_policy'], refScripts: ['spending_bucket'] },
  fund_bucket: { contracts: ['spending_bucket'], refScripts: ['spending_bucket'] },
  create_offering: { contracts: ['marketplace'], refScripts: ['marketplace'] },
  claim_ubi: { contracts: ['token_policy', 'ubi'], refScripts: ['ubi'] },
  create_collective: { contracts: ['collective'], refScripts: ['collective'] },
};

/**
 * Returns the list of still-placeholder dependencies for a set of action types,
 * or [] if everything required is populated. A non-empty result means the chain
 * isn't deployed/configured for these actions yet.
 */
export function findPlaceholdersForActions(cfg: UltraLifeConfig, actionTypes: string[]): string[] {
  const missing = new Set<string>();
  const contracts = cfg.contracts as unknown as Record<string, string>;
  const refScripts = cfg.referenceScripts as unknown as Record<string, { txHash: string }>;
  const lovelaceMode = (cfg.settlementUnit ?? 'lovelace') === 'lovelace';
  for (const type of actionTypes) {
    // In lovelace (pilot) mode a transfer is a plain payment with an inline
    // receipt datum — no token policy, no records contract, no scripts.
    if (type === 'transfer' && lovelaceMode) continue;
    const req = ACTION_REQUIREMENTS[type];
    if (!req) continue; // unknown action — let the builder surface its own error
    for (const c of req.contracts) {
      const v = contracts[c];
      if (!v || v.startsWith('TODO') || v.endsWith('TODO')) missing.add(`contracts.${c}`);
    }
    for (const r of req.refScripts) {
      const v = refScripts[r];
      if (!v || !v.txHash || v.txHash === 'TODO') missing.add(`referenceScripts.${r}`);
    }
  }
  return [...missing];
}

/**
 * Throws a clear error (naming every missing config key) if any contract or
 * reference script the given actions need is still a placeholder. Builders call
 * this so an undeployed config fails loudly instead of deep inside Lucid with
 * "Odd number of digits" or a provider 404. Never fills in a value.
 */
export class NotDeployedError extends Error {
  readonly missing: string[];
  constructor(actions: string[], missing: string[]) {
    super(
      `Protocol not deployed/configured for [${actions.join(', ')}]. ` +
        `Still unset: ${missing.join(', ')}. ` +
        `Set the matching env vars (PNFT_POLICY, REF_SCRIPT_<NAME>=<txhash>#<index>, ...) ` +
        `or provide deployment.json from a real deployment.`
    );
    this.name = 'NotDeployedError';
    this.missing = missing;
  }
}

export function assertDeployedForActions(cfg: UltraLifeConfig, actionTypes: string[]): void {
  const missing = findPlaceholdersForActions(cfg, actionTypes);
  if (missing.length) throw new NotDeployedError(actionTypes, missing);
}

// =============================================================================
// REFERENCE SCRIPT ENV OVERRIDES
// =============================================================================
//
// Every address already has an env override. Reference-script out-refs did not,
// so a real deployment could only be wired in through deployment.json. Support
//   REF_SCRIPT_<NAME>=<64-hex tx hash>#<output index>
// where <NAME> is the referenceScripts key upper-cased (PNFT_MINT, TOKEN, ...).
// A malformed value is recorded at import (the key stays a placeholder, so
// builders still fail loudly) and reported by validateStartupConfig(), which
// the MCP server and the web server call at startup. Importing this module no
// longer throws. Values come only from the operator's environment.

export function parseOutRef(raw: string, name: string): { txHash: string; outputIndex: number } {
  const m = /^([0-9a-fA-F]{64})#(\d{1,5})$/.exec(raw.trim());
  if (!m) throw new Error(`${name} must be "<64-hex txHash>#<outputIndex>"`);
  return { txHash: m[1].toLowerCase(), outputIndex: Number(m[2]) };
}

export function applyReferenceScriptEnv(
  cfg: UltraLifeConfig,
  env: NodeJS.ProcessEnv = process.env
): void {
  const refs = cfg.referenceScripts as unknown as Record<string, { txHash: string; outputIndex: number }>;
  for (const key of Object.keys(refs)) {
    const envName = `REF_SCRIPT_${key.toUpperCase()}`;
    const raw = env[envName];
    if (raw && raw.trim()) refs[key] = parseOutRef(raw, envName);
  }
}

/** Config problems found while loading env at import; surfaced at startup. */
export const CONFIG_LOAD_ERRORS: string[] = [];

/** Like applyReferenceScriptEnv, but records malformed values instead of throwing. */
export function loadReferenceScriptEnv(
  cfg: UltraLifeConfig,
  env: NodeJS.ProcessEnv = process.env,
  errors: string[] = CONFIG_LOAD_ERRORS
): void {
  const refs = cfg.referenceScripts as unknown as Record<string, { txHash: string; outputIndex: number }>;
  for (const key of Object.keys(refs)) {
    const envName = `REF_SCRIPT_${key.toUpperCase()}`;
    const raw = env[envName];
    if (!raw || !raw.trim()) continue;
    try {
      refs[key] = parseOutRef(raw, envName);
    } catch (e) {
      errors.push((e as Error).message);
    }
  }
}

loadReferenceScriptEnv(TESTNET_CONFIG);

// =============================================================================
// FORMAT VALIDATION
// =============================================================================

/** contracts.* keys that hold a policy id (28-byte hex). All others are addresses. */
export const POLICY_ID_KEYS = ['pnft_policy', 'token_policy', 'holdings_rd_bucket'] as const;

const HEX56 = /^[0-9a-f]{56}$/;

function isValidAddress(addr: string, network: UltraLifeConfig['network']): boolean {
  try {
    const d = getAddressDetails(addr);
    const testnet = network !== 'mainnet';
    return !!d.paymentCredential && (testnet ? addr.startsWith('addr_test1') : addr.startsWith('addr1'));
  } catch {
    return false;
  }
}

/**
 * Format problems in configured (non-placeholder) values: policy ids must be
 * 56 lowercase hex; script/contract addresses must be bech32 Shelley
 * addresses for the configured network. Placeholders are not errors here;
 * they are reported by findPlaceholdersForActions / assertDeployedForActions.
 */
export function validateConfigFormat(cfg: UltraLifeConfig): string[] {
  const errors: string[] = [];
  const contracts = cfg.contracts as unknown as Record<string, string>;
  for (const [key, v] of Object.entries(contracts)) {
    if (isPlaceholder(v)) continue;
    if ((POLICY_ID_KEYS as readonly string[]).includes(key)) {
      if (!HEX56.test(v)) errors.push(`contracts.${key} must be a 56-hex policy id`);
    } else if (!isValidAddress(v, cfg.network)) {
      errors.push(`contracts.${key} must be a ${cfg.network === 'mainnet' ? 'addr1' : 'addr_test1'} address`);
    }
  }
  const refs = cfg.referenceScripts as unknown as Record<string, { txHash: string; outputIndex: number }>;
  for (const [key, r] of Object.entries(refs)) {
    if (!r || r.txHash === 'TODO') continue;
    if (!/^[0-9a-f]{64}$/.test(r.txHash) || !Number.isInteger(r.outputIndex) || r.outputIndex < 0) {
      errors.push(`referenceScripts.${key} must be <64-hex txHash>#<outputIndex>`);
    }
  }
  return errors;
}

/**
 * Explicit startup step: throws once, listing every malformed REF_SCRIPT_*
 * value and every badly formatted contract value. Placeholders (not deployed)
 * are allowed at startup; builders refuse them per action.
 */
export function validateStartupConfig(cfg: UltraLifeConfig = TESTNET_CONFIG, loadErrors: string[] = CONFIG_LOAD_ERRORS): void {
  const errors = [...loadErrors, ...validateConfigFormat(cfg)];
  if (errors.length) throw new Error(`Invalid UltraLife config:\n  - ${errors.join('\n  - ')}`);
}

// =============================================================================
// DEPLOYMENT OVERLAY
// =============================================================================
//
// `npm run deploy-scripts` (deploy-reference-scripts.ts) writes deployment.json:
//   { network, policyIds: {name->id}, addresses: {name->addr},
//     referenceScripts: {name->{txHash,outputIndex}} }
// where `name` is the validator short name (pnft, token, records, ...).
//
// Overlay those onto TESTNET_CONFIG so /build uses real on-chain locations.
// Precedence: explicit env var > deployment.json > placeholder. We only
// overwrite values that are still placeholders, so an env override always wins.

interface DeploymentJson {
  network?: string;
  policyIds?: Record<string, string>;
  addresses?: Record<string, string>;
  referenceScripts?: Record<string, { txHash: string; outputIndex: number }>;
}

// Validator short name -> config.contracts policy-id field.
const POLICY_KEY: Record<string, string> = { token: 'token_policy', pnft: 'pnft_policy' };
// Validator short name -> config.contracts spend-address field (default: same name).
const ADDRESS_KEY: Record<string, string> = { token: 'token_spend', pnft: 'pnft_spend' };
// Validator short name -> config.referenceScripts field (default: same name).
const REFSCRIPT_KEY: Record<string, string> = { pnft: 'pnft_mint' };

function isPlaceholder(v: string | undefined): boolean {
  return !v || v.startsWith('TODO') || v.endsWith('TODO');
}

function loadDeployment(): DeploymentJson | null {
  const candidates: string[] = [];
  // NOTE: CONTRACTS_DEPLOYMENT_PATH, not DEPLOYMENT_PATH — the latter already
  // means the SEED-DATA deployment.json (scripts/deployment.json) in index.ts
  // and web/routes.ts. Two different files that share a name.
  if (process.env.CONTRACTS_DEPLOYMENT_PATH) candidates.push(process.env.CONTRACTS_DEPLOYMENT_PATH);
  candidates.push(path.resolve(process.cwd(), 'deployment.json'));
  candidates.push(path.resolve(process.cwd(), '..', 'deployment.json'));
  try {
    const here = path.dirname(fileURLToPath(import.meta.url)); // dist/ or src/
    candidates.push(path.resolve(here, '..', '..', 'deployment.json')); // repo root
    candidates.push(path.resolve(here, '..', '..', '..', 'deployment.json'));
  } catch {
    /* import.meta unavailable — ignore */
  }
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf-8')) as DeploymentJson;
    } catch {
      /* unreadable/invalid — try next */
    }
  }
  return null;
}

function overlayDeployment(cfg: UltraLifeConfig, dep: DeploymentJson): void {
  const contracts = cfg.contracts as unknown as Record<string, string>;
  const refs = cfg.referenceScripts as unknown as Record<string, { txHash: string; outputIndex: number }>;

  for (const [name, pid] of Object.entries(dep.policyIds || {})) {
    const key = POLICY_KEY[name] ?? `${name}_policy`;
    if (key in contracts && isPlaceholder(contracts[key])) contracts[key] = pid;
  }
  for (const [name, addr] of Object.entries(dep.addresses || {})) {
    const key = ADDRESS_KEY[name] ?? name;
    if (key in contracts && isPlaceholder(contracts[key])) contracts[key] = addr;
  }
  for (const [name, ref] of Object.entries(dep.referenceScripts || {})) {
    const key = REFSCRIPT_KEY[name] ?? name;
    const cur = refs[key];
    if (key in refs && (!cur || !cur.txHash || cur.txHash === 'TODO')) {
      refs[key] = { txHash: ref.txHash, outputIndex: ref.outputIndex };
    }
  }
}

// Apply at module load so every importer of TESTNET_CONFIG sees deployed values.
const _deployment = loadDeployment();
if (_deployment) {
  overlayDeployment(TESTNET_CONFIG, _deployment);
  console.log(`[config] deployment.json loaded (network=${_deployment.network ?? '?'}); on-chain locations active.`);
}
