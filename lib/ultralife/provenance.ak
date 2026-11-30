// =============================================================================
// UltraLife Protocol — Provenance (shared types + Merkle helpers)
// =============================================================================
//
// Pure library for validators/provenance_anchor.ak.
// Spec: docs/PROVENANCE_ROLLUP_SPEC.md (Parts 3, 6, 7) and
// docs/SIGNER_DELEGATION_SPEC.md 0.0 (no admin keys) and 1.11 (crypto-agility).
//
// - No founder, admin, curator, or committee key appears in any type here.
// - "owner" is always one user's own credential (AuthScheme).
// - Hash algorithm is tagged per anchor. Reserved tags fail closed.
// - Leaf / node hashing is domain-separated: 0x00 leaf, 0x01 node.
// - Odd node at any level is promoted unchanged (never duplicated).
//
// =============================================================================

use aiken/cbor
use aiken/collection/list
use aiken/collection/pairs
use aiken/crypto.{
  ScriptHash, VerificationKeyHash, blake2b_256, sha2_256, sha3_256,
}
use aiken/primitive/bytearray
use cardano/address.{Script}
use cardano/assets.{AssetName}
use cardano/transaction.{OutputReference, Transaction}

// =============================================================================
// CONSTANTS
// =============================================================================

/// Current AnchorDatum schema version.
pub const datum_version = 1

/// Max Merkle depth accepted by the verifier (2^32 leaves).
pub const max_depth = 32

/// Max leaves per batch (2^32).
pub const max_leaf_count = 4294967296

/// 32 zero bytes. Root of an empty stream at OpenStream.
pub const empty_root =
  #"0000000000000000000000000000000000000000000000000000000000000000"

/// Prefix for stream id derivation.
pub const stream_tag = "ULP/stream/v1"

// =============================================================================
// TYPES
// =============================================================================

/// Tagged hash algorithm. All three named arms are Plutus V3 builtins.
pub type HashAlg {
  Blake2b256
  Sha2_256
  Sha3_256
  /// Fails closed in this script. Only a successor script gives it meaning.
  ReservedHash { tag: Int }
}

pub type ClaimDomain {
  Lineage
  Land
  Work
  Material
  /// 1..32 bytes. A tag, not free text.
  Custom { tag: ByteArray }
}

/// The user's own credential. Never a protocol-wide key (UP-1 0.0 rule 5).
pub type AuthScheme {
  /// Satisfied when the key hash is in tx.extra_signatories.
  Ed25519KeyHash(VerificationKeyHash)
  /// Satisfied when a stake script with this hash runs in the same tx
  /// (zero-ADA withdrawal). Plug point for future verifiers.
  ScriptVerifier(ScriptHash)
  /// Always fails here (fail closed).
  Reserved { tag: Int, payload: ByteArray }
}

/// Off-chain leaf-signing key. Holds no funds. Clients verify leaf
/// signatures; L1 only records which key is registered at each seq.
pub type LeafKey {
  /// blake2b_224 of the Ed25519 public key (28 bytes).
  Ed25519Leaf { pk_hash: ByteArray }
  /// FIPS 205 parameter-set id + 32-byte hash of the SLH-DSA public key.
  SlhDsaLeaf { param_set: Int, pk_hash: ByteArray }
  /// Fails closed here.
  ReservedLeaf { tag: Int, payload: ByteArray }
}

/// Stream head. One UTxO per stream at provenance_anchor, holding the state
/// token (policy = provenance_anchor hash, asset name = stream_id).
/// No free-text field: zero PII on L1 is structural.
pub type AnchorDatum {
  version: Int,
  /// 32 bytes. Also the state-token asset name.
  stream_id: ByteArray,
  /// Attestor pNFT asset name (= PnftDatum.pnft_id). Frozen.
  pnft_id: AssetName,
  /// The user's own credential.
  owner: AuthScheme,
  /// Optional routine delegate set by the owner. May only call Anchor.
  delegate: Option<AuthScheme>,
  leaf_signer: LeafKey,
  /// Frozen.
  domain: ClaimDomain,
  hash_alg: HashAlg,
  envelope_schema: Int,
  /// 32 bytes. empty_root with leaf_count 0 for an empty stream.
  root: ByteArray,
  leaf_count: Int,
  seq: Int,
  /// #"" at OpenStream; previous head's root after.
  prev_root: ByteArray,
  prev_anchor: Option<OutputReference>,
  /// 32-byte hash of a manifest locator. Never locator text.
  storage_hint: Option<ByteArray>,
  /// POSIX ms. Equals the tx validity lower bound.
  anchored_at: Int,
}

pub type AnchorRedeemer {
  /// Constructor 0. Owner, or the stream's own delegate.
  Anchor {
    root: ByteArray,
    leaf_count: Int,
    hash_alg: HashAlg,
    envelope_schema: Int,
    storage_hint: Option<ByteArray>,
  }
  /// Owner-only below. A delegate can never call these.
  RotateAuth {
    new_owner: AuthScheme,
    new_delegate: Option<AuthScheme>,
    new_leaf_signer: LeafKey,
  }
  Migrate { successor: ScriptHash }
  CloseStream
}

pub type AnchorMintRedeemer {
  /// Mint the state token. seed must be spent in the same tx (one-shot).
  OpenStream { pnft_id: AssetName, domain: ClaimDomain, seed: OutputReference }
  /// Burn only. The spend path decides CloseStream / Migrate.
  BurnStream
}

/// One Merkle proof step, leaf to root.
pub type ProofStep {
  sibling: ByteArray,
  sibling_is_right: Bool,
}

// =============================================================================
// HASHING
// =============================================================================

pub fn hash_alg_supported(alg: HashAlg) -> Bool {
  when alg is {
    Blake2b256 -> True
    Sha2_256 -> True
    Sha3_256 -> True
    ReservedHash { .. } -> False
  }
}

/// Hash bytes with a tagged algorithm. Reserved fails.
pub fn hash_with(alg: HashAlg, bytes: ByteArray) -> ByteArray {
  when alg is {
    Blake2b256 -> blake2b_256(bytes)
    Sha2_256 -> sha2_256(bytes)
    Sha3_256 -> sha3_256(bytes)
    ReservedHash { .. } -> fail @"reserved hash algorithm"
  }
}

/// One-byte leaf domain tag (spec 3.3).
pub fn domain_byte(domain: ClaimDomain) -> Int {
  when domain is {
    Lineage -> 1
    Land -> 2
    Work -> 3
    Material -> 4
    Custom { .. } -> 255
  }
}

/// Full domain tag for stream id derivation. Custom includes its tag.
pub fn domain_tag(domain: ClaimDomain) -> ByteArray {
  let b = bytearray.push(#"", domain_byte(domain))
  when domain is {
    Custom { tag } -> bytearray.concat(b, tag)
    _ -> b
  }
}

pub fn domain_ok(domain: ClaimDomain) -> Bool {
  when domain is {
    Custom { tag } -> {
      let n = bytearray.length(tag)
      n >= 1 && n <= 32
    }
    _ -> True
  }
}

/// leaf_hash = H(0x00 || len(domain_tag) || domain_tag || salt || claim_bytes).
/// domain_tag includes Custom{tag}, so two Custom domains cannot collide.
/// Salt is 32 bytes. len(domain_tag) fits in one byte (1..33).
pub fn leaf_hash(
  alg: HashAlg,
  domain: ClaimDomain,
  salt: ByteArray,
  claim_bytes: ByteArray,
) -> ByteArray {
  expect bytearray.length(salt) == 32
  // Defensive: a Custom tag outside 1..32 bytes would make len(domain_tag)
  // ambiguous or overflow the one-byte length prefix. Fail closed.
  expect domain_ok(domain)
  let dtag = domain_tag(domain)
  let header =
    bytearray.push(#"", 0)
      |> bytearray.concat(bytearray.push(#"", bytearray.length(dtag)))
      |> bytearray.concat(dtag)
  hash_with(alg, bytearray.concat(header, bytearray.concat(salt, claim_bytes)))
}

/// node_hash = H(0x01 || left || right).
pub fn node_hash(alg: HashAlg, left: ByteArray, right: ByteArray) -> ByteArray {
  hash_with(alg, bytearray.push(bytearray.concat(left, right), 1))
}

// =============================================================================
// MERKLE TREE (promotion rule)
// =============================================================================

/// Root over leaf hashes in the given order. Odd node promoted unchanged.
/// Empty list gives empty_root. Off-chain parity helper; also used in tests.
pub fn merkle_root(alg: HashAlg, leaves: List<ByteArray>) -> ByteArray {
  when leaves is {
    [] -> empty_root
    [single] -> single
    _ -> merkle_root(alg, pair_level(alg, leaves))
  }
}

fn pair_level(alg: HashAlg, level: List<ByteArray>) -> List<ByteArray> {
  when level is {
    [] -> []
    [last] -> [last]
    [l, r, ..rest] -> [node_hash(alg, l, r), ..pair_level(alg, rest)]
  }
}

/// Verify that leaf_hash sits at leaf_index of a tree with leaf_count leaves
/// and the given root. The path shape is forced by (leaf_index, leaf_count),
/// so a shorter or reordered path fails.
pub fn verify_inclusion_proof(
  alg: HashAlg,
  root: ByteArray,
  leaf_count: Int,
  leaf_index: Int,
  leaf: ByteArray,
  path: List<ProofStep>,
) -> Bool {
  and {
    hash_alg_supported(alg),
    bytearray.length(root) == 32,
    bytearray.length(leaf) == 32,
    leaf_count >= 1,
    leaf_count <= max_leaf_count,
    leaf_index >= 0,
    leaf_index < leaf_count,
    list.length(path) <= max_depth,
    when fold_path(alg, leaf, leaf_index, leaf_count, path) is {
      Some(acc) -> acc == root
      None -> False
    },
  }
}

fn fold_path(
  alg: HashAlg,
  acc: ByteArray,
  index: Int,
  count: Int,
  path: List<ProofStep>,
) -> Option<ByteArray> {
  if count == 1 {
    when path is {
      [] -> Some(acc)
      _ -> None
    }
  } else if index == count - 1 && count % 2 == 1 {
    // Last node at an odd-width level is promoted. No step consumed.
    fold_path(alg, acc, index / 2, ( count + 1 ) / 2, path)
  } else {
    when path is {
      [] -> None
      [step, ..rest] -> {
        let expect_right = index % 2 == 0
        if step.sibling_is_right != expect_right || bytearray.length(
          step.sibling,
        ) != 32 {
          None
        } else {
          let next =
            if expect_right {
              node_hash(alg, acc, step.sibling)
            } else {
              node_hash(alg, step.sibling, acc)
            }
          fold_path(alg, next, index / 2, ( count + 1 ) / 2, rest)
        }
      }
    }
  }
}

// =============================================================================
// AUTH + STREAM HELPERS
// =============================================================================

pub fn auth_ok(tx: Transaction, s: AuthScheme) -> Bool {
  when s is {
    Ed25519KeyHash(k) -> list.has(tx.extra_signatories, k)
    ScriptVerifier(h) -> pairs.has_key(tx.withdrawals, Script(h))
    Reserved { .. } -> False
  }
}

/// A credential a stream may be rotated to. Reserved would brick the stream.
pub fn auth_scheme_ok(s: AuthScheme) -> Bool {
  when s is {
    Ed25519KeyHash(k) -> bytearray.length(k) == 28
    ScriptVerifier(h) -> bytearray.length(h) == 28
    Reserved { .. } -> False
  }
}

pub fn leaf_key_ok(k: LeafKey) -> Bool {
  when k is {
    Ed25519Leaf { pk_hash } -> bytearray.length(pk_hash) == 28
    SlhDsaLeaf { param_set, pk_hash } ->
      param_set >= 0 && bytearray.length(pk_hash) == 32
    ReservedLeaf { .. } -> False
  }
}

pub fn storage_hint_ok(h: Option<ByteArray>) -> Bool {
  when h is {
    None -> True
    Some(b) -> bytearray.length(b) == 32
  }
}

pub fn delegate_ok(d: Option<AuthScheme>) -> Bool {
  when d is {
    None -> True
    Some(s) -> auth_scheme_ok(s)
  }
}

/// stream_id = blake2b_256("ULP/stream/v1" || cbor(pnft_id, domain_tag, seed))
/// CBOR-tuple encoding prevents delimiter-free concatenation collisions.
pub fn derive_stream_id(
  pnft_id: AssetName,
  domain: ClaimDomain,
  seed: OutputReference,
) -> ByteArray {
  blake2b_256(
    bytearray.concat(stream_tag, cbor.serialise((pnft_id, domain_tag(domain), seed))),
  )
}

/// Fields every stream head must satisfy, whatever the redeemer.
pub fn datum_well_formed(d: AnchorDatum) -> Bool {
  and {
    d.version == datum_version,
    bytearray.length(d.stream_id) == 32,
    bytearray.length(d.pnft_id) >= 1,
    bytearray.length(d.pnft_id) <= 32,
    auth_scheme_ok(d.owner),
    delegate_ok(d.delegate),
    leaf_key_ok(d.leaf_signer),
    domain_ok(d.domain),
    hash_alg_supported(d.hash_alg),
    d.envelope_schema >= 1,
    bytearray.length(d.root) == 32,
    d.leaf_count >= 0,
    d.leaf_count <= max_leaf_count,
    d.seq >= 0,
    storage_hint_ok(d.storage_hint),
  }
}

// =============================================================================
// TESTS
// =============================================================================

const salt_a =
  #"1111111111111111111111111111111111111111111111111111111111111111"

const salt_b =
  #"2222222222222222222222222222222222222222222222222222222222222222"

fn lf(alg: HashAlg, n: Int) -> ByteArray {
  // Synthetic claim bytes only.
  leaf_hash(alg, Lineage, salt_a, bytearray.push(#"", n))
}

test leaf_and_node_are_domain_separated() {
  let l = lf(Blake2b256, 1)
  let r = lf(Blake2b256, 2)
  // A node over (l, r) is not the leaf hash of l || r.
  let as_leaf_bytes = bytearray.concat(l, r)
  node_hash(Blake2b256, l, r) != blake2b_256(bytearray.push(as_leaf_bytes, 0))
}

test claim_domain_changes_leaf_hash() {
  leaf_hash(Blake2b256, Lineage, salt_a, #"aa") != leaf_hash(
    Blake2b256,
    Work,
    salt_a,
    #"aa",
  )
}

test custom_domains_with_different_tags_change_leaf_hash() {
  leaf_hash(Blake2b256, Custom { tag: "sandbox_test" }, salt_a, #"aa") != leaf_hash(
    Blake2b256,
    Custom { tag: "iso_cert" },
    salt_a,
    #"aa",
  )
}

test salt_changes_leaf_hash() {
  leaf_hash(Blake2b256, Land, salt_a, #"aa") != leaf_hash(
    Blake2b256,
    Land,
    salt_b,
    #"aa",
  )
}

test hash_alg_changes_leaf_hash() {
  let b = leaf_hash(Blake2b256, Land, salt_a, #"aa")
  let s2 = leaf_hash(Sha2_256, Land, salt_a, #"aa")
  let s3 = leaf_hash(Sha3_256, Land, salt_a, #"aa")
  b != s2 && b != s3 && s2 != s3
}

test leaf_hash_short_salt_fails() fail {
  leaf_hash(Blake2b256, Land, #"00", #"aa") == #""
}

test reserved_hash_fails() fail {
  hash_with(ReservedHash { tag: 9 }, #"aa") == #""
}

test merkle_root_empty_and_single() {
  let l = lf(Blake2b256, 1)
  merkle_root(Blake2b256, []) == empty_root && merkle_root(Blake2b256, [l]) == l
}

test inclusion_single_leaf() {
  let l = lf(Blake2b256, 1)
  verify_inclusion_proof(Blake2b256, l, 1, 0, l, [])
}

test inclusion_single_leaf_rejects_extra_step() {
  let l = lf(Blake2b256, 1)
  !verify_inclusion_proof(
    Blake2b256,
    l,
    1,
    0,
    l,
    [ProofStep { sibling: l, sibling_is_right: True }],
  )
}

test inclusion_two_leaves() {
  let a = lf(Blake2b256, 1)
  let b = lf(Blake2b256, 2)
  let root = merkle_root(Blake2b256, [a, b])
  and {
    root == node_hash(Blake2b256, a, b),
    verify_inclusion_proof(
      Blake2b256,
      root,
      2,
      0,
      a,
      [ProofStep { sibling: b, sibling_is_right: True }],
    ),
    verify_inclusion_proof(
      Blake2b256,
      root,
      2,
      1,
      b,
      [ProofStep { sibling: a, sibling_is_right: False }],
    ),
  }
}

test inclusion_odd_three_leaves_promoted() {
  let a = lf(Blake2b256, 1)
  let b = lf(Blake2b256, 2)
  let c = lf(Blake2b256, 3)
  let ab = node_hash(Blake2b256, a, b)
  let root = merkle_root(Blake2b256, [a, b, c])
  and {
    root == node_hash(Blake2b256, ab, c),
    // c is promoted at level 0, so its path has one step.
    verify_inclusion_proof(
      Blake2b256,
      root,
      3,
      2,
      c,
      [ProofStep { sibling: ab, sibling_is_right: False }],
    ),
    verify_inclusion_proof(
      Blake2b256,
      root,
      3,
      0,
      a,
      [
        ProofStep { sibling: b, sibling_is_right: True },
        ProofStep { sibling: c, sibling_is_right: True },
      ],
    ),
  }
}

test inclusion_odd_rejects_duplicate_style_path() {
  // Bitcoin-style duplicate of c would add an extra step. Must fail.
  let a = lf(Blake2b256, 1)
  let b = lf(Blake2b256, 2)
  let c = lf(Blake2b256, 3)
  let ab = node_hash(Blake2b256, a, b)
  let root = merkle_root(Blake2b256, [a, b, c])
  !verify_inclusion_proof(
    Blake2b256,
    root,
    3,
    2,
    c,
    [
      ProofStep { sibling: c, sibling_is_right: True },
      ProofStep { sibling: ab, sibling_is_right: False },
    ],
  )
}

test inclusion_multi_level_five_leaves() {
  let l0 = lf(Sha3_256, 0)
  let l1 = lf(Sha3_256, 1)
  let l2 = lf(Sha3_256, 2)
  let l3 = lf(Sha3_256, 3)
  let l4 = lf(Sha3_256, 4)
  let n01 = node_hash(Sha3_256, l0, l1)
  let n23 = node_hash(Sha3_256, l2, l3)
  let n0123 = node_hash(Sha3_256, n01, n23)
  let root = merkle_root(Sha3_256, [l0, l1, l2, l3, l4])
  and {
    root == node_hash(Sha3_256, n0123, l4),
    verify_inclusion_proof(
      Sha3_256,
      root,
      5,
      3,
      l3,
      [
        ProofStep { sibling: l2, sibling_is_right: False },
        ProofStep { sibling: n01, sibling_is_right: False },
        ProofStep { sibling: l4, sibling_is_right: True },
      ],
    ),
    // l4 promoted twice, then joins at the top.
    verify_inclusion_proof(
      Sha3_256,
      root,
      5,
      4,
      l4,
      [ProofStep { sibling: n0123, sibling_is_right: False }],
    ),
  }
}

test inclusion_sha2_256_two_leaves() {
  let a = lf(Sha2_256, 1)
  let b = lf(Sha2_256, 2)
  let root = merkle_root(Sha2_256, [a, b])
  verify_inclusion_proof(
    Sha2_256,
    root,
    2,
    0,
    a,
    [ProofStep { sibling: b, sibling_is_right: True }],
  )
}

test inclusion_rejects_tampered_leaf() {
  let a = lf(Blake2b256, 1)
  let b = lf(Blake2b256, 2)
  let root = merkle_root(Blake2b256, [a, b])
  let forged = lf(Blake2b256, 9)
  !verify_inclusion_proof(
    Blake2b256,
    root,
    2,
    0,
    forged,
    [ProofStep { sibling: b, sibling_is_right: True }],
  )
}

test inclusion_rejects_tampered_sibling() {
  let a = lf(Blake2b256, 1)
  let b = lf(Blake2b256, 2)
  let root = merkle_root(Blake2b256, [a, b])
  !verify_inclusion_proof(
    Blake2b256,
    root,
    2,
    0,
    a,
    [ProofStep { sibling: lf(Blake2b256, 7), sibling_is_right: True }],
  )
}

test inclusion_rejects_wrong_direction() {
  let a = lf(Blake2b256, 1)
  let b = lf(Blake2b256, 2)
  let root = merkle_root(Blake2b256, [a, b])
  !verify_inclusion_proof(
    Blake2b256,
    root,
    2,
    0,
    a,
    [ProofStep { sibling: b, sibling_is_right: False }],
  )
}

test inclusion_rejects_wrong_index_or_count() {
  let a = lf(Blake2b256, 1)
  let b = lf(Blake2b256, 2)
  let root = merkle_root(Blake2b256, [a, b])
  let path = [ProofStep { sibling: b, sibling_is_right: True }]
  and {
    !verify_inclusion_proof(Blake2b256, root, 2, 2, a, path),
    !verify_inclusion_proof(Blake2b256, root, 2, -1, a, path),
    !verify_inclusion_proof(Blake2b256, root, 0, 0, a, path),
    !verify_inclusion_proof(Blake2b256, root, 1, 0, a, path),
  }
}

test inclusion_rejects_wrong_hash_alg() {
  let a = lf(Blake2b256, 1)
  let b = lf(Blake2b256, 2)
  let root = merkle_root(Blake2b256, [a, b])
  let path = [ProofStep { sibling: b, sibling_is_right: True }]
  and {
    !verify_inclusion_proof(Sha3_256, root, 2, 0, a, path),
    !verify_inclusion_proof(ReservedHash { tag: 1 }, root, 2, 0, a, path),
  }
}

test inclusion_rejects_leaf_posing_as_node() {
  // Second-preimage defense: the internal node ab is not a valid leaf of a
  // 2-leaf tree [ab, c] rooted at the 3-leaf root.
  let a = lf(Blake2b256, 1)
  let b = lf(Blake2b256, 2)
  let c = lf(Blake2b256, 3)
  let ab = node_hash(Blake2b256, a, b)
  let root = merkle_root(Blake2b256, [a, b, c])
  !verify_inclusion_proof(
    Blake2b256,
    root,
    3,
    0,
    ab,
    [ProofStep { sibling: c, sibling_is_right: True }],
  )
}

test stream_id_depends_on_all_inputs() {
  let s1 = OutputReference { transaction_id: #"aa", output_index: 0 }
  let s2 = OutputReference { transaction_id: #"aa", output_index: 1 }
  let base = derive_stream_id(#"01", Lineage, s1)
  and {
    bytearray.length(base) == 32,
    base != derive_stream_id(#"02", Lineage, s1),
    base != derive_stream_id(#"01", Work, s1),
    base != derive_stream_id(#"01", Lineage, s2),
    derive_stream_id(#"01", Custom { tag: #"aa" }, s1) != derive_stream_id(
      #"01",
      Custom { tag: #"ab" },
      s1,
    ),
  }
}

test domain_ok_custom_bounds() {
  and {
    domain_ok(Lineage),
    domain_ok(Custom { tag: #"01" }),
    !domain_ok(Custom { tag: #"" }),
    !domain_ok(
      Custom {
        tag: #"000000000000000000000000000000000000000000000000000000000000000000",
      },
    ),
  }
}

test auth_scheme_reserved_fails_closed() {
  let tx = transaction.placeholder
  and {
    !auth_ok(tx, Reserved { tag: 1, payload: #"" }),
    !auth_scheme_ok(Reserved { tag: 1, payload: #"" }),
    !leaf_key_ok(ReservedLeaf { tag: 1, payload: #"" }),
  }
}

test auth_ok_ed25519_and_script_verifier() {
  let k = #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
  let h = #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
  let tx =
    Transaction {
      ..transaction.placeholder,
      extra_signatories: [k],
      withdrawals: [Pair(Script(h), 0)],
    }
  and {
    auth_ok(tx, Ed25519KeyHash(k)),
    auth_ok(tx, ScriptVerifier(h)),
    !auth_ok(transaction.placeholder, Ed25519KeyHash(k)),
    !auth_ok(transaction.placeholder, ScriptVerifier(h)),
  }
}

// ---------- Byte-layout parity vectors (docs/PROVENANCE_ROLLUP_SPEC.md 2.4 / 3.3) ----------
// Off-chain implementations must reproduce these exact bytes. Values were
// cross-checked with an independent blake2b-256 implementation.

test parity_leaf_hash_layout_lineage() {
  // H(0x00 || len(domain_tag)=0x01 || domain_tag=0x01 || salt || claim)
  let expected =
    blake2b_256(bytearray.concat(#"000101", bytearray.concat(salt_a, #"aa")))
  and {
    leaf_hash(Blake2b256, Lineage, salt_a, #"aa") == expected,
    expected == #"be5aa0d2a15e3b3625e04887c49a57acef14e04c93222132b8c5a5cfbd8c8ce5",
  }
}

test parity_leaf_hash_layout_custom() {
  // Custom: domain_tag = 0xff || tag, so len prefix = 1 + len(tag).
  let expected =
    blake2b_256(
      bytearray.concat(#"0003ff6162", bytearray.concat(salt_a, #"aa")),
    )
  leaf_hash(Blake2b256, Custom { tag: "ab" }, salt_a, #"aa") == expected
}

test parity_stream_id_cbor_tuple() {
  // cbor.serialise((pnft_id, domain_tag, seed)) is a Plutus Data list:
  // 9f | 41 01 | 41 01 | d8799f 41aa 00 ff | ff
  let seed = OutputReference { transaction_id: #"aa", output_index: 0 }
  and {
    cbor.serialise((#"01", domain_tag(Lineage), seed)) == #"9f41014101d8799f41aa00ffff",
    derive_stream_id(#"01", Lineage, seed) == blake2b_256(
      bytearray.concat(stream_tag, #"9f41014101d8799f41aa00ffff"),
    ),
    derive_stream_id(#"01", Lineage, seed) == #"e4a551704b3ff7549afc6b26c576f8095bac368153f6ae1d6230490455dda3db",
  }
}

test leaf_hash_empty_custom_tag_fails() fail {
  leaf_hash(Blake2b256, Custom { tag: #"" }, salt_a, #"aa") == #""
}

test leaf_hash_oversized_custom_tag_fails() fail {
  leaf_hash(
    Blake2b256,
    Custom {
      tag: #"000000000000000000000000000000000000000000000000000000000000000000",
    },
    salt_a,
    #"aa",
  ) == #""
}
