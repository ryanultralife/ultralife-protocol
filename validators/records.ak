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
// AUTHENTICITY (pre-deploy hardening r2): anyone can pay ADA with any inline
// datum to this address, so a datum here proves nothing alone. This script
// also mints under its own hash (see ultralife/authentic):
//   ATTEST  one per live ControlAttest row, minted with the issuer's
//           signature (MintAttest), carried on renewal (AttestControl),
//           burned on RevokeAttest. Never leaves this address otherwise.
//   ROW     one per UBI row (Record / AvatarStats / BioregionStats), minted by
//           CreateRecord, conserved or burned by the aggregation paths.
// isotope.ak / work_auction.ak / ubi.ak only trust rows carrying the token.
//
// =============================================================================

use aiken/collection/dict
use aiken/collection/list
use aiken/interval
use cardano/address.{Credential, Script}
use cardano/assets.{AssetName, PolicyId, flatten, quantity_of}
use cardano/transaction.{
  InlineDatum, Input, Output, OutputReference, Spend, Transaction,
}
use ultralife/authentic.{attest_token, bounded_window, row_token}
use ultralife/prc37.{current_cycle, cycle_end}
use aiken/primitive/bytearray
use ultralife/control.{
  ControlAttest, Hire, MerkleRoot, PersonClass, RecordAuth, RecordDatum, Reveal,
  TagEvent, Unrestricted, Witness,
}
use ultralife/crystal_tag.{creator_pnft_ok, interaction_ok, waveform_log_ok}
use ultralife/types.{
  Attest, AvatarCycleStats, AvatarStats, BioregionCycleStats, BioregionStats,
  Plant, Record, RecordsDatum, TransactionRecord,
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
  /// Issuer withdraws its witness row and burns the ATTEST token.
  /// Appended last so earlier redeemer indices are unchanged.
  RevokeAttest
}

/// Mint redeemer for the authenticity tokens (policy id == this script hash).
pub type RecordsMintRedeemer {
  /// Create one live ControlAttest row carrying one ATTEST token.
  MintAttest { attest: ControlAttest }
  /// Mint / burn ROW tokens. Only valid alongside a records spend whose
  /// redeemer is CreateRecord / AggregateAvatar / AggregateBioregion; that
  /// spend path checks the exact ROW flow.
  MintRow
  /// Burn only (every quantity negative). Spend paths govern which rows die.
  BurnTokens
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
  mint(redeemer: RecordsMintRedeemer, policy_id: PolicyId, tx: Transaction) {
    let minted = dict.to_pairs(assets.tokens(tx.mint, policy_id))
    when redeemer is {
      MintAttest { attest } -> and {
          minted == [Pair(attest_token, 1)],
          attest_fields_ok(tx, attest),
          attest_token_output(tx, policy_id) == Some(attest),
        }
      MintRow -> and {
          minted != [],
          list.all(minted, fn(p) { p.1st == row_token }),
          row_spend_present(tx, policy_id),
        }
      BurnTokens -> minted != [] && list.all(minted, fn(p) { p.2nd < 0 })
    }
  }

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
    expect Script(own_hash) = own_cred
    when redeemer is {
      CreateRecord { record } -> and {
          // Never spend/destroy a typed records row (Record, AvatarStats,
          // BioregionStats, Plant, Attest). Only a seed UTxO with no datum.
          datum == None,
          single_own_input(tx, own_cred),
          // Exactly one ROW minted, landing on the new Record row.
          dict.to_pairs(assets.tokens(tx.mint, own_hash)) == [Pair(row_token, 1)],
          row_output(tx, own_hash) == Some(Record(record)),
          validate_create_record(tx, record, config),
        }
      AggregateAvatar { pnft, bioregion, cycle } -> {
        expect Some(Record(r)) = datum
        ( r.sender == pnft || r.recipient == pnft ) && r.cycle == cycle && validate_aggregate_avatar(
          tx,
          own_hash,
          pnft,
          bioregion,
          cycle,
        )
      }
      AggregateBioregion { bioregion, cycle } -> {
        expect Some(AvatarStats(a)) = datum
        a.bioregion == bioregion && a.cycle == cycle && validate_aggregate_bioregion(
          tx,
          own_hash,
          bioregion,
          cycle,
        )
      }
      FinalizeCycle { cycle } -> {
        expect Some(BioregionStats(b)) = datum
        and {
          b.cycle == cycle,
          single_own_input(tx, own_cred),
          quantity_of(own_in.output.value, own_hash, row_token) == 1,
          no_own_mint(tx, own_hash),
          // The finalized row keeps its ROW token and is carried unchanged.
          row_output(tx, own_hash) == Some(BioregionStats(b)),
          validate_finalize_cycle(tx, cycle),
        }
      }
      PostRecord { record } -> {
        // Spend one of the signer's own Plant rows; write the next one here.
        expect Some(Plant(prev)) = datum
        single_own_input(tx, own_cred) && no_own_mint(tx, own_hash) && auth_signed(
          tx,
          prev.auth,
        ) && auth_signed(tx, record.auth) && validate_post_record(
          tx,
          record,
          own_cred,
        )
      }
      RevealRecord { record_id } ->
        single_own_input(tx, own_cred) && no_own_mint(tx, own_hash) && validate_reveal(
          tx,
          datum,
          record_id,
          own_cred,
        )
      PostMerkleRoot { .. } ->
        fail @"PostMerkleRoot is deprecated: use provenance_anchor Anchor"
      AttestControl { attest } -> {
        // Only the issuer may renew or replace its own witness row. The row
        // must be authentic (carry ATTEST) and the token moves to the renewed
        // row at this address.
        expect Some(Attest(prev)) = datum
        and {
          single_own_input(tx, own_cred),
          quantity_of(own_in.output.value, own_hash, attest_token) == 1,
          no_own_mint(tx, own_hash),
          prev.issuer == attest.issuer,
          validate_attest(tx, attest, own_hash),
        }
      }
      RevokeAttest -> {
        expect Some(Attest(prev)) = datum
        and {
          single_own_input(tx, own_cred),
          list.has(tx.extra_signatories, prev.issuer),
          quantity_of(own_in.output.value, own_hash, attest_token) == 1,
          dict.to_pairs(assets.tokens(tx.mint, own_hash)) == [
            Pair(attest_token, -1),
          ],
        }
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
  // 4. The Record row output (with its ROW token) is checked by the caller.
  from_token_spend && slot_valid && cycle_valid
}

// =============================================================================
// AGGREGATE AVATAR STATS
// =============================================================================

fn validate_aggregate_avatar(
  tx: Transaction,
  own_hash: ByteArray,
  pnft: AssetName,
  bioregion: ByteArray,
  cycle: Int,
) -> Bool {
  // Anyone can trigger aggregation (permissionless).
  // 1. Every input at this script must be an authentic (ROW) Record row for
  //    this pnft and cycle. Datum-only rows paid straight to the address,
  //    and rows from other addresses, are never counted.
  let own_inputs = own_script_inputs(tx, own_hash)
  let records =
    list.filter_map(
      own_inputs,
      fn(i) {
        when authentic_row(i.output, own_hash) is {
          Some(Record(r)) -> Some(r)
          _ -> None
        }
      },
    )
  let n = list.length(own_inputs)
  // 2. Calculate aggregated stats
  let stats = calculate_avatar_stats(records, pnft, bioregion, cycle)
  and {
    n >= 1,
    list.length(records) == n,
    verify_records_match(records, pnft, cycle),
    // 3. One ROW survives on the stats row; the other n - 1 are burned.
    own_mint_is_row(tx, own_hash, 1 - n),
    row_output(tx, own_hash) == Some(AvatarStats(stats)),
  }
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
  own_hash: ByteArray,
  bioregion: ByteArray,
  cycle: Int,
) -> Bool {
  // 1. Every input at this script must be an authentic (ROW) AvatarStats row
  //    for this bioregion and cycle.
  let own_inputs = own_script_inputs(tx, own_hash)
  let avatar_stats =
    list.filter_map(
      own_inputs,
      fn(i) {
        when authentic_row(i.output, own_hash) is {
          Some(AvatarStats(s)) ->
            if s.bioregion == bioregion && s.cycle == cycle {
              Some(s)
            } else {
              None
            }
          _ -> None
        }
      },
    )
  let n = list.length(own_inputs)
  // 2. Calculate bioregion aggregates
  let stats = calculate_bioregion_stats(avatar_stats, bioregion, cycle)
  and {
    n >= 1,
    list.length(avatar_stats) == n,
    // 3. One ROW survives on the bioregion row; the other n - 1 are burned.
    own_mint_is_row(tx, own_hash, 1 - n),
    row_output(tx, own_hash) == Some(BioregionStats(stats)),
  }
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

fn validate_finalize_cycle(tx: Transaction, cycle: Int) -> Bool {
  // Must be after cycle end (lower bound: the ledger guarantees now >= lo).
  expect Some(current_slot) = get_slot(tx)
  current_slot > cycle_end(cycle)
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
  own_hash: ByteArray,
) -> Bool {
  attest_fields_ok(tx, attest) && attest_token_output(tx, own_hash) == Some(
    attest,
  )
}

/// Issuer signed, fields non-empty, and the attestation is live for the
/// WHOLE validity window: expiry_slot > hi of a bounded window. A wide range
/// such as 0..50_000_100 is rejected by bounded_window, and comparing against
/// hi (not lo) means an expired witness cannot be renewed by back-dating lo.
fn attest_fields_ok(tx: Transaction, attest: ControlAttest) -> Bool {
  expect Some((_lo, hi)) = bounded_window(tx)
  attest.issuer != #"" && attest.subject != #"" && attest.expiry_slot > hi && list.has(
    tx.extra_signatories,
    attest.issuer,
  )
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

/// The ControlAttest carried by the single output holding the ATTEST token.
/// Exactly one output in the whole tx may hold it (quantity 1), at this
/// script, with only ADA + the token, no reference script, and an inline
/// Attest datum. Otherwise None, so the token can never leave this address
/// and be re-paid later next to a forged datum.
fn attest_token_output(tx: Transaction, own_hash: ByteArray) -> Option<ControlAttest> {
  when list.filter(tx.outputs, fn(o) { quantity_of(o.value, own_hash, attest_token) != 0 }) is {
    [out] ->
      if token_output_ok(out, own_hash, attest_token) {
        when out.datum is {
          InlineDatum(data) ->
            if data is wrapped: RecordsDatum {
              when wrapped is {
                Attest(a) -> Some(a)
                _ -> None
              }
            } else {
              None
            }
          _ -> None
        }
      } else {
        None
      }
    _ -> None
  }
}

/// The UBI row carried by the single output holding the ROW token (same
/// single-holder rule as attest_token_output). Only Record / AvatarStats /
/// BioregionStats rows may carry ROW.
fn row_output(tx: Transaction, own_hash: ByteArray) -> Option<RecordsDatum> {
  when list.filter(tx.outputs, fn(o) { quantity_of(o.value, own_hash, row_token) != 0 }) is {
    [out] ->
      if token_output_ok(out, own_hash, row_token) {
        authentic_row(out, own_hash)
      } else {
        None
      }
    _ -> None
  }
}

/// At this script, value is exactly ADA + one `token`, no reference script.
fn token_output_ok(out: Output, own_hash: ByteArray, token: ByteArray) -> Bool {
  out.address.payment_credential == Script(own_hash) && assets.without_lovelace(
    out.value,
  ) == assets.from_asset(own_hash, token, 1) && out.reference_script == None
}

/// A UBI row (Record / AvatarStats / BioregionStats) at this script holding
/// exactly one ROW token.
fn authentic_row(out: Output, own_hash: ByteArray) -> Option<RecordsDatum> {
  if out.address.payment_credential == Script(own_hash) && quantity_of(
    out.value,
    own_hash,
    row_token,
  ) == 1 {
    when out.datum is {
      InlineDatum(data) ->
        if data is wrapped: RecordsDatum {
          when wrapped is {
            Record(_) -> Some(wrapped)
            AvatarStats(_) -> Some(wrapped)
            BioregionStats(_) -> Some(wrapped)
            _ -> None
          }
        } else {
          None
        }
      _ -> None
    }
  } else {
    None
  }
}

fn own_script_inputs(tx: Transaction, own_hash: ByteArray) -> List<Input> {
  list.filter(
    tx.inputs,
    fn(i) { i.output.address.payment_credential == Script(own_hash) },
  )
}

/// Nothing minted or burned under this script's policy.
fn no_own_mint(tx: Transaction, own_hash: ByteArray) -> Bool {
  dict.is_empty(assets.tokens(tx.mint, own_hash))
}

/// Own-policy mint is exactly `net` ROW (0 means nothing minted at all).
fn own_mint_is_row(tx: Transaction, own_hash: ByteArray, net: Int) -> Bool {
  let minted = dict.to_pairs(assets.tokens(tx.mint, own_hash))
  if net == 0 {
    minted == []
  } else {
    minted == [Pair(row_token, net)]
  }
}

/// MintRow is only honoured next to a records spend whose redeemer is one of
/// the ROW paths; that spend path checks the exact flow.
fn row_spend_present(tx: Transaction, policy_id: PolicyId) -> Bool {
  list.any(
    tx.redeemers,
    fn(p) {
      when p.1st is {
        Spend(oref) ->
          when transaction.find_input(tx.inputs, oref) is {
            Some(i) ->
              if i.output.address.payment_credential == Script(policy_id) {
                let raw: Data = p.2nd
                if raw is r: RecordsRedeemer {
                  when r is {
                    CreateRecord { .. } -> True
                    AggregateAvatar { .. } -> True
                    AggregateBioregion { .. } -> True
                    _ -> False
                  }
                } else {
                  False
                }
              } else {
                False
              }
            None -> False
          }
        _ -> False
      }
    },
  )
}

/// Lower bound of a bounded validity window (hi - lo <= 1 hour, see
/// ultralife/authentic.bounded_window). Unbounded or too-wide ranges fail,
/// so nothing here can be stamped with slot 0 or a back-dated slot.
fn get_slot(tx: Transaction) -> Option<Int> {
  when bounded_window(tx) is {
    Some((lo, _hi)) -> Some(lo)
    None -> None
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

/// Authenticity token a well-formed row of this kind carries.
fn r_token_for(d: RecordsDatum) -> Option<ByteArray> {
  when d is {
    Attest(_) -> Some(attest_token)
    Record(_) -> Some(row_token)
    AvatarStats(_) -> Some(row_token)
    BioregionStats(_) -> Some(row_token)
    Plant(_) -> None
  }
}

/// Row output. At the script, Attest / UBI rows carry their token (the
/// authentic shape); off-script outputs carry no token.
fn r_out(d: RecordsDatum, at_script: Bool) -> Output {
  let base = assets.from_lovelace(2000000)
  Output {
    address: if at_script {
      address.from_script(r_script)
    } else {
      address.from_verification_key(r_other)
    },
    value: when (at_script, r_token_for(d)) is {
      (True, Some(t)) -> assets.add(base, r_script, t, 1)
      _ -> base
    },
    datum: InlineDatum(d),
    reference_script: None,
  }
}

/// Datum-only row paid straight to the script (no token): the forgery shape.
fn r_out_forged(d: RecordsDatum) -> Output {
  Output { ..r_out(d, True), value: assets.from_lovelace(2000000) }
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

// =============================================================================
// PRE-DEPLOY HARDENING r2 TESTS (synthetic fixtures only)
// =============================================================================

// ---------- get_slot bounded window ----------

fn r_window_tx(lo: Int, hi: Int) -> Transaction {
  Transaction { ..transaction.placeholder, validity_range: interval.between(lo, hi) }
}

test get_slot_bounded_window_ok() {
  and {
    get_slot(r_window_tx(r_slot, r_slot + 100)) == Some(r_slot),
    // Exactly 3600 slots (1 h, in POSIX ms) is still accepted.
    get_slot(r_window_tx(r_slot, r_slot + 3600000)) == Some(r_slot),
  }
}

test get_slot_too_wide_window_rejected() {
  and {
    get_slot(r_window_tx(r_slot, r_slot + 3600001)) == None,
    // Gemini round-2 spoof: 0..50_000_100 used to yield slot 0.
    get_slot(r_window_tx(0, 50000100)) == None,
  }
}

test get_slot_unbounded_window_rejected() {
  let lower_open =
    Transaction { ..transaction.placeholder, validity_range: interval.before(r_slot) }
  let upper_open =
    Transaction { ..transaction.placeholder, validity_range: interval.after(r_slot) }
  get_slot(lower_open) == None && get_slot(upper_open) == None && get_slot(
    transaction.placeholder,
  ) == None
}

// ---------- AttestControl: expiry vs hi, token binding ----------

fn r_attest_tx(
  spent: RecordsDatum,
  outputs: List<Output>,
  signer: ByteArray,
  lo: Int,
  hi: Int,
) -> Transaction {
  Transaction { ..r_tx(spent, outputs, signer), validity_range: interval.between(lo, hi) }
}

test attest_expired_at_upper_bound_fails() {
  // expiry_slot <= hi: live at lo but expired inside the window. Old code
  // compared against lo and accepted this.
  let a = ControlAttest { ..r_attest(r_owner), expiry_slot: r_slot + 50 }
  !r_spend(
    Attest(a),
    AttestControl { attest: a },
    r_attest_tx(Attest(a), [r_out(Attest(a), True)], r_owner, r_slot, r_slot + 100),
  )
}

test attest_expiry_equal_to_hi_fails() {
  let a = ControlAttest { ..r_attest(r_owner), expiry_slot: r_slot + 100 }
  !r_spend(
    Attest(a),
    AttestControl { attest: a },
    r_attest_tx(Attest(a), [r_out(Attest(a), True)], r_owner, r_slot, r_slot + 100),
  )
}

test attest_wide_window_spoof_fails() fail {
  // 0..50_000_100: rejected by bounded_window (expect), cannot pose as slot 0.
  let a = ControlAttest { ..r_attest(r_owner), expiry_slot: 100 }
  r_spend(
    Attest(a),
    AttestControl { attest: a },
    r_attest_tx(Attest(a), [r_out(Attest(a), True)], r_owner, 0, 50000100),
  )
}

test attest_unbounded_window_fails() fail {
  let a = r_attest(r_owner)
  r_spend(
    Attest(a),
    AttestControl { attest: a },
    Transaction {
      ..r_tx(Attest(a), [r_out(Attest(a), True)], r_owner),
      validity_range: interval.after(r_slot),
    },
  )
}

test attest_renew_forged_row_without_token_fails() {
  // Datum-only Attest row (no ATTEST token) cannot be renewed into a live one.
  let a = r_attest(r_owner)
  let tx =
    Transaction {
      ..r_tx(Attest(a), [r_out(Attest(a), True)], r_owner),
      inputs: [Input { output_reference: r_oref(), output: r_out_forged(Attest(a)) }],
    }
  !r_spend(Attest(a), AttestControl { attest: a }, tx)
}

test attest_renew_token_moved_off_script_fails() {
  let a = r_attest(r_owner)
  let off =
    Output {
      ..r_out(Attest(a), False),
      value: assets.add(assets.from_lovelace(2000000), r_script, attest_token, 1),
    }
  !r_spend(
    Attest(a),
    AttestControl { attest: a },
    r_tx(Attest(a), [r_out_forged(Attest(a)), off], r_owner),
  )
}

test attest_renew_extra_forged_output_ok_but_untrusted() {
  // A second datum-only Attest output may exist, but only the token-bearing
  // row is authentic; consumers ignore the other (ultralife/authentic).
  let a = r_attest(r_owner)
  r_spend(
    Attest(a),
    AttestControl { attest: a },
    r_tx(Attest(a), [r_out(Attest(a), True), r_out_forged(Attest(a))], r_owner),
  )
}

test attest_renew_with_own_mint_fails() {
  let a = r_attest(r_owner)
  let tx =
    Transaction {
      ..r_tx(Attest(a), [r_out(Attest(a), True)], r_owner),
      mint: assets.from_asset(r_script, row_token, 1),
    }
  !r_spend(Attest(a), AttestControl { attest: a }, tx)
}

// ---------- MintAttest ----------

fn r_mint_attest_tx(outputs: List<Output>, signer: ByteArray) -> Transaction {
  Transaction {
    ..transaction.placeholder,
    outputs,
    mint: assets.from_asset(r_script, attest_token, 1),
    extra_signatories: [signer],
    validity_range: interval.between(r_slot, r_slot + 100),
  }
}

fn r_mint(r: RecordsMintRedeemer, tx: Transaction) -> Bool {
  records.mint(r_config(), r, r_script, tx)
}

test mint_attest_issuer_ok() {
  let a = r_attest(r_owner)
  r_mint(MintAttest { attest: a }, r_mint_attest_tx([r_out(Attest(a), True)], r_owner))
}

test mint_attest_unsigned_fails() {
  let a = r_attest(r_owner)
  !r_mint(MintAttest { attest: a }, r_mint_attest_tx([r_out(Attest(a), True)], r_other))
}

test mint_attest_expired_fails() {
  let a = ControlAttest { ..r_attest(r_owner), expiry_slot: r_slot + 100 }
  !r_mint(MintAttest { attest: a }, r_mint_attest_tx([r_out(Attest(a), True)], r_owner))
}

test mint_attest_to_wallet_fails() {
  let a = r_attest(r_owner)
  let off =
    Output {
      ..r_out(Attest(a), False),
      value: assets.add(assets.from_lovelace(2000000), r_script, attest_token, 1),
    }
  !r_mint(MintAttest { attest: a }, r_mint_attest_tx([off], r_owner))
}

test mint_attest_datum_mismatch_fails() {
  let a = r_attest(r_owner)
  let b = ControlAttest { ..a, subject: "other_subject" }
  !r_mint(MintAttest { attest: a }, r_mint_attest_tx([r_out(Attest(b), True)], r_owner))
}

test mint_attest_two_tokens_fails() {
  let a = r_attest(r_owner)
  let tx =
    Transaction {
      ..r_mint_attest_tx([r_out(Attest(a), True)], r_owner),
      mint: assets.from_asset(r_script, attest_token, 2),
    }
  !r_mint(MintAttest { attest: a }, tx)
}

test mint_attest_on_non_attest_datum_fails() {
  let a = r_attest(r_owner)
  let row =
    Output {
      ..r_out(Plant(r_plant(r_owner, r_commit1)), True),
      value: assets.add(assets.from_lovelace(2000000), r_script, attest_token, 1),
    }
  !r_mint(MintAttest { attest: a }, r_mint_attest_tx([row], r_owner))
}

// ---------- RevokeAttest / BurnTokens ----------

fn r_revoke_tx(a: ControlAttest, signer: ByteArray, burn: Int) -> Transaction {
  Transaction {
    ..r_tx(Attest(a), [], signer),
    mint: assets.from_asset(r_script, attest_token, burn),
  }
}

test revoke_attest_issuer_ok() {
  let a = r_attest(r_owner)
  let tx = r_revoke_tx(a, r_owner, -1)
  r_spend(Attest(a), RevokeAttest, tx) && r_mint(BurnTokens, tx)
}

test revoke_attest_stranger_fails() {
  let a = r_attest(r_owner)
  !r_spend(Attest(a), RevokeAttest, r_revoke_tx(a, r_other, -1))
}

test revoke_attest_without_burn_fails() {
  let a = r_attest(r_owner)
  !r_spend(Attest(a), RevokeAttest, r_revoke_tx(a, r_owner, 0))
}

test revoke_on_plant_row_fails() fail {
  let p = Plant(r_plant(r_owner, r_commit1))
  r_spend(p, RevokeAttest, r_tx(p, [], r_owner))
}

test burn_tokens_rejects_positive_mint() {
  let a = r_attest(r_owner)
  !r_mint(BurnTokens, r_mint_attest_tx([r_out(Attest(a), True)], r_owner))
}

// ---------- CreateRecord / MintRow ----------

fn r_record(slot: Int) -> TransactionRecord {
  TransactionRecord {
    sender: "pnft_a",
    sender_bioregion: "b",
    recipient: "pnft_b",
    recipient_bioregion: "b",
    amount: 10,
    tx_type_code: 0,
    compound_flows: [],
    impact_accrued_to: "pnft_a",
    slot,
    cycle: current_cycle(slot),
  }
}

fn r_seed_input() -> Input {
  Input {
    output_reference: r_oref(),
    output: Output {
      address: address.from_script(r_script),
      value: assets.from_lovelace(2000000),
      datum: transaction.NoDatum,
      reference_script: None,
    },
  }
}

fn r_ultra_input() -> Input {
  Input {
    output_reference: OutputReference {
      transaction_id: #"f2f2f2f2f2f2f2f2f2f2f2f2f2f2f2f2f2f2f2f2f2f2f2f2f2f2f2f2f2f2f2f2",
      output_index: 0,
    },
    output: Output {
      address: address.from_verification_key(r_owner),
      value: assets.add(assets.from_lovelace(2000000), r_config().token_policy, "ULTRA", 5),
      datum: transaction.NoDatum,
      reference_script: None,
    },
  }
}

fn r_create_tx(rec: TransactionRecord, outputs: List<Output>, row_minted: Int) -> Transaction {
  let redeemer: Data = CreateRecord { record: rec }
  Transaction {
    ..transaction.placeholder,
    inputs: [r_seed_input(), r_ultra_input()],
    outputs,
    mint: if row_minted == 0 {
      assets.zero
    } else {
      assets.from_asset(r_script, row_token, row_minted)
    },
    redeemers: [Pair(Spend(r_oref()), redeemer)],
    extra_signatories: [r_owner],
    validity_range: interval.between(r_slot, r_slot + 100),
  }
}

fn r_create(rec: TransactionRecord, tx: Transaction) -> Bool {
  records.spend(r_config(), None, CreateRecord { record: rec }, r_oref(), tx)
}

test create_record_mints_one_row_ok() {
  let rec = r_record(r_slot)
  let tx = r_create_tx(rec, [r_out(Record(rec), True)], 1)
  r_create(rec, tx) && r_mint(MintRow, tx)
}

test create_record_without_row_mint_fails() {
  let rec = r_record(r_slot)
  !r_create(rec, r_create_tx(rec, [r_out_forged(Record(rec))], 0))
}

test create_record_row_to_wallet_fails() {
  let rec = r_record(r_slot)
  let off =
    Output {
      ..r_out(Record(rec), False),
      value: assets.add(assets.from_lovelace(2000000), r_script, row_token, 1),
    }
  !r_create(rec, r_create_tx(rec, [off], 1))
}

test create_record_two_rows_fails() {
  let rec = r_record(r_slot)
  !r_create(rec, r_create_tx(rec, [r_out(Record(rec), True)], 2))
}

test mint_row_without_row_spend_fails() {
  // ROW cannot be minted next to a non-ROW records spend (e.g. PostRecord).
  let rec = r_record(r_slot)
  let post: Data = PostRecord { record: r_plant(r_owner, r_commit1) }
  let tx =
    Transaction {
      ..r_create_tx(rec, [r_out(Record(rec), True)], 1),
      redeemers: [Pair(Spend(r_oref()), post)],
    }
  !r_mint(MintRow, tx)
}

test mint_row_rejects_attest_token() {
  let rec = r_record(r_slot)
  let tx =
    Transaction {
      ..r_create_tx(rec, [r_out(Record(rec), True)], 1),
      mint: assets.from_asset(r_script, attest_token, 1),
    }
  !r_mint(MintRow, tx)
}

// ---------- AggregateAvatar: only authentic ROW rows count ----------

fn r_row_input(idx: Int, out: Output) -> Input {
  Input {
    output_reference: OutputReference {
      transaction_id: #"f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3",
      output_index: idx,
    },
    output: out,
  }
}

fn r_agg_tx(ins: List<Input>, outputs: List<Output>, net: Int) -> Transaction {
  Transaction {
    ..transaction.placeholder,
    inputs: ins,
    outputs,
    mint: if net == 0 {
      assets.zero
    } else {
      assets.from_asset(r_script, row_token, net)
    },
    validity_range: interval.between(r_slot, r_slot + 100),
  }
}

fn r_agg(first: TransactionRecord, tx: Transaction) -> Bool {
  records.spend(
    r_config(),
    Some(Record(first)),
    AggregateAvatar { pnft: "pnft_a", bioregion: "b", cycle: first.cycle },
    OutputReference {
      transaction_id: #"f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3f3",
      output_index: 0,
    },
    tx,
  )
}

test aggregate_avatar_two_authentic_rows_ok() {
  let r1 = r_record(r_slot)
  let r2 = TransactionRecord { ..r1, amount: 7 }
  let stats = calculate_avatar_stats([r1, r2], "pnft_a", "b", r1.cycle)
  let tx =
    r_agg_tx(
      [r_row_input(0, r_out(Record(r1), True)), r_row_input(1, r_out(Record(r2), True))],
      [r_out(AvatarStats(stats), True)],
      -1,
    )
  r_agg(r1, tx) && r_mint(BurnTokens, tx)
}

test aggregate_avatar_forged_record_input_fails() {
  // A datum-only Record paid to the script must not inflate the stats.
  let r1 = r_record(r_slot)
  let fake = TransactionRecord { ..r1, amount: 1000000 }
  let stats = calculate_avatar_stats([r1, fake], "pnft_a", "b", r1.cycle)
  let tx =
    r_agg_tx(
      [r_row_input(0, r_out(Record(r1), True)), r_row_input(1, r_out_forged(Record(fake)))],
      [r_out(AvatarStats(stats), True)],
      0,
    )
  !r_agg(r1, tx)
}

test aggregate_avatar_wallet_record_input_ignored_fails() {
  // Records held at a wallet are not rows; counting them would let anyone
  // pass in arbitrary datums. Stats that include them do not validate.
  let r1 = r_record(r_slot)
  let fake = TransactionRecord { ..r1, amount: 1000000 }
  let stats = calculate_avatar_stats([r1, fake], "pnft_a", "b", r1.cycle)
  let tx =
    r_agg_tx(
      [r_row_input(0, r_out(Record(r1), True)), r_row_input(1, r_out(Record(fake), False))],
      [r_out(AvatarStats(stats), True)],
      0,
    )
  !r_agg(r1, tx)
}

test aggregate_avatar_wrong_burn_fails() {
  let r1 = r_record(r_slot)
  let r2 = TransactionRecord { ..r1, amount: 7 }
  let stats = calculate_avatar_stats([r1, r2], "pnft_a", "b", r1.cycle)
  let tx =
    r_agg_tx(
      [r_row_input(0, r_out(Record(r1), True)), r_row_input(1, r_out(Record(r2), True))],
      [r_out(AvatarStats(stats), True)],
      0,
    )
  !r_agg(r1, tx)
}

test aggregate_avatar_stats_without_row_fails() {
  let r1 = r_record(r_slot)
  let stats = calculate_avatar_stats([r1], "pnft_a", "b", r1.cycle)
  let tx =
    r_agg_tx([r_row_input(0, r_out(Record(r1), True))], [r_out_forged(AvatarStats(stats))], 0)
  !r_agg(r1, tx)
}

// ---------- FinalizeCycle ----------

test finalize_cycle_carries_row_ok() {
  let b =
    BioregionCycleStats {
      bioregion: "b",
      cycle: 0,
      internal_volume: 1,
      export_volume: 0,
      import_volume: 0,
      total_volume: 1,
      unique_participants: 1,
      labor_transactions: 0,
      net_impact: 0,
      active_count: 1,
    }
  let lo = cycle_end(0) + 1
  let tx =
    Transaction {
      ..r_tx(BioregionStats(b), [r_out(BioregionStats(b), True)], r_other),
      validity_range: interval.between(lo, lo + 100),
    }
  let early =
    Transaction { ..tx, validity_range: interval.between(r_slot, r_slot + 100) }
  let tampered =
    Transaction {
      ..tx,
      outputs: [r_out(BioregionStats(BioregionCycleStats { ..b, total_volume: 99 }), True)],
    }
  and {
    r_spend(BioregionStats(b), FinalizeCycle { cycle: 0 }, tx),
    !r_spend(BioregionStats(b), FinalizeCycle { cycle: 0 }, early),
    !r_spend(BioregionStats(b), FinalizeCycle { cycle: 0 }, tampered),
  }
}
