// =============================================================================
// UltraLife Protocol — authenticated records rows + bounded validity windows
// =============================================================================
//
// Cardano L1 cannot stop anyone from paying ADA with an arbitrary inline datum
// to a script address. So a datum sitting at the records address proves
// nothing on its own. records.ak therefore mints an authenticity token under
// its own script hash (policy id == records script hash):
//
//   "ATTEST"  on a live ControlAttest row. Minted only with the issuer's
//             signature and a non-expired expiry; never leaves the records
//             address except by burning (RevokeAttest).
//   "ROW"     on a UBI pipeline row (Record / AvatarStats / BioregionStats).
//             Minted only by CreateRecord, and conserved / burned by
//             AggregateAvatar / AggregateBioregion / FinalizeCycle.
//
// Consumers (isotope.ak, work_auction.ak, ubi.ak) must only trust a records
// row that sits at Script(records_script) AND carries the matching token.
//
// Time: Plutus V3 validity ranges are POSIX time in milliseconds. Cardano
// slots are 1 second, so "3600 slots" == 3_600_000 ms (1 hour).
//
// =============================================================================

use aiken/collection/list
use aiken/interval.{Finite}
use cardano/address.{Script}
use cardano/assets.{quantity_of}
use cardano/transaction.{InlineDatum, Input, Output, OutputReference, Transaction}
use ultralife/control.{
  ControlAttest, ControlBlock, PersonClass, Unrestricted, control_allows,
  person_class_covers,
}
use ultralife/types.{Attest, AvatarCycleStats, AvatarStats, RecordsDatum}

/// Asset name of the live-attestation authenticity token.
pub const attest_token = "ATTEST"

/// Asset name of the UBI pipeline row authenticity token.
pub const row_token = "ROW"

/// Max width of a validity window: 3600 slots of 1 s == 1 hour, in ms.
pub const max_validity_window = 3_600_000

/// (lo, hi) of a finite validity range with 0 <= lo <= hi and
/// hi - lo <= max_validity_window. Unbounded or too-wide ranges give None,
/// so a caller can never be handed slot 0 or a range spanning months.
pub fn bounded_window(tx: Transaction) -> Option<(Int, Int)> {
  when tx.validity_range.lower_bound.bound_type is {
    Finite(lo) ->
      when tx.validity_range.upper_bound.bound_type is {
        Finite(hi) ->
          if lo >= 0 && hi >= lo && hi - lo <= max_validity_window {
            Some((lo, hi))
          } else {
            None
          }
        _ -> None
      }
    _ -> None
  }
}

/// Finite upper bound of the validity range. The ledger guarantees the tx is
/// only valid at times <= hi, so `expiry > hi` proves an attestation is live
/// for the whole window. An unbounded upper bound gives None.
pub fn upper_bound(tx: Transaction) -> Option<Int> {
  when tx.validity_range.upper_bound.bound_type is {
    Finite(hi) -> Some(hi)
    _ -> None
  }
}

/// ControlAttest rows from reference inputs at Script(records_script) that
/// carry exactly one ATTEST token of policy records_script. Datum-only rows
/// (paid straight to the address) are ignored. Non-records data is skipped.
pub fn authentic_attests(
  tx: Transaction,
  records_script: ByteArray,
) -> List<ControlAttest> {
  list.filter_map(
    tx.reference_inputs,
    fn(input) { authentic_attest_of(input.output, records_script) },
  )
}

pub fn authentic_attest_of(
  out: Output,
  records_script: ByteArray,
) -> Option<ControlAttest> {
  if out.address.payment_credential == Script(records_script) && quantity_of(
    out.value,
    records_script,
    attest_token,
  ) == 1 {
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
}

/// AvatarCycleStats row from an output at Script(records_script) carrying
/// exactly one ROW token of policy records_script.
pub fn authentic_avatar_stats_of(
  out: Output,
  records_script: ByteArray,
) -> Option<AvatarCycleStats> {
  if out.address.payment_credential == Script(records_script) && quantity_of(
    out.value,
    records_script,
    row_token,
  ) == 1 {
    when out.datum is {
      InlineDatum(data) ->
        if data is wrapped: RecordsDatum {
          when wrapped is {
            AvatarStats(s) -> Some(s)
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

/// control_allows evaluated at the validity upper bound. With an unbounded
/// upper bound no attestation counts as live, so only Unrestricted passes.
pub fn control_live(
  block: ControlBlock,
  attests: List<ControlAttest>,
  tx: Transaction,
  subject: ByteArray,
) -> Bool {
  when upper_bound(tx) is {
    Some(hi) -> control_allows(block, attests, hi, subject)
    None -> control_allows(block, [], 0, subject)
  }
}

/// person_class_covers evaluated at the validity upper bound (same rule).
pub fn person_class_live(
  block: ControlBlock,
  attests: List<ControlAttest>,
  tx: Transaction,
) -> Bool {
  when upper_bound(tx) is {
    Some(hi) -> person_class_covers(block.class, attests, hi)
    None -> person_class_covers(block.class, [], 0)
  }
}

// =============================================================================
// TESTS (synthetic fixtures only)
// =============================================================================

const a_records =
  #"5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e"

const a_other_script =
  #"5f5f5f5f5f5f5f5f5f5f5f5f5f5f5f5f5f5f5f5f5f5f5f5f5f5f5f5f"

const a_issuer = #"1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a"

fn a_attest(expiry: Int) -> ControlAttest {
  ControlAttest {
    cred: PersonClass,
    subject: "lot_synthetic",
    class: control.Medical,
    dest_policy: "dest_synthetic",
    expiry_slot: expiry,
    issuer: a_issuer,
  }
}

fn a_block() -> ControlBlock {
  ControlBlock {
    class: control.Medical,
    dest_policy: "dest_synthetic",
    need: [PersonClass],
    qty_cap: 1,
    issuer_set: [a_issuer],
  }
}

fn a_row(script: ByteArray, token: ByteArray, qty: Int, d: RecordsDatum) -> Input {
  Input {
    output_reference: OutputReference {
      transaction_id: #"a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0",
      output_index: 0,
    },
    output: Output {
      address: address.from_script(script),
      value: if qty == 0 {
        assets.from_lovelace(2000000)
      } else {
        assets.add(assets.from_lovelace(2000000), a_records, token, qty)
      },
      datum: InlineDatum(d),
      reference_script: None,
    },
  }
}

fn a_tx(refs: List<Input>, lo: Int, hi: Int) -> Transaction {
  Transaction {
    ..transaction.placeholder,
    reference_inputs: refs,
    validity_range: interval.between(lo, hi),
  }
}

test bounded_window_accepts_one_hour() {
  bounded_window(a_tx([], 1000, 1000 + max_validity_window)) == Some(
    (1000, 1000 + max_validity_window),
  )
}

test bounded_window_rejects_too_wide() {
  // Gemini round-2 example: 0..50_000_100.
  bounded_window(a_tx([], 0, 50000100)) == None && bounded_window(
    a_tx([], 1000, 1001 + max_validity_window),
  ) == None
}

test bounded_window_rejects_unbounded() {
  let lower_open =
    Transaction {
      ..transaction.placeholder,
      validity_range: interval.before(5000),
    }
  let upper_open =
    Transaction {
      ..transaction.placeholder,
      validity_range: interval.after(5000),
    }
  bounded_window(lower_open) == None && bounded_window(upper_open) == None && bounded_window(
    transaction.placeholder,
  ) == None
}

test authentic_attests_requires_token_and_address() {
  let a = a_attest(10000)
  let good = a_row(a_records, attest_token, 1, Attest(a))
  let datum_only = a_row(a_records, attest_token, 0, Attest(a))
  let wrong_token = a_row(a_records, row_token, 1, Attest(a))
  let wrong_addr = a_row(a_other_script, attest_token, 1, Attest(a))
  and {
    authentic_attests(a_tx([good], 0, 10), a_records) == [a],
    authentic_attests(a_tx([datum_only, wrong_token, wrong_addr], 0, 10), a_records) == [],
  }
}

test authentic_attests_skips_non_records_datum() {
  let junk =
    Input {
      ..a_row(a_records, attest_token, 1, Attest(a_attest(1))),
      output: Output {
        ..a_row(a_records, attest_token, 1, Attest(a_attest(1))).output,
        datum: InlineDatum(42),
      },
    }
  authentic_attests(a_tx([junk], 0, 10), a_records) == []
}

test control_live_uses_upper_bound() {
  let a = a_attest(5000)
  let row = a_row(a_records, attest_token, 1, Attest(a))
  let attests = authentic_attests(a_tx([row], 0, 10), a_records)
  and {
    // Live for the whole window: expiry 5000 > hi 4000.
    control_live(a_block(), attests, a_tx([row], 3000, 4000), "lot_synthetic"),
    // Expired at hi: a wide window starting at 0 cannot revive it.
    !control_live(a_block(), attests, a_tx([row], 0, 5000), "lot_synthetic"),
    !control_live(a_block(), attests, a_tx([row], 0, 50000100), "lot_synthetic"),
  }
}

test control_live_unbounded_upper_fails_closed() {
  let a = a_attest(5000)
  let tx =
    Transaction {
      ..transaction.placeholder,
      validity_range: interval.after(0),
    }
  let unrestricted =
    ControlBlock { ..a_block(), class: Unrestricted, need: [], dest_policy: #"" }
  and {
    !control_live(a_block(), [a], tx, "lot_synthetic"),
    !person_class_live(a_block(), [a], tx),
    control_live(unrestricted, [], tx, "lot_synthetic"),
    person_class_live(unrestricted, [], tx),
  }
}

test authentic_avatar_stats_requires_row_token() {
  let s =
    AvatarCycleStats {
      pnft: "pnft_synthetic",
      bioregion: "b",
      cycle: 1,
      tx_sent: 9,
      volume_sent: 9,
      tx_received: 9,
      volume_received: 9,
      unique_counterparties: 9,
      net_impact: 0,
      labor_count: 9,
      remediation_count: 9,
    }
  and {
    authentic_avatar_stats_of(a_row(a_records, row_token, 1, AvatarStats(s)).output, a_records) == Some(
      s,
    ),
    authentic_avatar_stats_of(a_row(a_records, row_token, 0, AvatarStats(s)).output, a_records) == None,
    authentic_avatar_stats_of(
      a_row(a_records, attest_token, 1, AvatarStats(s)).output,
      a_records,
    ) == None,
    authentic_avatar_stats_of(
      a_row(a_other_script, row_token, 1, AvatarStats(s)).output,
      a_records,
    ) == None,
  }
}
