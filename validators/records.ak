// =============================================================================
// UltraLife Protocol — Records
// =============================================================================
//
// Transaction record accumulator.
// Aggregates individual TransactionRecords into:
// - AvatarCycleStats (per-person per-cycle)
// - BioregionCycleStats (per-bioregion per-cycle)
//
// This data drives UBI calculations — pure on-chain.
//
// =============================================================================

use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use aiken/interval.{Finite}
use cardano/address.{Credential}
use cardano/assets.{AssetName, PolicyId, flatten}
use cardano/transaction.{
  InlineDatum, Input, Output, OutputReference, Transaction,
}
use ultralife/prc37.{current_cycle, cycle_end}
use aiken/primitive/bytearray
use ultralife/control.{
  ControlAttest, Hire, MerkleRoot, PersonClass, RecordAuth, RecordDatum, Reveal,
  TagEvent, Unrestricted, Witness,
}
use ultralife/crystal_tag.{creator_pnft_ok, interaction_ok, waveform_log_ok}
use ultralife/types.{
  Attest, AvatarCycleStats, AvatarStats, BioregionCycleStats, BioregionStats,
  Plant, Record, RecordsDatum, TransactionRecord, impact_sign, tx_type_code,
}

// =============================================================================
// REDEEMERS
// =============================================================================

pub type RecordsRedeemer {
  /// Record a transaction (called by token validator)
  CreateRecord { record: TransactionRecord }
  /// Aggregate records into avatar stats
  AggregateAvatar { pnft: AssetName, bioregion: ByteArray, cycle: Int }
  /// Aggregate avatar stats into bioregion stats
  AggregateBioregion { bioregion: ByteArray, cycle: Int }
  /// Finalize cycle stats (lock for UBI calculations)
  FinalizeCycle { cycle: Int }
  /// Hash-only plant record. commit is blake2b(payload || nonce).
  PostRecord { record: RecordDatum }
  /// Opens a commitment as schema=Reveal. No plaintext argument.
  RevealRecord { record_id: ByteArray }
  /// DEPRECATED (locked decision 4, 2026-11-29). Always fails. Provenance
  /// roots go to validators/provenance_anchor.ak (Anchor). Constructor kept so
  /// AttestControl keeps its redeemer index.
  PostMerkleRoot { record: RecordDatum }
  /// Live control witness. Produce / Transfer reference this UTxO.
  AttestControl { attest: ControlAttest }
}

// =============================================================================
// CONFIGURATION
// =============================================================================

pub type RecordsConfig {
  /// Token policy (only token validator can create records)
  token_policy: PolicyId,
  /// pNFT policy
  pnft_policy: PolicyId,
  /// Bioregion policy
  bioregion_policy: PolicyId,
}

// =============================================================================
// VALIDATOR
// =============================================================================

validator records(config: RecordsConfig) {
  spend(
    datum: Option<RecordsDatum>,
    redeemer: RecordsRedeemer,
    own_ref: OutputReference,
    tx: Transaction,
  ) {
    // Every path is bound to the datum of the UTxO being spent, so a row at
    // this address can only be spent by the redeemer meant for its kind.
    expect Some(own_in) = transaction.find_input(tx.inputs, own_ref)
    let own_cred = own_in.output.address.payment_credential
    when redeemer is {
      CreateRecord { record } ->
        // Never spend/destroy a typed records row (Record, AvatarStats,
        // BioregionStats, Plant, Attest). Only a seed UTxO with no datum.
        datum == None && validate_create_record(tx, record, config)
      AggregateAvatar { pnft, bioregion, cycle } -> {
        expect Some(Record(r)) = datum
        ( r.sender == pnft || r.recipient == pnft ) && r.cycle == cycle && validate_aggregate_avatar(
          tx,
          pnft,
          bioregion,
          cycle,
          config,
        )
      }
      AggregateBioregion { bioregion, cycle } -> {
        expect Some(AvatarStats(a)) = datum
        a.bioregion == bioregion && a.cycle == cycle && validate_aggregate_bioregion(
          tx,
          bioregion,
          cycle,
          config,
        )
      }
      FinalizeCycle { cycle } -> {
        expect Some(BioregionStats(b)) = datum
        b.cycle == cycle && validate_finalize_cycle(tx, cycle, config)
      }
      PostRecord { record } -> {
        // Spend one of the signer's own Plant rows; write the next one here.
        expect Some(Plant(prev)) = datum
        single_own_input(tx, own_cred) && auth_signed(tx, prev.auth) && auth_signed(
          tx,
          record.auth,
        ) && validate_post_record(tx, record, own_cred)
      }
      RevealRecord { record_id } ->
        single_own_input(tx, own_cred) && validate_reveal(
          tx,
          datum,
          record_id,
          own_cred,
        )
      PostMerkleRoot { .. } ->
        fail @"PostMerkleRoot is deprecated: use provenance_anchor Anchor"
      AttestControl { attest } -> {
        // Only the issuer may renew or replace its own witness row.
        expect Some(Attest(prev)) = datum
        single_own_input(tx, own_cred) && prev.issuer == attest.issuer && validate_attest(
          tx,
          attest,
          own_cred,
        )
      }
    }
  }

  else(_) {
    fail
  }
}

// =============================================================================
// DATUM TYPES
// =============================================================================
// RecordsDatum is imported from ultralife/types

// =============================================================================
// CREATE RECORD
// =============================================================================

fn validate_create_record(
  tx: Transaction,
  record: TransactionRecord,
  config: RecordsConfig,
) -> Bool {
  // 1. Must be called from token spend (verify token validator is being executed)
  let from_token_spend = verify_token_spend(tx, config.token_policy)
  // 2. Record slot must match transaction
  expect Some(current_slot) = get_slot(tx)
  let slot_valid = record.slot == current_slot
  // 3. Record cycle must be correct
  let expected_cycle = current_cycle(current_slot)
  let cycle_valid = record.cycle == expected_cycle
  // 4. Record datum output created
  let record_created = verify_record_output(tx.outputs, record)
  from_token_spend && slot_valid && cycle_valid && record_created
}

// =============================================================================
// AGGREGATE AVATAR STATS
// =============================================================================

fn validate_aggregate_avatar(
  tx: Transaction,
  pnft: AssetName,
  bioregion: ByteArray,
  cycle: Int,
  config: RecordsConfig,
) -> Bool {
  // Anyone can trigger aggregation (permissionless)

  // 1. Find all TransactionRecords for this pnft and cycle in inputs
  let records = find_avatar_records(tx.inputs, pnft, cycle)

  // 2. Calculate aggregated stats
  let stats = calculate_avatar_stats(records, pnft, bioregion, cycle)
  // 3. Verify stats output created
  let stats_created = verify_avatar_stats_output(tx.outputs, stats)
  // 4. All consumed records must be from this pnft and cycle
  let records_valid = verify_records_match(records, pnft, cycle)
  stats_created && records_valid
}

fn calculate_avatar_stats(
  records: List<TransactionRecord>,
  pnft: AssetName,
  bioregion: ByteArray,
  cycle: Int,
) -> AvatarCycleStats {
  list.foldl(
    records,
    initial_avatar_stats(pnft, bioregion, cycle),
    fn(record, acc) {
      // Count transactions
      let tx_sent =
        if record.sender == pnft {
          acc.tx_sent + 1
        } else {
          acc.tx_sent
        }
      let tx_received =
        if record.recipient == pnft {
          acc.tx_received + 1
        } else {
          acc.tx_received
        }

      // Track volume
      let volume_sent =
        if record.sender == pnft {
          acc.volume_sent + record.amount
        } else {
          acc.volume_sent
        }
      let volume_received =
        if record.recipient == pnft {
          acc.volume_received + record.amount
        } else {
          acc.volume_received
        }

      // Count unique counterparties (simplified - tracks if counterparty is different)
      let is_new_counterparty =
        if record.sender == pnft && record.recipient != pnft {
          1
        } else if record.recipient == pnft && record.sender != pnft {
          1
        } else {
          0
        }
      let unique_counterparties =
        acc.unique_counterparties + is_new_counterparty

      // Count by type using tx_type_code: 0=Labor, 5=Remediation
      let labor_count =
        if record.tx_type_code == 0 && record.sender == pnft {
          acc.labor_count + 1
        } else {
          acc.labor_count
        }
      let remediation_count =
        if record.tx_type_code == 5 {
          acc.remediation_count + 1
        } else {
          acc.remediation_count
        }

      // Net impact from compound flows (simplified)
      let net_impact = acc.net_impact

      AvatarCycleStats {
        pnft,
        bioregion,
        cycle,
        tx_sent,
        volume_sent,
        tx_received,
        volume_received,
        unique_counterparties,
        net_impact,
        labor_count,
        remediation_count,
      }
    },
  )
}

fn initial_avatar_stats(
  pnft: AssetName,
  bioregion: ByteArray,
  cycle: Int,
) -> AvatarCycleStats {
  AvatarCycleStats {
    pnft,
    bioregion,
    cycle,
    tx_sent: 0,
    volume_sent: 0,
    tx_received: 0,
    volume_received: 0,
    unique_counterparties: 0,
    net_impact: 0,
    labor_count: 0,
    remediation_count: 0,
  }
}

// =============================================================================
// AGGREGATE BIOREGION STATS
// =============================================================================

fn validate_aggregate_bioregion(
  tx: Transaction,
  bioregion: ByteArray,
  cycle: Int,
  config: RecordsConfig,
) -> Bool {
  // 1. Find all AvatarCycleStats for this bioregion and cycle
  let avatar_stats = find_bioregion_avatar_stats(tx.inputs, bioregion, cycle)
  // 2. Calculate bioregion aggregates
  let stats = calculate_bioregion_stats(avatar_stats, bioregion, cycle)
  // 3. Verify stats output created
  let stats_created = verify_bioregion_stats_output(tx.outputs, stats)
  stats_created
}

fn calculate_bioregion_stats(
  avatar_stats: List<AvatarCycleStats>,
  bioregion: ByteArray,
  cycle: Int,
) -> BioregionCycleStats {
  list.foldl(
    avatar_stats,
    initial_bioregion_stats(bioregion, cycle),
    fn(avatar, acc) {
      BioregionCycleStats {
        bioregion,
        cycle,
        internal_volume: acc.internal_volume + avatar.volume_sent,
        export_volume: acc.export_volume,
        import_volume: acc.import_volume,
        total_volume: acc.total_volume + avatar.volume_sent + avatar.volume_received,
        unique_participants: acc.unique_participants + avatar.unique_counterparties,
        labor_transactions: acc.labor_transactions + avatar.labor_count,
        net_impact: acc.net_impact + avatar.net_impact,
        active_count: acc.active_count + 1,
      }
    },
  )
}

fn initial_bioregion_stats(
  bioregion: ByteArray,
  cycle: Int,
) -> BioregionCycleStats {
  BioregionCycleStats {
    bioregion,
    cycle,
    internal_volume: 0,
    export_volume: 0,
    import_volume: 0,
    total_volume: 0,
    unique_participants: 0,
    labor_transactions: 0,
    net_impact: 0,
    active_count: 0,
  }
}

// =============================================================================
// FINALIZE CYCLE
// =============================================================================

fn validate_finalize_cycle(
  tx: Transaction,
  cycle: Int,
  config: RecordsConfig,
) -> Bool {
  // 1. Must be after cycle end
  expect Some(current_slot) = get_slot(tx)
  let end = cycle_end(cycle)
  let after_cycle = current_slot > end
  // 2. Stats must be marked finalized
  let stats_finalized = verify_stats_finalized(tx.outputs, cycle)
  after_cycle && stats_finalized
}

// =============================================================================
// HELPERS
// =============================================================================

fn validate_post_record(
  tx: Transaction,
  record: RecordDatum,
  own_cred: Credential,
) -> Bool {
  record.schema != Reveal && record.schema != MerkleRoot && record.schema != Witness && tag_event_ok(
    record,
  ) && spine_ok(
    tx,
    record,
  ) && plant_written(tx, record, own_cred)
}

fn validate_reveal(
  tx: Transaction,
  datum: Option<RecordsDatum>,
  record_id: ByteArray,
  own_cred: Credential,
) -> Bool {
  expect Some(Plant(prev)) = datum
  expect Some(slot) = get_slot(tx)
  expect prev.subject == record_id || prev.commit == record_id
  expect Some(next) = find_plant(tx.outputs, own_cred)
  auth_signed(tx, prev.auth) && next.auth == prev.auth && next.schema == Reveal && next.seal == None && next.subject == prev.subject && next.collective == prev.collective && next.bioregion == prev.bioregion && bytearray.length(
    next.commit,
  ) == 32 && next.slot == slot && next.prev == Some(prev.commit)
}

fn validate_attest(
  tx: Transaction,
  attest: ControlAttest,
  own_cred: Credential,
) -> Bool {
  expect Some(slot) = get_slot(tx)
  attest.issuer != #"" && attest.subject != #"" && attest.expiry_slot > slot && list.has(
    tx.extra_signatories,
    attest.issuer,
  ) && attest_written(tx, attest, own_cred)
}

/// At least `threshold` distinct keys from auth.key_hashes signed the tx.
fn auth_signed(tx: Transaction, auth: RecordAuth) -> Bool {
  let keys = list.unique(auth.key_hashes)
  let signed =
    list.count(keys, fn(k) { list.has(tx.extra_signatories, k) })
  keys != [] && auth.threshold >= 1 && auth.threshold <= list.length(keys) && signed >= auth.threshold
}

fn tag_event_ok(record: RecordDatum) -> Bool {
  when record.schema is {
    TagEvent -> {
      expect Some(machine) = record.asset
      expect Some(enrolled) = record.prev
      expect Some(live) = record.seal
      expect [creator_pnft, .._] = record.auth.holders
      interaction_ok(record.subject, machine) && waveform_log_ok(live, enrolled) && creator_pnft_ok(
        creator_pnft,
      )
    }
    _ -> True
  }
}

fn spine_ok(tx: Transaction, record: RecordDatum) -> Bool {
  expect Some(slot) = get_slot(tx)
  bytearray.length(record.commit) == 32 && record.slot == slot && list.all(
    record.auth.key_hashes,
    fn(k) { bytearray.length(k) == 28 },
  ) && record.collective != #"" && record.bioregion != #""
}

fn plant_written(
  tx: Transaction,
  record: RecordDatum,
  own_cred: Credential,
) -> Bool {
  expect Some(written) = find_plant(tx.outputs, own_cred)
  written == record
}

/// First Plant row written at the records script address. Rows sent to any
/// other address are ignored.
fn find_plant(outputs: List<Output>, own_cred: Credential) -> Option<RecordDatum> {
  list.find_map(
    list.filter(outputs, fn(o) { o.address.payment_credential == own_cred }),
    fn(out) {
      when out.datum is {
        InlineDatum(data) ->
          if data is wrapped: RecordsDatum {
            when wrapped is {
              Plant(rec) -> Some(rec)
              _ -> None
            }
          } else {
            None
          }
        _ -> None
      }
    },
  )
}

fn attest_written(
  tx: Transaction,
  attest: ControlAttest,
  own_cred: Credential,
) -> Bool {
  list.any(
    list.filter(tx.outputs, fn(o) { o.address.payment_credential == own_cred }),
    fn(out) {
      when out.datum is {
        InlineDatum(data) ->
          if data is wrapped: RecordsDatum {
            when wrapped is {
              Attest(a) -> a == attest
              _ -> False
            }
          } else {
            False
          }
        _ -> False
      }
    },
  )
}

/// Finite validity interval required. An unbounded lower bound must not
/// default to slot 0 (that would revive expired attestations and stamp
/// RevealRecord with slot 0).
fn get_slot(tx: Transaction) -> Option<Int> {
  when tx.validity_range.lower_bound.bound_type is {
    Finite(lo) ->
      when tx.validity_range.upper_bound.bound_type is {
        Finite(hi) ->
          if lo >= 0 && hi >= lo {
            Some(lo)
          } else {
            None
          }
        _ -> None
      }
    _ -> None
  }
}

/// Exactly one input at this script, so Post/Reveal/Attest cannot merge two
/// rows onto a single output and destroy one of them.
fn single_own_input(tx: Transaction, own_cred: Credential) -> Bool {
  list.count(tx.inputs, fn(i) { i.output.address.payment_credential == own_cred }) == 1
}

fn verify_token_spend(tx: Transaction, policy: PolicyId) -> Bool {
  // Verify token is being spent in this transaction
  list.any(
    tx.inputs,
    fn(input) {
      list.any(
        flatten(input.output.value),
        fn(asset) {
          let (p, _, qty) = asset
          p == policy && qty > 0
        },
      )
    },
  )
}

fn verify_record_output(
  outputs: List<Output>,
  record: TransactionRecord,
) -> Bool {
  list.any(
    outputs,
    fn(output) {
      when output.datum is {
        InlineDatum(data) -> {
          expect datum: RecordsDatum = data
          when datum is {
            Record(r) -> r == record
            _ -> False
          }
        }
        _ -> False
      }
    },
  )
}

fn find_avatar_records(
  inputs: List<Input>,
  pnft: AssetName,
  cycle: Int,
) -> List<TransactionRecord> {
  list.filter_map(
    inputs,
    fn(input) {
      when input.output.datum is {
        InlineDatum(data) -> {
          expect datum: RecordsDatum = data
          when datum is {
            Record(r) ->
              if ( r.sender == pnft || r.recipient == pnft ) && r.cycle == cycle {
                Some(r)
              } else {
                None
              }
            _ -> None
          }
        }
        _ -> None
      }
    },
  )
}

fn verify_records_match(
  records: List<TransactionRecord>,
  pnft: AssetName,
  cycle: Int,
) -> Bool {
  list.all(
    records,
    fn(r) { ( r.sender == pnft || r.recipient == pnft ) && r.cycle == cycle },
  )
}

fn verify_avatar_stats_output(
  outputs: List<Output>,
  stats: AvatarCycleStats,
) -> Bool {
  list.any(
    outputs,
    fn(output) {
      when output.datum is {
        InlineDatum(data) -> {
          expect datum: RecordsDatum = data
          when datum is {
            AvatarStats(s) -> s == stats
            _ -> False
          }
        }
        _ -> False
      }
    },
  )
}

fn find_bioregion_avatar_stats(
  inputs: List<Input>,
  bioregion: ByteArray,
  cycle: Int,
) -> List<AvatarCycleStats> {
  // Filter avatar stats for this bioregion and cycle
  list.filter_map(
    inputs,
    fn(input) {
      when input.output.datum is {
        InlineDatum(data) -> {
          expect datum: RecordsDatum = data
          when datum is {
            AvatarStats(s) ->
              if s.bioregion == bioregion && s.cycle == cycle {
                Some(s)
              } else {
                None
              }
            _ -> None
          }
        }
        _ -> None
      }
    },
  )
}

fn verify_bioregion_stats_output(
  outputs: List<Output>,
  stats: BioregionCycleStats,
) -> Bool {
  list.any(
    outputs,
    fn(output) {
      when output.datum is {
        InlineDatum(data) -> {
          expect datum: RecordsDatum = data
          when datum is {
            BioregionStats(s) -> s == stats
            _ -> False
          }
        }
        _ -> False
      }
    },
  )
}

fn verify_stats_finalized(outputs: List<Output>, cycle: Int) -> Bool {
  list.any(
    outputs,
    fn(output) {
      when output.datum is {
        InlineDatum(data) -> {
          expect datum: RecordsDatum = data
          when datum is {
            // Check cycle match - stats present for this cycle means finalized
            BioregionStats(s) -> s.cycle == cycle
            _ -> False
          }
        }
        _ -> False
      }
    },
  )
}
// =============================================================================
// DOCUMENTATION
// =============================================================================
//
// DATA FLOW
// =========
//
// 1. Token transaction creates TransactionRecord
// 2. Records aggregated into AvatarCycleStats (per-person)
// 3. Avatar stats aggregated into BioregionCycleStats
// 4. Stats finalized at cycle end
// 5. UBI contract reads finalized stats for distribution
//
// AGGREGATION IS PERMISSIONLESS
// =============================
//
// Anyone can trigger aggregation.
// Incentive: aggregators may receive small reward from governance.
// Stats must be finalized before UBI distribution.
//
// ON-CHAIN DATA INTEGRITY
// =======================
//
// No oracles needed — all data from token transactions.
// Stats are deterministically calculated.
// Finalization locks data for UBI calculations.
//
// =============================================================================

// =============================================================================
// TESTS (synthetic fixtures only; prove the old bypasses now fail)
// =============================================================================

const r_script = #"6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a"

const r_owner = #"0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a"

const r_other = #"0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b"

const r_slot = 500000

const r_commit1 =
  #"c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1"

const r_commit2 =
  #"c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2"

fn r_config() -> RecordsConfig {
  RecordsConfig {
    token_policy: #"7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a",
    pnft_policy: #"9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a",
    bioregion_policy: #"8a8a8a8a8a8a8a8a8a8a8a8a8a8a8a8a8a8a8a8a8a8a8a8a8a8a8a8a",
  }
}

fn r_auth(k: ByteArray) -> RecordAuth {
  RecordAuth { holders: [#"aa"], key_hashes: [k], threshold: 1, recovery: #"" }
}

fn r_plant(k: ByteArray, commit: ByteArray) -> RecordDatum {
  RecordDatum {
    schema: Hire,
    collective: "collective_synthetic",
    bioregion: "bioregion_synthetic",
    asset: None,
    subject: "subject_synthetic",
    prev: None,
    commit,
    seal: None,
    auth: r_auth(k),
    slot: r_slot,
  }
}

fn r_oref() -> OutputReference {
  OutputReference {
    transaction_id: #"f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1",
    output_index: 0,
  }
}

fn r_out(d: RecordsDatum, at_script: Bool) -> Output {
  Output {
    address: if at_script {
      address.from_script(r_script)
    } else {
      address.from_verification_key(r_other)
    },
    value: assets.from_lovelace(2000000),
    datum: InlineDatum(d),
    reference_script: None,
  }
}

fn r_tx(spent: RecordsDatum, outputs: List<Output>, signer: ByteArray) -> Transaction {
  Transaction {
    ..transaction.placeholder,
    inputs: [Input { output_reference: r_oref(), output: r_out(spent, True) }],
    outputs,
    extra_signatories: [signer],
    validity_range: interval.between(r_slot, r_slot + 100),
  }
}

fn r_spend(spent: RecordsDatum, r: RecordsRedeemer, tx: Transaction) -> Bool {
  records.spend(r_config(), Some(spent), r, r_oref(), tx)
}

fn r_attest(issuer: ByteArray) -> ControlAttest {
  ControlAttest {
    cred: PersonClass,
    subject: "subject_synthetic",
    class: Unrestricted,
    dest_policy: #"dd",
    expiry_slot: r_slot + 10000,
    issuer,
  }
}

fn r_ubi_row() -> RecordsDatum {
  Record(
    TransactionRecord {
      sender: "pnft_a",
      sender_bioregion: "b",
      recipient: "pnft_b",
      recipient_bioregion: "b",
      amount: 10,
      tx_type_code: 0,
      compound_flows: [],
      impact_accrued_to: "pnft_a",
      slot: r_slot,
      cycle: current_cycle(r_slot),
    },
  )
}

// ---------- PostRecord ----------

test post_record_owner_ok() {
  let prev = Plant(r_plant(r_owner, r_commit1))
  let next = r_plant(r_owner, r_commit2)
  r_spend(
    prev,
    PostRecord { record: next },
    r_tx(prev, [r_out(Plant(next), True)], r_owner),
  )
}

test post_record_unsigned_fails() {
  // Old bypass: no signature check at all.
  let prev = Plant(r_plant(r_owner, r_commit1))
  let next = r_plant(r_owner, r_commit2)
  !r_spend(
    prev,
    PostRecord { record: next },
    r_tx(prev, [r_out(Plant(next), True)], r_other),
  )
}

test post_record_spend_other_users_plant_fails() {
  // Old bypass: spend someone else's Plant row by writing your own record.
  let prev = Plant(r_plant(r_owner, r_commit1))
  let next = r_plant(r_other, r_commit2)
  !r_spend(
    prev,
    PostRecord { record: next },
    r_tx(prev, [r_out(Plant(next), True)], r_other),
  )
}

test post_record_spend_ubi_row_fails() fail {
  // Old bypass: the spent datum was ignored, so a UBI row was spendable.
  let next = r_plant(r_owner, r_commit2)
  r_spend(
    r_ubi_row(),
    PostRecord { record: next },
    r_tx(r_ubi_row(), [r_out(Plant(next), True)], r_owner),
  )
}

test post_record_output_off_script_fails() fail {
  // Old bypass: the "record" could land at an address the submitter controls.
  let prev = Plant(r_plant(r_owner, r_commit1))
  let next = r_plant(r_owner, r_commit2)
  r_spend(
    prev,
    PostRecord { record: next },
    r_tx(prev, [r_out(Plant(next), False)], r_owner),
  )
}

test post_record_threshold_two_needs_two_keys() {
  let two = RecordAuth { ..r_auth(r_owner), key_hashes: [r_owner, r_other], threshold: 2 }
  let prev = Plant(RecordDatum { ..r_plant(r_owner, r_commit1), auth: two })
  let next = RecordDatum { ..r_plant(r_owner, r_commit2), auth: two }
  let one_signer = r_tx(prev, [r_out(Plant(next), True)], r_owner)
  let both = Transaction { ..one_signer, extra_signatories: [r_owner, r_other] }
  and {
    !r_spend(prev, PostRecord { record: next }, one_signer),
    r_spend(prev, PostRecord { record: next }, both),
  }
}

test post_record_duplicate_key_does_not_meet_threshold() {
  let dup = RecordAuth { ..r_auth(r_owner), key_hashes: [r_owner, r_owner], threshold: 2 }
  let prev = Plant(RecordDatum { ..r_plant(r_owner, r_commit1), auth: dup })
  let next = RecordDatum { ..r_plant(r_owner, r_commit2), auth: dup }
  !r_spend(
    prev,
    PostRecord { record: next },
    r_tx(prev, [r_out(Plant(next), True)], r_owner),
  )
}

// ---------- RevealRecord ----------

fn r_revealed(prev: RecordDatum) -> RecordDatum {
  RecordDatum {
    ..prev,
    schema: Reveal,
    commit: r_commit2,
    prev: Some(prev.commit),
    seal: None,
  }
}

test reveal_owner_ok() {
  let p = r_plant(r_owner, r_commit1)
  r_spend(
    Plant(p),
    RevealRecord { record_id: p.subject },
    r_tx(Plant(p), [r_out(Plant(r_revealed(p)), True)], r_owner),
  )
}

test reveal_unsigned_fails() {
  let p = r_plant(r_owner, r_commit1)
  !r_spend(
    Plant(p),
    RevealRecord { record_id: p.subject },
    r_tx(Plant(p), [r_out(Plant(r_revealed(p)), True)], r_other),
  )
}

test reveal_auth_swap_fails() {
  let p = r_plant(r_owner, r_commit1)
  let swapped = RecordDatum { ..r_revealed(p), auth: r_auth(r_other) }
  !r_spend(
    Plant(p),
    RevealRecord { record_id: p.subject },
    r_tx(Plant(p), [r_out(Plant(swapped), True)], r_owner),
  )
}

test reveal_output_off_script_fails() fail {
  let p = r_plant(r_owner, r_commit1)
  r_spend(
    Plant(p),
    RevealRecord { record_id: p.subject },
    r_tx(Plant(p), [r_out(Plant(r_revealed(p)), False)], r_owner),
  )
}

// ---------- AttestControl ----------

test attest_issuer_ok() {
  let a = r_attest(r_owner)
  r_spend(
    Attest(a),
    AttestControl { attest: a },
    r_tx(Attest(a), [r_out(Attest(a), True)], r_owner),
  )
}

test attest_unsigned_fails() {
  let a = r_attest(r_owner)
  !r_spend(
    Attest(a),
    AttestControl { attest: a },
    r_tx(Attest(a), [r_out(Attest(a), True)], r_other),
  )
}

test attest_other_issuer_takeover_fails() {
  let a = r_attest(r_owner)
  let b = r_attest(r_other)
  !r_spend(
    Attest(a),
    AttestControl { attest: b },
    r_tx(Attest(a), [r_out(Attest(b), True)], r_other),
  )
}

test attest_spend_plant_row_fails() fail {
  // Old bypass: AttestControl ignored the spent datum.
  let p = Plant(r_plant(r_owner, r_commit1))
  let a = r_attest(r_other)
  r_spend(p, AttestControl { attest: a }, r_tx(p, [r_out(Attest(a), True)], r_other))
}

test attest_output_off_script_fails() {
  let a = r_attest(r_owner)
  !r_spend(
    Attest(a),
    AttestControl { attest: a },
    r_tx(Attest(a), [r_out(Attest(a), False)], r_owner),
  )
}

// ---------- PostMerkleRoot (deprecated) ----------

test post_merkle_root_deprecated_fails() fail {
  let p = RecordDatum { ..r_plant(r_owner, r_commit1), schema: MerkleRoot }
  r_spend(
    Plant(p),
    PostMerkleRoot { record: p },
    r_tx(Plant(p), [r_out(Plant(p), True)], r_owner),
  )
}

// ---------- UBI paths cannot spend owned rows ----------

test aggregate_avatar_on_plant_row_fails() fail {
  // Old bypass: AggregateAvatar with zero records + a zero stats output let
  // anyone spend any Plant row.
  let p = Plant(r_plant(r_owner, r_commit1))
  r_spend(
    p,
    AggregateAvatar { pnft: "pnft_a", bioregion: "b", cycle: 0 },
    r_tx(p, [], r_other),
  )
}

test create_record_on_attest_row_fails() {
  let a = Attest(r_attest(r_owner))
  !r_spend(
    a,
    CreateRecord {
      record: TransactionRecord {
        sender: "pnft_a",
        sender_bioregion: "b",
        recipient: "pnft_b",
        recipient_bioregion: "b",
        amount: 1,
        tx_type_code: 0,
        compound_flows: [],
        impact_accrued_to: "pnft_a",
        slot: r_slot,
        cycle: current_cycle(r_slot),
      },
    },
    r_tx(a, [], r_other),
  )
}

test records_create_record_on_avatar_or_bioregion_stats_fails() fail {
  let avatar =
    AvatarStats(
      AvatarCycleStats {
        pnft: "pnft_a",
        bioregion: "b",
        cycle: 0,
        tx_sent: 0,
        volume_sent: 0,
        tx_received: 0,
        volume_received: 0,
        unique_counterparties: 0,
        net_impact: 0,
        labor_count: 0,
        remediation_count: 0,
      },
    )
  let bio =
    BioregionStats(
      BioregionCycleStats {
        bioregion: "b",
        cycle: 0,
        internal_volume: 0,
        export_volume: 0,
        import_volume: 0,
        total_volume: 0,
        unique_participants: 0,
        labor_transactions: 0,
        net_impact: 0,
        active_count: 0,
      },
    )
  let r =
    CreateRecord {
      record: TransactionRecord {
        sender: "pnft_a",
        sender_bioregion: "b",
        recipient: "pnft_b",
        recipient_bioregion: "b",
        amount: 1,
        tx_type_code: 0,
        compound_flows: [],
        impact_accrued_to: "pnft_a",
        slot: r_slot,
        cycle: current_cycle(r_slot),
      },
    }
  r_spend(avatar, r, r_tx(avatar, [], r_other)) || r_spend(
    bio,
    r,
    r_tx(bio, [], r_other),
  ) || r_spend(r_ubi_row(), r, r_tx(r_ubi_row(), [], r_other))
}
