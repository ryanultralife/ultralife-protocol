/**
 * Post-merge fixes for #26 / #27 / #28. Offline: no network, no signing.
 */

import { describe, it, expect, afterEach } from '@jest/globals';
import { fromText, PROTOCOL_PARAMETERS_DEFAULT, type ProtocolParameters } from '@lucid-evolution/lucid';
import {
  TESTNET_CONFIG,
  NotDeployedError,
  assertDeployedForActions,
  findPlaceholdersForActions,
  parseOutRef,
  applyReferenceScriptEnv,
} from '../config.js';
import { generateId, sha256Hex } from '../builder/ids.js';
import { UltraLifeTxBuilder } from '../builder/index.js';
import { ComposableTxBuilder, MINT_PNFT_RETIRED_MESSAGE } from '../builder/composable.js';
import { validateKoiosOverride } from '../chain/config.js';
import { createEvolutionProvider } from '../chain/lucid-providers.js';
import type { UltraLifeIndexer } from '../indexer/index.js';
import type { UltraLifeConfig } from '../types/index.js';

const offlineParams = PROTOCOL_PARAMETERS_DEFAULT as unknown as ProtocolParameters;
const indexerStub = {} as unknown as UltraLifeIndexer;
const freshConfig = (): UltraLifeConfig => JSON.parse(JSON.stringify(TESTNET_CONFIG)) as UltraLifeConfig;

describe('#28 config wiring fails loudly, never invents values', () => {
  it('mint_pnft_basic requires only the pnft policy and pnft_mint reference script', () => {
    const cfg = freshConfig();
    cfg.contracts.pnft_policy = 'TODO_DEPLOY';
    cfg.referenceScripts.pnft_mint = { txHash: 'TODO', outputIndex: 0 };
    expect(findPlaceholdersForActions(cfg, ['mint_pnft_basic']).sort()).toEqual([
      'contracts.pnft_policy',
      'referenceScripts.pnft_mint',
    ]);
  });

  it('assertDeployedForActions throws NotDeployedError listing every missing key', () => {
    const cfg = freshConfig();
    cfg.contracts.pnft_policy = 'TODO_DEPLOY';
    try {
      assertDeployedForActions(cfg, ['mint_pnft_basic']);
      throw new Error('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(NotDeployedError);
      expect((e as NotDeployedError).missing).toContain('contracts.pnft_policy');
      expect((e as Error).message).toMatch(/PNFT_POLICY/);
    }
  });

  it('parseOutRef accepts <64hex>#<n> and rejects anything else', () => {
    const h = 'ab'.repeat(32);
    expect(parseOutRef(`${h}#3`, 'X')).toEqual({ txHash: h, outputIndex: 3 });
    expect(() => parseOutRef('TODO', 'X')).toThrow(/must be/);
    expect(() => parseOutRef(`${h}`, 'X')).toThrow(/must be/);
    expect(() => parseOutRef(`zz${h.slice(2)}#0`, 'X')).toThrow(/must be/);
  });

  it('REF_SCRIPT_<NAME> env wires a reference script; unset keys stay placeholders', () => {
    const cfg = freshConfig();
    const h = 'cd'.repeat(32);
    applyReferenceScriptEnv(cfg, { REF_SCRIPT_PNFT_MINT: `${h}#1` } as NodeJS.ProcessEnv);
    expect(cfg.referenceScripts.pnft_mint).toEqual({ txHash: h, outputIndex: 1 });
    expect(cfg.referenceScripts.token.txHash).toBe('TODO');
    expect(() =>
      applyReferenceScriptEnv(cfg, { REF_SCRIPT_TOKEN: 'oops' } as NodeJS.ProcessEnv)
    ).toThrow(/REF_SCRIPT_TOKEN/);
  });
});

describe('MintBasic builder', () => {
  it('buildMintPnft on placeholder config throws NotDeployedError (after the Basic-only check)', async () => {
    const cfg = freshConfig();
    cfg.contracts.pnft_policy = 'TODO_DEPLOY';
    const b = new UltraLifeTxBuilder(cfg, indexerStub);
    await b.initialize(offlineParams);
    await expect(b.buildMintPnft({ userAddress: 'addr_test1_placeholder', dnaHash: 'ab' })).rejects.toThrow(/Basic only/);
    await expect(b.buildMintPnft({ userAddress: 'addr_test1_placeholder' })).rejects.toBeInstanceOf(NotDeployedError);
  });
});

describe('composed mint_pnft is retired', () => {
  it('addMintPnft throws and points at build_mint_pnft', () => {
    const b = new ComposableTxBuilder(freshConfig(), indexerStub);
    expect(() => b.addMintPnft({ userAddress: 'addr_test1_x', dnaHash: 'ab', verificationProof: 'cd' } as never)).toThrow(
      MINT_PNFT_RETIRED_MESSAGE
    );
    expect(MINT_PNFT_RETIRED_MESSAGE).toMatch(/build_mint_pnft/);
  });
});

describe('generated ids', () => {
  it('are not hex (so fromHex would throw) and encode as text bytes', () => {
    const id = generateId('offering');
    expect(id).toMatch(/^offering_[0-9a-f]+$/);
    expect(/^[0-9a-fA-F]*$/.test(id)).toBe(false);
    expect(fromText(id)).toBe(Buffer.from(id, 'utf8').toString('hex'));
    expect(fromText(id).length / 2).toBeLessThanOrEqual(64);
  });
  it('are unique across calls', () => {
    const s = new Set(Array.from({ length: 200 }, () => generateId('record')));
    expect(s.size).toBe(200);
  });
  it('sha256Hex is the real SHA-256', () => {
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});

describe('chain provider fixes', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it('KOIOS_URL must be https (http only for localhost) so the token is not sent in clear', () => {
    expect(validateKoiosOverride('https://my.mirror/api/v1/')).toBe('https://my.mirror/api/v1');
    expect(validateKoiosOverride('http://localhost:8080/api/v1')).toBe('http://localhost:8080/api/v1');
    expect(() => validateKoiosOverride('http://koios.example.com/api/v1')).toThrow(/https/);
    expect(() => validateKoiosOverride('not a url')).toThrow(/valid URL/);
  });

  it('Blockfrost fallback base URL includes /v0', () => {
    process.env.CHAIN_PROVIDER = 'blockfrost';
    const p = createEvolutionProvider('preprod', 'preprodTESTKEY') as unknown as { url: string };
    expect(p.url).toBe('https://cardano-preprod.blockfrost.io/api/v0');
  });
});
