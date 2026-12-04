/**
 * UP-7: UltraLifeTxBuilder on Lucid-Evolution (offline).
 *
 * Uses Lucid-Evolution's bundled default protocol parameters so no network
 * call is made. Live Koios checks are run separately (see PR).
 * Nothing here signs or submits.
 */

import { describe, it, expect } from '@jest/globals';
import {
  Constr,
  Data,
  PROTOCOL_PARAMETERS_DEFAULT,
  type ProtocolParameters,
  type TxSignBuilder,
} from '@lucid-evolution/lucid';
import { UltraLifeTxBuilder, pnftIdFromSeed } from '../builder/index.js';
import { asUnsignedTx } from '../builder/unsigned-tx.js';
import { TESTNET_CONFIG } from '../config.js';
import type { UltraLifeIndexer } from '../indexer/index.js';

const offlineParams = PROTOCOL_PARAMETERS_DEFAULT as unknown as ProtocolParameters;
const indexerStub = {} as unknown as UltraLifeIndexer;

describe('UltraLifeTxBuilder on Lucid-Evolution', () => {
  it('initialize() succeeds offline with preset protocol parameters', async () => {
    const builder = new UltraLifeTxBuilder(TESTNET_CONFIG, indexerStub);
    await expect(builder.initialize(offlineParams)).resolves.toBeUndefined();
  });

  it('buildMintPnft refuses DNA / higher levels before touching the chain', async () => {
    const builder = new UltraLifeTxBuilder(TESTNET_CONFIG, indexerStub);
    await builder.initialize(offlineParams);
    await expect(
      builder.buildMintPnft({ userAddress: 'addr_test1_placeholder', dnaHash: 'ab' })
    ).rejects.toThrow(/Basic only/);
  });

  it('selectPayer requires initialize()', async () => {
    const builder = new UltraLifeTxBuilder(TESTNET_CONFIG, indexerStub);
    await expect(builder.selectPayer('addr_test1_placeholder')).rejects.toThrow(/not initialized/);
  });
});

describe('asUnsignedTx (MCP unsigned_cbor compatibility)', () => {
  const fake = {
    toCBOR: () => '84a40081825820deadbeef',
    toHash: () => 'ab'.repeat(32),
  } as unknown as TxSignBuilder;

  it('toString() returns the unsigned CBOR hex (lucid-cardano TxComplete contract)', () => {
    const tx = asUnsignedTx(fake);
    expect(tx.toString()).toBe('84a40081825820deadbeef');
    expect(tx.toCBOR()).toBe(tx.toString());
    expect(tx.toHash()).toBe('ab'.repeat(32));
  });

  it('does not expose signing or submit methods', () => {
    const tx = asUnsignedTx(fake) as unknown as Record<string, unknown>;
    expect(tx.sign).toBeUndefined();
    expect(tx.submit).toBeUndefined();
  });
});

describe('Basic pNFT datum encoding (Lucid-Evolution Plutus Data)', () => {
  it('encodes the Basic PnftDatum Constr with indefinite-length arrays', () => {
    const seedTx = 'ab'.repeat(32);
    const pnftId = pnftIdFromSeed(seedTx, 1);
    const none = new Constr(1, []);
    const datum = Data.to(new Constr(0, [
      pnftId,
      'cd'.repeat(28),
      new Constr(0, []),
      none, none, none, none,
      1764800000n,
      none, none, none,
    ]));
    expect(datum.startsWith('d8799f')).toBe(true);
    expect(datum).toContain('5820' + pnftId);
  });
});

import { applyDoubleCborEncoding } from '@lucid-evolution/utils';
import { koiosReferenceScriptToScript } from '../chain/reference-scripts.js';

describe('koiosReferenceScriptToScript', () => {
  // Reference-script bytes as Koios /address_utxos returns them: the compiled
  // Plutus script (flat-encoded) wrapped in one CBOR bytestring.
  const koiosBytes = '46' + '0100002225333001';

  it('double-encodes PlutusV3 reference scripts like Lucid-Evolution', () => {
    const s = koiosReferenceScriptToScript({ hash: 'ab'.repeat(28), type: 'plutusV3', bytes: koiosBytes });
    expect(s?.type).toBe('PlutusV3');
    expect(s?.script).toBe(applyDoubleCborEncoding(koiosBytes));
    // Exactly one more CBOR bytestring wrapper than the Koios bytes.
    expect(s!.script.length).toBeGreaterThan(koiosBytes.length);
    expect(s!.script.endsWith(koiosBytes)).toBe(true);
    // Idempotent: already double-encoded input is unchanged.
    expect(koiosReferenceScriptToScript({ hash: 'ab'.repeat(28), type: 'plutusV3', bytes: s!.script })?.script).toBe(s!.script);
  });

  it('returns undefined when Koios omits the script bytes (tx_info) or type is native', () => {
    expect(koiosReferenceScriptToScript({ hash: 'ab'.repeat(28), type: 'plutusV3', bytes: '' })).toBeUndefined();
    expect(koiosReferenceScriptToScript({ hash: 'ab'.repeat(28), type: 'native', bytes: koiosBytes })).toBeUndefined();
    expect(koiosReferenceScriptToScript(null)).toBeUndefined();
  });
});

describe('owner payment key hash derivation', () => {
  it('returns the 28-byte payment credential hex of a preprod address', () => {
    const builder = new UltraLifeTxBuilder(TESTNET_CONFIG, indexerStub) as unknown as {
      addressToKeyHash(a: string): string;
    };
    // Public preprod address that holds the Basic pNFT (docs/TESTNET_STATUS.md).
    const pkh = builder.addressToKeyHash(
      'addr_test1qq7h5wjmrzndkgh72yccequa8hmmyl4zvun69s9f0tkkjj5e26dxj5xkkwfd3we2lak2wnn7f7rskcz97phn7wt3ly0qtvtzzc'
    );
    expect(pkh).toMatch(/^[0-9a-f]{56}$/);
  });
});
