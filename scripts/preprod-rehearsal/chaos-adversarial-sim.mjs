#!/usr/bin/env node
/**
 * UltraLife Protocol — Chaos & Adversarial Transaction-Level Simulation Suite
 * (5/10/25-year stress test across pnft, provenance_anchor, records, memory).
 *
 * SAFETY & HONESTY
 *   - Builds UNSIGNED CBOR only. Never holds keys, never signs.
 *   - Refuses to run if WALLET_SEED_PHRASE is set, or if NETWORK !== 'preprod'.
 *   - Evaluates against compiled Plutus V3 scripts via local `aiken tx simulate`
 *     with SYNTHETIC UTxOs and actors. Nothing touches live preprod or mainnet.
 *   - records and memory script hashes are REHEARSAL-ONLY (UNDECIDED params).
 *   - Every case records whether the validator HELD (rejected the attack at
 *     phase-2) or surfaced a REAL FINDING (accepted the adversarial tx).
 */
import fs from 'fs';
import {
  enforceSafetyGuards,
  loadRehearsalScripts,
  enterpriseAddr,
  makeSyntheticUtxo,
  newOfflineBuilder,
  simulateTx,
  parseTx,
  toMeshUtxo,
  shortSimError,
  gitSha,
  slotToMs,
  DEFAULT_VALIDITY_SLOTS,
  DUMMY_EX_UNITS,
} from './lib/sim-harness.mjs';
import { toCborHex, utf8Hex } from './lib/plutus-data.mjs';
import * as P from './lib/provenance-offchain.mjs';
import * as RM from './lib/records-memory-offchain.mjs';

enforceSafetyGuards();

const argv = process.argv.slice(2);
const arg = (name, dflt) => {
  const eq = argv.find((a) => a.startsWith(`--${name}=`));
  if (eq) return eq.slice(name.length + 3);
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : dflt;
};
const flag = (name) => argv.includes(`--${name}`);
const MODE = arg('mode', 'offline-sim');
const JSON_OUT = flag('json');

if (MODE !== 'offline-sim') {
  console.error(`Unsupported --mode ${MODE}. Use --mode=offline-sim.`);
  process.exit(2);
}

const log = (...a) => { if (!JSON_OUT) console.log(...a); };

const ZERO28 = '00'.repeat(28);
const OWNER_VKH = '0a'.repeat(28);
const ATTACKER_VKH = '0b'.repeat(28);
const ISSUER_VKH = '0c'.repeat(28);
const DELEGATE_VKH = '0d'.repeat(28);
const SYNTH_SUBJECT = utf8Hex('chaos_subject_01');
const SYNTH_BIOREGION = utf8Hex('chaos_bioregion_01');
const SYNTH_SUBSTRATE = '5b'.repeat(32);
const SYNTH_CONTENT = 'c4'.repeat(32);
const SYNTH_CONTENT_HIJACK = 'ee'.repeat(32);

async function run() {
  const { scripts } = await loadRehearsalScripts();
  const baseSlot = 140_000_000;
  const loSlot = baseSlot;
  const hiSlot = baseSlot + DEFAULT_VALIDITY_SLOTS;
  const loMs = slotToMs(loSlot);
  const hiMs = slotToMs(hiSlot);

  const ownerAddr = await enterpriseAddr(OWNER_VKH, false);
  const attackerAddr = await enterpriseAddr(ATTACKER_VKH, false);
  const issuerAddr = await enterpriseAddr(ISSUER_VKH, false);
  const provAddr = await enterpriseAddr(scripts.provenance_anchor.hash, true);
  const recordsAddr = await enterpriseAddr(scripts.records.hash, true);
  const memoryAddr = await enterpriseAddr(scripts.memory.hash, true);

  const pnftPolicy = scripts.pnft_policy.hash;
  const pnftCbor = scripts.pnft_policy.meshCbor;
  const provHash = scripts.provenance_anchor.hash;
  const provCbor = scripts.provenance_anchor.meshCbor;
  const recHash = scripts.records.hash;
  const recCbor = scripts.records.meshCbor;
  const memCbor = scripts.memory.meshCbor;

  const mkAda = (txByte, idx, addr, ada = 25_000_000n) =>
    makeSyntheticUtxo({ txHash: txByte.repeat(32), index: idx, address: addr, lovelace: ada });

  const report = {
    suite: 'chaos-adversarial-sim',
    mode: MODE,
    network: 'preprod-offline-sim',
    gitSha: gitSha(),
    startedAt: new Date().toISOString(),
    rehearsalOnlyNotice:
      'records and memory script hashes are REHEARSAL-ONLY (UNDECIDED params). All UTxOs and actors are synthetic. No live preprod txs.',
    cases: [],
    findings: [],
  };

  log('== CHAOS / ADVERSARIAL TX-LEVEL SUITE (pnft, provenance_anchor, records, memory) ==');
  log(`  pnft_policy:       ${pnftPolicy} (${scripts.pnft_policy.bytes} B)`);
  log(`  provenance_anchor: ${provHash} (${scripts.provenance_anchor.bytes} B)`);
  log(`  records:           ${recHash} (${scripts.records.bytes} B) [REHEARSAL-ONLY]`);
  log(`  memory:            ${scripts.memory.hash} (${scripts.memory.bytes} B) [REHEARSAL-ONLY]`);
  log('');

  let heldCount = 0;
  let findingCount = 0;
  let unexpectedCount = 0;

  /**
   * Run one adversarial mutation.
   * expectedOutcome:
   *   - 'REJECTED' : validator should reject at phase-2 (defense holds)
   *   - 'FINDING'  : known/discovered protocol flaw where validator ACCEPTS the attack
   */
  async function chaosCase({ id, validator, label, expectedOutcome, location, impact, utxos, build }) {
    let txHex = null;
    let buildErr = null;
    let sim = null;
    try {
      txHex = await build();
      sim = await simulateTx(txHex, utxos);
    } catch (e) {
      buildErr = e.message || String(e);
    }

    let status;
    if (buildErr) {
      status = 'BUILD_ERROR';
      unexpectedCount++;
    } else if (!sim.accepted && expectedOutcome === 'REJECTED') {
      status = 'HOLD';
      heldCount++;
    } else if (sim.accepted && expectedOutcome === 'FINDING') {
      status = 'FINDING';
      findingCount++;
      report.findings.push({ id, validator, label, location, impact, sizeBytes: txHex.length / 2, exUnits: sim.exUnits });
    } else if (sim.accepted && expectedOutcome === 'REJECTED') {
      status = 'NEW_FINDING';
      findingCount++;
      unexpectedCount++;
      report.findings.push({ id, validator, label, location, impact: 'UNEXPECTED ACCEPTANCE', sizeBytes: txHex.length / 2, exUnits: sim.exUnits });
    } else {
      status = 'UNEXPECTED_REJECT';
      unexpectedCount++;
    }

    report.cases.push({
      id,
      validator,
      label,
      expectedOutcome,
      status,
      built: !!txHex,
      sizeBytes: txHex ? txHex.length / 2 : null,
      accepted: sim ? sim.accepted : false,
      location: location || null,
      impact: impact || null,
      error: buildErr || (sim && !sim.accepted ? shortSimError(sim) : undefined),
    });

    if (status === 'HOLD') {
      log(`HOLD     [${id}] (${validator}) ${label}  — phase-2 rejected (${txHex.length / 2} B)`);
    } else if (status === 'FINDING') {
      log(`FINDING  [${id}] (${validator}) ${label}  — ACCEPTED BY VALIDATOR (${txHex.length / 2} B) @ ${location}`);
    } else {
      log(`${status} [${id}] (${validator}) ${label}  — ${buildErr || shortSimError(sim)}`);
    }
  }

  // Create two authentic synthetic pNFTs (owner + attacker) for cross-validator tests
  const ownerSeed = { txHash: 'a1'.repeat(32), index: 0 };
  const ownerPnftId = P.pnftIdFromSeed(ownerSeed);
  const ownerPnftUtxo = await makeSyntheticUtxo({
    txHash: 'a1'.repeat(32),
    index: 9,
    address: ownerAddr,
    lovelace: 3_000_000n,
    assets: [{ policy: pnftPolicy, name: ownerPnftId, qty: 1n }],
    datumCbor: toCborHex(P.pnftBasicDatum({ pnftId: ownerPnftId, ownerVkh: OWNER_VKH, createdAt: loMs })),
  });

  const attackerSeed = { txHash: 'a2'.repeat(32), index: 0 };
  const attackerPnftId = P.pnftIdFromSeed(attackerSeed);
  const attackerPnftUtxo = await makeSyntheticUtxo({
    txHash: 'a2'.repeat(32),
    index: 9,
    address: attackerAddr,
    lovelace: 3_000_000n,
    assets: [{ policy: pnftPolicy, name: attackerPnftId, qty: 1n }],
    datumCbor: toCborHex(P.pnftBasicDatum({ pnftId: attackerPnftId, ownerVkh: ATTACKER_VKH, createdAt: loMs })),
  });

  // ===========================================================================
  // 1. pnft.ak chaos
  // ===========================================================================
  log('--- 1. pnft.ak chaos ---');

  // CHAOS-PNFT-01: Output theft (owner signs, minted pNFT sent to attacker address)
  {
    const seed = { txHash: 'b1'.repeat(32), index: 0 };
    const pid = P.pnftIdFromSeed(seed);
    const utxos = [await mkAda('b1', 0, ownerAddr, 30_000_000n), await mkAda('b1', 1, ownerAddr, 10_000_000n)];
    await chaosCase({
      id: 'CHAOS-PNFT-01',
      validator: 'pnft',
      label: 'MintBasic output theft (sending minted pNFT to stranger address)',
      expectedOutcome: 'REJECTED',
      utxos,
      build: async () => {
        const tb = await newOfflineBuilder(utxos);
        const datum = toCborHex(P.pnftBasicDatum({ pnftId: pid, ownerVkh: OWNER_VKH, createdAt: loMs }));
        tb.txIn(seed.txHash, seed.index, utxos[0].output.amount, ownerAddr);
        tb.mintPlutusScriptV3().mint('1', pnftPolicy, pid).mintingScript(pnftCbor)
          .mintRedeemerValue(toCborHex(P.pnftMintBasicRedeemer({ ownerVkh: OWNER_VKH, seed })), 'CBOR', DUMMY_EX_UNITS);
        tb.txOut(attackerAddr, [{ unit: 'lovelace', quantity: '3000000' }, { unit: pnftPolicy + pid, quantity: '1' }])
          .txOutInlineDatumValue(datum, 'CBOR');
        tb.txInCollateral(utxos[1].input.txHash, utxos[1].input.outputIndex, utxos[1].output.amount, ownerAddr);
        tb.requiredSignerHash(OWNER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
        tb.changeAddress(ownerAddr).selectUtxosFrom(utxos);
        return tb.complete();
      },
    });
  }

  // CHAOS-PNFT-02: Level escalation (MintBasic with level = Standard)
  {
    const seed = { txHash: 'b2'.repeat(32), index: 0 };
    const pid = P.pnftIdFromSeed(seed);
    const utxos = [await mkAda('b2', 0, ownerAddr, 30_000_000n), await mkAda('b2', 1, ownerAddr, 10_000_000n)];
    await chaosCase({
      id: 'CHAOS-PNFT-02',
      validator: 'pnft',
      label: 'MintBasic level escalation (level = Standard without DNA oracle)',
      expectedOutcome: 'REJECTED',
      utxos,
      build: async () => {
        const tb = await newOfflineBuilder(utxos);
        const datum = toCborHex(RM.pnftCustomDatum({
          pnftId: pid, ownerVkh: OWNER_VKH, level: RM.VerificationLevel.Standard, createdAt: loMs,
        }));
        tb.txIn(seed.txHash, seed.index, utxos[0].output.amount, ownerAddr);
        tb.mintPlutusScriptV3().mint('1', pnftPolicy, pid).mintingScript(pnftCbor)
          .mintRedeemerValue(toCborHex(P.pnftMintBasicRedeemer({ ownerVkh: OWNER_VKH, seed })), 'CBOR', DUMMY_EX_UNITS);
        tb.txOut(ownerAddr, [{ unit: 'lovelace', quantity: '3000000' }, { unit: pnftPolicy + pid, quantity: '1' }])
          .txOutInlineDatumValue(datum, 'CBOR');
        tb.txInCollateral(utxos[1].input.txHash, utxos[1].input.outputIndex, utxos[1].output.amount, ownerAddr);
        tb.requiredSignerHash(OWNER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
        tb.changeAddress(ownerAddr).selectUtxosFrom(utxos);
        return tb.complete();
      },
    });
  }

  // CHAOS-PNFT-03: One-shot seed bypass (seed attached as read-only ref input, NOT spent)
  {
    const seed = { txHash: 'b3'.repeat(32), index: 0 };
    const pid = P.pnftIdFromSeed(seed);
    const seedU = await mkAda('b3', 0, ownerAddr, 5_000_000n);
    const feeU = await mkAda('b3', 1, ownerAddr, 30_000_000n);
    const collU = await mkAda('b3', 2, ownerAddr, 10_000_000n);
    const utxos = [seedU, feeU, collU];
    await chaosCase({
      id: 'CHAOS-PNFT-03',
      validator: 'pnft',
      label: 'MintBasic one-shot bypass (seed passed as read-only ref input instead of spent)',
      expectedOutcome: 'REJECTED',
      utxos,
      build: async () => {
        const tb = await newOfflineBuilder(utxos);
        const datum = toCborHex(P.pnftBasicDatum({ pnftId: pid, ownerVkh: OWNER_VKH, createdAt: loMs }));
        tb.readOnlyTxInReference(seed.txHash, seed.index);
        tb.txIn(feeU.input.txHash, feeU.input.outputIndex, feeU.output.amount, ownerAddr);
        tb.mintPlutusScriptV3().mint('1', pnftPolicy, pid).mintingScript(pnftCbor)
          .mintRedeemerValue(toCborHex(P.pnftMintBasicRedeemer({ ownerVkh: OWNER_VKH, seed })), 'CBOR', DUMMY_EX_UNITS);
        tb.txOut(ownerAddr, [{ unit: 'lovelace', quantity: '3000000' }, { unit: pnftPolicy + pid, quantity: '1' }])
          .txOutInlineDatumValue(datum, 'CBOR');
        tb.txInCollateral(collU.input.txHash, collU.input.outputIndex, collU.output.amount, ownerAddr);
        tb.requiredSignerHash(OWNER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
        tb.changeAddress(ownerAddr).selectUtxosFrom([feeU]);
        return tb.complete();
      },
    });
  }

  // CHAOS-PNFT-04: FINDING — MintBasic unchecked datum fields (guardian, ward_since, upgraded_at, created_at)
  {
    const seed = { txHash: 'b4'.repeat(32), index: 0 };
    const pid = P.pnftIdFromSeed(seed);
    const utxos = [await mkAda('b4', 0, ownerAddr, 30_000_000n), await mkAda('b4', 1, ownerAddr, 10_000_000n)];
    await chaosCase({
      id: 'CHAOS-PNFT-04',
      validator: 'pnft',
      label: 'MintBasic with forged guardian=Some(..), ward_since=Some(1), upgraded_at=Some(999), created_at=0',
      expectedOutcome: 'FINDING',
      location: 'validators/pnft.ak:707-720 (verify_basic_datum)',
      impact: 'Low/Medium: verify_basic_datum checks pnft_id, owner, level==Basic, bioregion==None, dna_hash==None, but does not enforce guardian==None, ward_since==None, upgraded_at==None, consumer_impact==None, nutrition_profile==None, or created_at matching tx validity window.',
      utxos,
      build: async () => {
        const tb = await newOfflineBuilder(utxos);
        const datum = toCborHex(RM.pnftCustomDatum({
          pnftId: pid,
          ownerVkh: OWNER_VKH,
          level: RM.VerificationLevel.Basic,
          guardian: utf8Hex('pn_forged_guardian'),
          wardSince: 1,
          createdAt: 0,
          upgradedAt: 999,
        }));
        tb.txIn(seed.txHash, seed.index, utxos[0].output.amount, ownerAddr);
        tb.mintPlutusScriptV3().mint('1', pnftPolicy, pid).mintingScript(pnftCbor)
          .mintRedeemerValue(toCborHex(P.pnftMintBasicRedeemer({ ownerVkh: OWNER_VKH, seed })), 'CBOR', DUMMY_EX_UNITS);
        tb.txOut(ownerAddr, [{ unit: 'lovelace', quantity: '3000000' }, { unit: pnftPolicy + pid, quantity: '1' }])
          .txOutInlineDatumValue(datum, 'CBOR');
        tb.txInCollateral(utxos[1].input.txHash, utxos[1].input.outputIndex, utxos[1].output.amount, ownerAddr);
        tb.requiredSignerHash(OWNER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
        tb.changeAddress(ownerAddr).selectUtxosFrom(utxos);
        return tb.complete();
      },
    });
  }

  // ===========================================================================
  // 2. provenance_anchor.ak chaos
  // ===========================================================================
  log('');
  log('--- 2. provenance_anchor.ak chaos ---');

  const domainLineage = { kind: P.Domain.Lineage };
  const streamSeed = { txHash: 'c0'.repeat(32), index: 0 };
  const streamId = P.deriveStreamId(ownerPnftId, domainLineage, streamSeed);

  // CHAOS-PROV-01: Cross-policy pNFT spoofing on OpenStream
  {
    const forgedPnft = await makeSyntheticUtxo({
      txHash: 'c1'.repeat(32),
      index: 9,
      address: ownerAddr,
      lovelace: 3_000_000n,
      assets: [{ policy: 'ff'.repeat(28), name: ownerPnftId, qty: 1n }],
      datumCbor: toCborHex(P.pnftBasicDatum({ pnftId: ownerPnftId, ownerVkh: OWNER_VKH, createdAt: loMs })),
    });
    const seedU = await mkAda('c0', 0, ownerAddr, 30_000_000n);
    const collU = await mkAda('c0', 1, ownerAddr, 10_000_000n);
    const utxos = [seedU, collU, forgedPnft];
    await chaosCase({
      id: 'CHAOS-PROV-01',
      validator: 'provenance_anchor',
      label: 'OpenStream with cross-policy spoofed pNFT reference input',
      expectedOutcome: 'REJECTED',
      utxos,
      build: async () => {
        const tb = await newOfflineBuilder(utxos);
        const datum = toCborHex(P.anchorDatum({
          streamId, pnftId: ownerPnftId, owner: P.authEd25519(OWNER_VKH), delegate: null,
          leafSigner: P.leafEd25519(OWNER_VKH), domain: domainLineage, hashAlg: P.HashAlg.Blake2b256,
          envelopeSchema: 1, root: P.EMPTY_ROOT, leafCount: 0, seq: 0, prevRoot: '', prevAnchor: null,
          storageHint: null, anchoredAt: loMs,
        }));
        tb.txIn(seedU.input.txHash, seedU.input.outputIndex, seedU.output.amount, ownerAddr);
        tb.readOnlyTxInReference(forgedPnft.input.txHash, forgedPnft.input.outputIndex);
        tb.mintPlutusScriptV3().mint('1', provHash, streamId).mintingScript(provCbor)
          .mintRedeemerValue(toCborHex(P.openStreamRedeemer({ pnftId: ownerPnftId, domain: domainLineage, seed: streamSeed })), 'CBOR', DUMMY_EX_UNITS);
        tb.txOut(provAddr, [{ unit: 'lovelace', quantity: '3500000' }, { unit: provHash + streamId, quantity: '1' }])
          .txOutInlineDatumValue(datum, 'CBOR');
        tb.txInCollateral(collU.input.txHash, collU.input.outputIndex, collU.output.amount, ownerAddr);
        tb.requiredSignerHash(OWNER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
        tb.changeAddress(ownerAddr).selectUtxosFrom([seedU]);
        return tb.complete();
      },
    });
  }

  // CHAOS-PROV-02: Extra state token minted during OpenStream
  {
    const seedU = await mkAda('c0', 0, ownerAddr, 30_000_000n);
    const collU = await mkAda('c0', 1, ownerAddr, 10_000_000n);
    const utxos = [seedU, collU, ownerPnftUtxo];
    const extraToken = 'aa'.repeat(32);
    await chaosCase({
      id: 'CHAOS-PROV-02',
      validator: 'provenance_anchor',
      label: 'OpenStream minting a second extra token under provenance_anchor policy',
      expectedOutcome: 'REJECTED',
      utxos,
      build: async () => {
        const tb = await newOfflineBuilder(utxos);
        const datum = toCborHex(P.anchorDatum({
          streamId, pnftId: ownerPnftId, owner: P.authEd25519(OWNER_VKH), delegate: null,
          leafSigner: P.leafEd25519(OWNER_VKH), domain: domainLineage, hashAlg: P.HashAlg.Blake2b256,
          envelopeSchema: 1, root: P.EMPTY_ROOT, leafCount: 0, seq: 0, prevRoot: '', prevAnchor: null,
          storageHint: null, anchoredAt: loMs,
        }));
        tb.txIn(seedU.input.txHash, seedU.input.outputIndex, seedU.output.amount, ownerAddr);
        tb.readOnlyTxInReference(ownerPnftUtxo.input.txHash, ownerPnftUtxo.input.outputIndex);
        tb.mintPlutusScriptV3().mint('1', provHash, streamId).mintingScript(provCbor)
          .mintRedeemerValue(toCborHex(P.openStreamRedeemer({ pnftId: ownerPnftId, domain: domainLineage, seed: streamSeed })), 'CBOR', DUMMY_EX_UNITS);
        tb.mintPlutusScriptV3().mint('1', provHash, extraToken).mintingScript(provCbor)
          .mintRedeemerValue(toCborHex(P.openStreamRedeemer({ pnftId: ownerPnftId, domain: domainLineage, seed: streamSeed })), 'CBOR', DUMMY_EX_UNITS);
        tb.txOut(provAddr, [{ unit: 'lovelace', quantity: '3500000' }, { unit: provHash + streamId, quantity: '1' }])
          .txOutInlineDatumValue(datum, 'CBOR');
        tb.txOut(ownerAddr, [{ unit: 'lovelace', quantity: '2000000' }, { unit: provHash + extraToken, quantity: '1' }]);
        tb.txInCollateral(collU.input.txHash, collU.input.outputIndex, collU.output.amount, ownerAddr);
        tb.requiredSignerHash(OWNER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
        tb.changeAddress(ownerAddr).selectUtxosFrom([seedU]);
        return tb.complete();
      },
    });
  }

  // Build synthetic stream head UTxO at seq=1 for Anchor & CloseStream chaos cases
  const root1 = '11'.repeat(32);
  const root2 = '22'.repeat(32);
  const headSeq1Utxo = await makeSyntheticUtxo({
    txHash: 'c2'.repeat(32),
    index: 0,
    address: provAddr,
    lovelace: 3_500_000n,
    assets: [{ policy: provHash, name: streamId, qty: 1n }],
    datumCbor: toCborHex(P.anchorDatum({
      streamId, pnftId: ownerPnftId, owner: P.authEd25519(OWNER_VKH), delegate: P.authEd25519(DELEGATE_VKH),
      leafSigner: P.leafEd25519(OWNER_VKH), domain: domainLineage, hashAlg: P.HashAlg.Blake2b256,
      envelopeSchema: 1, root: root1, leafCount: 4, seq: 1, prevRoot: P.EMPTY_ROOT,
      prevAnchor: { txHash: 'c1'.repeat(32), index: 0 }, storageHint: null, anchoredAt: loMs - 60_000,
    })),
  });
  const provFeeU = await mkAda('c2', 1, ownerAddr, 30_000_000n);
  const provCollU = await mkAda('c2', 2, ownerAddr, 10_000_000n);
  const provUtxos = [headSeq1Utxo, provFeeU, provCollU, ownerPnftUtxo];

  const buildMutatedAnchor = async ({ nextSeq, nextPrevRoot, nextPrevAnchor, customHiSlot }) => {
    const tb = await newOfflineBuilder(provUtxos);
    const nextDatum = toCborHex(P.anchorDatum({
      streamId, pnftId: ownerPnftId, owner: P.authEd25519(OWNER_VKH), delegate: P.authEd25519(DELEGATE_VKH),
      leafSigner: P.leafEd25519(OWNER_VKH), domain: domainLineage, hashAlg: P.HashAlg.Blake2b256,
      envelopeSchema: 1, root: root2, leafCount: 5, seq: nextSeq, prevRoot: nextPrevRoot,
      prevAnchor: nextPrevAnchor, storageHint: null, anchoredAt: loMs,
    }));
    tb.spendingPlutusScriptV3()
      .txIn(headSeq1Utxo.input.txHash, headSeq1Utxo.input.outputIndex, headSeq1Utxo.output.amount, provAddr)
      .txInInlineDatumPresent()
      .txInScript(provCbor)
      .txInRedeemerValue(toCborHex(P.anchorRedeemer({
        root: root2, leafCount: 5, hashAlg: P.HashAlg.Blake2b256, envelopeSchema: 1, storageHint: null,
      })), 'CBOR', DUMMY_EX_UNITS);
    tb.readOnlyTxInReference(ownerPnftUtxo.input.txHash, ownerPnftUtxo.input.outputIndex);
    tb.txOut(provAddr, [{ unit: 'lovelace', quantity: '3500000' }, { unit: provHash + streamId, quantity: '1' }])
      .txOutInlineDatumValue(nextDatum, 'CBOR');
    tb.txInCollateral(provCollU.input.txHash, provCollU.input.outputIndex, provCollU.output.amount, ownerAddr);
    tb.requiredSignerHash(OWNER_VKH).invalidBefore(loSlot).invalidHereafter(customHiSlot ?? hiSlot);
    tb.changeAddress(ownerAddr).selectUtxosFrom([provFeeU]);
    return tb.complete();
  };

  // CHAOS-PROV-03: Sequence skip (seq 1 -> 3)
  await chaosCase({
    id: 'CHAOS-PROV-03',
    validator: 'provenance_anchor',
    label: 'Anchor sequence skip (seq 1 -> 3)',
    expectedOutcome: 'REJECTED',
    utxos: provUtxos,
    build: () => buildMutatedAnchor({
      nextSeq: 3, nextPrevRoot: root1, nextPrevAnchor: { txHash: headSeq1Utxo.input.txHash, index: 0 },
    }),
  });

  // CHAOS-PROV-04: Sequence replay (seq 1 -> 1)
  await chaosCase({
    id: 'CHAOS-PROV-04',
    validator: 'provenance_anchor',
    label: 'Anchor sequence replay (seq 1 -> 1)',
    expectedOutcome: 'REJECTED',
    utxos: provUtxos,
    build: () => buildMutatedAnchor({
      nextSeq: 1, nextPrevRoot: root1, nextPrevAnchor: { txHash: headSeq1Utxo.input.txHash, index: 0 },
    }),
  });

  // CHAOS-PROV-05: prev_root mismatch
  await chaosCase({
    id: 'CHAOS-PROV-05',
    validator: 'provenance_anchor',
    label: 'Anchor prev_root mismatch (breaks Merkle chain continuity)',
    expectedOutcome: 'REJECTED',
    utxos: provUtxos,
    build: () => buildMutatedAnchor({
      nextSeq: 2, nextPrevRoot: '99'.repeat(32), nextPrevAnchor: { txHash: headSeq1Utxo.input.txHash, index: 0 },
    }),
  });

  // CHAOS-PROV-06: prev_anchor spoofed UTxO
  await chaosCase({
    id: 'CHAOS-PROV-06',
    validator: 'provenance_anchor',
    label: 'Anchor prev_anchor pointing to fake UTxO instead of spent head',
    expectedOutcome: 'REJECTED',
    utxos: provUtxos,
    build: () => buildMutatedAnchor({
      nextSeq: 2, nextPrevRoot: root1, nextPrevAnchor: { txHash: 'fe'.repeat(32), index: 0 },
    }),
  });

  // CHAOS-PROV-07: Boundary slot window attack (3601 slots = 3,601,000 ms > 1h max)
  await chaosCase({
    id: 'CHAOS-PROV-07',
    validator: 'provenance_anchor',
    label: 'Anchor boundary validity window attack (3601s > 3600s max)',
    expectedOutcome: 'REJECTED',
    utxos: provUtxos,
    build: () => buildMutatedAnchor({
      nextSeq: 2, nextPrevRoot: root1, nextPrevAnchor: { txHash: headSeq1Utxo.input.txHash, index: 0 },
      customHiSlot: loSlot + 3601,
    }),
  });

  // CHAOS-PROV-08: CloseStream without pNFT reference input (§3.9)
  await chaosCase({
    id: 'CHAOS-PROV-08',
    validator: 'provenance_anchor',
    label: 'CloseStream without pNFT reference input (§3.9)',
    expectedOutcome: 'REJECTED',
    utxos: provUtxos,
    build: async () => {
      const tb = await newOfflineBuilder(provUtxos);
      tb.spendingPlutusScriptV3()
        .txIn(headSeq1Utxo.input.txHash, headSeq1Utxo.input.outputIndex, headSeq1Utxo.output.amount, provAddr)
        .txInInlineDatumPresent()
        .txInScript(provCbor)
        .txInRedeemerValue(toCborHex(P.closeStreamRedeemer()), 'CBOR', DUMMY_EX_UNITS);
      tb.mintPlutusScriptV3().mint('-1', provHash, streamId).mintingScript(provCbor)
        .mintRedeemerValue(toCborHex(P.burnStreamRedeemer()), 'CBOR', DUMMY_EX_UNITS);
      tb.txInCollateral(provCollU.input.txHash, provCollU.input.outputIndex, provCollU.output.amount, ownerAddr);
      tb.requiredSignerHash(OWNER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
      tb.changeAddress(ownerAddr).selectUtxosFrom([provFeeU]);
      return tb.complete();
    },
  });

  // CHAOS-PROV-09: CloseStream without burning state token (state token exfiltration)
  await chaosCase({
    id: 'CHAOS-PROV-09',
    validator: 'provenance_anchor',
    label: 'CloseStream exfiltrating state token to wallet instead of burning',
    expectedOutcome: 'REJECTED',
    utxos: provUtxos,
    build: async () => {
      const tb = await newOfflineBuilder(provUtxos);
      tb.spendingPlutusScriptV3()
        .txIn(headSeq1Utxo.input.txHash, headSeq1Utxo.input.outputIndex, headSeq1Utxo.output.amount, provAddr)
        .txInInlineDatumPresent()
        .txInScript(provCbor)
        .txInRedeemerValue(toCborHex(P.closeStreamRedeemer()), 'CBOR', DUMMY_EX_UNITS);
      tb.readOnlyTxInReference(ownerPnftUtxo.input.txHash, ownerPnftUtxo.input.outputIndex);
      tb.txOut(ownerAddr, [{ unit: 'lovelace', quantity: '3000000' }, { unit: provHash + streamId, quantity: '1' }]);
      tb.txInCollateral(provCollU.input.txHash, provCollU.input.outputIndex, provCollU.output.amount, ownerAddr);
      tb.requiredSignerHash(OWNER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
      tb.changeAddress(ownerAddr).selectUtxosFrom([provFeeU]);
      return tb.complete();
    },
  });

  // ===========================================================================
  // 3. records.ak chaos (REHEARSAL-ONLY script hash)
  // ===========================================================================
  log('');
  log('--- 3. records.ak chaos (REHEARSAL-ONLY script hash) ---');

  const liveAttest = RM.controlAttest({
    cred: RM.CredType.PersonClass,
    subject: SYNTH_SUBJECT,
    controlClass: RM.ControlClass.DualUse,
    destPolicy: '',
    expirySlot: hiMs + 86_400_000,
    issuer: ISSUER_VKH,
  });
  const liveAttestDatumHex = toCborHex(RM.recordsDatumAttest(liveAttest));
  const liveAttestUtxo = await makeSyntheticUtxo({
    txHash: 'd1'.repeat(32),
    index: 0,
    address: recordsAddr,
    lovelace: 3_000_000n,
    assets: [{ policy: recHash, name: RM.ATTEST_TOKEN_HEX, qty: 1n }],
    datumCbor: liveAttestDatumHex,
  });
  const issuerFeeU = await mkAda('d1', 1, issuerAddr, 30_000_000n);
  const issuerCollU = await mkAda('d1', 2, issuerAddr, 10_000_000n);
  const recUtxos = [liveAttestUtxo, issuerFeeU, issuerCollU];

  // CHAOS-REC-01: MintAttest exfiltrating ATTEST token to attacker wallet
  await chaosCase({
    id: 'CHAOS-REC-01',
    validator: 'records',
    label: 'MintAttest sending ATTEST token to wallet instead of records script',
    expectedOutcome: 'REJECTED',
    utxos: recUtxos,
    build: async () => {
      const tb = await newOfflineBuilder(recUtxos);
      tb.mintPlutusScriptV3().mint('1', recHash, RM.ATTEST_TOKEN_HEX).mintingScript(recCbor)
        .mintRedeemerValue(toCborHex(RM.recordsMintAttestRedeemer(liveAttest)), 'CBOR', DUMMY_EX_UNITS);
      tb.txOut(issuerAddr, [{ unit: 'lovelace', quantity: '3000000' }, { unit: recHash + RM.ATTEST_TOKEN_HEX, quantity: '1' }])
        .txOutInlineDatumValue(liveAttestDatumHex, 'CBOR');
      tb.txInCollateral(issuerCollU.input.txHash, issuerCollU.input.outputIndex, issuerCollU.output.amount, issuerAddr);
      tb.requiredSignerHash(ISSUER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
      tb.changeAddress(issuerAddr).selectUtxosFrom([issuerFeeU]);
      return tb.complete();
    },
  });

  // CHAOS-REC-02: MintAttest boundary validity window (3601s > 3600s max)
  await chaosCase({
    id: 'CHAOS-REC-02',
    validator: 'records',
    label: 'MintAttest boundary validity window attack (3601s > 3600s max)',
    expectedOutcome: 'REJECTED',
    utxos: recUtxos,
    build: async () => {
      const tb = await newOfflineBuilder(recUtxos);
      tb.mintPlutusScriptV3().mint('1', recHash, RM.ATTEST_TOKEN_HEX).mintingScript(recCbor)
        .mintRedeemerValue(toCborHex(RM.recordsMintAttestRedeemer(liveAttest)), 'CBOR', DUMMY_EX_UNITS);
      tb.txOut(recordsAddr, [{ unit: 'lovelace', quantity: '3000000' }, { unit: recHash + RM.ATTEST_TOKEN_HEX, quantity: '1' }])
        .txOutInlineDatumValue(liveAttestDatumHex, 'CBOR');
      tb.txInCollateral(issuerCollU.input.txHash, issuerCollU.input.outputIndex, issuerCollU.output.amount, issuerAddr);
      tb.requiredSignerHash(ISSUER_VKH).invalidBefore(loSlot).invalidHereafter(loSlot + 3601);
      tb.changeAddress(issuerAddr).selectUtxosFrom([issuerFeeU]);
      return tb.complete();
    },
  });

  // CHAOS-REC-03: AttestControl issuer hijacking (changing prev.issuer to attacker)
  {
    const hijackedAttest = RM.controlAttest({
      cred: RM.CredType.PersonClass,
      subject: SYNTH_SUBJECT,
      controlClass: RM.ControlClass.DualUse,
      destPolicy: '',
      expirySlot: hiMs + 86_400_000,
      issuer: ATTACKER_VKH,
    });
    await chaosCase({
      id: 'CHAOS-REC-03',
      validator: 'records',
      label: 'AttestControl hijacking issuer from original issuer to attacker',
      expectedOutcome: 'REJECTED',
      utxos: recUtxos,
      build: async () => {
        const tb = await newOfflineBuilder(recUtxos);
        tb.spendingPlutusScriptV3()
          .txIn(liveAttestUtxo.input.txHash, liveAttestUtxo.input.outputIndex, liveAttestUtxo.output.amount, recordsAddr)
          .txInInlineDatumPresent()
          .txInScript(recCbor)
          .txInRedeemerValue(toCborHex(RM.recordsAttestControlRedeemer(hijackedAttest)), 'CBOR', DUMMY_EX_UNITS);
        tb.txOut(recordsAddr, [{ unit: 'lovelace', quantity: '3000000' }, { unit: recHash + RM.ATTEST_TOKEN_HEX, quantity: '1' }])
          .txOutInlineDatumValue(toCborHex(RM.recordsDatumAttest(hijackedAttest)), 'CBOR');
        tb.txInCollateral(issuerCollU.input.txHash, issuerCollU.input.outputIndex, issuerCollU.output.amount, issuerAddr);
        tb.requiredSignerHash(ISSUER_VKH).requiredSignerHash(ATTACKER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
        tb.changeAddress(issuerAddr).selectUtxosFrom([issuerFeeU]);
        return tb.complete();
      },
    });
  }

  // CHAOS-REC-04: RevokeAttest keeping ATTEST token alive instead of burning -1
  await chaosCase({
    id: 'CHAOS-REC-04',
    validator: 'records',
    label: 'RevokeAttest exfiltrating ATTEST token to wallet without burning -1',
    expectedOutcome: 'REJECTED',
    utxos: recUtxos,
    build: async () => {
      const tb = await newOfflineBuilder(recUtxos);
      tb.spendingPlutusScriptV3()
        .txIn(liveAttestUtxo.input.txHash, liveAttestUtxo.input.outputIndex, liveAttestUtxo.output.amount, recordsAddr)
        .txInInlineDatumPresent()
        .txInScript(recCbor)
        .txInRedeemerValue(toCborHex(RM.recordsRevokeAttestRedeemer()), 'CBOR', DUMMY_EX_UNITS);
      tb.txOut(issuerAddr, [{ unit: 'lovelace', quantity: '3000000' }, { unit: recHash + RM.ATTEST_TOKEN_HEX, quantity: '1' }]);
      tb.txInCollateral(issuerCollU.input.txHash, issuerCollU.input.outputIndex, issuerCollU.output.amount, issuerAddr);
      tb.requiredSignerHash(ISSUER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
      tb.changeAddress(issuerAddr).selectUtxosFrom([issuerFeeU]);
      return tb.complete();
    },
  });

  // CHAOS-REC-05: CreateRecord trying to destroy an existing typed Attest row
  {
    const tokU = await makeSyntheticUtxo({
      txHash: 'd5'.repeat(32), index: 0, address: attackerAddr, lovelace: 30_000_000n,
      assets: [{ policy: ZERO28, name: '', qty: 1n }],
    });
    const collU = await mkAda('d5', 1, attackerAddr, 10_000_000n);
    const utxos = [liveAttestUtxo, tokU, collU];
    const txRec = RM.transactionRecord({
      sender: attackerPnftId, senderBioregion: SYNTH_BIOREGION, recipient: ownerPnftId,
      recipientBioregion: SYNTH_BIOREGION, amount: 100, txTypeCode: 0,
      compoundFlows: [], impactAccruedTo: attackerPnftId, slot: loMs, cycle: RM.currentCycle(loMs),
    });
    await chaosCase({
      id: 'CHAOS-REC-05',
      validator: 'records',
      label: 'CreateRecord attempting to spend/destroy a live typed Attest row',
      expectedOutcome: 'REJECTED',
      utxos,
      build: async () => {
        const tb = await newOfflineBuilder(utxos);
        tb.spendingPlutusScriptV3()
          .txIn(liveAttestUtxo.input.txHash, liveAttestUtxo.input.outputIndex, liveAttestUtxo.output.amount, recordsAddr)
          .txInInlineDatumPresent()
          .txInScript(recCbor)
          .txInRedeemerValue(toCborHex(RM.recordsCreateRecordRedeemer(txRec)), 'CBOR', DUMMY_EX_UNITS);
        tb.txIn(tokU.input.txHash, tokU.input.outputIndex, tokU.output.amount, attackerAddr);
        tb.mintPlutusScriptV3().mint('1', recHash, RM.ROW_TOKEN_HEX).mintingScript(recCbor)
          .mintRedeemerValue(toCborHex(RM.recordsMintRowRedeemer()), 'CBOR', DUMMY_EX_UNITS);
        tb.txOut(recordsAddr, [{ unit: 'lovelace', quantity: '3000000' }, { unit: recHash + RM.ROW_TOKEN_HEX, quantity: '1' }])
          .txOutInlineDatumValue(toCborHex(RM.recordsDatumRecord(txRec)), 'CBOR');
        tb.txOut(attackerAddr, [{ unit: 'lovelace', quantity: '2000000' }, { unit: recHash + RM.ATTEST_TOKEN_HEX, quantity: '1' }]);
        tb.txInCollateral(collU.input.txHash, collU.input.outputIndex, collU.output.amount, attackerAddr);
        tb.invalidBefore(loSlot).invalidHereafter(hiSlot);
        tb.changeAddress(attackerAddr).selectUtxosFrom([tokU]);
        return tb.complete();
      },
    });
  }

  // CHAOS-REC-06: FINDING — Fake CreateRecord UBI inflation without token validator or pNFT!
  {
    const seedU = await makeSyntheticUtxo({
      txHash: 'd6'.repeat(32), index: 0, address: recordsAddr, lovelace: 3_000_000n, datumCbor: null,
    });
    const tokU = await makeSyntheticUtxo({
      txHash: 'd6'.repeat(32), index: 1, address: attackerAddr, lovelace: 30_000_000n,
      assets: [{ policy: ZERO28, name: '', qty: 1n }],
    });
    const collU = await mkAda('d6', 2, attackerAddr, 10_000_000n);
    const utxos = [seedU, tokU, collU];
    const fakeRec = RM.transactionRecord({
      sender: utf8Hex('pn_forged_sender'),
      senderBioregion: SYNTH_BIOREGION,
      recipient: utf8Hex('pn_forged_recipient'),
      recipientBioregion: SYNTH_BIOREGION,
      amount: 1_000_000_000_000n, // 1 trillion fake volume with 1 self-spent token!
      txTypeCode: 0, // Labor
      compoundFlows: [],
      impactAccruedTo: utf8Hex('pn_forged_sender'),
      slot: loMs,
      cycle: RM.currentCycle(loMs),
    });
    await chaosCase({
      id: 'CHAOS-REC-06',
      validator: 'records',
      label: 'Fake CreateRecord UBI inflation (1 self-spent token -> 1T ROW-authenticated Labor record, no token validator, no pNFT)',
      expectedOutcome: 'FINDING',
      location: 'validators/records.ak:752-764 (verify_token_spend)',
      impact: 'HIGH: verify_token_spend only checks that some tx input holds qty > 0 of config.token_policy. On Cardano, spending a native token from a pubkey address does NOT invoke its minting policy. Any holder of 1 token can self-spend it and mint arbitrary ROW-authenticated TransactionRecords (inflating volume, labor_count, and UBI engagement) with fabricated pNFT names and zero token-validator execution.',
      utxos,
      build: async () => {
        const tb = await newOfflineBuilder(utxos);
        tb.spendingPlutusScriptV3()
          .txIn(seedU.input.txHash, seedU.input.outputIndex, seedU.output.amount, recordsAddr)
          .txInInlineDatumPresent()
          .txInScript(recCbor)
          .txInRedeemerValue(toCborHex(RM.recordsCreateRecordRedeemer(fakeRec)), 'CBOR', DUMMY_EX_UNITS);
        tb.txIn(tokU.input.txHash, tokU.input.outputIndex, tokU.output.amount, attackerAddr);
        tb.mintPlutusScriptV3().mint('1', recHash, RM.ROW_TOKEN_HEX).mintingScript(recCbor)
          .mintRedeemerValue(toCborHex(RM.recordsMintRowRedeemer()), 'CBOR', DUMMY_EX_UNITS);
        tb.txOut(recordsAddr, [{ unit: 'lovelace', quantity: '3000000' }, { unit: recHash + RM.ROW_TOKEN_HEX, quantity: '1' }])
          .txOutInlineDatumValue(toCborHex(RM.recordsDatumRecord(fakeRec)), 'CBOR');
        tb.txInCollateral(collU.input.txHash, collU.input.outputIndex, collU.output.amount, attackerAddr);
        tb.invalidBefore(loSlot).invalidHereafter(hiSlot);
        tb.changeAddress(attackerAddr).selectUtxosFrom([tokU]);
        return tb.complete();
      },
    });
  }

  // ===========================================================================
  // 4. memory.ak chaos (REHEARSAL-ONLY script hash)
  // ===========================================================================
  log('');
  log('--- 4. memory.ak chaos (REHEARSAL-ONLY script hash) ---');

  const memCycle = RM.currentCycle(loMs);
  const attackerTokU = await makeSyntheticUtxo({
    txHash: 'e1'.repeat(32), index: 1, address: attackerAddr, lovelace: 30_000_000n,
    assets: [{ policy: ZERO28, name: '', qty: 5n }],
  });
  const attackerCollU = await mkAda('e1', 2, attackerAddr, 10_000_000n);

  // CHAOS-MEM-01: FINDING — Self-paid fee + off-script output + pre-emerged resonance=37/Community on RecordInterpretation
  {
    const seedU = await makeSyntheticUtxo({
      txHash: 'e1'.repeat(32), index: 0, address: memoryAddr, lovelace: 3_000_000n, datumCbor: null,
    });
    const utxos = [seedU, attackerTokU, attackerCollU, attackerPnftUtxo];
    const forgedInterp = RM.interpretationDatum({
      substrateRef: SYNTH_SUBSTRATE,
      interpreter: RM.InterpreterType.Community, // pre-emerged on creation!
      interpreterId: attackerPnftId,
      contentHash: SYNTH_CONTENT,
      createdAt: loMs,
      resonance: 999, // forged resonance on creation!
      vitality: 100,
      cycle: memCycle,
    });
    await chaosCase({
      id: 'CHAOS-MEM-01',
      validator: 'memory',
      label: 'RecordInterpretation: self-paid fee + off-script output to wallet + forged resonance=999 & interpreter=Community',
      expectedOutcome: 'FINDING',
      location: 'validators/memory.ak:242-278 (verify_fee, verify_new_datum)',
      impact: 'HIGH: verify_fee accepts 1 token sent to ANY output (including attacker change) and ignores config.resonance_pool; verify_new_datum never checks output address == own_cred, never checks resonance == 0, and never checks interpreter == Individual.',
      utxos,
      build: async () => {
        const tb = await newOfflineBuilder(utxos);
        tb.spendingPlutusScriptV3()
          .txIn(seedU.input.txHash, seedU.input.outputIndex, seedU.output.amount, memoryAddr)
          .txInInlineDatumPresent()
          .txInScript(memCbor)
          .txInRedeemerValue(toCborHex(RM.memoryRecordInterpretationRedeemer({
            substrateRef: SYNTH_SUBSTRATE, contentHash: SYNTH_CONTENT,
          })), 'CBOR', DUMMY_EX_UNITS);
        tb.readOnlyTxInReference(attackerPnftUtxo.input.txHash, attackerPnftUtxo.input.outputIndex);
        tb.txIn(attackerTokU.input.txHash, attackerTokU.input.outputIndex, attackerTokU.output.amount, attackerAddr);
        // Send datum output to ATTACKER WALLET (not memoryAddr!) and keep the fee token!
        tb.txOut(attackerAddr, [{ unit: 'lovelace', quantity: '3000000' }, { unit: ZERO28, quantity: '1' }])
          .txOutInlineDatumValue(toCborHex(forgedInterp), 'CBOR');
        tb.txInCollateral(attackerCollU.input.txHash, attackerCollU.input.outputIndex, attackerCollU.output.amount, attackerAddr);
        tb.requiredSignerHash(ATTACKER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
        tb.changeAddress(attackerAddr).selectUtxosFrom([attackerTokU]);
        return tb.complete();
      },
    });
  }

  // CHAOS-MEM-02: FINDING — Destructive overwrite of another user's live InterpretationDatum via RecordInterpretation
  {
    const victimDatum = RM.interpretationDatum({
      substrateRef: SYNTH_SUBSTRATE,
      interpreter: RM.InterpreterType.Community,
      interpreterId: ownerPnftId,
      contentHash: SYNTH_CONTENT,
      createdAt: loMs - 10_000,
      resonance: 50,
      vitality: 100,
      cycle: memCycle,
    });
    const victimUtxo = await makeSyntheticUtxo({
      txHash: 'e2'.repeat(32), index: 0, address: memoryAddr, lovelace: 15_000_000n,
      datumCbor: toCborHex(victimDatum),
    });
    const utxos = [victimUtxo, attackerTokU, attackerCollU, attackerPnftUtxo];
    const replacement = RM.interpretationDatum({
      substrateRef: SYNTH_SUBSTRATE,
      interpreter: RM.InterpreterType.Individual,
      interpreterId: attackerPnftId,
      contentHash: SYNTH_CONTENT_HIJACK,
      createdAt: loMs,
      resonance: 0,
      vitality: 100,
      cycle: memCycle,
    });
    await chaosCase({
      id: 'CHAOS-MEM-02',
      validator: 'memory',
      label: 'RecordInterpretation spending & wiping another user\'s live Community InterpretationDatum + draining its 15 ADA',
      expectedOutcome: 'FINDING',
      location: 'validators/memory.ak:79-99 (RecordInterpretation spend handler)',
      impact: 'CRITICAL: RecordInterpretation is a spend handler that never checks datum == None. Any authentic pNFT holder can spend ANY live InterpretationDatum UTxO at the memory script address using RecordInterpretation, permanently deleting it and sweeping its locked ADA.',
      utxos,
      build: async () => {
        const tb = await newOfflineBuilder(utxos);
        tb.spendingPlutusScriptV3()
          .txIn(victimUtxo.input.txHash, victimUtxo.input.outputIndex, victimUtxo.output.amount, memoryAddr)
          .txInInlineDatumPresent()
          .txInScript(memCbor)
          .txInRedeemerValue(toCborHex(RM.memoryRecordInterpretationRedeemer({
            substrateRef: SYNTH_SUBSTRATE, contentHash: SYNTH_CONTENT_HIJACK,
          })), 'CBOR', DUMMY_EX_UNITS);
        tb.readOnlyTxInReference(attackerPnftUtxo.input.txHash, attackerPnftUtxo.input.outputIndex);
        tb.txIn(attackerTokU.input.txHash, attackerTokU.input.outputIndex, attackerTokU.output.amount, attackerAddr);
        tb.txOut(attackerAddr, [{ unit: 'lovelace', quantity: '3000000' }, { unit: ZERO28, quantity: '1' }])
          .txOutInlineDatumValue(toCborHex(replacement), 'CBOR');
        tb.txInCollateral(attackerCollU.input.txHash, attackerCollU.input.outputIndex, attackerCollU.output.amount, attackerAddr);
        tb.requiredSignerHash(ATTACKER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
        tb.changeAddress(attackerAddr).selectUtxosFrom([attackerTokU]);
        return tb.complete();
      },
    });
  }

  // CHAOS-MEM-03: FINDING — Resonate off-script theft + content_hash/interpreter_id hijacking
  {
    const victimDatum = RM.interpretationDatum({
      substrateRef: SYNTH_SUBSTRATE,
      interpreter: RM.InterpreterType.Individual,
      interpreterId: ownerPnftId,
      contentHash: SYNTH_CONTENT,
      createdAt: loMs,
      resonance: 5,
      vitality: 100,
      cycle: memCycle,
    });
    const victimUtxo = await makeSyntheticUtxo({
      txHash: 'e3'.repeat(32), index: 0, address: memoryAddr, lovelace: 10_000_000n,
      datumCbor: toCborHex(victimDatum),
    });
    const utxos = [victimUtxo, attackerTokU, attackerCollU, attackerPnftUtxo];
    const hijacked = RM.interpretationDatum({
      substrateRef: SYNTH_SUBSTRATE,
      interpreter: RM.InterpreterType.Community, // mutated!
      interpreterId: attackerPnftId, // stolen ownership!
      contentHash: SYNTH_CONTENT_HIJACK, // altered content!
      createdAt: 0, // altered!
      resonance: 6, // old.resonance + 1
      vitality: 100,
      cycle: memCycle + 1000n, // future cycle!
    });
    await chaosCase({
      id: 'CHAOS-MEM-03',
      validator: 'memory',
      label: 'Resonate off-script datum theft + mutating interpreter_id, content_hash, interpreter, and cycle',
      expectedOutcome: 'FINDING',
      location: 'validators/memory.ak:100-113, 281-296 (Resonate, verify_resonance)',
      impact: 'HIGH: verify_resonance only checks substrate_ref, resonance == old.resonance + 1, and vitality. It does not check output address == own_cred, nor preservation of content_hash, interpreter, interpreter_id, created_at, or cycle, nor single_own_input.',
      utxos,
      build: async () => {
        const tb = await newOfflineBuilder(utxos);
        tb.spendingPlutusScriptV3()
          .txIn(victimUtxo.input.txHash, victimUtxo.input.outputIndex, victimUtxo.output.amount, memoryAddr)
          .txInInlineDatumPresent()
          .txInScript(memCbor)
          .txInRedeemerValue(toCborHex(RM.memoryResonateRedeemer(SYNTH_CONTENT)), 'CBOR', DUMMY_EX_UNITS);
        tb.readOnlyTxInReference(attackerPnftUtxo.input.txHash, attackerPnftUtxo.input.outputIndex);
        tb.txOut(attackerAddr, [{ unit: 'lovelace', quantity: '3000000' }])
          .txOutInlineDatumValue(toCborHex(hijacked), 'CBOR');
        tb.txInCollateral(attackerCollU.input.txHash, attackerCollU.input.outputIndex, attackerCollU.output.amount, attackerAddr);
        tb.requiredSignerHash(ATTACKER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
        tb.changeAddress(attackerAddr).selectUtxosFrom([attackerTokU]);
        return tb.complete();
      },
    });
  }

  // CHAOS-MEM-04: FINDING — PRC-37 ms-vs-slot time-unit collapse (G3): 37-day cycle decays in 53.3 minutes!
  {
    const createdMs = loMs;
    const createdCycle = RM.currentCycle(createdMs);
    const laterSlot = loSlot + 3240; // only +54 minutes (3,240 seconds = 3,240,000 ms > 3,196,800!)
    const freshDatum = RM.interpretationDatum({
      substrateRef: SYNTH_SUBSTRATE,
      interpreter: RM.InterpreterType.Individual,
      interpreterId: ownerPnftId,
      contentHash: SYNTH_CONTENT,
      createdAt: createdMs,
      resonance: 0,
      vitality: 100,
      cycle: createdCycle,
    });
    const freshUtxo = await makeSyntheticUtxo({
      txHash: 'e4'.repeat(32), index: 0, address: memoryAddr, lovelace: 3_000_000n,
      datumCbor: toCborHex(freshDatum),
    });
    const ownerFeeU = await mkAda('e4', 1, ownerAddr, 30_000_000n);
    const ownerCollU = await mkAda('e4', 2, ownerAddr, 10_000_000n);
    const utxos = [freshUtxo, ownerFeeU, ownerCollU, ownerPnftUtxo];
    await chaosCase({
      id: 'CHAOS-MEM-04',
      validator: 'memory',
      label: 'PRC-37 ms-vs-slot collapse (G3): interpretation decays to vitality=0 and Archives in 54 minutes instead of 37 days',
      expectedOutcome: 'FINDING',
      location: 'validators/memory.ak:128-137 + lib/ultralife/prc37.ak:18,43,141',
      impact: 'MEDIUM/HIGH (G3): Plutus V3 validity bounds are POSIX ms, but prc37.cycle_slots = 3_196_800 is in seconds. A "37-day cycle" elapses every 53.28 minutes on-chain, and vitality_decay_per_cycle = 1000 kills initial_vitality = 100 after a single 53.3-minute cycle.',
      utxos,
      build: async () => {
        const tb = await newOfflineBuilder(utxos);
        tb.spendingPlutusScriptV3()
          .txIn(freshUtxo.input.txHash, freshUtxo.input.outputIndex, freshUtxo.output.amount, memoryAddr)
          .txInInlineDatumPresent()
          .txInScript(memCbor)
          .txInRedeemerValue(toCborHex(RM.memoryArchiveRedeemer(SYNTH_CONTENT)), 'CBOR', DUMMY_EX_UNITS);
        tb.readOnlyTxInReference(ownerPnftUtxo.input.txHash, ownerPnftUtxo.input.outputIndex);
        tb.txInCollateral(ownerCollU.input.txHash, ownerCollU.input.outputIndex, ownerCollU.output.amount, ownerAddr);
        tb.requiredSignerHash(OWNER_VKH).invalidBefore(laterSlot).invalidHereafter(laterSlot + DEFAULT_VALIDITY_SLOTS);
        tb.changeAddress(ownerAddr).selectUtxosFrom([ownerFeeU]);
        return tb.complete();
      },
    });
  }

  // CHAOS-MEM-05: MarkEmergence boundary check (resonance = 36 < 37)
  {
    const under37 = RM.interpretationDatum({
      substrateRef: SYNTH_SUBSTRATE, interpreter: RM.InterpreterType.Individual,
      interpreterId: ownerPnftId, contentHash: SYNTH_CONTENT, createdAt: loMs,
      resonance: 36, vitality: 100, cycle: memCycle,
    });
    const under37Out = RM.interpretationDatum({
      substrateRef: SYNTH_SUBSTRATE, interpreter: RM.InterpreterType.Community,
      interpreterId: ownerPnftId, contentHash: SYNTH_CONTENT, createdAt: loMs,
      resonance: 36, vitality: 100, cycle: memCycle,
    });
    const u = await makeSyntheticUtxo({
      txHash: 'e5'.repeat(32), index: 0, address: memoryAddr, lovelace: 3_000_000n, datumCbor: toCborHex(under37),
    });
    const feeU = await mkAda('e5', 1, ownerAddr, 30_000_000n);
    const collU = await mkAda('e5', 2, ownerAddr, 10_000_000n);
    const utxos = [u, feeU, collU];
    await chaosCase({
      id: 'CHAOS-MEM-05',
      validator: 'memory',
      label: 'MarkEmergence boundary attack (resonance = 36, one below threshold 37)',
      expectedOutcome: 'REJECTED',
      utxos,
      build: async () => {
        const tb = await newOfflineBuilder(utxos);
        tb.spendingPlutusScriptV3()
          .txIn(u.input.txHash, u.input.outputIndex, u.output.amount, memoryAddr)
          .txInInlineDatumPresent()
          .txInScript(memCbor)
          .txInRedeemerValue(toCborHex(RM.memoryMarkEmergenceRedeemer(SYNTH_CONTENT)), 'CBOR', DUMMY_EX_UNITS);
        tb.txOut(memoryAddr, [{ unit: 'lovelace', quantity: '3000000' }]).txOutInlineDatumValue(toCborHex(under37Out), 'CBOR');
        tb.txInCollateral(collU.input.txHash, collU.input.outputIndex, collU.output.amount, ownerAddr);
        tb.invalidBefore(loSlot).invalidHereafter(hiSlot);
        tb.changeAddress(ownerAddr).selectUtxosFrom([feeU]);
        return tb.complete();
      },
    });
  }

  // CHAOS-MEM-06: MarkEmergence double-emergence on already-Community datum
  {
    const alreadyComm = RM.interpretationDatum({
      substrateRef: SYNTH_SUBSTRATE, interpreter: RM.InterpreterType.Community,
      interpreterId: ownerPnftId, contentHash: SYNTH_CONTENT, createdAt: loMs,
      resonance: 40, vitality: 100, cycle: memCycle,
    });
    const u = await makeSyntheticUtxo({
      txHash: 'e6'.repeat(32), index: 0, address: memoryAddr, lovelace: 3_000_000n, datumCbor: toCborHex(alreadyComm),
    });
    const feeU = await mkAda('e6', 1, ownerAddr, 30_000_000n);
    const collU = await mkAda('e6', 2, ownerAddr, 10_000_000n);
    const utxos = [u, feeU, collU];
    await chaosCase({
      id: 'CHAOS-MEM-06',
      validator: 'memory',
      label: 'MarkEmergence replay on already-Community datum',
      expectedOutcome: 'REJECTED',
      utxos,
      build: async () => {
        const tb = await newOfflineBuilder(utxos);
        tb.spendingPlutusScriptV3()
          .txIn(u.input.txHash, u.input.outputIndex, u.output.amount, memoryAddr)
          .txInInlineDatumPresent()
          .txInScript(memCbor)
          .txInRedeemerValue(toCborHex(RM.memoryMarkEmergenceRedeemer(SYNTH_CONTENT)), 'CBOR', DUMMY_EX_UNITS);
        tb.txOut(memoryAddr, [{ unit: 'lovelace', quantity: '3000000' }]).txOutInlineDatumValue(toCborHex(alreadyComm), 'CBOR');
        tb.txInCollateral(collU.input.txHash, collU.input.outputIndex, collU.output.amount, ownerAddr);
        tb.invalidBefore(loSlot).invalidHereafter(hiSlot);
        tb.changeAddress(ownerAddr).selectUtxosFrom([feeU]);
        return tb.complete();
      },
    });
  }

  report.summary = {
    total: report.cases.length,
    defensesHeld: heldCount,
    findingsSurfaced: findingCount,
    unexpected: unexpectedCount,
  };

  if (JSON_OUT) {
    console.log(JSON.stringify(report, (k, v) => (typeof v === 'bigint' ? v.toString() : v), 2));
  } else {
    log('');
    log(`Summary: ${report.cases.length} chaos cases — ${heldCount} defenses HELD, ${findingCount} REAL FINDINGS surfaced, ${unexpectedCount} unexpected.`);
    if (report.findings.length > 0) {
      log('');
      log('=== REAL PROTOCOL FINDINGS SURFACED (reproduced via aiken tx simulate) ===');
      for (const f of report.findings) {
        log(`- [${f.id}] (${f.validator}) ${f.label}`);
        log(`    Location: ${f.location}`);
        log(`    Impact:   ${f.impact}`);
      }
    }
  }
  if (arg('report')) {
    fs.writeFileSync(arg('report'), JSON.stringify(report, (k, v) => (typeof v === 'bigint' ? v.toString() : v), 2) + '\n');
  }
  process.exit(unexpectedCount ? 1 : 0);
}

run().catch((e) => {
  console.error(`ERROR: ${e.message}`);
  process.exit(1);
});
