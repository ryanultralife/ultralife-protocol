/**
 * Off-chain Plutus Data builders for records.ak, memory.ak, and pnft.ak
 * rehearsal & adversarial simulation suites.
 *
 * Constructor indices and field orders match plutus.json (Plutus V3).
 * No secrets, no wallets, no signing. All rehearsal inputs are synthetic.
 */
import { B, I, L, C, None, Some, utf8Hex } from './plutus-data.mjs';

export const ATTEST_TOKEN_HEX = utf8Hex('ATTEST');
export const ROW_TOKEN_HEX = utf8Hex('ROW');

// PRC-37 constant from lib/ultralife/prc37.ak (37 days in seconds/slots)
export const CYCLE_SLOTS = 3_196_800n;
export const MAX_VALIDITY_WINDOW_MS = 3_600_000;

/** Matches ultralife/prc37.current_cycle(slot) = floor(slot / 3_196_800). */
export const currentCycle = (slotOrMs) => BigInt(slotOrMs) / CYCLE_SLOTS;

const opt = (x) => (x == null ? None : Some(x));
const optB = (hex) => (hex == null ? None : Some(B(hex)));
const optI = (n) => (n == null ? None : Some(I(n)));

// ---------------- Control / Records types ----------------

export const ControlClass = {
  Unrestricted: 0,
  DualUse: 1,
  Medical: 2,
  Nuclear: 3,
  Other: 4,
};

export const CredType = {
  PersonClass: 0,
  EndUser: 1,
  ExportLicense: 2,
  ImportPermit: 3,
  SanctionsScreen: 4,
  FacilityClearance: 5,
};

export const RecordSchema = {
  Hire: 0,
  Credential: 1,
  Task: 2,
  Run: 3,
  LotLink: 4,
  ClaimLink: 5,
  Witness: 6,
  Reveal: 7,
  MerkleRoot: 8,
  ShiftClose: 9,
  InvoiceHash: 10,
  TagEvent: 11,
};

export function controlAttest({ cred, subject, controlClass, destPolicy = '', expirySlot, issuer }) {
  return C(0, [
    C(cred),
    B(subject),
    C(controlClass),
    B(destPolicy),
    I(expirySlot),
    B(issuer),
  ]);
}

export function recordAuth({ holders = [], keyHashes = [], threshold = 1, recovery = '' }) {
  return C(0, [
    L(holders.map(B)),
    L(keyHashes.map(B)),
    I(threshold),
    B(recovery),
  ]);
}

export function recordDatum({
  schema,
  collective,
  bioregion,
  asset = null,
  subject,
  prev = null,
  commit,
  seal = null,
  auth,
  slot,
}) {
  return C(0, [
    C(schema),
    B(collective),
    B(bioregion),
    optB(asset),
    B(subject),
    optB(prev),
    B(commit),
    optB(seal),
    recordAuth(auth),
    I(slot),
  ]);
}

export function transactionRecord({
  sender,
  senderBioregion,
  recipient,
  recipientBioregion,
  amount,
  txTypeCode,
  compoundFlows = [],
  impactAccruedTo,
  slot,
  cycle,
}) {
  return C(0, [
    B(sender),
    B(senderBioregion),
    B(recipient),
    B(recipientBioregion),
    I(amount),
    I(txTypeCode),
    L(compoundFlows),
    B(impactAccruedTo),
    I(slot),
    I(cycle),
  ]);
}

export function avatarCycleStats({
  pnft,
  bioregion,
  cycle,
  txSent = 0,
  volumeSent = 0,
  txReceived = 0,
  volumeReceived = 0,
  uniqueCounterparties = 0,
  netImpact = 0,
  laborCount = 0,
  remediationCount = 0,
}) {
  return C(0, [
    B(pnft),
    B(bioregion),
    I(cycle),
    I(txSent),
    I(volumeSent),
    I(txReceived),
    I(volumeReceived),
    I(uniqueCounterparties),
    I(netImpact),
    I(laborCount),
    I(remediationCount),
  ]);
}

// RecordsDatum variants
export const recordsDatumRecord = (txRec) => C(0, [txRec]);
export const recordsDatumAvatarStats = (stats) => C(1, [stats]);
export const recordsDatumBioregionStats = (stats) => C(2, [stats]);
export const recordsDatumPlant = (recDatum) => C(3, [recDatum]);
export const recordsDatumAttest = (attest) => C(4, [attest]);

// RecordsRedeemer variants
export const recordsCreateRecordRedeemer = (txRec) => C(0, [txRec]);
export const recordsAggregateAvatarRedeemer = ({ pnft, bioregion, cycle }) =>
  C(1, [B(pnft), B(bioregion), I(cycle)]);
export const recordsAggregateBioregionRedeemer = ({ bioregion, cycle }) =>
  C(2, [B(bioregion), I(cycle)]);
export const recordsFinalizeCycleRedeemer = (cycle) => C(3, [I(cycle)]);
export const recordsPostRecordRedeemer = (recDatum) => C(4, [recDatum]);
export const recordsRevealRecordRedeemer = (recordId) => C(5, [B(recordId)]);
export const recordsPostMerkleRootRedeemer = (recDatum) => C(6, [recDatum]);
export const recordsAttestControlRedeemer = (attest) => C(7, [attest]);
export const recordsRevokeAttestRedeemer = () => C(8);

// RecordsMintRedeemer variants
export const recordsMintAttestRedeemer = (attest) => C(0, [attest]);
export const recordsMintRowRedeemer = () => C(1);
export const recordsBurnTokensRedeemer = () => C(2);

// ---------------- Memory types ----------------

export const InterpreterType = {
  Individual: 0,
  Community: 1,
  Collective: 2,
};

export function interpretationDatum({
  substrateRef,
  interpreter = InterpreterType.Individual,
  interpreterId,
  contentHash,
  createdAt,
  resonance = 0,
  vitality = 100,
  cycle,
}) {
  return C(0, [
    B(substrateRef),
    C(interpreter),
    B(interpreterId),
    B(contentHash),
    I(createdAt),
    I(resonance),
    I(vitality),
    I(cycle),
  ]);
}

// MemoryRedeemer variants
export const memoryRecordInterpretationRedeemer = ({ substrateRef, contentHash }) =>
  C(0, [B(substrateRef), B(contentHash)]);
export const memoryResonateRedeemer = (interpretationId) =>
  C(1, [B(interpretationId)]);
export const memoryMarkEmergenceRedeemer = (interpretationId) =>
  C(2, [B(interpretationId)]);
export const memoryArchiveRedeemer = (interpretationId) =>
  C(3, [B(interpretationId)]);

// ---------------- Custom pNFT datum helper (for negative & chaos tests) ----------------

export const VerificationLevel = {
  Basic: 0,
  Ward: 1,
  Standard: 2,
  Verified: 3,
  Steward: 4,
};

export function pnftCustomDatum({
  pnftId,
  ownerVkh,
  level = VerificationLevel.Basic,
  bioregion = null,
  dnaHash = null,
  guardian = null,
  wardSince = null,
  createdAt = 0,
  upgradedAt = null,
  consumerImpact = null,
  nutritionProfile = null,
}) {
  return C(0, [
    B(pnftId),
    B(ownerVkh),
    C(level),
    optB(bioregion),
    optB(dnaHash),
    optB(guardian),
    optI(wardSince),
    I(createdAt),
    optI(upgradedAt),
    opt(consumerImpact),
    opt(nutritionProfile),
  ]);
}
