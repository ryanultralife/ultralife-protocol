/**
 * UP-9: config format validation, explicit startup validation (#30), and the
 * computed preprod applied hashes (#28). Offline.
 */
import { describe, it, expect } from '@jest/globals';
import { credentialToAddress } from '@lucid-evolution/lucid';
import {
  TESTNET_CONFIG,
  findPlaceholdersForActions,
  loadReferenceScriptEnv,
  validateConfigFormat,
  validateStartupConfig,
} from '../config.js';
import { PREPROD_APPLIED, INCOMPATIBLE_PNFT_POLICIES } from '../deploy/preprod-applied.js';
import { applyPreprodRehearsal } from '../deploy/applied-scripts.js';
import type { UltraLifeConfig } from '../types/index.js';

const fresh = (): UltraLifeConfig => JSON.parse(JSON.stringify(TESTNET_CONFIG)) as UltraLifeConfig;

describe('format validation (#30)', () => {
  it('placeholders are not format errors (they are "not deployed")', () => {
    expect(validateConfigFormat(fresh())).toEqual([]);
  });

  it('rejects a non-hex policy id and a non-bech32 address', () => {
    const c = fresh();
    c.contracts.pnft_policy = 'test_pnft_policy';
    c.contracts.token_policy = 'AB'.repeat(28); // uppercase is rejected too
    c.contracts.marketplace = 'not_an_address';
    expect(validateConfigFormat(c)).toEqual([
      'contracts.pnft_policy must be a 56-hex policy id',
      'contracts.token_policy must be a 56-hex policy id',
      'contracts.marketplace must be a addr_test1 address',
    ]);
  });

  it('accepts a real-format policy id and a preprod script address', () => {
    const c = fresh();
    c.contracts.pnft_policy = PREPROD_APPLIED.scriptHashes.pnft_policy;
    c.contracts.pnft_spend = credentialToAddress('Preprod', { type: 'Script', hash: PREPROD_APPLIED.scriptHashes.pnft_spend });
    expect(validateConfigFormat(c)).toEqual([]);
  });

  it('rejects a mainnet address on preprod', () => {
    const c = fresh();
    c.contracts.treasury = credentialToAddress('Mainnet', { type: 'Key', hash: '0a'.repeat(28) });
    expect(validateConfigFormat(c)).toEqual(['contracts.treasury must be a addr_test1 address']);
  });
});

describe('REF_SCRIPT_* validation is an explicit startup step (#30)', () => {
  it('loadReferenceScriptEnv records a malformed value instead of throwing; the key stays a placeholder', () => {
    const c = fresh();
    const errors: string[] = [];
    expect(() => loadReferenceScriptEnv(c, { REF_SCRIPT_PNFT_MINT: 'TODO' }, errors)).not.toThrow();
    expect(errors).toEqual(['REF_SCRIPT_PNFT_MINT must be "<64-hex txHash>#<outputIndex>"']);
    expect(c.referenceScripts.pnft_mint.txHash).toBe('TODO');
    expect(findPlaceholdersForActions(c, ['mint_pnft_basic'])).toContain('referenceScripts.pnft_mint');
  });

  it('validateStartupConfig throws listing load errors and format errors together', () => {
    const c = fresh();
    c.contracts.pnft_policy = 'nothex';
    expect(() => validateStartupConfig(c, ['REF_SCRIPT_TOKEN must be "<64-hex txHash>#<outputIndex>"'])).toThrow(
      /REF_SCRIPT_TOKEN must be[\s\S]*contracts\.pnft_policy must be a 56-hex policy id/
    );
    expect(() => validateStartupConfig(fresh(), [])).not.toThrow();
  });
});

describe('placeholder guards cover every MCP build_* action (#30)', () => {
  it.each([
    ['accept_offering', ['contracts.marketplace', 'contracts.work_auction', 'contracts.token_policy', 'referenceScripts.marketplace', 'referenceScripts.work_auction']],
    ['add_collective_member', ['contracts.collective', 'referenceScripts.collective']],
    ['transfer_tokens', ['contracts.token_policy', 'contracts.records', 'referenceScripts.token', 'referenceScripts.records']],
    ['purchase_from_pool', ['contracts.treasury', 'contracts.token_policy']],
    ['spend_bucket', ['contracts.spending_bucket', 'contracts.token_policy', 'referenceScripts.spending_bucket']],
    ['transfer_between_buckets', ['contracts.spending_bucket', 'referenceScripts.spending_bucket']],
    ['close_ticket', ['contracts.token_policy', 'contracts.grants', 'contracts.holdings_rd_bucket', 'referenceScripts.grants']],
  ])('%s', (action, missing) => {
    expect(findPlaceholdersForActions(fresh(), [action]).sort()).toEqual([...missing].sort());
  });
});


describe('holdings_rd_bucket placeholder is BLOCKED / not deployable (UP-10)', () => {
  it('defaults to the loud TODO sentinel that isPlaceholder treats as not deployed', () => {
    expect(TESTNET_CONFIG.contracts.holdings_rd_bucket).toBe('TODO_HOLDINGS_RD_BUCKET_NOT_DEPLOYABLE');
    expect(findPlaceholdersForActions(fresh(), ['close_ticket'])).toContain('contracts.holdings_rd_bucket');
  });

  it('a real 56-hex script hash is no longer a placeholder', () => {
    const c = fresh();
    c.contracts.holdings_rd_bucket = 'aa'.repeat(28);
    expect(findPlaceholdersForActions(c, ['close_ticket'])).not.toContain('contracts.holdings_rd_bucket');
    expect(validateConfigFormat(c)).toEqual([]);
  });
});
describe('computed preprod applied hashes come from current source + rehearsal profile (#28)', () => {
  const applied = applyPreprodRehearsal();

  it('pnft_policy / pnft_spend / provenance_anchor match docs/PREPROD_TEST_PLAN.md §7.1', () => {
    expect(applied.pnft_policy.hash).toBe(PREPROD_APPLIED.scriptHashes.pnft_policy);
    expect(applied.pnft_spend.hash).toBe(PREPROD_APPLIED.scriptHashes.pnft_spend);
    expect(applied.provenance_anchor.hash).toBe(PREPROD_APPLIED.scriptHashes.provenance_anchor);
    expect(applied.pnft_policy.bytes).toBe(9981);
    expect(applied.pnft_spend.bytes).toBe(1244);
    expect(applied.provenance_anchor.bytes).toBe(8191);
  });

  it('they are not wired into config (no reference script is deployed)', () => {
    expect(TESTNET_CONFIG.contracts.pnft_policy).not.toBe(PREPROD_APPLIED.scriptHashes.pnft_policy);
    expect(TESTNET_CONFIG.referenceScripts.pnft_mint.txHash).toBe('TODO');
  });

  it('the deployed preprod policy is not the current one and is flagged incompatible', () => {
    expect(Object.keys(INCOMPATIBLE_PNFT_POLICIES)).toEqual(['7c9f5578c7d5815c89af5d4f4635b2aa390e3ed06facdb3ecf9971fc']);
    expect(INCOMPATIBLE_PNFT_POLICIES[applied.pnft_policy.hash]).toBeUndefined();
  });
});
