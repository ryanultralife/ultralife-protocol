// =============================================================================
// UltraLife Protocol — Living Memory
// =============================================================================
//
// LAYER 7: COLLECTIVE UNDERSTANDING
//
// Interpretation registry for emergent meaning.
// When 37+ interpretations resonate on a substrate, emergence occurs.
// Drift-as-feature: understanding evolves over time.
//
// =============================================================================

use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use aiken/interval
use cardano/assets.{AssetName, PolicyId, quantity_of}
use cardano/address.{Address, Credential, VerificationKey}
use cardano/transaction.{
  InlineDatum, Input, NoDatum, Output, OutputReference, Transaction,
}
use ultralife/authentic.{bounded_window}
use ultralife/prc37.{calculate_vitality, current_cycle}
use ultralife/types.{
  Basic, Community, Individual, InterpretationDatum,
  PnftDatum,
}

/// Resonance threshold for interpretation emergence
const resonance_threshold = 37

// =============================================================================
// TYPE DEFINITIONS FOR INLINE STRUCTS
// =============================================================================

/// Information about an interpreter (pNFT holder)
type InterpreterInfo {
  pnft: AssetName,
  owner: VerificationKeyHash,
}

// =============================================================================
// REDEEMERS
// =============================================================================

pub type MemoryRedeemer {
  RecordInterpretation { substrate_ref: ByteArray, content_hash: ByteArray }
  Resonate { interpretation_id: ByteArray }
  MarkEmergence { interpretation_id: ByteArray }
  Archive { interpretation_id: ByteArray }
}

// =============================================================================
// CONFIGURATION
// =============================================================================

pub type MemoryConfig {
  token_policy: PolicyId,
  token_name: AssetName,
  pnft_policy: PolicyId,
  initial_vitality: Int,
  resonance_pool: ByteArray,
}

// =============================================================================
// VALIDATOR
// =============================================================================

validator memory(config: MemoryConfig) {
  spend(
    datum: Option<InterpretationDatum>,
    redeemer: MemoryRedeemer,
    own_ref: OutputReference,
    tx: Transaction,
  ) {
    when redeemer is {
      RecordInterpretation { substrate_ref, content_hash } -> {
        let interpreter = find_interpreter(tx, config.pnft_policy)
        expect Some(i) = interpreter
        let signed = list.has(tx.extra_signatories, i.owner)
        let fee_ok = verify_fee(tx.outputs, config)
        expect Some(slot) = get_slot(tx)
        let cycle = current_cycle(slot)
        let datum_ok =
          verify_new_datum(
            tx.outputs,
            substrate_ref,
            i.pnft,
            content_hash,
            slot,
            config.initial_vitality,
            cycle,
          )
        signed && fee_ok && datum_ok
      }
      Resonate { interpretation_id } -> {
        expect Some(d) = datum
        let resonator = find_interpreter(tx, config.pnft_policy)
        expect Some(r) = resonator
        let signed = list.has(tx.extra_signatories, r.owner)
        let named = interpretation_id == d.content_hash
        let not_self = r.pnft != d.interpreter_id
        expect Some(slot) = get_slot(tx)
        let cycles = current_cycle(slot) - d.cycle
        let vitality = calculate_vitality(d.vitality, cycles)
        let vital = vitality > 0
        let updated = verify_resonance(tx.outputs, d, vitality)
        named && signed && not_self && vital && updated
      }
      // Permissionless once 37+ resonances exist, but bound to the spent
      // datum: the redeemer must name this interpretation, it must still be
      // Individual, and the ONLY change is interpreter := Community on a
      // single continuing output back at this script.
      MarkEmergence { interpretation_id } -> {
        expect Some(d) = datum
        let own_cred = own_input_cred(tx, own_ref)
        and {
          interpretation_id == d.content_hash,
          d.interpreter == Individual,
          d.resonance >= resonance_threshold,
          single_own_input(tx, own_cred),
          continuing_datum(tx.outputs, own_cred) == Some(
            InterpretationDatum { ..d, interpreter: Community },
          ),
        }
      }
      // Reclaim a dormant interpretation (vitality decayed to 0). Bound to the
      // spent datum and authorized by the ORIGINAL interpreter: an authentic
      // pNFT reference input whose pnft_id == d.interpreter_id, owner signs.
      // History stays in the chain; strangers can no longer sweep the UTxO.
      // Time uses the window LOWER bound (ledger: now >= lo), so a caller
      // cannot fast-forward decay.
      Archive { interpretation_id } -> {
        expect Some(d) = datum
        expect Some(slot) = get_slot(tx)
        let cycles = current_cycle(slot) - d.cycle
        let vitality = calculate_vitality(d.vitality, cycles)
        and {
          interpretation_id == d.content_hash,
          vitality == 0,
          interpreter_signed(tx, config.pnft_policy, d.interpreter_id),
        }
      }
    }
  }

  else(_) {
    fail
  }
}

// =============================================================================
// HELPERS
// =============================================================================

fn find_interpreter(
  tx: Transaction,
  policy: PolicyId,
) -> Option<InterpreterInfo> {
  list.find_map(
    tx.reference_inputs,
    fn(input) {
      // Only a reference input that carries the authentic pNFT policy token
      // (quantity 1, asset name = pnft_id) counts. A self-made UTxO with a
      // PnftDatum but no pnft_policy token is ignored (forged interpreter).
      when input.output.datum is {
        InlineDatum(data) ->
          if data is datum: PnftDatum {
            if quantity_of(input.output.value, policy, datum.pnft_id) == 1 && list.has(
              tx.extra_signatories,
              datum.owner,
            ) {
              Some(InterpreterInfo { pnft: datum.pnft_id, owner: datum.owner })
            } else {
              None
            }
          } else {
            None
          }
        _ -> None
      }
    },
  )
}

/// Lower bound of a bounded validity window (finite both ends, hi - lo <=
/// 3600 slots == 1 h in POSIX ms; see ultralife/authentic). An unbounded
/// range used to default to slot 0; now it fails.
fn get_slot(tx: Transaction) -> Option<Int> {
  when bounded_window(tx) is {
    Some((lo, _hi)) -> Some(lo)
    None -> None
  }
}

fn own_input_cred(tx: Transaction, own_ref: OutputReference) -> Credential {
  expect Some(own_in) = transaction.find_input(tx.inputs, own_ref)
  own_in.output.address.payment_credential
}

fn single_own_input(tx: Transaction, own_cred: Credential) -> Bool {
  list.count(tx.inputs, fn(i) { i.output.address.payment_credential == own_cred }) == 1
}

/// The single InterpretationDatum output back at this script (None if zero
/// or several, or if the datum does not decode).
fn continuing_datum(
  outputs: List<Output>,
  own_cred: Credential,
) -> Option<InterpretationDatum> {
  when list.filter(outputs, fn(o) { o.address.payment_credential == own_cred }) is {
    [out] ->
      when out.datum is {
        InlineDatum(data) ->
          if data is d: InterpretationDatum {
            Some(d)
          } else {
            None
          }
        _ -> None
      }
    _ -> None
  }
}

/// An authentic pNFT (policy token, asset name == pnft_id) is referenced and
/// its current owner signed.
fn interpreter_signed(tx: Transaction, policy: PolicyId, pnft_id: ByteArray) -> Bool {
  list.any(
    tx.reference_inputs,
    fn(input) {
      quantity_of(input.output.value, policy, pnft_id) == 1 && when
        input.output.datum
      is {
        InlineDatum(data) ->
          if data is pd: PnftDatum {
            pd.pnft_id == pnft_id && list.has(tx.extra_signatories, pd.owner)
          } else {
            False
          }
        _ -> False
      }
    },
  )
}

/// Verify interpretation fee paid
fn verify_fee(outputs: List<Output>, config: MemoryConfig) -> Bool {
  list.any(
    outputs,
    fn(output) {
      let fee_amount =
        quantity_of(output.value, config.token_policy, config.token_name)
      fee_amount >= 1
    },
  )
  // 1 token minimum fee
}

/// Verify new interpretation datum created
fn verify_new_datum(
  outputs: List<Output>,
  substrate: ByteArray,
  interpreter_id: ByteArray,
  content: ByteArray,
  slot: Int,
  vitality: Int,
  cycle: Int,
) -> Bool {
  list.any(
    outputs,
    fn(output) {
      when output.datum is {
        InlineDatum(data) -> {
          expect datum: InterpretationDatum = data
          datum.substrate_ref == substrate && datum.interpreter_id == interpreter_id && datum.content_hash == content && datum.created_at == slot && datum.vitality == vitality && datum.cycle == cycle
        }
        _ -> False
      }
    },
  )
}

/// Verify resonance increased and vitality updated
fn verify_resonance(
  outputs: List<Output>,
  old: InterpretationDatum,
  vitality: Int,
) -> Bool {
  list.any(
    outputs,
    fn(output) {
      when output.datum is {
        InlineDatum(data) -> {
          expect datum: InterpretationDatum = data
          datum.substrate_ref == old.substrate_ref && datum.resonance == old.resonance + 1 && datum.vitality == vitality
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
// LIVING MEMORY — Collective meaning-making through interpretation
//
// PROCESS:
// 1. Record: Anyone interprets any substrate (1 token fee)
// 2. Resonate: Others agree → increases resonance + vitality
// 3. Emerge: 37+ resonances → Individual becomes Community
// 4. Archive: Zero vitality → dormant, preserved in history
//
// VITALITY: Decays -10% per cycle without resonance
// DRIFT: Understanding evolves through new interpretations
//
// =============================================================================

// =============================================================================
// TESTS (synthetic fixtures only)
// =============================================================================

const m_pnft_policy =
  #"9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a"

const m_fake_policy =
  #"9b9b9b9b9b9b9b9b9b9b9b9b9b9b9b9b9b9b9b9b9b9b9b9b9b9b9b9b"

const m_token_policy =
  #"7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a"

const m_owner = #"0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a"

const m_pnft_id = "pnft_synthetic_basic_01"

fn m_config() -> MemoryConfig {
  MemoryConfig {
    token_policy: m_token_policy,
    token_name: "ULTRA",
    pnft_policy: m_pnft_policy,
    initial_vitality: 100,
    resonance_pool: #"",
  }
}

fn m_ref(policy: PolicyId) -> Input {
  Input {
    output_reference: OutputReference {
      transaction_id: #"c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0",
      output_index: 0,
    },
    output: Output {
      address: Address {
        payment_credential: VerificationKey(m_owner),
        stake_credential: None,
      },
      value: assets.add(assets.from_lovelace(2000000), policy, m_pnft_id, 1),
      datum: InlineDatum(
        PnftDatum {
          pnft_id: m_pnft_id,
          owner: m_owner,
          level: Basic,
          bioregion: None,
          dna_hash: None,
          guardian: None,
          ward_since: None,
          created_at: 0,
          upgraded_at: None,
          consumer_impact: None,
          nutrition_profile: None,
        },
      ),
      reference_script: None,
    },
  }
}

fn m_tx(pnft_ref: Input) -> Transaction {
  let slot = 0
  let out =
    Output {
      address: Address {
        payment_credential: VerificationKey(m_owner),
        stake_credential: None,
      },
      value: assets.add(
        assets.from_lovelace(2000000),
        m_token_policy,
        "ULTRA",
        1,
      ),
      datum: InlineDatum(
        InterpretationDatum {
          substrate_ref: #"5b",
          interpreter: Individual,
          interpreter_id: m_pnft_id,
          content_hash: #"c4",
          created_at: slot,
          resonance: 0,
          vitality: 100,
          cycle: current_cycle(slot),
        },
      ),
      reference_script: None,
    }
  Transaction {
    ..transaction.placeholder,
    reference_inputs: [pnft_ref],
    outputs: [out],
    extra_signatories: [m_owner],
    validity_range: interval.between(slot, slot + 1000),
  }
}

fn m_oref() -> OutputReference {
  OutputReference {
    transaction_id: #"d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0",
    output_index: 0,
  }
}

test find_interpreter_accepts_authentic_pnft() {
  find_interpreter(m_tx(m_ref(m_pnft_policy)), m_pnft_policy) == Some(
    InterpreterInfo { pnft: m_pnft_id, owner: m_owner },
  )
}

test find_interpreter_rejects_forged_pnft_datum() {
  // Old bypass: PnftDatum on a UTxO without the pnft_policy token.
  find_interpreter(m_tx(m_ref(m_fake_policy)), m_pnft_policy) == None
}

test memory_find_interpreter_skips_non_pnft_reference_input() {
  // A non-PnftDatum reference input that would sort first must be skipped
  // (soft-cast), not panic, so the authentic signed pNFT still matches.
  let other =
    Input {
      output_reference: OutputReference {
        transaction_id: #"b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0",
        output_index: 0,
      },
      output: Output {
        address: Address {
          payment_credential: VerificationKey(m_owner),
          stake_credential: None,
        },
        value: assets.from_lovelace(2000000),
        datum: NoDatum,
        reference_script: None,
      },
    }
  let tx =
    Transaction {
      ..m_tx(m_ref(m_pnft_policy)),
      reference_inputs: [other, m_ref(m_pnft_policy)],
    }
  find_interpreter(tx, m_pnft_policy) == Some(
    InterpreterInfo { pnft: m_pnft_id, owner: m_owner },
  )
}

test record_interpretation_authentic_pnft_ok() {
  memory.spend(
    m_config(),
    None,
    RecordInterpretation { substrate_ref: #"5b", content_hash: #"c4" },
    m_oref(),
    m_tx(m_ref(m_pnft_policy)),
  )
}

test record_interpretation_forged_pnft_fails() fail {
  memory.spend(
    m_config(),
    None,
    RecordInterpretation { substrate_ref: #"5b", content_hash: #"c4" },
    m_oref(),
    m_tx(m_ref(m_fake_policy)),
  )
}

test record_interpretation_unsigned_fails() fail {
  memory.spend(
    m_config(),
    None,
    RecordInterpretation { substrate_ref: #"5b", content_hash: #"c4" },
    m_oref(),
    Transaction { ..m_tx(m_ref(m_pnft_policy)), extra_signatories: [] },
  )
}

// ---------- pre-deploy hardening r2: slot window, MarkEmergence, Archive ----------

const m_script =
  #"6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e"

const m_other = #"0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b"

fn m_interp(resonance: Int, vitality: Int) -> InterpretationDatum {
  InterpretationDatum {
    substrate_ref: #"5b",
    interpreter: Individual,
    interpreter_id: m_pnft_id,
    content_hash: #"c4",
    created_at: 0,
    resonance,
    vitality,
    cycle: 0,
  }
}

fn m_script_out(d: InterpretationDatum) -> Output {
  Output {
    address: address.from_script(m_script),
    value: assets.from_lovelace(2000000),
    datum: InlineDatum(d),
    reference_script: None,
  }
}

fn m_spend_tx(
  d: InterpretationDatum,
  outputs: List<Output>,
  signers: List<ByteArray>,
  refs: List<Input>,
) -> Transaction {
  Transaction {
    ..transaction.placeholder,
    inputs: [Input { output_reference: m_oref(), output: m_script_out(d) }],
    reference_inputs: refs,
    outputs,
    extra_signatories: signers,
    validity_range: interval.between(0, 1000),
  }
}

fn m_spend(d: InterpretationDatum, r: MemoryRedeemer, tx: Transaction) -> Bool {
  memory.spend(m_config(), Some(d), r, m_oref(), tx)
}

fn m_window(lo: Int, hi: Int) -> Transaction {
  Transaction { ..transaction.placeholder, validity_range: interval.between(lo, hi) }
}

test memory_get_slot_bounded_window() {
  and {
    get_slot(m_window(100, 1100)) == Some(100),
    get_slot(m_window(100, 100 + 3600000)) == Some(100),
    get_slot(m_window(100, 101 + 3600000)) == None,
    get_slot(m_window(0, 50000100)) == None,
    get_slot(
      Transaction { ..transaction.placeholder, validity_range: interval.after(100) },
    ) == None,
    get_slot(transaction.placeholder) == None,
  }
}

test record_interpretation_unbounded_validity_fails() fail {
  // Old behaviour: unbounded lower bound defaulted to slot 0.
  memory.spend(
    m_config(),
    None,
    RecordInterpretation { substrate_ref: #"5b", content_hash: #"c4" },
    m_oref(),
    Transaction {
      ..m_tx(m_ref(m_pnft_policy)),
      validity_range: interval.before(1000),
    },
  )
}

test mark_emergence_ok() {
  let d = m_interp(37, 100)
  let out = m_script_out(InterpretationDatum { ..d, interpreter: Community })
  m_spend(d, MarkEmergence { interpretation_id: #"c4" }, m_spend_tx(d, [out], [], []))
}

test mark_emergence_wrong_id_fails() {
  let d = m_interp(37, 100)
  let out = m_script_out(InterpretationDatum { ..d, interpreter: Community })
  !m_spend(d, MarkEmergence { interpretation_id: #"ff" }, m_spend_tx(d, [out], [], []))
}

test mark_emergence_below_threshold_fails() {
  let d = m_interp(36, 100)
  let out = m_script_out(InterpretationDatum { ..d, interpreter: Community })
  !m_spend(d, MarkEmergence { interpretation_id: #"c4" }, m_spend_tx(d, [out], [], []))
}

test mark_emergence_tampered_output_fails() {
  // Old check only compared substrate_ref + interpreter, so resonance,
  // vitality, content or interpreter_id could be rewritten.
  let d = m_interp(37, 100)
  let out =
    m_script_out(
      InterpretationDatum { ..d, interpreter: Community, interpreter_id: "pnft_attacker" },
    )
  !m_spend(d, MarkEmergence { interpretation_id: #"c4" }, m_spend_tx(d, [out], [], []))
}

test mark_emergence_output_off_script_fails() {
  let d = m_interp(37, 100)
  let out =
    Output {
      ..m_script_out(InterpretationDatum { ..d, interpreter: Community }),
      address: address.from_verification_key(m_other),
    }
  !m_spend(d, MarkEmergence { interpretation_id: #"c4" }, m_spend_tx(d, [out], [], []))
}

test mark_emergence_already_community_fails() {
  let d = InterpretationDatum { ..m_interp(40, 100), interpreter: Community }
  let out = m_script_out(d)
  !m_spend(d, MarkEmergence { interpretation_id: #"c4" }, m_spend_tx(d, [out], [], []))
}

test archive_by_interpreter_ok() {
  let d = m_interp(0, 0)
  m_spend(
    d,
    Archive { interpretation_id: #"c4" },
    m_spend_tx(d, [], [m_owner], [m_ref(m_pnft_policy)]),
  )
}

test archive_by_stranger_fails() {
  // Old behaviour: anyone could sweep a dormant interpretation.
  let d = m_interp(0, 0)
  !m_spend(d, Archive { interpretation_id: #"c4" }, m_spend_tx(d, [], [m_other], []))
}

test archive_forged_pnft_fails() {
  let d = m_interp(0, 0)
  !m_spend(
    d,
    Archive { interpretation_id: #"c4" },
    m_spend_tx(d, [], [m_owner], [m_ref(m_fake_policy)]),
  )
}

test archive_still_vital_fails() {
  let d = m_interp(0, 100)
  !m_spend(
    d,
    Archive { interpretation_id: #"c4" },
    m_spend_tx(d, [], [m_owner], [m_ref(m_pnft_policy)]),
  )
}

test archive_wrong_id_fails() {
  let d = m_interp(0, 0)
  !m_spend(
    d,
    Archive { interpretation_id: #"ff" },
    m_spend_tx(d, [], [m_owner], [m_ref(m_pnft_policy)]),
  )
}

test archive_unbounded_window_fails() fail {
  let d = m_interp(0, 0)
  m_spend(
    d,
    Archive { interpretation_id: #"c4" },
    Transaction {
      ..m_spend_tx(d, [], [m_owner], [m_ref(m_pnft_policy)]),
      validity_range: interval.after(0),
    },
  )
}
