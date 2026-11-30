// =============================================================================
// UltraLife Protocol — UBI (Universal Basic Income)
// =============================================================================
//
// LAYER 5: DISTRIBUTION
//
// UBI FUNDING: 100% from transaction fees. No accrual. No separate pool.
//
// ALGORITHM:
// 1. Each epoch, total fees collected = UBI pool for that epoch
// 2. Pool divided among eligible claimants based on engagement
// 3. Unclaimed tokens returned to fee pool (not accumulated)
// 4. Rate adjusts automatically: more activity = more UBI per person
//
// SELF-BALANCING:
// - High activity epoch → more fees → more UBI
// - Low activity epoch → fewer fees → less UBI
// - No inflation, no deflation, no reserve management
//
// =============================================================================

use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use aiken/interval.{Finite}
use cardano/address.{Script, VerificationKey}
use cardano/assets.{AssetName, PolicyId, flatten, quantity_of}
use cardano/transaction.{
  InlineDatum, Input, Output, OutputReference, Transaction,
}
use ultralife/authentic.{authentic_avatar_stats_of}
use ultralife/prc37.{current_cycle, cycle_start, in_ubi_window}
use ultralife/types.{
  AvatarCycleStats, AvatarStats, Basic, BioregionCycleStats, BioregionDatum, PnftDatum,
  Standard, Steward, UbiClaimDatum, UbiPoolDatum, VerificationLevel, Verified,
  Ward,
}

/// Owner info for pNFT verification
pub type OwnerInfo {
  owner: VerificationKeyHash,
}

// =============================================================================
// CONSTANTS
// =============================================================================

/// BASE UBI fee share (in basis points) - starting point
const base_ubi_fee_share_bps = 5000

// 50%

/// Minimum UBI fee share (floor)
const min_ubi_fee_share_bps = 3000

// 30%

/// Maximum UBI fee share (ceiling)
const max_ubi_fee_share_bps = 7000

// 70%

/// ENGAGEMENT THRESHOLD: Minimum transactions for FULL share
const min_engagement_tx = 5

/// ENGAGEMENT THRESHOLD: Minimum unique counterparties for FULL share
const min_engagement_counterparties = 2

/// SURVIVAL FLOOR: Enough for 1-2 food transactions per month
/// Everyone gets this regardless of engagement - basic dignity
/// But it's small enough to incentivize participation
const survival_floor = 20

// ~2 basic food transactions

/// ENGAGEMENT RAMP: Gradual increase from floor to full share
/// Floor → 25% → 50% → 75% → 100% based on engagement level
/// Encourages incremental participation
/// Minimum UBI per eligible person (with some engagement)
const min_ubi_per_person = 10

/// Maximum UBI per person (cap to prevent whale effects in small bioregions)
const max_ubi_per_person = 500

/// Target UBI per person (algorithm adjusts fees to approach this)
const target_ubi_per_person = 100

/// Epochs per adjustment period (~6 epochs = ~1 month)
const adjustment_period_epochs = 6

/// Zero engagement floor - minimum share even with no activity (10% in bps)
const zero_engagement_floor = 1000

/// UBI distribution window: first 3.7 days of each cycle (in slots)
const ubi_window = 319_680

/// Base UBI amount for level bonus calculations
const base_ubi = 100

// =============================================================================
// DYNAMIC FEE ADJUSTMENT ALGORITHM
// =============================================================================
//
// The UBI fee percentage adjusts monthly based on economic conditions.
// Goal: Keep per-person UBI near TARGET_UBI_PER_PERSON without accruing reserves.
//
// ALGORITHM:
//
// 1. At end of each adjustment period (~1 month / 6 epochs):
//    - Calculate average UBI per person over the period
//    - Compare to TARGET_UBI_PER_PERSON
//
// 2. If average < target (UBI too low):
//    - Increase UBI_FEE_SHARE by 5% (500 bps)
//    - Capped at MAX_base_ubi_fee_share_bps (70%)
//
// 3. If average > target × 1.5 (UBI too high):
//    - Decrease UBI_FEE_SHARE by 5% (500 bps)
//    - Floored at MIN_base_ubi_fee_share_bps (30%)
//
// 4. If average is within range (target to target×1.5):
//    - No adjustment, system is balanced
//
// RESULT: Fee percentage self-adjusts to economic conditions
//         No human intervention. No governance votes. Pure algorithm.
//
// =============================================================================

/// Calculate adjusted UBI fee share for next period
fn calculate_adjusted_fee_share(
  current_share_bps: Int,
  period_stats: PeriodStats,
) -> Int {
  // Average UBI per person over the period
  let avg_ubi =
    if period_stats.total_claimants > 0 {
      period_stats.total_distributed / period_stats.total_claimants
    } else {
      0
    }
  // Compare to target
  if avg_ubi < target_ubi_per_person {
    // UBI too low - increase fee share
    let new_share = current_share_bps + 500
    if new_share > max_ubi_fee_share_bps {
      max_ubi_fee_share_bps
    } else {
      new_share
    }
  } else if avg_ubi > target_ubi_per_person * 3 / 2 {
    // UBI too high (>150% of target) - decrease fee share
    let new_share = current_share_bps - 500
    if new_share < min_ubi_fee_share_bps {
      min_ubi_fee_share_bps
    } else {
      new_share
    }
  } else {
    // Within acceptable range - no change
    current_share_bps
  }
}

/// Period statistics for fee adjustment
pub type PeriodStats {
  /// Period number (increments every ADJUSTMENT_PERIOD_EPOCHS)
  period: Int,
  /// Total UBI distributed over period
  total_distributed: Int,
  /// Total unique claimants over period
  total_claimants: Int,
  /// Total fees collected over period
  total_fees: Int,
  /// Current UBI fee share (basis points)
  current_fee_share: Int,
  /// Epochs in this period so far
  epochs_counted: Int,
}

// =============================================================================
// REDEEMERS
// =============================================================================

pub type UbiRedeemer {
  /// Fund the UBI pool for a cycle
  FundPool { cycle: Int, amount: Int }
  /// Claim UBI distribution
  ClaimUBI { pnft: AssetName, cycle: Int }
  /// Close cycle (return unclaimed to treasury)
  CloseCycle { cycle: Int }
}

// =============================================================================
// CONFIGURATION
// =============================================================================

pub type UbiConfig {
  /// UltraLife token policy
  token_policy: PolicyId,
  /// UltraLife token name
  token_name: AssetName,
  /// pNFT policy
  pnft_policy: PolicyId,
  /// Bioregion beacon policy
  bioregion_policy: PolicyId,
  /// records.ak script hash. Stats rows are only trusted when they sit at
  /// Script(records_contract) and carry a ROW token of that policy.
  records_contract: ByteArray,
  /// Treasury (for unclaimed tokens)
  treasury: ByteArray,
}

// =============================================================================
// VALIDATOR
// =============================================================================

validator ubi(config: UbiConfig) {
  spend(
    datum: Option<UbiPoolDatum>,
    redeemer: UbiRedeemer,
    own_ref: OutputReference,
    tx: Transaction,
  ) {
    when redeemer is {
      FundPool { cycle, amount } ->
        validate_fund_pool(tx, cycle, amount, config)
      ClaimUBI { pnft, cycle } -> {
        expect Some(d) = datum
        validate_claim_ubi(tx, d, pnft, cycle, config)
      }
      CloseCycle { cycle } -> {
        expect Some(d) = datum
        validate_close_cycle(tx, d, cycle, config)
      }
    }
  }

  else(_) {
    fail
  }
}

// =============================================================================
// FUND POOL
// =============================================================================

fn validate_fund_pool(
  tx: Transaction,
  cycle: Int,
  amount: Int,
  config: UbiConfig,
) -> Bool {
  // Pool funding happens from treasury or governance
  // Creates UBI pool for specific bioregion and cycle
  // 1. Cycle must be current or next
  let current_slot = get_slot(tx)
  let current = current_cycle(current_slot)
  let cycle_valid = cycle == current || cycle == current + 1
  // 2. Tokens must be locked in pool
  let tokens_locked =
    verify_tokens_locked(
      tx.outputs,
      config.token_policy,
      config.token_name,
      amount,
    )
  // 3. Pool datum must be created
  let datum_created = verify_pool_datum(tx.outputs, cycle, amount, current_slot)
  cycle_valid && tokens_locked && datum_created
}

// =============================================================================
// CLAIM UBI
// =============================================================================

fn validate_claim_ubi(
  tx: Transaction,
  pool: UbiPoolDatum,
  pnft: AssetName,
  cycle: Int,
  config: UbiConfig,
) -> Bool {
  // 1. Must be in UBI window (first 3.7 days of cycle)
  let current_slot = get_slot(tx)
  let in_window = in_ubi_window(current_slot)
  // 2. Cycle must match pool
  let cycle_matches = cycle == pool.cycle
  // 3. Claimant must have Standard+ pNFT in this bioregion
  let pnft_valid =
    verify_claimant_pnft(tx, pnft, pool.bioregion, config.pnft_policy)
  expect Some(pnft_data) = pnft_valid
  // 4. Claimant must sign
  let claimant_signed = list.has(tx.extra_signatories, pnft_data.owner)
  // 5. Must not have claimed this cycle already
  let not_claimed = verify_no_prior_claim(tx.reference_inputs, pnft, cycle)
  // 6. Calculate distribution amount
  let distribution = calculate_ubi_amount(tx, pool, pnft, cycle, config)
  // 7. Pool must have sufficient funds
  let sufficient_funds = pool.ubi_pool >= distribution
  // 8. Tokens must go to claimant
  let tokens_sent =
    verify_tokens_to_claimant(
      tx.outputs,
      config.token_policy,
      config.token_name,
      distribution,
      pnft_data.owner,
    )
  // 9. Claim record created
  let claim_recorded =
    verify_claim_record(tx.outputs, pnft, cycle, distribution)
  // 10. Pool datum updated
  let pool_updated = verify_pool_datum_updated(tx.outputs, pool, distribution)
  in_window && cycle_matches && claimant_signed && not_claimed && sufficient_funds && tokens_sent && claim_recorded && pool_updated
}

// =============================================================================
// UBI CALCULATION (FEE-FUNDED, RAMPED ENGAGEMENT)
// =============================================================================
//
// UBI ALGORITHM:
// 
// 1. Everyone gets survival_floor (enough for 1-2 food transactions)
// 2. Additional UBI based on engagement ramp:
//    - 0 tx: Floor only (20 ULTRA)
//    - 1 tx: Floor + 25% of share (20 + 25%)
//    - 2 tx: Floor + 50% of share
//    - 3 tx: Floor + 75% of share
//    - 5+ tx with 2+ counterparties: Floor + 100% of share
//
// This creates incentive to engage while ensuring basic dignity.
//
// =============================================================================

/// Calculate UBI amount for a claimant
/// SURVIVAL FLOOR + ENGAGEMENT RAMP
fn calculate_ubi_amount(
  tx: Transaction,
  pool: UbiPoolDatum,
  pnft: AssetName,
  cycle: Int,
  config: UbiConfig,
) -> Int {
  // 1. Everyone gets survival floor
  let floor = survival_floor
  // 2. Get engagement level and ramp multiplier
  let (engagement_weight, ramp_pct) =
    get_engagement_with_ramp(tx, pnft, cycle, config.records_contract)
  // 3. Calculate variable share of remaining pool
  let pool_after_floors = pool.ubi_pool - pool.eligible_count * survival_floor
  let variable_share =
    if pool.total_engagement_weight > 0 && pool_after_floors > 0 {
      engagement_weight * pool_after_floors / pool.total_engagement_weight
    } else {
      0
    }
  // 4. Apply ramp percentage to variable share
  let ramped_share = variable_share * ramp_pct / 10000
  // 5. Total = floor + ramped variable
  let total = floor + ramped_share
  // 6. Apply max cap
  min(total, max_ubi_per_person)
}

/// Get engagement weight AND ramp percentage
/// Returns (weight, ramp_pct in basis points)
fn get_engagement_with_ramp(
  tx: Transaction,
  pnft: AssetName,
  cycle: Int,
  records_contract: ByteArray,
) -> (Int, Int) {
  // Only an AvatarStats row at records_contract carrying a ROW token counts.
  // Old behaviour decoded ANY reference input's datum as AvatarCycleStats, so
  // a self-made UTxO could claim a full engagement ramp / impact score.
  list.find_map(
    tx.reference_inputs,
    fn(input) {
      when authentic_avatar_stats_of(input.output, records_contract) is {
        Some(stats) ->
          if stats.pnft == pnft && stats.cycle == cycle - 1 {
            let total_tx = stats.tx_sent + stats.tx_received
            let counterparties = stats.unique_counterparties
            // Calculate engagement weight
            let tx_weight = total_tx * 100
            let counterparty_weight = counterparties * 500
            let labor_weight = stats.labor_count * 1000
            let remediation_weight = stats.remediation_count * 2000
            let base = 1000
            let weight =
              base + tx_weight + counterparty_weight + labor_weight + remediation_weight
            // Calculate ramp percentage based on engagement level
            let ramp = calculate_ramp(total_tx, counterparties)
            Some((weight, ramp))
          } else {
            None
          }
        None -> None
      }
    },
  )
    |> unwrap_or_pair((0, 0))
  // No stats = floor only
}

/// Calculate engagement ramp percentage (basis points)
/// 0 tx = 0%, 1 tx = 2500, 2 tx = 5000, 3 tx = 7500, 5+ tx w/ 2+ counterparties = 10000
fn calculate_ramp(total_tx: Int, counterparties: Int) -> Int {
  if total_tx >= min_engagement_tx && counterparties >= min_engagement_counterparties {
    // Full engagement
    10000
  } else if // 100%
  total_tx >= 4 {
    8500
  } else if // 85%
  total_tx >= 3 {
    7000
  } else if // 70%
  total_tx >= 2 {
    5000
  } else if // 50%
  total_tx >= 1 {
    2500
  } else {
    // 25%
    0
  }
  // Floor only
}

/// Legacy function for backward compatibility
fn get_engagement_weight(
  tx: Transaction,
  pnft: AssetName,
  cycle: Int,
  records_contract: ByteArray,
) -> Int {
  let (weight, _ramp) =
    get_engagement_with_ramp(tx, pnft, cycle, records_contract)
  weight
}

/// Calculate engagement ratio (basis points) for partial engagement
fn calculate_engagement_ratio(total_tx: Int, counterparties: Int) -> Int {
  let tx_ratio =
    if min_engagement_tx > 0 {
      min(total_tx * 10000 / min_engagement_tx, 10000)
    } else {
      10000
    }
  let cp_ratio =
    if min_engagement_counterparties > 0 {
      min(counterparties * 10000 / min_engagement_counterparties, 10000)
    } else {
      10000
    }
  // Average of both ratios, with floor
  max(( tx_ratio + cp_ratio ) / 2, zero_engagement_floor)
}

// =============================================================================
// EPOCH POOL INITIALIZATION (Called at epoch boundary)
// =============================================================================

/// Calculate UBI pool for new epoch from collected fees
fn calculate_epoch_ubi_pool(
  total_fees: Int,
  bioregion_stats: BioregionCycleStats,
) -> (Int, Int, Int) {
  // UBI gets 50% of fees
  let ubi_allocation = total_fees * base_ubi_fee_share_bps / 10000
  // Eligible = active participants from previous cycle
  let eligible_count = bioregion_stats.active_count
  // Total engagement weight calculated from all participants
  // (This would be aggregated from all AvatarCycleStats in the bioregion)
  let total_weight = bioregion_stats.unique_participants * 1000
  // Simplified
  (ubi_allocation, eligible_count, total_weight)
}

/// Get engagement score - determines FULL vs FRACTIONAL share
/// Returns (multiplier in basis points, is_full_share)
fn get_engagement_score(
  tx: Transaction,
  pnft: AssetName,
  cycle: Int,
  records_contract: ByteArray,
) -> (Int, Bool) {
  // Only an AvatarStats row at records_contract carrying a ROW token counts.
  // Old behaviour decoded ANY reference input's datum as AvatarCycleStats, so
  // a self-made UTxO could claim a full engagement ramp / impact score.
  list.find_map(
    tx.reference_inputs,
    fn(input) {
      when authentic_avatar_stats_of(input.output, records_contract) is {
        Some(stats) ->
          if stats.pnft == pnft && stats.cycle == cycle - 1 {
            // Check engagement thresholds
            let total_tx = stats.tx_sent + stats.tx_received
            let counterparties = stats.unique_counterparties
            // FULL SHARE: Met both thresholds
            if total_tx >= min_engagement_tx && counterparties >= min_engagement_counterparties {
              Some((10000, True))
            } else {
              // 100% multiplier, full share
              // FRACTIONAL SHARE: Calculate engagement ratio
              let tx_ratio =
                if min_engagement_tx > 0 {
                  min(total_tx * 10000 / min_engagement_tx, 10000)
                } else {
                  10000
                }
              let cp_ratio =
                if min_engagement_counterparties > 0 {
                  min(
                    counterparties * 10000 / min_engagement_counterparties,
                    10000,
                  )
                } else {
                  10000
                }
              // Average of both ratios, with floor
              let avg_ratio = ( tx_ratio + cp_ratio ) / 2
              let floored = max(avg_ratio, zero_engagement_floor)
              Some((floored, False))
            }
          } else {
            None
          }
        None -> None
      }
    },
  )
    |> unwrap_or_int_bool((zero_engagement_floor, False))
  // Default: 10% floor, not full share
}

/// Get impact multiplier (7000-13000 = 70%-130%)
fn get_impact_score(
  tx: Transaction,
  pnft: AssetName,
  cycle: Int,
  records_contract: ByteArray,
) -> Int {
  // Only an AvatarStats row at records_contract carrying a ROW token counts.
  // Old behaviour decoded ANY reference input's datum as AvatarCycleStats, so
  // a self-made UTxO could claim a full engagement ramp / impact score.
  list.find_map(
    tx.reference_inputs,
    fn(input) {
      when authentic_avatar_stats_of(input.output, records_contract) is {
        Some(stats) ->
          if stats.pnft == pnft && stats.cycle == cycle - 1 {
            // Score based on net impact
            let raw = 10000 + stats.net_impact
            Some(clamp(raw, 7000, 13000))
          } else {
            None
          }
        None -> None
      }
    },
  )
    |> unwrap_or(10000)
}

/// Get verification level bonus
fn get_level_bonus(
  tx: Transaction,
  pnft: AssetName,
  pnft_policy: PolicyId,
) -> Int {
  list.find_map(
    tx.reference_inputs,
    fn(input) {
      when input.output.datum is {
        InlineDatum(data) -> {
          expect datum: PnftDatum = data
          when datum.level is {
            Standard -> Some(0)
            Verified -> Some(base_ubi / 10)
            // +10%
            Steward -> Some(base_ubi / 5)
            // +20%
            _ -> Some(0)
          }
        }
        _ -> None
      }
    },
  )
    |> unwrap_or(0)
}

// =============================================================================
// CLOSE CYCLE
// =============================================================================

fn validate_close_cycle(
  tx: Transaction,
  pool: UbiPoolDatum,
  cycle: Int,
  config: UbiConfig,
) -> Bool {
  // After UBI window, unclaimed tokens return to treasury
  // 1. Must be after UBI window for this cycle
  let current_slot = get_slot(tx)
  let window_end = cycle_start(cycle) + ubi_window
  let after_window = current_slot > window_end
  // 2. Unclaimed tokens go to treasury
  let remaining = pool.ubi_pool
  let tokens_returned =
    verify_tokens_to_treasury(
      tx.outputs,
      config.token_policy,
      config.token_name,
      remaining,
      config.treasury,
    )
  after_window && tokens_returned
}

// =============================================================================
// HELPERS
// =============================================================================

fn get_slot(tx: Transaction) -> Int {
  // Extract lower bound from validity range
  when tx.validity_range.lower_bound.bound_type is {
    Finite(slot) -> slot
    _ -> 0
  }
}

fn verify_tokens_locked(
  outputs: List<Output>,
  policy: PolicyId,
  name: AssetName,
  amount: Int,
) -> Bool {
  // Sum tokens in outputs (to UBI contract)
  let total =
    list.foldl(
      outputs,
      0,
      fn(output, acc) { acc + quantity_of(output.value, policy, name) },
    )
  total >= amount
}

fn verify_pool_datum(
  outputs: List<Output>,
  cycle: Int,
  amount: Int,
  slot: Int,
) -> Bool {
  // Verify output has UbiPoolDatum with correct cycle and amount
  list.any(
    outputs,
    fn(output) {
      when output.datum is {
        InlineDatum(data) -> {
          expect pool: UbiPoolDatum = data
          pool.cycle == cycle && pool.ubi_pool == amount
        }
        _ -> False
      }
    },
  )
}

fn verify_claimant_pnft(
  tx: Transaction,
  pnft: AssetName,
  bioregion: ByteArray,
  policy: PolicyId,
) -> Option<OwnerInfo> {
  // Find pNFT in reference inputs, verify bioregion and Standard+ level
  list.find_map(
    tx.reference_inputs,
    fn(input) {
      let assets =
        list.filter_map(
          flatten(input.output.value),
          fn(asset) {
            let (p, name, qty) = asset
            if p == policy && name == pnft && qty > 0 {
              Some(name)
            } else {
              None
            }
          },
        )
      when assets is {
        [_, ..] ->
          when input.output.datum is {
            InlineDatum(data) -> {
              expect datum: PnftDatum = data
              // Verify bioregion matches and level is Standard+
              if datum.bioregion == Some(bioregion) && datum.level != Basic {
                Some(OwnerInfo { owner: datum.owner })
              } else {
                None
              }
            }
            _ -> None
          }
        _ -> None
      }
    },
  )
}

fn verify_no_prior_claim(
  reference_inputs: List<Input>,
  pnft: AssetName,
  cycle: Int,
) -> Bool {
  // Check no claim record exists for this pNFT and cycle
  !list.any(
    reference_inputs,
    fn(input) {
      when input.output.datum is {
        InlineDatum(data) -> {
          expect claim: UbiClaimDatum = data
          claim.pnft == pnft && claim.cycle == cycle
        }
        _ -> False
      }
    },
  )
}

fn verify_tokens_to_claimant(
  outputs: List<Output>,
  policy: PolicyId,
  name: AssetName,
  amount: Int,
  owner: VerificationKeyHash,
) -> Bool {
  // Sum tokens sent to owner's address
  let total =
    list.foldl(
      outputs,
      0,
      fn(output, acc) {
        when output.address.payment_credential is {
          VerificationKey(key) ->
            if key == owner {
              acc + quantity_of(output.value, policy, name)
            } else {
              acc
            }
          _ -> acc
        }
      },
    )
  total >= amount
}

fn verify_claim_record(
  outputs: List<Output>,
  pnft: AssetName,
  cycle: Int,
  amount: Int,
) -> Bool {
  // Verify claim record output is created
  list.any(
    outputs,
    fn(output) {
      when output.datum is {
        InlineDatum(data) -> {
          expect claim: UbiClaimDatum = data
          claim.pnft == pnft && claim.cycle == cycle && claim.amount == amount
        }
        _ -> False
      }
    },
  )
}

fn verify_pool_datum_updated(
  outputs: List<Output>,
  old_pool: UbiPoolDatum,
  distributed: Int,
) -> Bool {
  // Without the cycle check, a transaction could reference an old pool's
  // datum but produce an output with a different cycle's pool, breaking
  // cross-cycle accounting. All other invariants must hold within the
  // SAME cycle.
  list.any(
    outputs,
    fn(output) {
      when output.datum is {
        InlineDatum(data) -> {
          expect new_pool: UbiPoolDatum = data
          new_pool.cycle == old_pool.cycle && new_pool.ubi_pool == old_pool.ubi_pool - distributed && new_pool.claims_count == old_pool.claims_count + 1
        }
        _ -> False
      }
    },
  )
}

fn verify_tokens_to_treasury(
  outputs: List<Output>,
  policy: PolicyId,
  name: AssetName,
  amount: Int,
  treasury: ByteArray,
) -> Bool {
  // Sum tokens sent to treasury script
  let total =
    list.foldl(
      outputs,
      0,
      fn(output, acc) {
        when output.address.payment_credential is {
          Script(hash) ->
            if hash == treasury {
              acc + quantity_of(output.value, policy, name)
            } else {
              acc
            }
          _ -> acc
        }
      },
    )
  total >= amount
}

fn clamp(value: Int, min: Int, max: Int) -> Int {
  if value < min {
    min
  } else if value > max {
    max
  } else {
    value
  }
}

fn unwrap_or(opt: Option<Int>, default: Int) -> Int {
  when opt is {
    Some(v) -> v
    None -> default
  }
}

fn unwrap_or_pair(opt: Option<(Int, Int)>, default: (Int, Int)) -> (Int, Int) {
  when opt is {
    Some(v) -> v
    None -> default
  }
}

fn unwrap_or_int_bool(
  opt: Option<(Int, Bool)>,
  default: (Int, Bool),
) -> (Int, Bool) {
  when opt is {
    Some(v) -> v
    None -> default
  }
}

fn min(a: Int, b: Int) -> Int {
  if a < b {
    a
  } else {
    b
  }
}

fn max(a: Int, b: Int) -> Int {
  if a > b {
    a
  } else {
    b
  }
}
// =============================================================================
// DOCUMENTATION
// =============================================================================
//
// UBI FORMULA
// ===========
//
// Distribution = Base × Health × Participation × Impact + Level_Bonus
//
// WHERE:
//   Base = 100 tokens
//   Health = Bioregion health index (50%-150%)
//   Participation = Transaction activity score (80%-120%)
//   Impact = Net environmental contribution (70%-130%)
//   Level_Bonus = Standard(0), Verified(+10%), Steward(+20%)
//
// EXAMPLE CALCULATIONS
// ====================
//
// Minimum case (inactive, negative impact, unhealthy bioregion):
//   100 × 0.5 × 0.8 × 0.7 + 0 = 28 tokens
//
// Average case (normal activity, neutral impact):
//   100 × 1.0 × 1.0 × 1.0 + 0 = 100 tokens
//
// Maximum case (Steward, very active, positive impact, healthy bioregion):
//   100 × 1.5 × 1.2 × 1.3 + 20 = 254 tokens
//
// DATA SOURCES (ALL ON-CHAIN)
// ===========================
//
// - Bioregion health: bioregion.ak beacon datum
// - Participation: transaction_records aggregated stats
// - Impact: transaction_records aggregated stats
// - Level: pnft.ak datum
//
// NO ORACLES REQUIRED
//
// DISTRIBUTION WINDOW
// ===================
//
// First 3.7 days of each 37-day cycle.
// After window closes, unclaimed tokens return to treasury.
//
// =============================================================================

// =============================================================================
// TESTS (synthetic fixtures only): engagement stats must be authentic rows
// =============================================================================

const u_records =
  #"6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a"

fn u_stats() -> AvatarCycleStats {
  AvatarCycleStats {
    pnft: "pnft_synthetic",
    bioregion: "b",
    cycle: 4,
    tx_sent: 3,
    volume_sent: 30,
    tx_received: 3,
    volume_received: 30,
    unique_counterparties: 2,
    net_impact: 0,
    labor_count: 1,
    remediation_count: 0,
  }
}

fn u_ref(at_records: Bool, with_row: Bool, d: Data) -> Input {
  let base = assets.from_lovelace(2000000)
  Input {
    output_reference: OutputReference {
      transaction_id: #"a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1",
      output_index: 0,
    },
    output: Output {
      address: if at_records {
        address.from_script(u_records)
      } else {
        address.from_verification_key(#"0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a")
      },
      value: if with_row {
        assets.add(base, u_records, "ROW", 1)
      } else {
        base
      },
      datum: InlineDatum(d),
      reference_script: None,
    },
  }
}

fn u_tx(refs: List<Input>) -> Transaction {
  Transaction { ..transaction.placeholder, reference_inputs: refs }
}

test ubi_engagement_reads_authentic_stats_row() {
  let row: Data = AvatarStats(u_stats())
  let (weight, ramp) =
    get_engagement_with_ramp(u_tx([u_ref(True, True, row)]), "pnft_synthetic", 5, u_records)
  weight > 1000 && ramp > 0
}

test ubi_engagement_ignores_forged_stats() {
  let row: Data = AvatarStats(u_stats())
  let raw: Data = u_stats()
  and {
    // Datum-only row at the records address (no ROW token).
    get_engagement_with_ramp(u_tx([u_ref(True, False, row)]), "pnft_synthetic", 5, u_records) == (
      0,
      0,
    ),
    // Token-less row at a wallet.
    get_engagement_with_ramp(u_tx([u_ref(False, False, row)]), "pnft_synthetic", 5, u_records) == (
      0,
      0,
    ),
    // Old shape: bare AvatarCycleStats anywhere (previously accepted).
    get_engagement_with_ramp(u_tx([u_ref(False, False, raw)]), "pnft_synthetic", 5, u_records) == (
      0,
      0,
    ),
  }
}
