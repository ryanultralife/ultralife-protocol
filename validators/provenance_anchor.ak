// =============================================================================
// UltraLife Protocol — Provenance Anchor (mint + spend)
// =============================================================================
//
// Per-attestor provenance streams. One UTxO per stream at this script, holding
// a state token (policy = this script hash, asset name = stream_id) and an
// inline AnchorDatum. Each Anchor tx spends the head and recreates it with a
// new 32-byte Merkle root, seq + 1, and prev_root = old root.
//
// Spec: docs/PROVENANCE_ROLLUP_SPEC.md. Rules from docs/SIGNER_DELEGATION_SPEC.md:
// - 0.0: no founder / admin / curator / committee key. The only parameter is
//   the pNFT policy id. Nobody can write into, rotate, migrate, or close
//   another user's stream.
// - 1.11: owner is an AuthScheme (Ed25519KeyHash | ScriptVerifier | Reserved,
//   Reserved fails closed). Hash algorithm is tagged per anchor. Owner-only
//   RotateAuth / Migrate / CloseStream.
//
// Level gate (locked default 1): any pNFT level, including Basic, may open and
// anchor its OWN stream. Anchoring moves no value and grants no power over
// anyone. Clients show the attestor's level next to every claim.
//
// The chain proves who committed what, and when. It never decides whether a
// claim is true. Ratings are a derived view over verified provenance, computed
// off-chain by open code (spec Part 4 / Locked Decisions).
//
// NOT deployed. ExUnits / tx size / min-ADA NOT measured.
//
// =============================================================================

use aiken/collection/dict
use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use aiken/interval.{Finite, Interval}
use aiken/primitive/bytearray
use cardano/address.{Address, Script, VerificationKey}
use cardano/assets.{PolicyId, quantity_of}
use cardano/transaction.{
  InlineDatum, Input, NoDatum, Output, OutputReference, Transaction,
}
use ultralife/provenance.{
  Anchor, AnchorDatum, AnchorMintRedeemer, AnchorRedeemer, AuthScheme,
  Blake2b256, BurnStream, ClaimDomain, CloseStream, Ed25519KeyHash, Ed25519Leaf,
  Lineage, Migrate, OpenStream, ReservedHash, RotateAuth, ScriptVerifier, Work,
  auth_ok, auth_scheme_ok, datum_version, datum_well_formed, delegate_ok,
  derive_stream_id, empty_root, hash_alg_supported, leaf_key_ok,
  storage_hint_ok,
}
use ultralife/types.{Basic, PnftDatum, Standard}

/// Max validity window (ms). anchored_at must be the lower bound.
const max_validity_ms = 3600000

validator provenance_anchor(pnft_policy: PolicyId) {
  mint(redeemer: AnchorMintRedeemer, policy_id: PolicyId, tx: Transaction) {
    when redeemer is {
      OpenStream { pnft_id, domain, seed } ->
        validate_open(tx, policy_id, pnft_policy, pnft_id, domain, seed)
      BurnStream -> {
        // Only burns. The spend path (CloseStream / Migrate) runs for every
        // stream head that holds a burned token and checks the owner.
        let minted = dict.to_pairs(assets.tokens(tx.mint, policy_id))
        minted != [] && list.all(minted, fn(p) { p.2nd < 0 })
      }
    }
  }

  spend(
    datum: Option<AnchorDatum>,
    redeemer: AnchorRedeemer,
    own_ref: OutputReference,
    tx: Transaction,
  ) {
    expect Some(d) = datum
    expect Some(own_in) = transaction.find_input(tx.inputs, own_ref)
    let own_addr = own_in.output.address
    expect Script(own_hash) = own_addr.payment_credential
    // A datum without the state token is not a stream (forged head).
    expect quantity_of(own_in.output.value, own_hash, d.stream_id) == 1
    when redeemer is {
      Anchor { root, leaf_count, hash_alg, envelope_schema, storage_hint } -> {
        // Owner, or the stream's own delegate (routine anchoring only).
        let authorized =
          auth_ok(tx, d.owner) || when d.delegate is {
            Some(del) -> auth_ok(tx, del)
            None -> False
          }
        expect Some(lower) = validity_lower(tx)
        expect Some(new) = continuing_datum(tx, own_addr, own_hash, d.stream_id)
        let expected =
          AnchorDatum {
            ..d,
            root: root,
            leaf_count: leaf_count,
            hash_alg: hash_alg,
            envelope_schema: envelope_schema,
            storage_hint: storage_hint,
            seq: d.seq + 1,
            prev_root: d.root,
            prev_anchor: Some(own_ref),
            anchored_at: lower,
          }
        and {
          authorized,
          // Stream stops if the attestor pNFT is burned.
          pnft_present(tx, pnft_policy, d.pnft_id),
          no_stream_mint(tx, own_hash, d.stream_id),
          bytearray.length(root) == 32,
          leaf_count > 0,
          hash_alg_supported(hash_alg),
          storage_hint_ok(storage_hint),
          new == expected,
          datum_well_formed(new),
        }
      }
      RotateAuth { new_owner, new_delegate, new_leaf_signer } -> {
        expect Some(new) = continuing_datum(tx, own_addr, own_hash, d.stream_id)
        and {
          // Owner-only. The delegate can never rotate.
          auth_ok(tx, d.owner),
          auth_scheme_ok(new_owner),
          delegate_ok(new_delegate),
          leaf_key_ok(new_leaf_signer),
          no_stream_mint(tx, own_hash, d.stream_id),
          new == AnchorDatum {
            ..d,
            owner: new_owner,
            delegate: new_delegate,
            leaf_signer: new_leaf_signer,
          },
        }
      }
      Migrate { successor } -> and {
          auth_ok(tx, d.owner),
          successor != own_hash,
          quantity_of(tx.mint, own_hash, d.stream_id) == -1,
          head_carried_to(tx.outputs, successor, d),
        }
      CloseStream -> and {
          auth_ok(tx, d.owner),
          quantity_of(tx.mint, own_hash, d.stream_id) == -1,
        }
    }
  }

  else(_) {
    fail
  }
}

// =============================================================================
// OPEN STREAM
// =============================================================================

fn validate_open(
  tx: Transaction,
  policy_id: PolicyId,
  pnft_policy: PolicyId,
  pnft_id: ByteArray,
  domain: ClaimDomain,
  seed: OutputReference,
) -> Bool {
  let stream_id = derive_stream_id(pnft_id, domain, seed)
  expect Some(lower) = validity_lower(tx)
  expect Some(pnft_owner) = pnft_owner_of(tx, pnft_policy, pnft_id)
  expect Some(head) = continuing_datum_at(tx, policy_id, stream_id)
  and {
    // One-shot: the seed UTxO is spent here, so stream_id is unique.
    list.any(tx.inputs, fn(i) { i.output_reference == seed }),
    dict.to_pairs(assets.tokens(tx.mint, policy_id)) == [Pair(stream_id, 1)],
    // Owner = the user's own pNFT owner key, and it signs.
    head.owner == Ed25519KeyHash(pnft_owner),
    list.has(tx.extra_signatories, pnft_owner),
    head.stream_id == stream_id,
    head.pnft_id == pnft_id,
    head.domain == domain,
    head.version == datum_version,
    head.seq == 0,
    head.prev_root == #"",
    head.prev_anchor == None,
    head.anchored_at == lower,
    // Empty stream, or an initial batch.
    if head.leaf_count == 0 {
      head.root == empty_root
    } else {
      True
    },
    datum_well_formed(head),
  }
}

// =============================================================================
// HELPERS
// =============================================================================

/// Lower bound of a finite validity range no wider than max_validity_ms.
fn validity_lower(tx: Transaction) -> Option<Int> {
  when tx.validity_range.lower_bound.bound_type is {
    Finite(lo) ->
      when tx.validity_range.upper_bound.bound_type is {
        Finite(hi) ->
          if hi >= lo && hi - lo <= max_validity_ms {
            Some(lo)
          } else {
            None
          }
        _ -> None
      }
    _ -> None
  }
}

/// Owner of the attestor pNFT, read from a reference input that carries the
/// authentic pNFT policy token whose asset name equals pnft_id.
fn pnft_owner_of(
  tx: Transaction,
  pnft_policy: PolicyId,
  pnft_id: ByteArray,
) -> Option<VerificationKeyHash> {
  list.find_map(
    tx.reference_inputs,
    fn(input) {
      if quantity_of(input.output.value, pnft_policy, pnft_id) == 1 {
        when input.output.datum is {
          InlineDatum(data) -> {
            expect pd: PnftDatum = data
            if pd.pnft_id == pnft_id {
              Some(pd.owner)
            } else {
              None
            }
          }
          _ -> None
        }
      } else {
        None
      }
    },
  )
}

fn pnft_present(tx: Transaction, pnft_policy: PolicyId, pnft_id: ByteArray) -> Bool {
  when pnft_owner_of(tx, pnft_policy, pnft_id) is {
    Some(_) -> True
    None -> False
  }
}

fn no_stream_mint(tx: Transaction, own_hash: PolicyId, stream_id: ByteArray) -> Bool {
  quantity_of(tx.mint, own_hash, stream_id) == 0
}

/// Exactly one output holds the state token. It must sit at own_addr, hold
/// only ADA + the token, carry no reference script, and an inline AnchorDatum.
fn continuing_datum(
  tx: Transaction,
  own_addr: Address,
  own_hash: PolicyId,
  stream_id: ByteArray,
) -> Option<AnchorDatum> {
  expect [out] =
    list.filter(
      tx.outputs,
      fn(o) { quantity_of(o.value, own_hash, stream_id) > 0 },
    )
  if out.address == own_addr && head_output_ok(out, own_hash, stream_id) {
    expect InlineDatum(data) = out.datum
    expect new: AnchorDatum = data
    Some(new)
  } else {
    None
  }
}

/// OpenStream variant: the head may use any stake credential, but its payment
/// credential must be this script.
fn continuing_datum_at(
  tx: Transaction,
  policy_id: PolicyId,
  stream_id: ByteArray,
) -> Option<AnchorDatum> {
  expect [out] =
    list.filter(
      tx.outputs,
      fn(o) { quantity_of(o.value, policy_id, stream_id) > 0 },
    )
  if out.address.payment_credential == Script(policy_id) && head_output_ok(
    out,
    policy_id,
    stream_id,
  ) {
    expect InlineDatum(data) = out.datum
    expect new: AnchorDatum = data
    Some(new)
  } else {
    None
  }
}

fn head_output_ok(out: Output, policy: PolicyId, stream_id: ByteArray) -> Bool {
  assets.without_lovelace(out.value) == assets.from_asset(policy, stream_id, 1) && out.reference_script == None
}

/// Migrate: the head datum is carried unchanged to the user-chosen successor.
fn head_carried_to(
  outputs: List<Output>,
  successor: PolicyId,
  d: AnchorDatum,
) -> Bool {
  list.any(
    outputs,
    fn(o) {
      if o.address.payment_credential == Script(successor) {
        when o.datum is {
          InlineDatum(data) -> {
            expect carried: AnchorDatum = data
            carried == d
          }
          _ -> False
        }
      } else {
        False
      }
    },
  )
}

// =============================================================================
// TESTS (synthetic fixtures only; no real keys, pNFTs, or tx hashes)
// =============================================================================

const t_script =
  #"5c5c5c5c5c5c5c5c5c5c5c5c5c5c5c5c5c5c5c5c5c5c5c5c5c5c5c5c"

const t_pnft_policy =
  #"9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a"

const t_owner = #"0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a"

const t_other = #"0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b"

const t_delegate =
  #"0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c"

const t_new_owner =
  #"0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d"

const t_successor =
  #"5d5d5d5d5d5d5d5d5d5d5d5d5d5d5d5d5d5d5d5d5d5d5d5d5d5d5d5d"

const t_leaf_pk = #"1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e"

const t_pnft_id = "pnft_synthetic_basic_01"

const t_root1 =
  #"a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1"

const t_root2 =
  #"b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2"

const t_lower = 1000000

fn t_seed() -> OutputReference {
  OutputReference {
    transaction_id: #"e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0",
    output_index: 0,
  }
}

fn t_head_ref() -> OutputReference {
  OutputReference {
    transaction_id: #"f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0",
    output_index: 0,
  }
}

fn t_stream_id() -> ByteArray {
  derive_stream_id(t_pnft_id, Lineage, t_seed())
}

fn t_script_addr() -> Address {
  address.from_script(t_script)
}

fn t_pnft_datum(level) -> PnftDatum {
  PnftDatum {
    pnft_id: t_pnft_id,
    owner: t_owner,
    level,
    bioregion: None,
    dna_hash: None,
    guardian: None,
    ward_since: None,
    created_at: 0,
    upgraded_at: None,
    consumer_impact: None,
    nutrition_profile: None,
  }
}

/// pNFT UTxO at the owner's wallet, as a reference input.
fn t_pnft_ref(policy: PolicyId, level) -> Input {
  Input {
    output_reference: OutputReference {
      transaction_id: #"c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0",
      output_index: 1,
    },
    output: Output {
      address: Address {
        payment_credential: VerificationKey(t_owner),
        stake_credential: None,
      },
      value: assets.add(assets.from_lovelace(2000000), policy, t_pnft_id, 1),
      datum: InlineDatum(t_pnft_datum(level)),
      reference_script: None,
    },
  }
}

fn t_seed_input() -> Input {
  Input {
    output_reference: t_seed(),
    output: Output {
      address: address.from_verification_key(t_owner),
      value: assets.from_lovelace(5000000),
      datum: NoDatum,
      reference_script: None,
    },
  }
}

fn t_open_datum() -> AnchorDatum {
  AnchorDatum {
    version: datum_version,
    stream_id: t_stream_id(),
    pnft_id: t_pnft_id,
    owner: Ed25519KeyHash(t_owner),
    delegate: Some(Ed25519KeyHash(t_delegate)),
    leaf_signer: Ed25519Leaf { pk_hash: t_leaf_pk },
    domain: Lineage,
    hash_alg: Blake2b256,
    envelope_schema: 1,
    root: empty_root,
    leaf_count: 0,
    seq: 0,
    prev_root: #"",
    prev_anchor: None,
    storage_hint: None,
    anchored_at: t_lower,
  }
}

fn t_head_output(d: AnchorDatum) -> Output {
  Output {
    address: t_script_addr(),
    value: assets.add(assets.from_lovelace(2000000), t_script, d.stream_id, 1),
    datum: InlineDatum(d),
    reference_script: None,
  }
}

fn t_head_input(d: AnchorDatum) -> Input {
  Input { output_reference: t_head_ref(), output: t_head_output(d) }
}

fn t_open_tx(head: AnchorDatum, signer: ByteArray, pnft_ref: Input) -> Transaction {
  Transaction {
    ..transaction.placeholder,
    inputs: [t_seed_input()],
    reference_inputs: [pnft_ref],
    outputs: [t_head_output(head)],
    mint: assets.from_asset(t_script, t_stream_id(), 1),
    extra_signatories: [signer],
    validity_range: interval.between(t_lower, t_lower + 60000),
  }
}

fn t_open_redeemer() -> AnchorMintRedeemer {
  OpenStream { pnft_id: t_pnft_id, domain: Lineage, seed: t_seed() }
}

/// Head after one anchor, for spend tests.
fn t_old() -> AnchorDatum {
  AnchorDatum {
    ..t_open_datum(),
    root: t_root1,
    leaf_count: 3,
    seq: 1,
    prev_root: empty_root,
  }
}

fn t_anchor_redeemer() -> AnchorRedeemer {
  Anchor {
    root: t_root2,
    leaf_count: 5,
    hash_alg: Blake2b256,
    envelope_schema: 1,
    storage_hint: None,
  }
}

fn t_anchored(old: AnchorDatum) -> AnchorDatum {
  AnchorDatum {
    ..old,
    root: t_root2,
    leaf_count: 5,
    seq: old.seq + 1,
    prev_root: old.root,
    prev_anchor: Some(t_head_ref()),
    anchored_at: t_lower,
  }
}

fn t_spend_tx(
  old: AnchorDatum,
  outputs: List<Output>,
  signer: ByteArray,
  mint: assets.Value,
) -> Transaction {
  Transaction {
    ..transaction.placeholder,
    inputs: [t_head_input(old)],
    reference_inputs: [t_pnft_ref(t_pnft_policy, Basic)],
    outputs,
    mint,
    extra_signatories: [signer],
    validity_range: interval.between(t_lower, t_lower + 60000),
  }
}

fn t_spend(old: AnchorDatum, r: AnchorRedeemer, tx: Transaction) -> Bool {
  provenance_anchor.spend(t_pnft_policy, Some(old), r, t_head_ref(), tx)
}

// ---------- OpenStream ----------

test open_stream_basic_pnft_ok() {
  let tx = t_open_tx(t_open_datum(), t_owner, t_pnft_ref(t_pnft_policy, Basic))
  provenance_anchor.mint(t_pnft_policy, t_open_redeemer(), t_script, tx)
}

test open_stream_standard_pnft_ok() {
  let tx =
    t_open_tx(t_open_datum(), t_owner, t_pnft_ref(t_pnft_policy, Standard))
  provenance_anchor.mint(t_pnft_policy, t_open_redeemer(), t_script, tx)
}

test open_stream_with_initial_batch_ok() {
  let head = AnchorDatum { ..t_open_datum(), root: t_root1, leaf_count: 2 }
  let tx = t_open_tx(head, t_owner, t_pnft_ref(t_pnft_policy, Basic))
  provenance_anchor.mint(t_pnft_policy, t_open_redeemer(), t_script, tx)
}

test open_stream_missing_signature_fails() fail {
  let tx = t_open_tx(t_open_datum(), t_other, t_pnft_ref(t_pnft_policy, Basic))
  provenance_anchor.mint(t_pnft_policy, t_open_redeemer(), t_script, tx)
}

test open_stream_forged_pnft_without_policy_token_fails() fail {
  // Same PnftDatum, but the token is under a self-made policy.
  let forged = t_pnft_ref(t_other, Basic)
  let tx = t_open_tx(t_open_datum(), t_owner, forged)
  provenance_anchor.mint(t_pnft_policy, t_open_redeemer(), t_script, tx)
}

test open_stream_owner_not_pnft_owner_fails() {
  let head = AnchorDatum { ..t_open_datum(), owner: Ed25519KeyHash(t_other) }
  let tx =
    Transaction {
      ..t_open_tx(head, t_owner, t_pnft_ref(t_pnft_policy, Basic)),
      extra_signatories: [t_owner, t_other],
    }
  !provenance_anchor.mint(t_pnft_policy, t_open_redeemer(), t_script, tx)
}

test open_stream_seed_not_spent_fails() {
  let tx =
    Transaction {
      ..t_open_tx(t_open_datum(), t_owner, t_pnft_ref(t_pnft_policy, Basic)),
      inputs: [],
    }
  !provenance_anchor.mint(t_pnft_policy, t_open_redeemer(), t_script, tx)
}

test open_stream_nonzero_seq_fails() {
  let head = AnchorDatum { ..t_open_datum(), seq: 1 }
  let tx = t_open_tx(head, t_owner, t_pnft_ref(t_pnft_policy, Basic))
  !provenance_anchor.mint(t_pnft_policy, t_open_redeemer(), t_script, tx)
}

test open_stream_prev_root_set_fails() {
  let head = AnchorDatum { ..t_open_datum(), prev_root: t_root1 }
  let tx = t_open_tx(head, t_owner, t_pnft_ref(t_pnft_policy, Basic))
  !provenance_anchor.mint(t_pnft_policy, t_open_redeemer(), t_script, tx)
}

test open_stream_wrong_domain_fails() {
  let head = AnchorDatum { ..t_open_datum(), domain: Work }
  let tx = t_open_tx(head, t_owner, t_pnft_ref(t_pnft_policy, Basic))
  !provenance_anchor.mint(t_pnft_policy, t_open_redeemer(), t_script, tx)
}

test open_stream_empty_root_mismatch_fails() {
  // leaf_count 0 must carry empty_root.
  let head = AnchorDatum { ..t_open_datum(), root: t_root1 }
  let tx = t_open_tx(head, t_owner, t_pnft_ref(t_pnft_policy, Basic))
  !provenance_anchor.mint(t_pnft_policy, t_open_redeemer(), t_script, tx)
}

test open_stream_reserved_hash_fails() {
  let head = AnchorDatum { ..t_open_datum(), hash_alg: ReservedHash { tag: 7 } }
  let tx = t_open_tx(head, t_owner, t_pnft_ref(t_pnft_policy, Basic))
  !provenance_anchor.mint(t_pnft_policy, t_open_redeemer(), t_script, tx)
}

test open_stream_double_mint_fails() {
  let tx =
    Transaction {
      ..t_open_tx(t_open_datum(), t_owner, t_pnft_ref(t_pnft_policy, Basic)),
      mint: assets.from_asset(t_script, t_stream_id(), 2),
    }
  !provenance_anchor.mint(t_pnft_policy, t_open_redeemer(), t_script, tx)
}

test open_stream_head_not_at_script_fails() fail {
  let head = t_open_datum()
  let tx =
    Transaction {
      ..t_open_tx(head, t_owner, t_pnft_ref(t_pnft_policy, Basic)),
      outputs: [
        Output {
          ..t_head_output(head),
          address: address.from_verification_key(t_owner),
        },
      ],
    }
  provenance_anchor.mint(t_pnft_policy, t_open_redeemer(), t_script, tx)
}

test open_stream_unbounded_validity_fails() fail {
  let tx =
    Transaction {
      ..t_open_tx(t_open_datum(), t_owner, t_pnft_ref(t_pnft_policy, Basic)),
      validity_range: interval.after(t_lower),
    }
  provenance_anchor.mint(t_pnft_policy, t_open_redeemer(), t_script, tx)
}

// ---------- Anchor ----------

test anchor_owner_basic_pnft_ok() {
  let old = t_old()
  let tx =
    t_spend_tx(old, [t_head_output(t_anchored(old))], t_owner, assets.zero)
  t_spend(old, t_anchor_redeemer(), tx)
}

test anchor_from_open_stream_ok() {
  let old = t_open_datum()
  let tx =
    t_spend_tx(old, [t_head_output(t_anchored(old))], t_owner, assets.zero)
  t_spend(old, t_anchor_redeemer(), tx)
}

test anchor_delegate_ok() {
  let old = t_old()
  let tx =
    t_spend_tx(old, [t_head_output(t_anchored(old))], t_delegate, assets.zero)
  t_spend(old, t_anchor_redeemer(), tx)
}

test anchor_script_verifier_owner_ok() {
  let old = AnchorDatum { ..t_old(), owner: ScriptVerifier(t_successor), delegate: None }
  let tx =
    Transaction {
      ..t_spend_tx(old, [t_head_output(t_anchored(old))], t_other, assets.zero),
      withdrawals: [Pair(Script(t_successor), 0)],
    }
  t_spend(old, t_anchor_redeemer(), tx)
}

test anchor_missing_signature_fails() {
  let old = t_old()
  let tx =
    t_spend_tx(old, [t_head_output(t_anchored(old))], t_other, assets.zero)
  !t_spend(old, t_anchor_redeemer(), tx)
}

test anchor_without_delegate_rejects_other_key() {
  let old = AnchorDatum { ..t_old(), delegate: None }
  let tx =
    t_spend_tx(old, [t_head_output(t_anchored(old))], t_delegate, assets.zero)
  !t_spend(old, t_anchor_redeemer(), tx)
}

test anchor_forged_head_without_token_fails() fail {
  // Datum copied to the script address without the state token.
  let old = t_old()
  let forged_in =
    Input {
      output_reference: t_head_ref(),
      output: Output {
        ..t_head_output(old),
        value: assets.from_lovelace(2000000),
      },
    }
  let tx =
    Transaction {
      ..t_spend_tx(old, [t_head_output(t_anchored(old))], t_owner, assets.zero),
      inputs: [forged_in],
    }
  t_spend(old, t_anchor_redeemer(), tx)
}

test anchor_forged_pnft_reference_fails() {
  let old = t_old()
  let tx =
    Transaction {
      ..t_spend_tx(old, [t_head_output(t_anchored(old))], t_owner, assets.zero),
      reference_inputs: [t_pnft_ref(t_other, Basic)],
    }
  !t_spend(old, t_anchor_redeemer(), tx)
}

test anchor_broken_prev_root_fails() {
  let old = t_old()
  let bad = AnchorDatum { ..t_anchored(old), prev_root: t_root2 }
  let tx = t_spend_tx(old, [t_head_output(bad)], t_owner, assets.zero)
  !t_spend(old, t_anchor_redeemer(), tx)
}

test anchor_non_monotonic_seq_fails() {
  let old = t_old()
  let same = AnchorDatum { ..t_anchored(old), seq: old.seq }
  let skip = AnchorDatum { ..t_anchored(old), seq: old.seq + 2 }
  and {
    !t_spend(
      old,
      t_anchor_redeemer(),
      t_spend_tx(old, [t_head_output(same)], t_owner, assets.zero),
    ),
    !t_spend(
      old,
      t_anchor_redeemer(),
      t_spend_tx(old, [t_head_output(skip)], t_owner, assets.zero),
    ),
  }
}

test anchor_tampered_pnft_id_fails() fail {
  // Changing pnft_id while keeping the token: output datum mismatch.
  let old = t_old()
  let bad = AnchorDatum { ..t_anchored(old), pnft_id: "pnft_synthetic_other" }
  let tx = t_spend_tx(old, [t_head_output(bad)], t_owner, assets.zero)
  t_spend(old, t_anchor_redeemer(), tx)
}

test anchor_tampered_domain_fails() {
  let old = t_old()
  let bad = AnchorDatum { ..t_anchored(old), domain: Work }
  let tx = t_spend_tx(old, [t_head_output(bad)], t_owner, assets.zero)
  !t_spend(old, t_anchor_redeemer(), tx)
}

test anchor_tampered_owner_fails() {
  // A delegate must not be able to swap the owner inside an Anchor.
  let old = t_old()
  let bad = AnchorDatum { ..t_anchored(old), owner: Ed25519KeyHash(t_delegate) }
  let tx = t_spend_tx(old, [t_head_output(bad)], t_delegate, assets.zero)
  !t_spend(old, t_anchor_redeemer(), tx)
}

test anchor_zero_leaf_batch_fails() {
  let old = t_old()
  let r =
    Anchor {
      root: t_root2,
      leaf_count: 0,
      hash_alg: Blake2b256,
      envelope_schema: 1,
      storage_hint: None,
    }
  let out = AnchorDatum { ..t_anchored(old), leaf_count: 0 }
  let tx = t_spend_tx(old, [t_head_output(out)], t_owner, assets.zero)
  !t_spend(old, r, tx)
}

test anchor_short_root_fails() {
  let old = t_old()
  let r =
    Anchor {
      root: #"a1",
      leaf_count: 5,
      hash_alg: Blake2b256,
      envelope_schema: 1,
      storage_hint: None,
    }
  let out = AnchorDatum { ..t_anchored(old), root: #"a1" }
  let tx = t_spend_tx(old, [t_head_output(out)], t_owner, assets.zero)
  !t_spend(old, r, tx)
}

test anchor_reserved_hash_fails() {
  let old = t_old()
  let r =
    Anchor {
      root: t_root2,
      leaf_count: 5,
      hash_alg: ReservedHash { tag: 3 },
      envelope_schema: 1,
      storage_hint: None,
    }
  let out = AnchorDatum { ..t_anchored(old), hash_alg: ReservedHash { tag: 3 } }
  let tx = t_spend_tx(old, [t_head_output(out)], t_owner, assets.zero)
  !t_spend(old, r, tx)
}

test anchor_head_moved_to_other_address_fails() fail {
  let old = t_old()
  let moved =
    Output {
      ..t_head_output(t_anchored(old)),
      address: address.from_verification_key(t_owner),
    }
  let tx = t_spend_tx(old, [moved], t_owner, assets.zero)
  t_spend(old, t_anchor_redeemer(), tx)
}

test anchor_extra_token_in_head_fails() fail {
  let old = t_old()
  let base = t_head_output(t_anchored(old))
  let stuffed = Output { ..base, value: assets.add(base.value, t_other, "junk", 1) }
  let tx = t_spend_tx(old, [stuffed], t_owner, assets.zero)
  t_spend(old, t_anchor_redeemer(), tx)
}

test anchor_wrong_anchored_at_fails() {
  let old = t_old()
  let bad = AnchorDatum { ..t_anchored(old), anchored_at: t_lower + 1 }
  let tx = t_spend_tx(old, [t_head_output(bad)], t_owner, assets.zero)
  !t_spend(old, t_anchor_redeemer(), tx)
}

// ---------- RotateAuth ----------

fn t_rotate() -> AnchorRedeemer {
  RotateAuth {
    new_owner: Ed25519KeyHash(t_new_owner),
    new_delegate: None,
    new_leaf_signer: Ed25519Leaf { pk_hash: t_other },
  }
}

fn t_rotated(old: AnchorDatum) -> AnchorDatum {
  AnchorDatum {
    ..old,
    owner: Ed25519KeyHash(t_new_owner),
    delegate: None,
    leaf_signer: Ed25519Leaf { pk_hash: t_other },
  }
}

test rotate_auth_owner_ok() {
  let old = t_old()
  let tx = t_spend_tx(old, [t_head_output(t_rotated(old))], t_owner, assets.zero)
  t_spend(old, t_rotate(), tx)
}

test rotate_auth_to_script_verifier_ok() {
  let old = t_old()
  let r =
    RotateAuth {
      new_owner: ScriptVerifier(t_successor),
      new_delegate: old.delegate,
      new_leaf_signer: old.leaf_signer,
    }
  let out = AnchorDatum { ..old, owner: ScriptVerifier(t_successor) }
  let tx = t_spend_tx(old, [t_head_output(out)], t_owner, assets.zero)
  t_spend(old, r, tx)
}

test rotate_auth_by_delegate_fails() {
  let old = t_old()
  let tx =
    t_spend_tx(old, [t_head_output(t_rotated(old))], t_delegate, assets.zero)
  !t_spend(old, t_rotate(), tx)
}

test rotate_auth_by_stranger_fails() {
  let old = t_old()
  let tx = t_spend_tx(old, [t_head_output(t_rotated(old))], t_other, assets.zero)
  !t_spend(old, t_rotate(), tx)
}

test rotate_auth_to_reserved_fails() {
  let old = t_old()
  let r =
    RotateAuth {
      new_owner: provenance.Reserved { tag: 1, payload: #"" },
      new_delegate: None,
      new_leaf_signer: old.leaf_signer,
    }
  let out =
    AnchorDatum {
      ..old,
      owner: provenance.Reserved { tag: 1, payload: #"" },
      delegate: None,
    }
  let tx = t_spend_tx(old, [t_head_output(out)], t_owner, assets.zero)
  !t_spend(old, r, tx)
}

test rotate_auth_cannot_change_root() {
  let old = t_old()
  let bad = AnchorDatum { ..t_rotated(old), root: t_root2 }
  let tx = t_spend_tx(old, [t_head_output(bad)], t_owner, assets.zero)
  !t_spend(old, t_rotate(), tx)
}

// ---------- Migrate ----------

fn t_successor_output(d: AnchorDatum) -> Output {
  Output {
    address: address.from_script(t_successor),
    value: assets.from_lovelace(2000000),
    datum: InlineDatum(d),
    reference_script: None,
  }
}

test migrate_owner_ok() {
  let old = t_old()
  let tx =
    t_spend_tx(
      old,
      [t_successor_output(old)],
      t_owner,
      assets.from_asset(t_script, old.stream_id, -1),
    )
  t_spend(old, Migrate { successor: t_successor }, tx)
}

test migrate_by_delegate_fails() {
  let old = t_old()
  let tx =
    t_spend_tx(
      old,
      [t_successor_output(old)],
      t_delegate,
      assets.from_asset(t_script, old.stream_id, -1),
    )
  !t_spend(old, Migrate { successor: t_successor }, tx)
}

test migrate_without_burn_fails() {
  let old = t_old()
  let tx = t_spend_tx(old, [t_successor_output(old)], t_owner, assets.zero)
  !t_spend(old, Migrate { successor: t_successor }, tx)
}

test migrate_altered_head_fails() {
  let old = t_old()
  let altered = AnchorDatum { ..old, root: t_root2 }
  let tx =
    t_spend_tx(
      old,
      [t_successor_output(altered)],
      t_owner,
      assets.from_asset(t_script, old.stream_id, -1),
    )
  !t_spend(old, Migrate { successor: t_successor }, tx)
}

test migrate_to_self_fails() {
  let old = t_old()
  let tx =
    t_spend_tx(
      old,
      [Output { ..t_successor_output(old), address: t_script_addr() }],
      t_owner,
      assets.from_asset(t_script, old.stream_id, -1),
    )
  !t_spend(old, Migrate { successor: t_script }, tx)
}

// ---------- CloseStream / BurnStream ----------

test close_stream_owner_ok() {
  let old = t_old()
  let burn = assets.from_asset(t_script, old.stream_id, -1)
  let tx = t_spend_tx(old, [], t_owner, burn)
  and {
    t_spend(old, CloseStream, tx),
    provenance_anchor.mint(t_pnft_policy, BurnStream, t_script, tx),
  }
}

test close_stream_by_delegate_fails() {
  let old = t_old()
  let tx =
    t_spend_tx(old, [], t_delegate, assets.from_asset(t_script, old.stream_id, -1))
  !t_spend(old, CloseStream, tx)
}

test close_stream_by_stranger_fails() {
  let old = t_old()
  let tx =
    t_spend_tx(old, [], t_other, assets.from_asset(t_script, old.stream_id, -1))
  !t_spend(old, CloseStream, tx)
}

test close_stream_without_burn_fails() {
  let old = t_old()
  let tx = t_spend_tx(old, [], t_owner, assets.zero)
  !t_spend(old, CloseStream, tx)
}

test burn_stream_rejects_positive_mint() {
  let tx =
    Transaction {
      ..transaction.placeholder,
      mint: assets.from_asset(t_script, t_stream_id(), 1),
    }
  !provenance_anchor.mint(t_pnft_policy, BurnStream, t_script, tx)
}

test burn_stream_rejects_empty_mint() {
  !provenance_anchor.mint(
    t_pnft_policy,
    BurnStream,
    t_script,
    transaction.placeholder,
  )
}
