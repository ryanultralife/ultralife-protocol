#!/usr/bin/env node
/**
 * UltraLife Protocol — Unsigned CBOR tx builders & offline simulation harness for:
 *   - docs/PREPROD_TEST_PLAN.md §2.3–2.6 (pnft.ak unique pnft_id negative cases)
 *   - docs/PREPROD_TEST_PLAN.md §4.1–4.10 (records.ak & memory.ak security regression)
 *
 * SAFETY & HONESTY
 *   - Builds UNSIGNED CBOR only. Holds no keys and never signs.
 *   - Refuses to run if WALLET_SEED_PHRASE is set, or if NETWORK !== 'preprod'.
 *   - All UTxOs, actors, and tx hashes here are SYNTHETIC (offline aiken tx simulate).
 *   - records and memory script hashes are REHEARSAL-ONLY (derived from UNDECIDED
 *     zero-byte placeholder params in rehearsal-params.preprod.json; NOT deployed
 *     preprod scripts).
 *   - Nothing in this script touches live preprod or mainnet.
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
const SYNTH_OWNER_VKH = '0a'.repeat(28);
const SYNTH_STRANGER_VKH = '0b'.repeat(28);
const SYNTH_ISSUER_VKH = '0c'.repeat(28);
const SYNTH_SUBJECT = utf8Hex('subject_rehearsal_01');
const SYNTH_BIOREGION = utf8Hex('bioregion_rehearsal_01');
const SYNTH_COLLECTIVE = utf8Hex('collective_rehearsal_01');
const SYNTH_SUBSTRATE = '5b'.repeat(32);
const SYNTH_CONTENT_HASH = 'c4'.repeat(32);
const SYNTH_COMMIT = 'c1'.repeat(32);

async function run() {
  const { scripts } = await loadRehearsalScripts();
  const baseSlot = 140_000_000;
  const loSlot = baseSlot;
  const hiSlot = baseSlot + DEFAULT_VALIDITY_SLOTS;
  const loMs = slotToMs(loSlot);
  const hiMs = slotToMs(hiSlot);

  const ownerAddr = await enterpriseAddr(SYNTH_OWNER_VKH, false);
  const strangerAddr = await enterpriseAddr(SYNTH_STRANGER_VKH, false);
  const issuerAddr = await enterpriseAddr(SYNTH_ISSUER_VKH, false);
  const recordsAddr = await enterpriseAddr(scripts.records.hash, true);
  const memoryAddr = await enterpriseAddr(scripts.memory.hash, true);

  const report = {
    suite: 'records-memory-and-pnft-negatives',
    mode: MODE,
    network: 'preprod-offline-sim',
    gitSha: gitSha(),
    startedAt: new Date().toISOString(),
    rehearsalOnlyNotice:
      'records and memory script hashes are REHEARSAL-ONLY (UNDECIDED placeholder params). All UTxOs and actors are synthetic. No live preprod txs.',
    scripts: {
      pnft_policy: { hash: scripts.pnft_policy.hash, bytes: scripts.pnft_policy.bytes, rehearsalOnly: false },
      records: { hash: scripts.records.hash, bytes: scripts.records.bytes, rehearsalOnly: true },
      memory: { hash: scripts.memory.hash, bytes: scripts.memory.bytes, rehearsalOnly: true },
    },
    cases: [],
  };

  log('== OFFLINE SIM: pNFT negative cases (§2.3–2.6) + records.ak & memory.ak (§4.1–4.10) ==');
  log(`  pnft_policy: ${scripts.pnft_policy.hash} (${scripts.pnft_policy.bytes} B)`);
  log(`  records:     ${scripts.records.hash} (${scripts.records.bytes} B) [REHEARSAL-ONLY: UNDECIDED params]`);
  log(`  memory:      ${scripts.memory.hash} (${scripts.memory.bytes} B) [REHEARSAL-ONLY: UNDECIDED params]`);
  log('');

  let passed = 0;
  let failed = 0;

  async function evalCase({ id, section, label, expectAccept, utxos, build }) {
    let txHex = null;
    let buildErr = null;
    let sim = null;
    try {
      txHex = await build();
      sim = await simulateTx(txHex, utxos);
    } catch (e) {
      buildErr = e.message || String(e);
    }

    // For negative cases, require that the unsigned tx actually built and failed
    // at phase-2 script evaluation (not a builder crash).
    const ok = buildErr
      ? false
      : expectAccept
        ? sim.accepted === true
        : sim.accepted === false;

    if (ok) passed++;
    else failed++;

    const entry = {
      id,
      section,
      label,
      expectAccept,
      ok,
      built: !!txHex,
      sizeBytes: txHex ? txHex.length / 2 : null,
      accepted: sim ? sim.accepted : false,
      exUnits: sim?.exUnits || null,
      error: buildErr || (sim && !sim.accepted ? shortSimError(sim) : undefined),
    };
    report.cases.push(entry);

    const statusTag = ok ? 'PASS' : 'FAIL';
    const detail = buildErr
      ? `BUILD ERROR: ${buildErr}`
      : expectAccept
        ? `${txHex.length / 2} B unsigned, accepted`
        : `${txHex.length / 2} B unsigned, phase-2 rejected (${shortSimError(sim).slice(0, 100)})`;
    log(`${statusTag}  [${id}] ${label}  — ${detail}`);
    return { ok, txHex, sim };
  }

  // Shared funding / collateral helpers
  const mkAda = (txByte, idx, addr, ada = 25_000_000n) =>
    makeSyntheticUtxo({ txHash: txByte.repeat(32), index: idx, address: addr, lovelace: ada });

  // ===========================================================================
  // SECTION A: pnft.ak unique pnft_id mint gate (§2.1 baseline + §2.3–2.6)
  // ===========================================================================
  log('--- Section A: pnft.ak (§2.1 baseline, §2.3–2.6 negative cases) ---');

  const pnftPolicy = scripts.pnft_policy.hash;
  const pnftCbor = scripts.pnft_policy.meshCbor;

  // §2.1 Baseline valid MintBasic
  const seed21 = { txHash: '11'.repeat(32), index: 0 };
  const pnftId21 = P.pnftIdFromSeed(seed21);
  const utxos21 = [
    await mkAda('11', 0, ownerAddr, 30_000_000n),
    await mkAda('11', 1, ownerAddr, 10_000_000n),
  ];
  const res21 = await evalCase({
    id: '2.1',
    section: 'pnft',
    label: 'MintBasic positive baseline (seed-derived pnft_id)',
    expectAccept: true,
    utxos: utxos21,
    build: async () => {
      const tb = await newOfflineBuilder(utxos21);
      const datum = toCborHex(P.pnftBasicDatum({ pnftId: pnftId21, ownerVkh: SYNTH_OWNER_VKH, createdAt: loMs }));
      tb.txIn(seed21.txHash, seed21.index, utxos21[0].output.amount, ownerAddr);
      tb.mintPlutusScriptV3().mint('1', pnftPolicy, pnftId21).mintingScript(pnftCbor)
        .mintRedeemerValue(toCborHex(P.pnftMintBasicRedeemer({ ownerVkh: SYNTH_OWNER_VKH, seed: seed21 })), 'CBOR', DUMMY_EX_UNITS);
      tb.txOut(ownerAddr, [{ unit: 'lovelace', quantity: '3000000' }, { unit: pnftPolicy + pnftId21, quantity: '1' }])
        .txOutInlineDatumValue(datum, 'CBOR');
      tb.txInCollateral(utxos21[1].input.txHash, utxos21[1].input.outputIndex, utxos21[1].output.amount, ownerAddr);
      tb.requiredSignerHash(SYNTH_OWNER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
      tb.changeAddress(ownerAddr).selectUtxosFrom(utxos21);
      return tb.complete();
    },
  });

  // Extract authentic Basic pNFT UTxO from §2.1 for reuse in records / memory tests
  let authenticPnftUtxo = null;
  if (res21.ok && res21.txHex) {
    const parsed21 = await parseTx(res21.txHex);
    authenticPnftUtxo = await toMeshUtxo(parsed21.txHash, 0, parsed21.outputs[0].out);
  }

  // §2.3 NEG: caller-chosen token name (reuses 2.1's name with a different seed)
  const seed23 = { txHash: '23'.repeat(32), index: 0 };
  const utxos23 = [
    await mkAda('23', 0, ownerAddr, 30_000_000n),
    await mkAda('23', 1, ownerAddr, 10_000_000n),
  ];
  await evalCase({
    id: '2.3',
    section: 'pnft',
    label: 'NEG MintBasic caller-chosen token name (reused name with different seed)',
    expectAccept: false,
    utxos: utxos23,
    build: async () => {
      const tb = await newOfflineBuilder(utxos23);
      const chosenName = pnftId21; // does NOT match pnftIdFromSeed(seed23)
      const datum = toCborHex(P.pnftBasicDatum({ pnftId: chosenName, ownerVkh: SYNTH_OWNER_VKH, createdAt: loMs }));
      tb.txIn(seed23.txHash, seed23.index, utxos23[0].output.amount, ownerAddr);
      tb.mintPlutusScriptV3().mint('1', pnftPolicy, chosenName).mintingScript(pnftCbor)
        .mintRedeemerValue(toCborHex(P.pnftMintBasicRedeemer({ ownerVkh: SYNTH_OWNER_VKH, seed: seed23 })), 'CBOR', DUMMY_EX_UNITS);
      tb.txOut(ownerAddr, [{ unit: 'lovelace', quantity: '3000000' }, { unit: pnftPolicy + chosenName, quantity: '1' }])
        .txOutInlineDatumValue(datum, 'CBOR');
      tb.txInCollateral(utxos23[1].input.txHash, utxos23[1].input.outputIndex, utxos23[1].output.amount, ownerAddr);
      tb.requiredSignerHash(SYNTH_OWNER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
      tb.changeAddress(ownerAddr).selectUtxosFrom(utxos23);
      return tb.complete();
    },
  });

  // §2.4a NEG: mint quantity 2 of derived pnft_id
  const seed24a = { txHash: '24'.repeat(32), index: 0 };
  const pnftId24a = P.pnftIdFromSeed(seed24a);
  const utxos24a = [
    await mkAda('24', 0, ownerAddr, 30_000_000n),
    await mkAda('24', 1, ownerAddr, 10_000_000n),
  ];
  await evalCase({
    id: '2.4a',
    section: 'pnft',
    label: 'NEG MintBasic quantity 2 of derived pnft_id',
    expectAccept: false,
    utxos: utxos24a,
    build: async () => {
      const tb = await newOfflineBuilder(utxos24a);
      const datum = toCborHex(P.pnftBasicDatum({ pnftId: pnftId24a, ownerVkh: SYNTH_OWNER_VKH, createdAt: loMs }));
      tb.txIn(seed24a.txHash, seed24a.index, utxos24a[0].output.amount, ownerAddr);
      tb.mintPlutusScriptV3().mint('2', pnftPolicy, pnftId24a).mintingScript(pnftCbor)
        .mintRedeemerValue(toCborHex(P.pnftMintBasicRedeemer({ ownerVkh: SYNTH_OWNER_VKH, seed: seed24a })), 'CBOR', DUMMY_EX_UNITS);
      tb.txOut(ownerAddr, [{ unit: 'lovelace', quantity: '3000000' }, { unit: pnftPolicy + pnftId24a, quantity: '2' }])
        .txOutInlineDatumValue(datum, 'CBOR');
      tb.txInCollateral(utxos24a[1].input.txHash, utxos24a[1].input.outputIndex, utxos24a[1].output.amount, ownerAddr);
      tb.requiredSignerHash(SYNTH_OWNER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
      tb.changeAddress(ownerAddr).selectUtxosFrom(utxos24a);
      return tb.complete();
    },
  });

  // §2.4b NEG: mint a second extra asset name under pnft_policy
  const seed24b = { txHash: '25'.repeat(32), index: 0 };
  const pnftId24b = P.pnftIdFromSeed(seed24b);
  const extraName = utf8Hex('pn_extra_forged');
  const utxos24b = [
    await mkAda('25', 0, ownerAddr, 30_000_000n),
    await mkAda('25', 1, ownerAddr, 10_000_000n),
  ];
  await evalCase({
    id: '2.4b',
    section: 'pnft',
    label: 'NEG MintBasic extra second asset name minted under pnft_policy',
    expectAccept: false,
    utxos: utxos24b,
    build: async () => {
      const tb = await newOfflineBuilder(utxos24b);
      const datum = toCborHex(P.pnftBasicDatum({ pnftId: pnftId24b, ownerVkh: SYNTH_OWNER_VKH, createdAt: loMs }));
      tb.txIn(seed24b.txHash, seed24b.index, utxos24b[0].output.amount, ownerAddr);
      tb.mintPlutusScriptV3().mint('1', pnftPolicy, pnftId24b).mintingScript(pnftCbor)
        .mintRedeemerValue(toCborHex(P.pnftMintBasicRedeemer({ ownerVkh: SYNTH_OWNER_VKH, seed: seed24b })), 'CBOR', DUMMY_EX_UNITS);
      tb.mintPlutusScriptV3().mint('1', pnftPolicy, extraName).mintingScript(pnftCbor)
        .mintRedeemerValue(toCborHex(P.pnftMintBasicRedeemer({ ownerVkh: SYNTH_OWNER_VKH, seed: seed24b })), 'CBOR', DUMMY_EX_UNITS);
      tb.txOut(ownerAddr, [
        { unit: 'lovelace', quantity: '3000000' },
        { unit: pnftPolicy + pnftId24b, quantity: '1' },
        { unit: pnftPolicy + extraName, quantity: '1' },
      ]).txOutInlineDatumValue(datum, 'CBOR');
      tb.txInCollateral(utxos24b[1].input.txHash, utxos24b[1].input.outputIndex, utxos24b[1].output.amount, ownerAddr);
      tb.requiredSignerHash(SYNTH_OWNER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
      tb.changeAddress(ownerAddr).selectUtxosFrom(utxos24b);
      return tb.complete();
    },
  });

  // §2.5 NEG: datum pnft_id != minted token name
  const seed25 = { txHash: '26'.repeat(32), index: 0 };
  const pnftId25 = P.pnftIdFromSeed(seed25);
  const wrongDatumId = utf8Hex('pn_mismatch_datum_id');
  const utxos25 = [
    await mkAda('26', 0, ownerAddr, 30_000_000n),
    await mkAda('26', 1, ownerAddr, 10_000_000n),
  ];
  await evalCase({
    id: '2.5',
    section: 'pnft',
    label: 'NEG MintBasic datum pnft_id != minted token name',
    expectAccept: false,
    utxos: utxos25,
    build: async () => {
      const tb = await newOfflineBuilder(utxos25);
      const datum = toCborHex(P.pnftBasicDatum({ pnftId: wrongDatumId, ownerVkh: SYNTH_OWNER_VKH, createdAt: loMs }));
      tb.txIn(seed25.txHash, seed25.index, utxos25[0].output.amount, ownerAddr);
      tb.mintPlutusScriptV3().mint('1', pnftPolicy, pnftId25).mintingScript(pnftCbor)
        .mintRedeemerValue(toCborHex(P.pnftMintBasicRedeemer({ ownerVkh: SYNTH_OWNER_VKH, seed: seed25 })), 'CBOR', DUMMY_EX_UNITS);
      tb.txOut(ownerAddr, [{ unit: 'lovelace', quantity: '3000000' }, { unit: pnftPolicy + pnftId25, quantity: '1' }])
        .txOutInlineDatumValue(datum, 'CBOR');
      tb.txInCollateral(utxos25[1].input.txHash, utxos25[1].input.outputIndex, utxos25[1].output.amount, ownerAddr);
      tb.requiredSignerHash(SYNTH_OWNER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
      tb.changeAddress(ownerAddr).selectUtxosFrom(utxos25);
      return tb.complete();
    },
  });

  // §2.6 NEG: dna_hash = Some(...) on Basic mint
  const seed26 = { txHash: '27'.repeat(32), index: 0 };
  const pnftId26 = P.pnftIdFromSeed(seed26);
  const utxos26 = [
    await mkAda('27', 0, ownerAddr, 30_000_000n),
    await mkAda('27', 1, ownerAddr, 10_000_000n),
  ];
  await evalCase({
    id: '2.6',
    section: 'pnft',
    label: 'NEG MintBasic dna_hash = Some(...) rejected (no fake DNA)',
    expectAccept: false,
    utxos: utxos26,
    build: async () => {
      const tb = await newOfflineBuilder(utxos26);
      const datum = toCborHex(RM.pnftCustomDatum({
        pnftId: pnftId26,
        ownerVkh: SYNTH_OWNER_VKH,
        level: RM.VerificationLevel.Basic,
        dnaHash: 'de'.repeat(32),
        createdAt: loMs,
      }));
      tb.txIn(seed26.txHash, seed26.index, utxos26[0].output.amount, ownerAddr);
      tb.mintPlutusScriptV3().mint('1', pnftPolicy, pnftId26).mintingScript(pnftCbor)
        .mintRedeemerValue(toCborHex(P.pnftMintBasicRedeemer({ ownerVkh: SYNTH_OWNER_VKH, seed: seed26 })), 'CBOR', DUMMY_EX_UNITS);
      tb.txOut(ownerAddr, [{ unit: 'lovelace', quantity: '3000000' }, { unit: pnftPolicy + pnftId26, quantity: '1' }])
        .txOutInlineDatumValue(datum, 'CBOR');
      tb.txInCollateral(utxos26[1].input.txHash, utxos26[1].input.outputIndex, utxos26[1].output.amount, ownerAddr);
      tb.requiredSignerHash(SYNTH_OWNER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
      tb.changeAddress(ownerAddr).selectUtxosFrom(utxos26);
      return tb.complete();
    },
  });

  // ===========================================================================
  // SECTION B: records.ak security regression (§4.1–4.8)
  // ===========================================================================
  log('');
  log('--- Section B: records.ak (§4.1–4.8, REHEARSAL-ONLY script hash) ---');

  const recHash = scripts.records.hash;
  const recCbor = scripts.records.meshCbor;
  const liveExpiry = hiMs + 86_400_000; // +24h past window hi

  const attest1 = RM.controlAttest({
    cred: RM.CredType.PersonClass,
    subject: SYNTH_SUBJECT,
    controlClass: RM.ControlClass.DualUse,
    destPolicy: '',
    expirySlot: liveExpiry,
    issuer: SYNTH_ISSUER_VKH,
  });
  const attest1DatumHex = toCborHex(RM.recordsDatumAttest(attest1));

  // §4.1a POS: MintAttest
  const utxos41 = [
    await mkAda('41', 0, issuerAddr, 30_000_000n),
    await mkAda('41', 1, issuerAddr, 10_000_000n),
  ];
  const res41 = await evalCase({
    id: '4.1a',
    section: 'records',
    label: 'MintAttest positive (issuer signs, expiry > hi, window <= 1h, 1 ATTEST on row)',
    expectAccept: true,
    utxos: utxos41,
    build: async () => {
      const tb = await newOfflineBuilder(utxos41);
      tb.mintPlutusScriptV3().mint('1', recHash, RM.ATTEST_TOKEN_HEX).mintingScript(recCbor)
        .mintRedeemerValue(toCborHex(RM.recordsMintAttestRedeemer(attest1)), 'CBOR', DUMMY_EX_UNITS);
      tb.txOut(recordsAddr, [
        { unit: 'lovelace', quantity: '3000000' },
        { unit: recHash + RM.ATTEST_TOKEN_HEX, quantity: '1' },
      ]).txOutInlineDatumValue(attest1DatumHex, 'CBOR');
      tb.txInCollateral(utxos41[1].input.txHash, utxos41[1].input.outputIndex, utxos41[1].output.amount, issuerAddr);
      tb.requiredSignerHash(SYNTH_ISSUER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
      tb.changeAddress(issuerAddr).selectUtxosFrom(utxos41);
      return tb.complete();
    },
  });

  // Extract live ATTEST UTxO from §4.1a
  let liveAttestUtxo = null;
  if (res41.ok && res41.txHex) {
    const parsed41 = await parseTx(res41.txHex);
    liveAttestUtxo = await toMeshUtxo(parsed41.txHash, 0, parsed41.outputs[0].out);
  }

  // §4.1b NEG: MintAttest without issuer signature
  await evalCase({
    id: '4.1b',
    section: 'records',
    label: 'NEG MintAttest signed by stranger instead of issuer',
    expectAccept: false,
    utxos: utxos41,
    build: async () => {
      const tb = await newOfflineBuilder(utxos41);
      tb.mintPlutusScriptV3().mint('1', recHash, RM.ATTEST_TOKEN_HEX).mintingScript(recCbor)
        .mintRedeemerValue(toCborHex(RM.recordsMintAttestRedeemer(attest1)), 'CBOR', DUMMY_EX_UNITS);
      tb.txOut(recordsAddr, [
        { unit: 'lovelace', quantity: '3000000' },
        { unit: recHash + RM.ATTEST_TOKEN_HEX, quantity: '1' },
      ]).txOutInlineDatumValue(attest1DatumHex, 'CBOR');
      tb.txInCollateral(utxos41[1].input.txHash, utxos41[1].input.outputIndex, utxos41[1].output.amount, issuerAddr);
      tb.requiredSignerHash(SYNTH_STRANGER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
      tb.changeAddress(issuerAddr).selectUtxosFrom(utxos41);
      return tb.complete();
    },
  });

  // §4.2a POS: AttestControl renewal with bounded window <= 1h and expiry > hi
  const attestRenewed = RM.controlAttest({
    cred: RM.CredType.PersonClass,
    subject: SYNTH_SUBJECT,
    controlClass: RM.ControlClass.DualUse,
    destPolicy: '',
    expirySlot: hiMs + 172_800_000,
    issuer: SYNTH_ISSUER_VKH,
  });
  const attestRenewedDatumHex = toCborHex(RM.recordsDatumAttest(attestRenewed));
  const utxos42 = [
    liveAttestUtxo,
    await mkAda('42', 0, issuerAddr, 30_000_000n),
    await mkAda('42', 1, issuerAddr, 10_000_000n),
  ];
  await evalCase({
    id: '4.2a',
    section: 'records',
    label: 'AttestControl positive renewal (issuer signs, bounded window <= 1h, expiry > hi)',
    expectAccept: true,
    utxos: utxos42,
    build: async () => {
      const tb = await newOfflineBuilder(utxos42);
      tb.spendingPlutusScriptV3()
        .txIn(liveAttestUtxo.input.txHash, liveAttestUtxo.input.outputIndex, liveAttestUtxo.output.amount, recordsAddr)
        .txInInlineDatumPresent()
        .txInScript(recCbor)
        .txInRedeemerValue(toCborHex(RM.recordsAttestControlRedeemer(attestRenewed)), 'CBOR', DUMMY_EX_UNITS);
      tb.txOut(recordsAddr, [
        { unit: 'lovelace', quantity: '3000000' },
        { unit: recHash + RM.ATTEST_TOKEN_HEX, quantity: '1' },
      ]).txOutInlineDatumValue(attestRenewedDatumHex, 'CBOR');
      tb.txInCollateral(utxos42[2].input.txHash, utxos42[2].input.outputIndex, utxos42[2].output.amount, issuerAddr);
      tb.requiredSignerHash(SYNTH_ISSUER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
      tb.changeAddress(issuerAddr).selectUtxosFrom([utxos42[1]]);
      return tb.complete();
    },
  });

  // §4.2b NEG: AttestControl with validity range wider than 1h (e.g. 3700 slots > 3,600,000 ms)
  await evalCase({
    id: '4.2b',
    section: 'records',
    label: 'NEG AttestControl with validity window wider than 1 hour (3700 slots)',
    expectAccept: false,
    utxos: utxos42,
    build: async () => {
      const tb = await newOfflineBuilder(utxos42);
      tb.spendingPlutusScriptV3()
        .txIn(liveAttestUtxo.input.txHash, liveAttestUtxo.input.outputIndex, liveAttestUtxo.output.amount, recordsAddr)
        .txInInlineDatumPresent()
        .txInScript(recCbor)
        .txInRedeemerValue(toCborHex(RM.recordsAttestControlRedeemer(attestRenewed)), 'CBOR', DUMMY_EX_UNITS);
      tb.txOut(recordsAddr, [
        { unit: 'lovelace', quantity: '3000000' },
        { unit: recHash + RM.ATTEST_TOKEN_HEX, quantity: '1' },
      ]).txOutInlineDatumValue(attestRenewedDatumHex, 'CBOR');
      tb.txInCollateral(utxos42[2].input.txHash, utxos42[2].input.outputIndex, utxos42[2].output.amount, issuerAddr);
      tb.requiredSignerHash(SYNTH_ISSUER_VKH).invalidBefore(loSlot).invalidHereafter(loSlot + 3700);
      tb.changeAddress(issuerAddr).selectUtxosFrom([utxos42[1]]);
      return tb.complete();
    },
  });

  // §4.3 NEG: AttestControl with expiry_slot <= window hi
  const attestExpired = RM.controlAttest({
    cred: RM.CredType.PersonClass,
    subject: SYNTH_SUBJECT,
    controlClass: RM.ControlClass.DualUse,
    destPolicy: '',
    expirySlot: hiMs, // NOT strictly > hi
    issuer: SYNTH_ISSUER_VKH,
  });
  await evalCase({
    id: '4.3',
    section: 'records',
    label: 'NEG AttestControl with expiry_slot <= validity window hi',
    expectAccept: false,
    utxos: utxos42,
    build: async () => {
      const tb = await newOfflineBuilder(utxos42);
      tb.spendingPlutusScriptV3()
        .txIn(liveAttestUtxo.input.txHash, liveAttestUtxo.input.outputIndex, liveAttestUtxo.output.amount, recordsAddr)
        .txInInlineDatumPresent()
        .txInScript(recCbor)
        .txInRedeemerValue(toCborHex(RM.recordsAttestControlRedeemer(attestExpired)), 'CBOR', DUMMY_EX_UNITS);
      tb.txOut(recordsAddr, [
        { unit: 'lovelace', quantity: '3000000' },
        { unit: recHash + RM.ATTEST_TOKEN_HEX, quantity: '1' },
      ]).txOutInlineDatumValue(toCborHex(RM.recordsDatumAttest(attestExpired)), 'CBOR');
      tb.txInCollateral(utxos42[2].input.txHash, utxos42[2].input.outputIndex, utxos42[2].output.amount, issuerAddr);
      tb.requiredSignerHash(SYNTH_ISSUER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
      tb.changeAddress(issuerAddr).selectUtxosFrom([utxos42[1]]);
      return tb.complete();
    },
  });

  // §4.4 NEG: Datum-only Attest UTxO (no ATTEST token) rejected by AttestControl
  const datumOnlyAttestUtxo = await makeSyntheticUtxo({
    txHash: '44'.repeat(32),
    index: 0,
    address: recordsAddr,
    lovelace: 3_000_000n,
    datumCbor: attest1DatumHex,
  });
  const utxos44 = [
    datumOnlyAttestUtxo,
    await mkAda('44', 1, issuerAddr, 30_000_000n),
    await mkAda('44', 2, issuerAddr, 10_000_000n),
  ];
  await evalCase({
    id: '4.4',
    section: 'records',
    label: 'NEG AttestControl on datum-only Attest UTxO (missing ATTEST token)',
    expectAccept: false,
    utxos: utxos44,
    build: async () => {
      const tb = await newOfflineBuilder(utxos44);
      tb.spendingPlutusScriptV3()
        .txIn(datumOnlyAttestUtxo.input.txHash, datumOnlyAttestUtxo.input.outputIndex, datumOnlyAttestUtxo.output.amount, recordsAddr)
        .txInInlineDatumPresent()
        .txInScript(recCbor)
        .txInRedeemerValue(toCborHex(RM.recordsAttestControlRedeemer(attestRenewed)), 'CBOR', DUMMY_EX_UNITS);
      tb.txOut(recordsAddr, [{ unit: 'lovelace', quantity: '3000000' }])
        .txOutInlineDatumValue(attestRenewedDatumHex, 'CBOR');
      tb.txInCollateral(utxos44[2].input.txHash, utxos44[2].input.outputIndex, utxos44[2].output.amount, issuerAddr);
      tb.requiredSignerHash(SYNTH_ISSUER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
      tb.changeAddress(issuerAddr).selectUtxosFrom([utxos44[1]]);
      return tb.complete();
    },
  });

  // §4.5a NEG: RevokeAttest by stranger
  const utxos45 = [
    liveAttestUtxo,
    await mkAda('45', 0, strangerAddr, 30_000_000n),
    await mkAda('45', 1, strangerAddr, 10_000_000n),
    await mkAda('45', 2, issuerAddr, 30_000_000n),
    await mkAda('45', 3, issuerAddr, 10_000_000n),
  ];
  await evalCase({
    id: '4.5a',
    section: 'records',
    label: 'NEG RevokeAttest by stranger (not prev.issuer)',
    expectAccept: false,
    utxos: utxos45,
    build: async () => {
      const tb = await newOfflineBuilder(utxos45);
      tb.spendingPlutusScriptV3()
        .txIn(liveAttestUtxo.input.txHash, liveAttestUtxo.input.outputIndex, liveAttestUtxo.output.amount, recordsAddr)
        .txInInlineDatumPresent()
        .txInScript(recCbor)
        .txInRedeemerValue(toCborHex(RM.recordsRevokeAttestRedeemer()), 'CBOR', DUMMY_EX_UNITS);
      tb.mintPlutusScriptV3().mint('-1', recHash, RM.ATTEST_TOKEN_HEX).mintingScript(recCbor)
        .mintRedeemerValue(toCborHex(RM.recordsBurnTokensRedeemer()), 'CBOR', DUMMY_EX_UNITS);
      tb.txInCollateral(utxos45[2].input.txHash, utxos45[2].input.outputIndex, utxos45[2].output.amount, strangerAddr);
      tb.requiredSignerHash(SYNTH_STRANGER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
      tb.changeAddress(strangerAddr).selectUtxosFrom([utxos45[1]]);
      return tb.complete();
    },
  });

  // §4.5b POS: RevokeAttest by issuer burning -1 ATTEST
  await evalCase({
    id: '4.5b',
    section: 'records',
    label: 'RevokeAttest positive (issuer signs + BurnTokens -1 ATTEST)',
    expectAccept: true,
    utxos: utxos45,
    build: async () => {
      const tb = await newOfflineBuilder(utxos45);
      tb.spendingPlutusScriptV3()
        .txIn(liveAttestUtxo.input.txHash, liveAttestUtxo.input.outputIndex, liveAttestUtxo.output.amount, recordsAddr)
        .txInInlineDatumPresent()
        .txInScript(recCbor)
        .txInRedeemerValue(toCborHex(RM.recordsRevokeAttestRedeemer()), 'CBOR', DUMMY_EX_UNITS);
      tb.mintPlutusScriptV3().mint('-1', recHash, RM.ATTEST_TOKEN_HEX).mintingScript(recCbor)
        .mintRedeemerValue(toCborHex(RM.recordsBurnTokensRedeemer()), 'CBOR', DUMMY_EX_UNITS);
      tb.txInCollateral(utxos45[4].input.txHash, utxos45[4].input.outputIndex, utxos45[4].output.amount, issuerAddr);
      tb.requiredSignerHash(SYNTH_ISSUER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
      tb.changeAddress(issuerAddr).selectUtxosFrom([utxos45[3]]);
      return tb.complete();
    },
  });

  // §4.6 NEG: PostMerkleRoot deprecated on any row
  const plantRec = RM.recordDatum({
    schema: RM.RecordSchema.Hire,
    collective: SYNTH_COLLECTIVE,
    bioregion: SYNTH_BIOREGION,
    subject: SYNTH_SUBJECT,
    commit: SYNTH_COMMIT,
    auth: { holders: [pnftId21], keyHashes: [SYNTH_OWNER_VKH], threshold: 1, recovery: '' },
    slot: loMs,
  });
  const plantUtxo = await makeSyntheticUtxo({
    txHash: '46'.repeat(32),
    index: 0,
    address: recordsAddr,
    lovelace: 3_000_000n,
    datumCbor: toCborHex(RM.recordsDatumPlant(plantRec)),
  });
  const utxos46 = [
    plantUtxo,
    await mkAda('46', 1, ownerAddr, 30_000_000n),
    await mkAda('46', 2, ownerAddr, 10_000_000n),
  ];
  await evalCase({
    id: '4.6',
    section: 'records',
    label: 'NEG PostMerkleRoot deprecated (always fails on any row)',
    expectAccept: false,
    utxos: utxos46,
    build: async () => {
      const tb = await newOfflineBuilder(utxos46);
      tb.spendingPlutusScriptV3()
        .txIn(plantUtxo.input.txHash, plantUtxo.input.outputIndex, plantUtxo.output.amount, recordsAddr)
        .txInInlineDatumPresent()
        .txInScript(recCbor)
        .txInRedeemerValue(toCborHex(RM.recordsPostMerkleRootRedeemer(plantRec)), 'CBOR', DUMMY_EX_UNITS);
      tb.txOut(recordsAddr, [{ unit: 'lovelace', quantity: '3000000' }])
        .txOutInlineDatumValue(toCborHex(RM.recordsDatumPlant(plantRec)), 'CBOR');
      tb.txInCollateral(utxos46[2].input.txHash, utxos46[2].input.outputIndex, utxos46[2].output.amount, ownerAddr);
      tb.requiredSignerHash(SYNTH_OWNER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
      tb.changeAddress(ownerAddr).selectUtxosFrom([utxos46[1]]);
      return tb.complete();
    },
  });

  // §4.7a POS: CreateRecord + MintRow (spends no-datum seed UTxO at records + token_policy input)
  const recSeedUtxo = await makeSyntheticUtxo({
    txHash: '47'.repeat(32),
    index: 0,
    address: recordsAddr,
    lovelace: 3_000_000n,
    datumCbor: null,
  });
  const tokenSpendUtxo = await makeSyntheticUtxo({
    txHash: '47'.repeat(32),
    index: 1,
    address: ownerAddr,
    lovelace: 30_000_000n,
    assets: [{ policy: ZERO28, name: '', qty: 100n }],
  });
  const utxos47 = [
    recSeedUtxo,
    tokenSpendUtxo,
    await mkAda('47', 2, ownerAddr, 10_000_000n),
  ];
  const txRec47 = RM.transactionRecord({
    sender: pnftId21,
    senderBioregion: SYNTH_BIOREGION,
    recipient: utf8Hex('pn_synth_recipient_01'),
    recipientBioregion: SYNTH_BIOREGION,
    amount: 50,
    txTypeCode: 0,
    compoundFlows: [],
    impactAccruedTo: pnftId21,
    slot: loMs,
    cycle: RM.currentCycle(loMs),
  });
  await evalCase({
    id: '4.7a',
    section: 'records',
    label: 'CreateRecord + MintRow positive (1 ROW minted onto Record row)',
    expectAccept: true,
    utxos: utxos47,
    build: async () => {
      const tb = await newOfflineBuilder(utxos47);
      tb.spendingPlutusScriptV3()
        .txIn(recSeedUtxo.input.txHash, recSeedUtxo.input.outputIndex, recSeedUtxo.output.amount, recordsAddr)
        .txInInlineDatumPresent()
        .txInScript(recCbor)
        .txInRedeemerValue(toCborHex(RM.recordsCreateRecordRedeemer(txRec47)), 'CBOR', DUMMY_EX_UNITS);
      tb.txIn(tokenSpendUtxo.input.txHash, tokenSpendUtxo.input.outputIndex, tokenSpendUtxo.output.amount, ownerAddr);
      tb.mintPlutusScriptV3().mint('1', recHash, RM.ROW_TOKEN_HEX).mintingScript(recCbor)
        .mintRedeemerValue(toCborHex(RM.recordsMintRowRedeemer()), 'CBOR', DUMMY_EX_UNITS);
      tb.txOut(recordsAddr, [
        { unit: 'lovelace', quantity: '3000000' },
        { unit: recHash + RM.ROW_TOKEN_HEX, quantity: '1' },
      ]).txOutInlineDatumValue(toCborHex(RM.recordsDatumRecord(txRec47)), 'CBOR');
      tb.txInCollateral(utxos47[2].input.txHash, utxos47[2].input.outputIndex, utxos47[2].output.amount, ownerAddr);
      tb.requiredSignerHash(SYNTH_OWNER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
      tb.changeAddress(ownerAddr).selectUtxosFrom([utxos47[1]]);
      return tb.complete();
    },
  });

  // §4.7b NEG: CreateRecord without ROW mint
  await evalCase({
    id: '4.7b',
    section: 'records',
    label: 'NEG CreateRecord without minting ROW token',
    expectAccept: false,
    utxos: utxos47,
    build: async () => {
      const tb = await newOfflineBuilder(utxos47);
      tb.spendingPlutusScriptV3()
        .txIn(recSeedUtxo.input.txHash, recSeedUtxo.input.outputIndex, recSeedUtxo.output.amount, recordsAddr)
        .txInInlineDatumPresent()
        .txInScript(recCbor)
        .txInRedeemerValue(toCborHex(RM.recordsCreateRecordRedeemer(txRec47)), 'CBOR', DUMMY_EX_UNITS);
      tb.txIn(tokenSpendUtxo.input.txHash, tokenSpendUtxo.input.outputIndex, tokenSpendUtxo.output.amount, ownerAddr);
      tb.txOut(recordsAddr, [{ unit: 'lovelace', quantity: '3000000' }])
        .txOutInlineDatumValue(toCborHex(RM.recordsDatumRecord(txRec47)), 'CBOR');
      tb.txInCollateral(utxos47[2].input.txHash, utxos47[2].input.outputIndex, utxos47[2].output.amount, ownerAddr);
      tb.requiredSignerHash(SYNTH_OWNER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
      tb.changeAddress(ownerAddr).selectUtxosFrom([utxos47[1]]);
      return tb.complete();
    },
  });

  // §4.7c NEG: MintRow standalone without a valid ROW spend redeemer
  await evalCase({
    id: '4.7c',
    section: 'records',
    label: 'NEG MintRow standalone without CreateRecord/Aggregate spend',
    expectAccept: false,
    utxos: utxos47,
    build: async () => {
      const tb = await newOfflineBuilder(utxos47);
      tb.mintPlutusScriptV3().mint('1', recHash, RM.ROW_TOKEN_HEX).mintingScript(recCbor)
        .mintRedeemerValue(toCborHex(RM.recordsMintRowRedeemer()), 'CBOR', DUMMY_EX_UNITS);
      tb.txOut(recordsAddr, [
        { unit: 'lovelace', quantity: '3000000' },
        { unit: recHash + RM.ROW_TOKEN_HEX, quantity: '1' },
      ]).txOutInlineDatumValue(toCborHex(RM.recordsDatumRecord(txRec47)), 'CBOR');
      tb.txInCollateral(utxos47[2].input.txHash, utxos47[2].input.outputIndex, utxos47[2].output.amount, ownerAddr);
      tb.requiredSignerHash(SYNTH_OWNER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
      tb.changeAddress(ownerAddr).selectUtxosFrom([utxos47[1]]);
      return tb.complete();
    },
  });

  // §4.8 NEG: Datum-only AvatarStats (no ROW token) rejected in AggregateBioregion
  const avatarStats = RM.avatarCycleStats({
    pnft: pnftId21,
    bioregion: SYNTH_BIOREGION,
    cycle: RM.currentCycle(loMs),
    txSent: 1,
    volumeSent: 50,
    uniqueCounterparties: 1,
    laborCount: 1,
  });
  const fakeAvatarStatsUtxo = await makeSyntheticUtxo({
    txHash: '48'.repeat(32),
    index: 0,
    address: recordsAddr,
    lovelace: 3_000_000n,
    datumCbor: toCborHex(RM.recordsDatumAvatarStats(avatarStats)),
  });
  const utxos48 = [
    fakeAvatarStatsUtxo,
    await mkAda('48', 1, ownerAddr, 30_000_000n),
    await mkAda('48', 2, ownerAddr, 10_000_000n),
  ];
  await evalCase({
    id: '4.8',
    section: 'records',
    label: 'NEG AggregateBioregion on datum-only AvatarStats row (no ROW token)',
    expectAccept: false,
    utxos: utxos48,
    build: async () => {
      const tb = await newOfflineBuilder(utxos48);
      tb.spendingPlutusScriptV3()
        .txIn(fakeAvatarStatsUtxo.input.txHash, fakeAvatarStatsUtxo.input.outputIndex, fakeAvatarStatsUtxo.output.amount, recordsAddr)
        .txInInlineDatumPresent()
        .txInScript(recCbor)
        .txInRedeemerValue(toCborHex(RM.recordsAggregateBioregionRedeemer({
          bioregion: SYNTH_BIOREGION,
          cycle: RM.currentCycle(loMs),
        })), 'CBOR', DUMMY_EX_UNITS);
      tb.txOut(recordsAddr, [{ unit: 'lovelace', quantity: '3000000' }])
        .txOutInlineDatumValue(toCborHex(RM.recordsDatumAvatarStats(avatarStats)), 'CBOR');
      tb.txInCollateral(utxos48[2].input.txHash, utxos48[2].input.outputIndex, utxos48[2].output.amount, ownerAddr);
      tb.requiredSignerHash(SYNTH_OWNER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
      tb.changeAddress(ownerAddr).selectUtxosFrom([utxos48[1]]);
      return tb.complete();
    },
  });

  // ===========================================================================
  // SECTION C: memory.ak security regression (§4.9–4.10)
  // ===========================================================================
  log('');
  log('--- Section C: memory.ak (§4.9–4.10, REHEARSAL-ONLY script hash) ---');

  const memCbor = scripts.memory.meshCbor;
  const memCycle = RM.currentCycle(loMs);
  const memSeedUtxo = await makeSyntheticUtxo({
    txHash: '49'.repeat(32),
    index: 0,
    address: memoryAddr,
    lovelace: 3_000_000n,
    datumCbor: null,
  });
  const memFeeUtxo = await makeSyntheticUtxo({
    txHash: '49'.repeat(32),
    index: 1,
    address: ownerAddr,
    lovelace: 30_000_000n,
    assets: [{ policy: ZERO28, name: '', qty: 10n }],
  });
  const memCollUtxo = await mkAda('49', 2, ownerAddr, 10_000_000n);
  const newInterpDatum = RM.interpretationDatum({
    substrateRef: SYNTH_SUBSTRATE,
    interpreter: RM.InterpreterType.Individual,
    interpreterId: pnftId21,
    contentHash: SYNTH_CONTENT_HASH,
    createdAt: loMs,
    resonance: 0,
    vitality: 100,
    cycle: memCycle,
  });
  const newInterpDatumHex = toCborHex(newInterpDatum);

  // §4.9a POS: RecordInterpretation with authentic pNFT ref input + bounded window + 1 fee token
  const utxos49a = [memSeedUtxo, memFeeUtxo, memCollUtxo, authenticPnftUtxo];
  await evalCase({
    id: '4.9a',
    section: 'memory',
    label: 'RecordInterpretation positive (authentic pNFT ref, bounded window, 1 fee token)',
    expectAccept: true,
    utxos: utxos49a,
    build: async () => {
      const tb = await newOfflineBuilder(utxos49a);
      tb.spendingPlutusScriptV3()
        .txIn(memSeedUtxo.input.txHash, memSeedUtxo.input.outputIndex, memSeedUtxo.output.amount, memoryAddr)
        .txInInlineDatumPresent()
        .txInScript(memCbor)
        .txInRedeemerValue(toCborHex(RM.memoryRecordInterpretationRedeemer({
          substrateRef: SYNTH_SUBSTRATE,
          contentHash: SYNTH_CONTENT_HASH,
        })), 'CBOR', DUMMY_EX_UNITS);
      tb.readOnlyTxInReference(authenticPnftUtxo.input.txHash, authenticPnftUtxo.input.outputIndex);
      tb.txIn(memFeeUtxo.input.txHash, memFeeUtxo.input.outputIndex, memFeeUtxo.output.amount, ownerAddr);
      tb.txOut(memoryAddr, [{ unit: 'lovelace', quantity: '3000000' }])
        .txOutInlineDatumValue(newInterpDatumHex, 'CBOR');
      tb.txOut(ownerAddr, [
        { unit: 'lovelace', quantity: '3000000' },
        { unit: ZERO28, quantity: '1' },
      ]);
      tb.txInCollateral(memCollUtxo.input.txHash, memCollUtxo.input.outputIndex, memCollUtxo.output.amount, ownerAddr);
      tb.requiredSignerHash(SYNTH_OWNER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
      tb.changeAddress(ownerAddr).selectUtxosFrom([memFeeUtxo]);
      return tb.complete();
    },
  });

  // §4.9b NEG: RecordInterpretation with forged pNFT (inline PnftDatum, no pnft_policy token)
  const forgedPnftUtxo = await makeSyntheticUtxo({
    txHash: '4a'.repeat(32),
    index: 0,
    address: ownerAddr,
    lovelace: 3_000_000n,
    assets: [{ policy: '9b'.repeat(28), name: pnftId21, qty: 1n }],
    datumCbor: toCborHex(P.pnftBasicDatum({ pnftId: pnftId21, ownerVkh: SYNTH_OWNER_VKH, createdAt: loMs })),
  });
  const utxos49b = [memSeedUtxo, memFeeUtxo, memCollUtxo, forgedPnftUtxo];
  await evalCase({
    id: '4.9b',
    section: 'memory',
    label: 'NEG RecordInterpretation with forged pNFT (datum, wrong policy token)',
    expectAccept: false,
    utxos: utxos49b,
    build: async () => {
      const tb = await newOfflineBuilder(utxos49b);
      tb.spendingPlutusScriptV3()
        .txIn(memSeedUtxo.input.txHash, memSeedUtxo.input.outputIndex, memSeedUtxo.output.amount, memoryAddr)
        .txInInlineDatumPresent()
        .txInScript(memCbor)
        .txInRedeemerValue(toCborHex(RM.memoryRecordInterpretationRedeemer({
          substrateRef: SYNTH_SUBSTRATE,
          contentHash: SYNTH_CONTENT_HASH,
        })), 'CBOR', DUMMY_EX_UNITS);
      tb.readOnlyTxInReference(forgedPnftUtxo.input.txHash, forgedPnftUtxo.input.outputIndex);
      tb.txIn(memFeeUtxo.input.txHash, memFeeUtxo.input.outputIndex, memFeeUtxo.output.amount, ownerAddr);
      tb.txOut(memoryAddr, [{ unit: 'lovelace', quantity: '3000000' }])
        .txOutInlineDatumValue(newInterpDatumHex, 'CBOR');
      tb.txOut(ownerAddr, [
        { unit: 'lovelace', quantity: '3000000' },
        { unit: ZERO28, quantity: '1' },
      ]);
      tb.txInCollateral(memCollUtxo.input.txHash, memCollUtxo.input.outputIndex, memCollUtxo.output.amount, ownerAddr);
      tb.requiredSignerHash(SYNTH_OWNER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
      tb.changeAddress(ownerAddr).selectUtxosFrom([memFeeUtxo]);
      return tb.complete();
    },
  });

  // §4.9c NEG: RecordInterpretation with unbounded validity range
  await evalCase({
    id: '4.9c',
    section: 'memory',
    label: 'NEG RecordInterpretation with unbounded validity range',
    expectAccept: false,
    utxos: utxos49a,
    build: async () => {
      const tb = await newOfflineBuilder(utxos49a);
      tb.spendingPlutusScriptV3()
        .txIn(memSeedUtxo.input.txHash, memSeedUtxo.input.outputIndex, memSeedUtxo.output.amount, memoryAddr)
        .txInInlineDatumPresent()
        .txInScript(memCbor)
        .txInRedeemerValue(toCborHex(RM.memoryRecordInterpretationRedeemer({
          substrateRef: SYNTH_SUBSTRATE,
          contentHash: SYNTH_CONTENT_HASH,
        })), 'CBOR', DUMMY_EX_UNITS);
      tb.readOnlyTxInReference(authenticPnftUtxo.input.txHash, authenticPnftUtxo.input.outputIndex);
      tb.txIn(memFeeUtxo.input.txHash, memFeeUtxo.input.outputIndex, memFeeUtxo.output.amount, ownerAddr);
      tb.txOut(memoryAddr, [{ unit: 'lovelace', quantity: '3000000' }])
        .txOutInlineDatumValue(newInterpDatumHex, 'CBOR');
      tb.txOut(ownerAddr, [
        { unit: 'lovelace', quantity: '3000000' },
        { unit: ZERO28, quantity: '1' },
      ]);
      tb.txInCollateral(memCollUtxo.input.txHash, memCollUtxo.input.outputIndex, memCollUtxo.output.amount, ownerAddr);
      tb.requiredSignerHash(SYNTH_OWNER_VKH); // intentionally no invalidBefore / invalidHereafter
      tb.changeAddress(ownerAddr).selectUtxosFrom([memFeeUtxo]);
      return tb.complete();
    },
  });

  // §4.10a POS: MarkEmergence (Individual, resonance == 37 -> Community)
  const readyForEmergence = RM.interpretationDatum({
    substrateRef: SYNTH_SUBSTRATE,
    interpreter: RM.InterpreterType.Individual,
    interpreterId: pnftId21,
    contentHash: SYNTH_CONTENT_HASH,
    createdAt: loMs,
    resonance: 37,
    vitality: 100,
    cycle: memCycle,
  });
  const emergedDatum = RM.interpretationDatum({
    substrateRef: SYNTH_SUBSTRATE,
    interpreter: RM.InterpreterType.Community,
    interpreterId: pnftId21,
    contentHash: SYNTH_CONTENT_HASH,
    createdAt: loMs,
    resonance: 37,
    vitality: 100,
    cycle: memCycle,
  });
  const emergenceUtxo = await makeSyntheticUtxo({
    txHash: '4b'.repeat(32),
    index: 0,
    address: memoryAddr,
    lovelace: 3_000_000n,
    datumCbor: toCborHex(readyForEmergence),
  });
  const utxos410 = [
    emergenceUtxo,
    await mkAda('4b', 1, ownerAddr, 30_000_000n),
    await mkAda('4b', 2, ownerAddr, 10_000_000n),
    authenticPnftUtxo,
  ];
  await evalCase({
    id: '4.10a',
    section: 'memory',
    label: 'MarkEmergence positive (Individual resonance=37 -> Community, unchanged fields)',
    expectAccept: true,
    utxos: utxos410,
    build: async () => {
      const tb = await newOfflineBuilder(utxos410);
      tb.spendingPlutusScriptV3()
        .txIn(emergenceUtxo.input.txHash, emergenceUtxo.input.outputIndex, emergenceUtxo.output.amount, memoryAddr)
        .txInInlineDatumPresent()
        .txInScript(memCbor)
        .txInRedeemerValue(toCborHex(RM.memoryMarkEmergenceRedeemer(SYNTH_CONTENT_HASH)), 'CBOR', DUMMY_EX_UNITS);
      tb.txOut(memoryAddr, [{ unit: 'lovelace', quantity: '3000000' }])
        .txOutInlineDatumValue(toCborHex(emergedDatum), 'CBOR');
      tb.txInCollateral(utxos410[2].input.txHash, utxos410[2].input.outputIndex, utxos410[2].output.amount, ownerAddr);
      tb.invalidBefore(loSlot).invalidHereafter(hiSlot);
      tb.changeAddress(ownerAddr).selectUtxosFrom([utxos410[1]]);
      return tb.complete();
    },
  });

  // §4.10b NEG: MarkEmergence with tampered continuing datum (altered resonance)
  const tamperedEmerged = RM.interpretationDatum({
    substrateRef: SYNTH_SUBSTRATE,
    interpreter: RM.InterpreterType.Community,
    interpreterId: pnftId21,
    contentHash: SYNTH_CONTENT_HASH,
    createdAt: loMs,
    resonance: 99, // tampered!
    vitality: 100,
    cycle: memCycle,
  });
  await evalCase({
    id: '4.10b',
    section: 'memory',
    label: 'NEG MarkEmergence with tampered continuing datum',
    expectAccept: false,
    utxos: utxos410,
    build: async () => {
      const tb = await newOfflineBuilder(utxos410);
      tb.spendingPlutusScriptV3()
        .txIn(emergenceUtxo.input.txHash, emergenceUtxo.input.outputIndex, emergenceUtxo.output.amount, memoryAddr)
        .txInInlineDatumPresent()
        .txInScript(memCbor)
        .txInRedeemerValue(toCborHex(RM.memoryMarkEmergenceRedeemer(SYNTH_CONTENT_HASH)), 'CBOR', DUMMY_EX_UNITS);
      tb.txOut(memoryAddr, [{ unit: 'lovelace', quantity: '3000000' }])
        .txOutInlineDatumValue(toCborHex(tamperedEmerged), 'CBOR');
      tb.txInCollateral(utxos410[2].input.txHash, utxos410[2].input.outputIndex, utxos410[2].output.amount, ownerAddr);
      tb.invalidBefore(loSlot).invalidHereafter(hiSlot);
      tb.changeAddress(ownerAddr).selectUtxosFrom([utxos410[1]]);
      return tb.complete();
    },
  });

  // §4.10c POS: Archive by original interpreter once vitality decayed to 0
  const dormantDatum = RM.interpretationDatum({
    substrateRef: SYNTH_SUBSTRATE,
    interpreter: RM.InterpreterType.Individual,
    interpreterId: pnftId21,
    contentHash: SYNTH_CONTENT_HASH,
    createdAt: loMs - 4_000_000,
    resonance: 0,
    vitality: 100,
    cycle: memCycle - 1n, // 1 cycle elapsed -> decay = 1000 >= 100 -> vitality == 0
  });
  const dormantUtxo = await makeSyntheticUtxo({
    txHash: '4c'.repeat(32),
    index: 0,
    address: memoryAddr,
    lovelace: 3_000_000n,
    datumCbor: toCborHex(dormantDatum),
  });
  const utxos410c = [
    dormantUtxo,
    await mkAda('4c', 1, ownerAddr, 30_000_000n),
    await mkAda('4c', 2, ownerAddr, 10_000_000n),
    await mkAda('4c', 3, strangerAddr, 30_000_000n),
    await mkAda('4c', 4, strangerAddr, 10_000_000n),
    authenticPnftUtxo,
  ];
  await evalCase({
    id: '4.10c',
    section: 'memory',
    label: 'Archive positive (dormant vitality=0, original interpreter pNFT + owner sig)',
    expectAccept: true,
    utxos: utxos410c,
    build: async () => {
      const tb = await newOfflineBuilder(utxos410c);
      tb.spendingPlutusScriptV3()
        .txIn(dormantUtxo.input.txHash, dormantUtxo.input.outputIndex, dormantUtxo.output.amount, memoryAddr)
        .txInInlineDatumPresent()
        .txInScript(memCbor)
        .txInRedeemerValue(toCborHex(RM.memoryArchiveRedeemer(SYNTH_CONTENT_HASH)), 'CBOR', DUMMY_EX_UNITS);
      tb.readOnlyTxInReference(authenticPnftUtxo.input.txHash, authenticPnftUtxo.input.outputIndex);
      tb.txInCollateral(utxos410c[2].input.txHash, utxos410c[2].input.outputIndex, utxos410c[2].output.amount, ownerAddr);
      tb.requiredSignerHash(SYNTH_OWNER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
      tb.changeAddress(ownerAddr).selectUtxosFrom([utxos410c[1]]);
      return tb.complete();
    },
  });

  // §4.10d NEG: Archive by stranger (not original interpreter)
  await evalCase({
    id: '4.10d',
    section: 'memory',
    label: 'NEG Archive by stranger (signed by stranger, not original interpreter)',
    expectAccept: false,
    utxos: utxos410c,
    build: async () => {
      const tb = await newOfflineBuilder(utxos410c);
      tb.spendingPlutusScriptV3()
        .txIn(dormantUtxo.input.txHash, dormantUtxo.input.outputIndex, dormantUtxo.output.amount, memoryAddr)
        .txInInlineDatumPresent()
        .txInScript(memCbor)
        .txInRedeemerValue(toCborHex(RM.memoryArchiveRedeemer(SYNTH_CONTENT_HASH)), 'CBOR', DUMMY_EX_UNITS);
      tb.readOnlyTxInReference(authenticPnftUtxo.input.txHash, authenticPnftUtxo.input.outputIndex);
      tb.txInCollateral(utxos410c[4].input.txHash, utxos410c[4].input.outputIndex, utxos410c[4].output.amount, strangerAddr);
      tb.requiredSignerHash(SYNTH_STRANGER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
      tb.changeAddress(strangerAddr).selectUtxosFrom([utxos410c[3]]);
      return tb.complete();
    },
  });

  // §4.10e NEG: Archive while vitality > 0 (same cycle)
  await evalCase({
    id: '4.10e',
    section: 'memory',
    label: 'NEG Archive while vitality > 0 (current cycle, not dormant)',
    expectAccept: false,
    utxos: utxos410,
    build: async () => {
      const tb = await newOfflineBuilder(utxos410);
      tb.spendingPlutusScriptV3()
        .txIn(emergenceUtxo.input.txHash, emergenceUtxo.input.outputIndex, emergenceUtxo.output.amount, memoryAddr)
        .txInInlineDatumPresent()
        .txInScript(memCbor)
        .txInRedeemerValue(toCborHex(RM.memoryArchiveRedeemer(SYNTH_CONTENT_HASH)), 'CBOR', DUMMY_EX_UNITS);
      tb.readOnlyTxInReference(authenticPnftUtxo.input.txHash, authenticPnftUtxo.input.outputIndex);
      tb.txInCollateral(utxos410[2].input.txHash, utxos410[2].input.outputIndex, utxos410[2].output.amount, ownerAddr);
      tb.requiredSignerHash(SYNTH_OWNER_VKH).invalidBefore(loSlot).invalidHereafter(hiSlot);
      tb.changeAddress(ownerAddr).selectUtxosFrom([utxos410[1]]);
      return tb.complete();
    },
  });

  report.summary = { total: passed + failed, passed, failed };
  if (JSON_OUT) {
    console.log(JSON.stringify(report, (k, v) => (typeof v === 'bigint' ? v.toString() : v), 2));
  } else {
    log(`\n${passed}/${passed + failed} checks passed.`);
  }
  if (arg('report')) {
    fs.writeFileSync(arg('report'), JSON.stringify(report, (k, v) => (typeof v === 'bigint' ? v.toString() : v), 2) + '\n');
  }
  process.exit(failed ? 1 : 0);
}

run().catch((e) => {
  console.error(`ERROR: ${e.message}`);
  process.exit(1);
});
