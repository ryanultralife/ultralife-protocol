# Provenance Rollup Spec (UP-2)

One provenance commitment layer for UltraLife Protocol. The off-chain graph is canonical. Cardano L1 carries only Merkle-root anchors.
It covers four claim domains: **Lineage** (genealogy), **Land** (chain of title, traditional claims, land impact), **Work** (`work_auction` evidence), and **Material** (`asset_impact` / `isotope` lot lineage).

Requested by Ryan via Cofounder, 2026-11-29. Originally drafted on `grok-bot/ul-protocol`, merged to `main` in PR #22 (`856300d`). Updated on `grok-bot/provenance-anchor-v1` (UP-3) with Ryan's locked decisions and the v1 implementation (merged to `main` in PR #23, `1eef2bb`). Synced byte-for-byte with the live code and updated for the round-2 hardening on `grok-bot/predeploy-hardening-r2` (UP-4). Read against `main` @ `3803a60` (2026-11-29, portal PRs #19–#21). `git diff 053ecd56..3803a60` touches **no** file under `validators/`, `lib/`, or `docs/`, so every validator citation below holds at both `053ecd56` and `3803a60`.

Companion to `docs/SIGNER_DELEGATION_SPEC.md` (UP-1). Terms used here with the same meaning: `AuthScheme`, `auth_ok`, `authorized()`, `delegation_policy.ak`, "owner" (= one user's own pNFT / vault key), the 0.0 core principle, the 1.10 legacy-hook list, the 1.11 crypto-agility rules, and the Phase 0–3 rollout.

> **Synthetic examples only.** Every person, record, archive, job, and identifier in this document is invented for illustration (`Person A`, `Ancestor B`, `Archive Register #001`, `Job W-001`, ...). None refers to a real person, family, record, or transaction. No real genealogy data was used or committed.

---

## Honesty & Verification Status

| Item | Status |
|------|--------|
| Status | **v1 on-chain code is merged to `main` in PR #23 (`1eef2bb`), not deployed.** Pre-deploy hardening round 2 (Gemini round-2 follow-ups) is on branch `grok-bot/predeploy-hardening-r2`, not merged. `validators/provenance_anchor.ak` + `lib/ultralife/provenance.ak` are compiled and unit-tested with Aiken v1.1.23. No off-chain envelope library, TypeScript Merkle library, unsigned anchor builder, or cross-implementation test vector exists yet. |
| Tested | **Aiken unit tests only** (`aiken check`, Aiken v1.1.23, stdlib v3.0.0). See the PR honesty block for exact counts. No preprod tx. No ExUnits measured on chain. |
| CI | `main` CI on `1eef2bb` (run `46352984606`, 2026-11-29 8:23 PM PT) completed **success** with Aiken 1.1.23 (the old 1.1.21 install-pin mismatch is fixed). CI on the r2 branch: see its PR. |
| Anchors on preprod | **None.** No provenance anchor tx exists on preprod or mainnet. No tx hash is cited in this doc because none exists. |
| What exists today | `validators/records.ak` already has `PostRecord`, `RevealRecord`, and `PostMerkleRoot` (schema `MerkleRoot`, "L1 root of a Hydra shift"), with `RecordDatum.commit = blake2b(payload ‖ nonce)` and an optional `seal` (`lib/ultralife/control.ak`). `lib/ultralife/types.ak` has `ContentReference` / `StorageNetwork { IPFS, Arweave, Filecoin, PrivateStorage }`. `service/src/mcp/plant-tools.ts` has a `post_merkle_root` tool. It returns a JSON redeemer intent (`unsigned: true`), **not** tx CBOR. `docs/TX_PRIVACY.md` already sets "Lane 1: commitments on L1" as the only privacy lane in force. |
| Real code gaps found (found statically in UP-2; the first `records.ak` / `memory.ak` fixes merged in PR #23; round-2 follow-ups on `grok-bot/predeploy-hardening-r2`) | See 1.3. Main ones: `records.PostRecord` / `PostMerkleRoot` check **no signature**. Their spend paths **ignore the input datum**, so any UTxO at the records address looks spendable by anyone. `memory.ak` `find_interpreter` accepts **any** reference input whose datum decodes as `PnftDatum` and never checks the pNFT policy token. |
| Benchmarks | **None.** No ExUnits, tx-size, datum-size, or min-ADA figure here is measured. Every size is an estimate and is labeled as one. |
| ZK selective disclosure | **Phase 3+, unverified R&D.** Nothing designed in code. |
| SLH-DSA | Off-chain leaf signatures *could* use SLH-DSA today, because the client verifies them. That is **not tested**. On-chain SLH-DSA is blocked on Cardano L1 primitives (UP-1 1.11.4). |
| PII | **Zero PII on L1** is a hard invariant (Part 5). This doc contains no PII. |
| Legal | The GDPR / hash-commitment notes in 5.4 are engineering notes, **not legal advice**. They need counsel review before any living-person data is handled. |
| Mainnet | **None.** Same gates as UP-1: real preprod hashes, the 1.10 legacy hooks removed, cross-vendor review, and Ryan's sign-off on the repo merge and one-time deployment tx (an operational gate only, per UP-1 0.0). |

---

## Locked Decisions (Ryan, 2026-11-29)

Relayed by Cofounder on 2026-11-29 after PR #22 merged. These replace open questions Q1–Q9 (7.4). Where an earlier section of this doc says "open question" or "recommended," the locked decision below wins.

### Core invariant: provenance only from verifiable provenance

- **Preprod:** shortcuts are fine to get moving (for example, `Basic` pNFTs anchoring in their own stream, synthetic fixtures, self-batched streams).
- **Once live (mainnet):** provenance comes **only** from verifiable provenance. No unverified shortcut is counted as provenance. A claim counts only if its leaf is anchored in a stream, its attestor signature verifies against the stream's registered `leaf_signer`, and its citations resolve to the disclosed sources.
- **Rating = provenance, not reviews.** Reputation and ratings are a **derived view** computed by open client code over verified provenance history: completed work (`Work` claims tied to settled `work_auction` escrows), verified materials (`Material` claims with CoA citations), settled claims (`Resolve` with primary sources), and confirmed lineage. **No subjective star reviews** feed a rating. No validator stores a rating. No curator, committee, or admin key can set, edit, or override one (UP-1 0.0).
- The chain still never decides truth (1.1). It proves who committed what, and when. The derived view is open source and forkable.

### The nine locked defaults

| # | Was | Locked decision | Where it lands |
|---|-----|-----------------|----------------|
| 1 | Q1 level gate | **`Basic` pNFTs can anchor in their own stream**, and can publish `Endorse` / `Contest`, so Preprod works today. Clients show the attestor's level next to every claim. A level never grants power over anyone else. | `provenance_anchor.ak` has no level gate. Tests open and anchor with a `Basic` pNFT. |
| 2 | Q2 encoding | **Canonical hash format: Plutus Data CBOR** (`serialiseData` / Aiken `cbor.serialise`). JSON-LD is a view only, never hashed. | 2.2. Cross-implementation test vectors still owed (P0). |
| 3 | Q4 aggregators | **Permissionless aggregators from day 1.** Every leaf carries the original attestor's own signature, so an aggregator cannot forge or re-attribute. | 3.2. Aggregators anchor in their **own** stream. |
| 4 | Q5 `records.ak` | **Build `provenance_anchor.ak` cleanly and deprecate `PostMerkleRoot` in `records.ak`.** Also patch the missing signature / datum checks in `records.ak` and the pNFT-token check in `memory.ak`. | Merged to `main` in PR #23: `PostMerkleRoot` always fails (constructor kept so `AttestControl` keeps its redeemer index). See "v1 implementation notes" below. |
| 5 | Q6 pinning | **Defer optional permanent pin UTxOs to v2.** v1 relies on chain history. | No `Pin` path in v1. |
| 6 | Q3 storage | **IPFS for public blobs. User-held encrypted vault for private / living-person blobs. Zero server custody.** The portal never holds plaintext or keys for private blobs. Arweave is not a v1 default. | 2.3, 5.3. |
| 7 | Q7 living-person rule | **Cutoff: 110 years without a death record** = treated as living. The portal **hard-blocks** public-tier upload of living-person claims. | Portal / client rule (not built yet). Not enforceable on L1 beyond "no free-text field." |
| 8 | Q8 counsel | **Counsel review of the GDPR / salted-hash erasure approach is required before any living-person data is allowed on mainnet.** | Mainnet gate. 5.4 stays an engineering note, not legal advice. |
| 9 | Q9 portal copy | **Remove / reword the unbuilt "ZK provenance shard" portal copy on `main`.** | **Resolved on `main` in PR #23 (`1eef2bb`).** the `Standard` card in `portal/components/PortalShell.tsx` now says DNA-verified upgrade is spec only, not offered, and no ZK component is built (Phase 3+ R&D). |

### v1 implementation notes (as merged on `main` in PR #23, plus round-2 hardening on `grok-bot/predeploy-hardening-r2`; differences from 7.1)

Compiled and unit-tested only. **Not deployed. ExUnits, tx size, and min-ADA not measured on chain.**

- **Script parameter:** `pnft_policy: PolicyId` only. No admin, curator, committee, or `delegation_policy` parameter (that validator does not exist yet).
- **One-shot stream id:** `OpenStream { pnft_id, domain, seed: OutputReference }`. The `seed` UTxO must be spent in the same tx. `stream_id = blake2b_256("ULP/stream/v1" ‖ cbor.serialise((pnft_id, domain_tag, seed)))`: one canonical CBOR 3-tuple, not three raw concatenated fields. Exact bytes in **Byte-exact layouts** below. This replaces the free `stream_nonce` in 2.4 so a stream id can never be minted twice.
- **OpenStream checks:** exactly one token minted under the policy (`stream_id`, quantity 1); head output at this script with only ADA + that token, no reference script, inline `AnchorDatum`; `seq = 0`, `prev_root = #""`, `prev_anchor = None`; `root` 32 bytes (`empty_root` when `leaf_count = 0`, or an initial batch); `anchored_at` = validity lower bound (finite range, ≤ 1 hour wide); attestor pNFT present as a reference input carrying the authentic `pnft_policy` token with asset name `pnft_id` and `PnftDatum.pnft_id == pnft_id`; `owner == Ed25519KeyHash(PnftDatum.owner)` and that key signs. Any pNFT level, including `Basic`.
- **`Anchor`:** state-token continuity (exactly one output with the token, at the same address, ADA + token only); `new == old` with only `root`, `leaf_count`, `hash_alg`, `envelope_schema`, `storage_hint`, `seq = old.seq + 1`, `prev_root = old.root`, `prev_anchor = Some(own_ref)`, `anchored_at` changed; `root` 32 bytes; `leaf_count > 0`; `hash_alg` not reserved; attestor pNFT still present (stream stops if the pNFT is burned). Authorized by `auth_ok(owner)` **or** `auth_ok(delegate)`.
- **Delegate hook (interim):** `AnchorDatum.delegate: Option<AuthScheme>` is set only by the owner (`RotateAuth`). A delegate can call `Anchor` only. This is per-stream and owner-chosen. It is a stand-in until `delegation_policy.ak` (UP-1) exists, and does not add any protocol-wide key.
- **`RotateAuth { new_owner, new_delegate, new_leaf_signer }`:** authorized by the current stream owner **or** the current `PnftDatum.owner` (so a `recovery.ak` key rotation can take the stream back). An `Ed25519KeyHash` new owner must equal `PnftDatum.owner` (a stream cannot be sold). Merges 7.1's `RotateOwnerKey` and `RotateLeafSigner`. `root`, `leaf_count`, and **`seq` are unchanged**; `prev_anchor = Some(own_ref)` and `anchored_at` are updated. Rotating to `Reserved` is rejected so a stream cannot be bricked.
- **Off-chain verifier rule for `RotateAuth` (normative):** a leaf in the batch anchored at `seq = k` is verified against the `leaf_signer` recorded in the head datum of the **`Anchor` tx that incremented `seq` to `k`**, never against a later `RotateAuth` head that carries the same `seq = k`. Because `RotateAuth` leaves `seq` unchanged, several heads can share one `seq`; only the `Anchor` that produced `k` defines the signer for batch `k`. A rotated `leaf_signer` applies from batch `k + 1`. Old leaves stay valid under the key that signed them.
- **`Migrate { successor }`: disabled in v1 (fails closed).** Sending a head to `Script(successor)` does not execute the successor, so a typo'd hash would burn the state token and brick the `stream_id` forever. **v1 → v2 path:** `CloseStream` on v1 (burns the v1 token; history stays on chain), then `OpenStream` on v2 with a fresh seed, citing the last v1 head (`stream_id`, `seq`, `root`, tx ref) in the first v2 batch. A v2 successor spec must require the successor script to run in the same tx (successor state-token mint or a `Script(successor)` withdrawal) plus one clean output with `reference_script == None`. `head_carried_to` is kept in the code, unused, reserved for that v2 spec.
- **`CloseStream` (round-2 rule):** burns the state token (`-1`). Requires the authentic pNFT reference input (asset name `pnft_id`, `PnftDatum.pnft_id == pnft_id`) and the **current `PnftDatum.owner`'s signature**. An `Ed25519KeyHash` stream owner must equal that pNFT owner; a `ScriptVerifier` owner must also pass its own verifier (withdrawal). Leaving the pNFT reference out fails, so the check cannot be skipped. Effect: once `recovery.ak` rotates `PnftDatum.owner` from `k_old` to `k_new`, a stolen `k_old` can no longer race to close the stream, even before the stream's own `RotateAuth` lands. `k_new` first runs `RotateAuth` (allowed: it is the pNFT owner), then may close. Trade-off: if the pNFT is burned, the stream cannot be closed; its head stays as permanent read-only history (~min-ADA locked). **Off-chain recommendation:** wallets should bundle `RotateAuth` for every open stream into the same tx as the `recovery.ak` owner rotation, so stream owner and pNFT owner never diverge. Past anchors stay in ledger history.
- **`BurnStream` (mint):** burns only. The spend path of each burned stream checks the owner.
- **Hashes:** `HashAlg { Blake2b256, Sha2_256, Sha3_256, ReservedHash }`. All three named arms are Plutus V3 builtins in stdlib v3.0.0. Reserved fails closed.
- **Merkle helpers:** `leaf_hash = H(0x00 ‖ len(domain_tag) ‖ domain_tag ‖ salt(32) ‖ claim_bytes)` (`leaf_hash` also `expect`s `domain_ok(domain)`, so a `Custom` tag outside 1..32 bytes fails closed), `node_hash = H(0x01 ‖ l ‖ r)`, odd node promoted. `verify_inclusion_proof(alg, root, leaf_count, leaf_index, leaf, path)` forces the path shape from `(leaf_index, leaf_count)`, so a shorter, longer, or wrong-direction path fails. `merkle_root` is a pure parity helper.
- **`prev_root`** is a `ByteArray` (`#""` at open), not an `Option`.
- **Known gap carried forward:** `pnft.ak` `verify_single_mint` does not pin the asset name, so two pNFTs could share an asset name. `provenance_anchor` trusts `(pnft_policy, pnft_id)` uniqueness. Fix belongs in a `pnft.ak` PR.

### Byte-exact layouts (v1, parity with `main` `54631e8` / `1eef2bb`)

Off-chain code must reproduce these bytes exactly. Each vector below is asserted by a unit test in `lib/ultralife/provenance.ak` (`parity_*`) and was cross-checked with an independent blake2b-256 implementation.

```
domain_byte : Lineage 0x01 | Land 0x02 | Work 0x03 | Material 0x04 | Custom 0xFF
domain_tag  : domain_byte                     (named domains, 1 byte)
            | 0xFF ‖ tag                      (Custom, tag is 1..32 bytes)

leaf_hash   = H( 0x00 ‖ u8(len(domain_tag)) ‖ domain_tag ‖ salt(32 bytes) ‖ claim_bytes )
node_hash   = H( 0x01 ‖ left ‖ right )
stream_id   = blake2b_256( "ULP/stream/v1" ‖ cbor.serialise((pnft_id, domain_tag, seed)) )
```

- `len(domain_tag)` is one byte (1 for named domains, 2..33 for `Custom`).
- `cbor.serialise((pnft_id, domain_tag, seed))` is the Plutus Data encoding of an Aiken 3-tuple, i.e. an **indefinite-length CBOR list** of three items: `pnft_id` (bytes), `domain_tag` (bytes), and `seed` as `OutputReference` = `Constr 0 [transaction_id bytes, output_index int]` (CBOR tag 121).
- `"ULP/stream/v1"` is the 13 ASCII bytes `554c502f73747265616d2f7631`.

Test vectors (synthetic inputs):

| Input | Bytes |
|-------|-------|
| `cbor.serialise((#"01", domain_tag(Lineage), OutputReference { transaction_id: #"aa", output_index: 0 }))` | `9f 41 01 41 01 d8 79 9f 41 aa 00 ff ff` |
| `derive_stream_id(#"01", Lineage, that seed)` | `e4a551704b3ff7549afc6b26c576f8095bac368153f6ae1d6230490455dda3db` |
| `leaf_hash(Blake2b256, Lineage, salt = 0x11 × 32, claim = #"aa")` = `blake2b_256(00 01 01 ‖ 11…11 ‖ aa)` | `be5aa0d2a15e3b3625e04887c49a57acef14e04c93222132b8c5a5cfbd8c8ce5` |
| `leaf_hash(Blake2b256, Custom { tag: "ab" }, …)` header | `00 03 ff 61 62` |

## Part 1: Scope & Core Alignment

### 1.1 Core principle (inherits UP-1 0.0 verbatim in effect)

- **Zero founder/admin keys, zero governance committee, zero curator privileges.** No key, multisig, steward, or committee can rewrite, censor, revoke, rank, or "approve" anyone's provenance claim or anchor.
- **Owner = one user's own key.** A provenance stream belongs to one attestor pNFT. Only that user's own `AuthScheme` credential, or a scoped delegate the user opened under `delegation_policy.ak`, can advance it. Nobody can write into another user's stream.
- **No on-chain truth oracle.** The chain proves *who committed what, and when*. It never decides whether a claim is true. Confidence tiers, consensus views, and "settled" status are computed by open client code from citations and attestor provenance (Part 4).
- **Evolution:** immutable script hashes. Users opt in to new script hashes by migrating their own stream with their own key. A successor may be marked "recommended" via the stake-weighted registry (UP-1 0.0), which **does not exist yet**.
- **Lane / brand:** Protocol only. No UltraLife Trades branding or repo changes. Trades work evidence becomes a `Work`-domain claim only after it rolls into Protocol through a signed handoff (UP-1 0.2).

### 1.2 One commitment layer, four domains

| Domain | Typical claim | Primary sources (examples) | Existing repo hook |
|--------|---------------|----------------------------|--------------------|
| `Lineage` | "Ancestor B is parent of Person A" | vital record, archive register, passenger manifest, DNA-match confirmation (citation only, never raw DNA) | None today. `memory.ak` is interpretation/resonance, not lineage (1.3). |
| `Land` | chain of title, traditional territory claim, land impact | deed / title registry, survey, community record | `land_rights.ak` `RegisterTraditionalClaim { evidence_hash }`, `RecordLandImpact { evidence_hash }`, `UpdateHealth { survey_id }` |
| `Work` | "Job W-001 completed to spec" | signed evidence bundle, photos, inspection, escrow state | `work_auction.ak` `SubmitWork { evidence_hash }` → `PendingVerification` / `WorkSubmitted { evidence_hash }`, `parent_ticket` |
| `Material` | lot lineage, CoA, manufacturing / impact history | certificate of analysis, run record, manufacturer attestation | `isotope.ak` `IsotopeLot.parent`, `Produce { coa_hash }`, `run_prev`; `asset_impact.ak` `AssetHistory.activities`, `manufacturer_attestation` |
| `Custom` | anything else, with a tag | — | — |

The leaf format, tree, anchor, proof, revision, and privacy rules are the same for every domain. Only the claim body schema differs (7.2).

Existing `evidence_hash` / `coa_hash` / `survey_id` fields keep working unchanged. A client can set them to a **claim leaf hash** (or a batch root) from this spec. A verifier then gets an inclusion proof to a signed, anchored, citable claim instead of an opaque 32 bytes. No validator change is needed for that link (verifiers check it off-chain). On-chain proof checks are optional (3.4).

### 1.3 Existing code read for this spec, and gaps found

Read at `main` (validators/lib/docs identical at `053ecd56` and `3803a60`). **Not compiled, not tested.** "Looks" means a static reading that needs a property test to confirm.

| File | What exists | Gap relevant to provenance |
|------|-------------|----------------------------|
| `validators/records.ak` | `RecordsRedeemer { CreateRecord, AggregateAvatar, AggregateBioregion, FinalizeCycle, PostRecord { record: RecordDatum }, RevealRecord { record_id }, PostMerkleRoot { record: RecordDatum }, AttestControl }`. **Spend-only** validator (`else(_) { fail }`). `spine_ok` checks `commit` is 32 bytes, `slot` matches, each `auth.key_hashes` entry is 28 bytes, `collective` and `bioregion` non-empty. | (a) **No signature check** on `PostRecord` / `PostMerkleRoot`. `auth.key_hashes` are length-checked only, never compared to `tx.extra_signatories` (already flagged in UP-1 1.1 / 1.7). (b) `PostRecord` / `PostMerkleRoot` / `AttestControl` **never read the spent input's datum**, so any UTxO at the records address, including another user's `Plant` row or a UBI stats row, looks spendable by anyone who writes a fresh valid `Plant` output. (c) `plant_written` / `find_plant` find a `Plant` datum in **any** output. They do not require it to sit at the records address, so the "record" can land at an address the submitter controls. (d) `RevealRecord` has no signer check. (e) `MerkleRoot` rows carry no hash-algorithm tag, leaf count, domain, prev-root chain, or attestor binding. (f) `spine_ok` requires non-empty `collective` and `bioregion`, which does not fit lineage claims. |
| `lib/ultralife/control.ak` | `RecordSchema { Hire, Credential, Task, Run, LotLink, ClaimLink, Witness, Reveal, MerkleRoot, ShiftClose, InvoiceHash, TagEvent }`, `RecordAuth { holders, key_hashes, threshold, recovery }`, `RecordDatum { schema, collective, bioregion, asset, subject, prev, commit, seal, auth, slot }`. | Good pattern (hash-only, `prev` link, optional `seal`). `RecordAuth.key_hashes` is Ed25519-hash-only (UP-1 1.11). |
| `validators/memory.ak` | `RecordInterpretation { substrate_ref, content_hash }`, `Resonate`, `MarkEmergence`, `Archive`. Fee + signer check on record and resonate. | `find_interpreter(tx, policy)` takes the first reference input whose inline datum decodes as `PnftDatum`. The `policy` argument is **unused**. No pNFT token check, so a self-made fake `PnftDatum` UTxO looks accepted (forged interpreter identity). `Archive` lets anyone spend once vitality decays to 0, with no output check. Not suitable as a provenance anchor. |
| `validators/pnft.ak`, `lib/ultralife/types.ak` | `PnftDatum { pnft_id, owner: VerificationKeyHash, level, bioregion, dna_hash: Option<ByteArray>, guardian, ... }`, `can_transact(level) = level != Basic`. | `owner` is hardcoded Ed25519 (UP-1 1.11.3). `PnftDatum.dna_hash` is identity, **not** genealogy. This spec never links a lineage DNA-match citation to `dna_hash` on chain. |
| `validators/asset_impact.ak` | `AssetHistory { asset_id, activities, accumulated_totals, ... }`. Each append does `list.concat(history.activities, [activity])` into the continuing datum. `CorrectImpacts { governance_approval }`. | Unbounded datum growth: every activity raises datum size, min-ADA, and ExUnits until the UTxO cannot be spent within limits (not measured). A Merkle root of activities + on-chain totals fixes this (3.5). `CorrectImpacts` is a legacy governance hook (UP-1 1.10). The target is append-only correction by the original attester (Part 4). |
| `validators/land_rights.ak` | `evidence_hash` on `RecordLandImpact` / `RegisterTraditionalClaim`; `verify_governance_approval` on some paths. | Evidence hashes are opaque. They can point to `Land` claim leaves. The governance gate is legacy (UP-1 1.10). |
| `validators/work_auction.ak` | `SubmitWork { escrow_id, evidence_hash, actual_impacts }` (`expect evidence_hash != ""`), `VerifyWork` (round 2: the caller-supplied `attests` field is removed; attestations are read only from `ATTEST`-token rows at `records`), `parent_ticket`. | Evidence is a non-empty byte string with no length or format check. Recommend 32 bytes = a `Work` claim leaf hash or batch root (3.4). Labor loop is **not live** (no preprod bid-escrow-pay hashes). |
| `validators/isotope.ak` | `IsotopeLot.parent`, `Produce { coa_hash }`, `Administer { patient_commit, procedure_commit }`. | `signer_is_lab` accepts any signer when `labs` is non-empty (UP-1 1.10). `Material` lineage maps onto `parent` + `coa_hash`. |
| `docs/TX_PRIVACY.md` | Lane 1 = commitments on L1 (in force). Lane 2 = Hydra (not confidentiality). Lane 3 = ZK (not this phase). "Erase means revoke keys, not delete the lineage." | This spec is Lane 1 for provenance and matches it. |
| `docs/L2_SCALING_MENU.md` | Pluggable L2 menu (Hydra Head, Hydrozoa, future Mithril / ZK rollups). | Fits 3.6: the leaf/proof format stays fixed. L2 changes only who batches. |
| `service/src/mcp/plant-tools.ts` | `post_merkle_root` / `post_record` → `plantUnsigned()` → `{ unsigned: true, signing: "wallet", scripts, redeemer }`. | Returns a JSON intent, not tx CBOR. Not a working anchor builder. |
| `docs/TESTNET_STATUS.md` | Lists `records.records.spend` and `memory.memory.spend` as deployed (February 2026 table, marked historical). | `PostMerkleRoot` was added to `records.ak` in `11a5020` (2026-09-22). Whether the deployed preprod `records` hash includes it is **NOT verified** (probably not). |
| `portal/` (`main`, PRs #19–#21) | Copy described `Standard` as "One-way SHA-256 non-coding DNA marker hash + ZK provenance shard" (labeled "Spec Only (Not Live)"). | **Resolved on `main` in PR #23 (`1eef2bb`):** the copy no longer claims a ZK provenance shard (ZK is Phase 3+, not built). This spec defines no DNA path for `Standard`. |

### 1.4 Recommendation: a new `validators/provenance_anchor.ak`, not an extension of `records.ak`

**Recommend a dedicated multi-validator (`mint` + `spend`), with `lib/ultralife/provenance.ak` for shared types and proof helpers.**

Why not extend `records.ak`:
1. `records.ak` already multiplexes UBI accounting (`CreateRecord` → `AvatarStats` → `BioregionStats` → `FinalizeCycle`), the plant spine, reveals, and control witnesses. Provenance anchors would add a fifth concern to a validator whose stats rows feed UBI.
2. Its spend paths have the gaps in 1.3 (no signature, input datum ignored, output address unchecked). Fixing them changes the script hash anyway, so any fix is a new deploy either way. A focused new script is easier to review cross-vendor.
3. It is spend-only, with no minting policy. A provenance stream needs a state token so forged datums at the address are ignored (same pattern as UP-1 1.4 step 4).
4. `RecordDatum` requires `collective` + `bioregion`, which are wrong for lineage.

What we reuse: the `commit` / `prev` / `seal` shape of `RecordDatum`, the "keys are hashes, fail closed" rule from `control.ak`, `ContentReference` / `StorageNetwork` for locators, `auth_ok` / `AuthScheme` and `authorized()` from UP-1.

`records.ak` follow-up: **locked (decision 4); merged to `main` in PR #23.** `PostRecord` / `RevealRecord` require `RecordAuth` threshold signatures (distinct keys), `AttestControl` requires the issuer's signature, every spend path is bound to the datum kind of the UTxO being spent, `Plant` / `Attest` outputs must sit at the records script address, and `PostMerkleRoot` always fails. Round 2 (`grok-bot/predeploy-hardening-r2`): bounded validity window (`hi - lo <= 3600` slots = 3,600,000 POSIX ms), `expiry_slot > hi`, and `ATTEST` / `ROW` authenticity tokens minted by `records.ak` itself so datum-only rows paid to the address are never trusted. Needs cross-vendor review before merge.

---

## Part 2: Off-Chain Canonical Graph, Storage Tiers, and the L1 Anchor

### 2.1 Canonical off-chain provenance graph

The graph is append-only. Nodes are never edited. Every change is a new node.

| Node | Purpose | Key fields |
|------|---------|-----------|
| `Claim` | One assertion by one attestor | `claim_id`, `kind` (4.1), `domain`, `subject_id`, `predicate`, `object_ref`, `confidence` (4.2), `citations[]`, `hypothesis_group_id?`, `supersedes[]?`, `resolves?`, `target?` (for `Endorse` / `Contest` / `Retract`), `fields_root` (5.2), `attestor_pnft`, `stream_id`, `stream_seq`, `issued_at` |
| `Source` | A primary or secondary source | `source_id`, `source_class` (`VitalRecord`, `ArchiveRegister`, `Manifest`, `TitleRegistry`, `Survey`, `DnaMatch`, `WorkEvidence`, `CertificateOfAnalysis`, `UserTree`, `Other`), `locator` (2.2), `content_hash`, `access` (`Public` / `Encrypted` / `LocalOnly`) |
| `Attestation` | The attestor's signature over the claim leaf | `leaf_hash`, `sig_alg`, `signature`, `leaf_signer` (2.4) |
| `Edge` | Typed links | `Cites`, `Supersedes`, `Resolves`, `Endorses`, `Contests`, `Retracts`, `SameSubjectAs` |

IDs (all 32 bytes, opaque, non-revealing):
- `claim_id = blake2b_256("ULP/claim/v1" ‖ attestor_pnft ‖ claim_nonce_32B)`. Random nonce. It is never derived from names or dates, so it cannot be dictionary-attacked.
- `subject_id`: random 32 bytes minted by the first attestor and shared off-chain. **Never derived from a name, DOB, or any personal field.** For living people it stays inside encrypted subgraphs (Part 5).
- `hypothesis_group_id = blake2b_256("ULP/hgroup/v1" ‖ subject_id ‖ predicate ‖ group_nonce_32B)`. Created by the first competing claim; later claims reference it.
- `source_id = blake2b_256("ULP/source/v1" ‖ content_hash)` for content-addressed sources.

Only Merkle roots of salted leaf hashes reach L1. No ID above appears on L1.

### 2.2 Deterministic canonical serialization

**Why it matters:** a leaf hash is only stable if every implementation produces the *same bytes* for the same claim. Map key order, integer width, float formatting, string normalization, or definite vs indefinite lengths would otherwise yield different hashes for the "same" claim, break inclusion proofs, and let two parties disagree about what was signed.

**Recommendation: the hashed bytes are the claim encoded as Plutus `Data` and serialized with the same encoder as the Plutus `serialiseData` builtin (Aiken `cbor.serialise`).** JSON-LD is a derived, human/interop view and is **never hashed**.

Rationale:
- A future on-chain verifier (3.4, Phase 2+) can rebuild and hash the exact same bytes from a redeemer. Off-chain and on-chain agree by construction.
- Aiken types for the claim (7.1) double as the schema. One source of truth.
- Cardano tooling (Mesh, CML, Aiken) already emits this encoding.

Caveat to resolve with test vectors (**NOT verified**): the `serialiseData` encoding is deterministic for a given `Data` value, but it is *not* identical to RFC 8949 §4.2.1 "core deterministic encoding." As commonly documented, it uses indefinite-length arrays for non-empty lists and splits byte strings longer than 64 bytes into chunks. Phase 0 must publish cross-implementation test vectors (Aiken `cbor.serialise` vs the TypeScript encoder used in `service/`) before any anchor is posted.

Rules on top of the encoding:
- No floats. Dates are integers (`year`, optional `month`, `day`, plus `date_precision`: `Exact` / `About` / `Before` / `After` / `Between`).
- Text is UTF-8, NFC-normalized, and length-capped. Bulk text goes in a content-addressed blob referenced by hash.
- Maps are not used in hashed claim bodies. Use constructor fields and lists sorted by a defined key.
- Each envelope carries `envelope_schema` (Int). A schema change is a new number, never a silent edit.

Alternative (not used; Locked Decision 2 chose Plutus Data CBOR): JSON + JCS (RFC 8785). It is easier to read and inspect, but needs a second encoder for any on-chain check and is risky around number canonicalization. Not recommended as the hashed form.

### 2.3 Content-addressed storage tiers

| Tier | What goes there | Locator in `Source.locator` | L1 sees |
|------|-----------------|------------------------------|---------|
| **Public archive** | Public-domain or publishable sources and claims about long-deceased persons (by policy, 5.1), land registry extracts, published CoAs | IPFS CID (v1) or Arweave TXID (`StorageNetwork::IPFS` / `Arweave`) | Nothing directly. Only the batch root that commits to the leaf. |
| **Encrypted user vault** | Living-person subgraphs, private family records, private trade records, raw DNA-match reports (if kept at all) | CID / TXID of **ciphertext**, or a `PrivateStorage` locator. Keys held by the user and shared per recipient (5.3). | Nothing directly. |
| **Local-only** | Material the user never uploads | None, or `LocalOnly` | Nothing. The leaf is still committed, so a later disclosure can still be checked against the anchored root. |

A storage locator is never required to verify a disclosed claim. Verification needs only the disclosed bytes, the salt, the proof path, and the anchor (3.3). Storage availability is a separate concern. Pinning / permanence is the publisher's choice. Arweave is pay-once, IPFS needs pinning.

### 2.4 The L1 anchor: per-attestor streams

**Model: one stream per (attestor pNFT, domain, stream nonce).** A stream is a single UTxO at `provenance_anchor` holding a state token (`policy = provenance_anchor` hash, `asset_name = stream_id`) and an inline `AnchorDatum` (7.1). Each `Anchor` tx spends the stream head and recreates it with the new root, `seq + 1`, and `prev_root` / `prev_anchor` pointing back. This forms an on-chain hash chain per stream.

- Old roots are **never lost**. Every prior head was an inline datum in a confirmed tx body, permanently in ledger history, verifiable by anyone with an archival source (own node + db-sync, Koios, Blockfrost, etc.). The live UTxO is just the current head.
- `stream_id = blake2b_256("ULP/stream/v1" ‖ cbor.serialise((pnft_id, domain_tag, seed)))`, where `seed` is the one-shot `OutputReference` spent by `OpenStream` (v1 replaced the free `stream_nonce`; exact bytes in **Byte-exact layouts**). 32 bytes, which fits Cardano's 32-byte asset-name limit.
- A user may open several streams (per domain, per project, per family tree) and shard them to avoid UTxO contention (UP-1 1.9).
- Deferred to v2 (Locked Decision 5): a `Pin` path that also sends a copy of a chosen anchor datum to an always-fail address so it stays in the live UTxO set forever. That costs locked min-ADA per pin, not measured.

**Script parameters (no keys):** `pnft_policy: PolicyId`, `delegation_policy: ScriptHash`. No admin, curator, or committee parameter. Reference script locked at an always-fail address at deploy (UP-1 0.0).

**Authorization (spend, `Anchor` redeemer):**
- `auth_ok(tx, datum.owner)`: the user's own `AuthScheme` credential, **or**
- `authorized(tx, datum.attestor_pnft, owner, delegation_policy)` from `lib/ultralife/delegation.ak` (UP-1 1.5), with `(provenance_anchor_hash, Anchor constructor index)` in the user's delegation allowlist. So an agent the user delegated to can post routine batch roots. It **cannot** rotate keys, close, or migrate the stream (owner-only, 7.1), and cannot write to any other user's stream.
- The attestor pNFT is checked as a **reference input carrying the `pnft_policy` token** for `attestor_pnft`. The `memory.ak` gap in 1.3 must not be repeated. Binding: `Ed25519KeyHash(k)` in `owner` must equal `PnftDatum.owner`, re-checked on every anchor so a burned or transferred pNFT stops the stream. Only the Ed25519 arm can bind until the `AuthScheme` successor pNFT exists (UP-1 1.11.3).
- Level gate: **locked (decision 1): any pNFT level, including `Basic`, may anchor in its own stream.** Rationale: anchoring moves no value and grants no power over anyone, and UP-1 0.0 rule 4 lets a level limit only the user's own actions. Clients still show the attestor's level next to every claim. Note: if Standard+ is required, **nobody can anchor on preprod today**, because only one Basic pNFT exists and `Standard` is blocked on the legacy oracle hook.

**Spend checks (`Anchor`):**
1. Exactly one continuing output at the script address with the state token. No reference script. No other tokens.
2. Frozen fields equal: `stream_id`, `attestor_pnft`, `owner`, `leaf_signer`, `domain`, `version` (record-update equality, same as UP-1 1.4 step 8).
3. `new.seq == old.seq + 1`, `new.prev_root == Some(old.root)`, `new.prev_anchor == Some(own_ref)`.
4. `bytearray.length(new.root) == 32`, `new.leaf_count >= 1`, `new.hash_alg` is not `ReservedHash` (fail closed).
5. Finite validity range with width ≤ a fixed max. `new.anchored_at == lower_bound`.
6. No PII is enforceable on chain only structurally: the datum has **no free-text field**. `storage_hint` is optional and limited to a 32-byte hash of a manifest locator, never the locator text.

---

## Part 3: Batching, Rollup Commitments, and Inclusion Proofs

### 3.1 N claims → one 32-byte root

- A batch is any set of N ≥ 1 leaves. Only `root` (32 bytes) + small metadata goes into the continuing datum. N is not limited by Cardano tx size or UTxO size. It is limited only by off-chain storage and proof distribution.
- Datum size estimate: roughly 200–300 bytes of inline datum per stream head, whatever N is. **Estimate, not measured.** Min-ADA is locked once per stream (returned on `CloseStream`), not per claim. Each anchor tx costs one tx fee. No per-claim UTxO, so no UTxO bloat and no growth like `asset_impact.activities`.
- Cadence is the user's choice (per session, daily, per PRC-37 cycle). Latency vs fee is a client setting, not a protocol rule.

### 3.2 Who batches: self-batched and permissionless aggregators

**Self-batched (default).** The user's client (portal, CLI, or the user's own delegate) collects their own signed leaves and anchors the root in the user's own stream. Requires no third party.

**Permissionless aggregator.** Anyone may run an aggregator. It is not a curator:
- An aggregator anchors **in its own stream** under its own pNFT. It never writes into an attestor's stream.
- **Every leaf carries the original attestor's own signature** (`Attestation`, 2.1) over `leaf_hash`, by the `leaf_signer` key that attestor registered in their own stream datum. Clients reject any leaf whose signature does not verify against the attestor's on-chain `leaf_signer`. So the aggregator **cannot forge, alter, or re-attribute** a claim.
- Omission / reordering: each claim carries `(stream_id, stream_seq)` of the attestor's own off-chain sequence. Gaps are detectable. An attestor who suspects censorship self-anchors or uses another aggregator. No aggregator has exclusivity.
- Equivocation (one aggregator publishing two different trees under one root) is impossible because the root fixes the tree. Withholding the tree is possible. The fix is that the attestor keeps their own leaves + proofs and does not depend on the aggregator for storage.
- L1 does **not** verify each leaf signature in an aggregator batch (cost). Leaf signatures are verified by clients. This is a deliberate choice: L1 proves timestamp + inclusion, signatures prove authorship.
- Fees between attestors and aggregators are off-protocol. No protocol fee is proposed here.

### 3.3 Tree construction and inclusion-proof format

Hash function `H` = the anchor's `hash_alg` (`Blake2b256` default; `Sha3_256` allowed; both are Plutus V3 builtins).

```
domain_tag   : 1 byte for named domains (Lineage 0x01, Land 0x02, Work 0x03, Material 0x04);
               0xFF ‖ tag for Custom (tag 1..32 bytes)
salt         : 32 bytes (CSPRNG, per leaf; published with the claim when the claim is public)
claim_bytes  : canonical serialized claim (2.2), including fields_root (5.2)

leaf_hash = H(0x00 ‖ u8(len(domain_tag)) ‖ domain_tag ‖ salt ‖ claim_bytes)
node_hash = H(0x01 ‖ left ‖ right)
```

- Prefixes `0x00` (leaf) and `0x01` (node) separate domains, so a leaf can never be passed off as an internal node (second-preimage defense, as in RFC 6962 / RFC 9162).
- Leaves are **sorted ascending by `leaf_hash`**. Duplicates are rejected. That gives a canonical tree for a given leaf set and allows optional non-inclusion proofs via adjacent leaves.
- Odd node at any level is **promoted unchanged** to the next level. It is never duplicated, which avoids the duplicate-leaf ambiguity seen in some Bitcoin-style trees. `leaf_count` is anchored, so the tree shape is fixed.
- Max depth 32 (≥ 4 billion leaves). Verifiers reject longer paths.

**Inclusion proof (canonical CBOR, Plutus Data):**

```
InclusionProof {
  anchor:      OutputReference,      // tx hash + index of the stream head that carried `root`
  stream_id:   ByteArray,
  seq:         Int,
  hash_alg:    HashAlg,
  leaf_count:  Int,
  leaf_index:  Int,                  // position in the sorted leaf list
  path:        List<(ByteArray, Bool)>,  // (sibling_hash, sibling_is_right), leaf → root
  leaf_hash:   ByteArray,
}
```

Verification, O(log N):
1. Fetch the anchor datum at `anchor` from chain history. Check `stream_id`, `seq`, `hash_alg`, `leaf_count`, and the state token.
2. Recompute `leaf_hash` from the disclosed `(domain_tag, salt, claim_bytes)` (or a partial disclosure, 5.2).
3. Fold `path`: `acc = sibling_is_right ? H(0x01 ‖ acc ‖ sib) : H(0x01 ‖ sib ‖ acc)`.
4. Check `acc == root`, and that `path` is consistent with `leaf_index` / `leaf_count` under the promotion rule (this stops a shorter fake path).
5. Verify the attestor `Attestation` signature over `leaf_hash` against the `leaf_signer` in the head datum of the **`Anchor` tx that incremented `seq` to this batch's `seq`**, not a later `RotateAuth` head with the same `seq` (see v1 notes).
6. Optional: walk `prev_anchor` back to `OpenStream` to confirm stream continuity.

### 3.4 Optional on-chain inclusion checks

A target validator can verify a proof in a redeemer with ≤ 32 hash calls plus a few byte concatenations. Example: a future `work_auction` revision that requires `evidence_hash` to be a leaf of an anchored `Work` batch, or a requirement that `Land` evidence be anchored before `RecordLandImpact`. **ExUnits not measured.** Use only where an on-chain rule truly needs it. Off-chain verification is the default.

`lib/ultralife/provenance.ak` (proposed) exports `verify_inclusion(hash_alg, root, leaf_count, leaf_index, leaf_hash, path) -> Bool`. The stream head must be a **reference input** carrying the state token, so the root cannot be forged.

### 3.5 Material / asset histories

For `asset_impact.ak`, the target refactor (separate PR, separate review) keeps `accumulated_totals` on chain, where they drive economics, and replaces the growing `activities` list with `activities_root` + `activity_count`. Each new activity is a `Material`-domain leaf. Totals updates stay verifiable by including the new leaf's proof. Not designed in code.

### 3.6 Fit with `docs/L2_SCALING_MENU.md`

- **Now:** L1 stream anchors only.
- **Later:** a Hydra Head / Hydrozoa head among known parties (e.g., a crew + requester, a family group) exchanges signed leaves inside the head and settles **one root** to L1 at close, matching `records.PostMerkleRoot`'s stated purpose ("L1 root of a Hydra shift"). Leaf format, tree rules, and proof format **do not change**. L2 changes only who batches and when. Hydra is not confidentiality (`docs/TX_PRIVACY.md`). Head members see payloads, so private material still goes in as salted commitments or ciphertext.
- Mithril / ZK rollups (menu "future options") can later prove "this root is in a certified chain state" to light clients. Not designed here.

---

## Part 4: Append-Only Revision, Confidence Tiers, Competing Hypotheses

### 4.1 Claim kinds

| `kind` | Meaning | Rule |
|--------|---------|------|
| `Assert` | New claim | — |
| `Supersede` | Attestor's own replacement of their own earlier claim(s) | `supersedes: [claim_id]` must all be by the same attestor pNFT. Prior claims stay anchored and visible. |
| `Resolve` | Claim that settles a hypothesis group | `resolves: hypothesis_group_id` plus ≥ 1 primary-source citation. Anyone may publish a `Resolve`. It is a claim, not a verdict. |
| `Endorse` | Independent support for someone else's claim | `target: { claim_id, anchor, leaf_hash }`. Own citations optional but weighted. |
| `Contest` | Independent disagreement | `target` + reason code + citations. |
| `Retract` | Attestor withdraws their **own** claim | Own claims only. The original stays anchored. Clients show it as retracted. |

Nobody can supersede, retract, or "resolve away" another attestor's claim. They can only publish their own competing, contesting, or resolving claim next to it.

### 4.2 Epistemic confidence tiers

The attestor **self-declares** a tier. Clients **recompute** a display tier from the actual citations and never trust the self-declared value blindly.

| Tier | Criteria (Lineage examples; other domains analogous) |
|------|------------------------------------------------------|
| `Confirmed` | ≥ 1 cited **primary** source directly stating the fact: vital record, archive register entry, passenger manifest, title registry entry, signed work evidence tied to an on-chain escrow, CoA, or a documented DNA-match confirmation consistent with documentary evidence. |
| `Likely` | ≥ 2 independent **secondary** sources agree, or one primary source plus a stated inferential step (e.g., matching age and place, no direct statement). |
| `TreeOnly` | Unsourced, or sourced only from user-submitted trees / compiled genealogies. Kept, never discarded, clearly labeled. |
| `Unverified` | Asserted with no sources at all (e.g., oral history placeholder). |

Status flags (separate from tier):
- `Retracted`: set only by the attestor's own `Retract`.
- `Disputed`: **derived** by clients when ≥ 1 `Contest` exists from an attestor the viewer's policy counts. Never stored by a curator.
- `Settled`: derived when a `Resolve` with primary citations exists and is not itself contested under the viewer's policy.

### 4.3 Competing hypotheses side by side

- Competing claims share `subject_id` + `predicate` and the same `hypothesis_group_id`. Each has its own `claim_id`, citations, and tier.
- **No destructive overwrite, ever.** A primary record that settles a question is published as a `Resolve` claim citing it. The other hypotheses stay anchored and visible as "not supported by the resolving record," which keeps the reasoning auditable.
- Synthetic example (all invented):
  - `H1`: Attestor X asserts "Ancestor C is a parent of Ancestor B," `Likely`, citing `Parish Register #001 (synthetic)` + `Census Extract #002 (synthetic)`.
  - `H2`: Attestor Y asserts "Ancestor D is a parent of Ancestor B," `TreeOnly`, citing `User Tree #003 (synthetic)`.
  - Later, Attestor Z publishes `Resolve(group)` citing `Archive Register #001, entry 17 (synthetic)` naming Ancestor C. Attestor Y may `Retract` H2 or leave it. Either way H1, H2, and the resolve are all permanently anchored.

### 4.4 Multi-attestor endorsement without a curator

- Any pNFT holder may `Endorse` / `Contest` by anchoring in **their own** stream. Any pNFT level, including `Basic`, may `Endorse` / `Contest` in their own stream (Locked Decision 1).
- There is no on-chain tally, no threshold that turns a claim "true," no steward vote, and no curator list.
- Clients compute trust views from open inputs: citation classes, attestor pNFT level and history, independence of endorsers, and the viewer's own policy. The default open-source view policy is versioned and published. Users can choose others.
- Sybil note: endorsement counts mean little without identity strength. Clients weight by pNFT level and citation quality, not raw counts. This is a client concern, not an on-chain privilege.

---

## Part 5: Privacy & Selective Disclosure

### 5.1 Hard invariant: zero PII on Cardano L1

No name, date of birth, address, place of birth tied to a living person, relationship statement about a living person, raw or derived DNA data, photo, or free text in any **datum, redeemer, or tx metadata**. L1 sees only: roots, counts, sequence numbers, hash/scheme tags, pNFT asset names, and `AuthScheme` credentials. `AnchorDatum` has no free-text field (2.4 step 6).

Living-person default (client policy, Locked Decision 7): treat a person as living unless a death record is cited or birth was more than 110 years ago. Living-person claims default to the encrypted tier.

Attestor linkage note: a stream reveals that "pNFT P anchored N claims in domain Lineage at time T." That is metadata about the attestor, not about the subjects. Users who want less linkage use separate streams or a self-run aggregator. This is not anonymity, consistent with `docs/TX_PRIVACY.md` ("Identity stays. The payload can hide.").

### 5.2 Salted leaves and per-field subtrees

- Every leaf is salted (3.3): `leaf_hash = H(0x00 ‖ u8(len(domain_tag)) ‖ domain_tag ‖ salt_32B ‖ claim_bytes)`. A 256-bit CSPRNG salt makes guessing a low-entropy claim (a name + year) infeasible, so dictionary and rainbow-table preimage attacks fail.
- `claim_bytes` holds `fields_root` instead of raw sensitive fields. That is a Merkle root over per-field salted leaves:
  - `field_leaf = H(0x02 ‖ field_salt_32B ‖ field_key ‖ canonical(field_value))`, sorted by `field_key`, nodes `H(0x01 ‖ l ‖ r)`.
- **Selective disclosure** = reveal the claim envelope (with `fields_root`), the leaf salt, and only the chosen field leaves + their field paths. Synthetic examples:
  - Disclose `{predicate: ParentOf, confidence: Confirmed, citation_class: ArchiveRegister}` and keep both persons' names and dates hidden.
  - Disclose `{domain: Work, outcome: Completed, bioregion: <bioregion id>}` and hide the worker's address and client identity.
- Non-disclosed field salts are never published. Each field's salt is independent, so revealing one field reveals nothing about the others.

### 5.3 Encrypted payloads for living-person subgraphs

- Client-side AEAD only. Recommend **XChaCha20-Poly1305** (192-bit nonce, safe random nonces) with AES-256-GCM allowed where hardware requires it. Each blob gets a fresh random content key.
- Content keys are wrapped per recipient (e.g., X25519 / HPKE, RFC 9180) and shared out of band or via the user's vault. The server never holds plaintext or unwrapped keys. Same rule as UP-1 0.3: no custody unless disclosed.
- The ciphertext's content hash can be a `Source.content_hash`. The **plaintext** commitments are the salted leaves. So the L1 root commits to the plaintext claim, not to a ciphertext that changes on re-encryption.
- **Erasure / redaction:** delete the ciphertext and the keys (and the salts). The anchored salted hash stays on L1 forever but reveals nothing without the salt and plaintext. That matches `docs/TX_PRIVACY.md`: "Erase means revoke keys, not delete the lineage."
- Post-quantum note: X25519 key wrapping is EC and Shor-vulnerable ("harvest now, decrypt later"). For long-lived sensitive genealogy, plan a hybrid KEM (X25519 + ML-KEM) when stable libraries are adopted. Open, not designed.

### 5.4 GDPR / hash-commitment nuance (engineering note, not legal advice)

- Under GDPR, a salted hash is generally treated as **pseudonymous** personal data while anyone holds the salt and plaintext. Once salt, plaintext, and keys are destroyed, the remaining hash is widely argued to be non-attributable, but regulators and courts have not settled this uniformly.
- Design consequences: high-entropy per-leaf and per-field salts, no unsalted personal fields anywhere, salts stored only alongside the ciphertext they protect (so deleting one deletes both), and no PII in tx metadata (which is permanent and unsalted).
- Needs counsel review before any living-person data is processed (Ryan decision; flagged as Q8).

### 5.5 Future ZK selective disclosure (Phase 3+, unverified)

Proving statements like "an ancestor link to subject S exists in an anchored batch, cited by a primary source" or "age > 18" without revealing the leaf. Candidate approaches: SNARK circuits over the Merkle path with a SNARK-friendly hash, or BBS+-style signatures over field vectors. Cardano Plutus V3 has BLS12-381 builtins, which may help on-chain verification of some proof systems. **Nothing designed, benchmarked, or chosen.** Not a dependency for Phases 0–2. Midnight is not a dependency (`docs/TX_PRIVACY.md`).

---

## Part 6: Crypto-Agility & Ownerless Verification

Aligned with UP-1 1.11.

### 6.1 Hash agility

- Every anchor carries `hash_alg` (`Blake2b256` | `Sha3_256` | `ReservedHash { tag }`; Reserved fails closed). A stream can switch hash per batch via the `Anchor` redeemer (the field is not frozen), so a hash weakness never forces re-anchoring history. A user can **re-commit** old claims under a new hash in a new batch, which links both roots.
- 256-bit hashes keep about 128-bit preimage security under Grover's algorithm. Hash-based commitments are the most conservative post-quantum assumption available (same reasoning as UP-1 1.11.4).

### 6.2 Signature agility (two separate layers)

| Layer | Today | Agility path |
|-------|-------|--------------|
| **L1 anchor authorization** (who may advance a stream) | `owner: AuthScheme`; in practice `Ed25519KeyHash`, because L1 witnesses are Ed25519 only | `RotateOwnerKey { new_owner: AuthScheme }` (owner-only), opt-in `ScriptVerifier`, native SLH-DSA verifier only after Cardano L1 adds primitives (UP-1 1.11.4). v1: `RotateAuth`; `Migrate` is disabled, so moving to an opt-in new script hash is `CloseStream` on v1 then `OpenStream` on v2. |
| **Off-chain leaf signatures** (who authored a claim) | `leaf_signer: LeafKey`; `Ed25519` (e.g., CIP-30 `signData` / COSE_Sign1, CIP-8) | Leaf signatures are verified **off-chain**, so **SLH-DSA (FIPS 205) leaf signing is possible without any Cardano change**. Signature size (about 7.8–49.8 KB) affects off-chain storage only. **Not tested.** `RotateLeafSigner { new: LeafKey }` (owner-only) switches the key or scheme from the next `seq`. Old leaves stay valid under the key that was registered at their `seq`. |

Key-exposure rule (UP-1 1.11.5): CIP-30 `signData` puts the signing **public key** in the COSE structure. **Never sign leaves with a high-value vault owner key.** Register a dedicated `leaf_signer` key per stream. That key holds no funds, and its exposure costs nothing but the ability to forge new leaves until rotated.

### 6.3 Ownerless, uncensorable verification

- Once anchored, a root is verifiable forever by anyone running open verification code against chain history. No curator, steward, committee, aggregator, Ryan, or the UltraLife project can censor, rewrite, or revoke another user's anchor. The script has no such path. The ledger history is immutable.
- A user can close **their own** stream (`CloseStream`: current pNFT owner signs, stream owner bound to it) to recover min-ADA. Closing stops future anchors. It does not erase past anchors from ledger history.
- Verification code, test vectors, and the default view policy are open source in this repo. Anyone can fork the client view policy. Nobody can fork the anchors.
- Outside UltraLife's control: Cardano L1 governance and chain-history availability. Archival nodes are public infrastructure.

---

## Part 7: Schemas, Rollout, Open Questions

### 7.1 Proposed Aiken types (unverified; not compiled)

```aiken
// lib/ultralife/provenance.ak (proposed)
use aiken/crypto.{ScriptHash}
use cardano/assets.{AssetName}
use cardano/transaction.{OutputReference}
use ultralife/delegation.{AuthScheme}   // UP-1 1.11.1 (also proposed)

pub type HashAlg {
  Blake2b256
  Sha3_256
  /// Fails closed in this script. Only a successor script gives it meaning.
  ReservedHash { tag: Int }
}

pub type ClaimDomain {
  Lineage
  Land
  Work
  Material
  Custom { tag: ByteArray }   // <= 32 bytes, not free text
}

/// Off-chain leaf-signing key. Holds no funds. Verified by clients, not by L1.
pub type LeafKey {
  Ed25519Leaf { pk_hash: ByteArray }                    // blake2b_224 of the public key
  SlhDsaLeaf { param_set: Int, pk_hash: ByteArray }      // FIPS 205 parameter-set id + pk hash
  ReservedLeaf { tag: Int, payload: ByteArray }
}

pub type AnchorDatum {
  version: Int,                         // datum schema version
  stream_id: ByteArray,                 // 32 bytes; also the state-token asset name
  attestor_pnft: AssetName,
  owner: AuthScheme,                    // the user's own credential (UP-1 0.0 rule 5)
  leaf_signer: LeafKey,
  domain: ClaimDomain,
  hash_alg: HashAlg,
  envelope_schema: Int,                 // off-chain claim envelope version
  root: ByteArray,                      // 32 bytes; at OpenStream: 32 zero bytes, leaf_count 0
  leaf_count: Int,
  seq: Int,
  prev_root: Option<ByteArray>,
  prev_anchor: Option<OutputReference>,
  storage_hint: Option<ByteArray>,      // 32-byte hash of a manifest locator; never text
  anchored_at: Int,                     // POSIX ms, = validity lower bound
}

pub type AnchorRedeemer {
  /// Advance the stream. Owner, or delegate via authorized() with this constructor allowlisted.
  Anchor {
    root: ByteArray,
    leaf_count: Int,
    hash_alg: HashAlg,
    envelope_schema: Int,
    storage_hint: Option<ByteArray>,
  }
  /// Owner-only below. A delegate can never call these.
  RotateOwnerKey { new_owner: AuthScheme }
  RotateLeafSigner { new: LeafKey }
  CloseStream
  Migrate { successor: ScriptHash }
}

pub type AnchorMintRedeemer {
  /// Mint the state token. Owner signs; attestor pNFT as reference input with pnft_policy token;
  /// owner binds to PnftDatum.owner; first datum has seq 0, leaf_count 0, no prev.
  OpenStream { attestor_pnft: AssetName, domain: ClaimDomain, stream_nonce: ByteArray }
  /// Burn on CloseStream only (Migrate is disabled in v1).
  BurnStream
}
```

Delegation allowlist entry (UP-1 1.3): `(provenance_anchor_hash, 0)` = `Anchor`. Constructor index follows declaration order. **Not verified against compiled `plutus.json`** (none exists).

### 7.2 Off-chain claim envelope

Hashed form = Plutus Data (2.2). Shown below as an illustrative JSON-LD **view** only. `urn:` identifiers are placeholders, not live URLs. **All values are synthetic.**

```json
{
  "@context": "urn:ultralife:provenance:v1",
  "envelope_schema": 1,
  "claim_id": "0x<32B random-derived; synthetic>",
  "kind": "Assert",
  "domain": "Lineage",
  "subject_id": "0x<32B random; synthetic>",
  "predicate": "ParentOf",
  "object_ref": "0x<32B random subject_id of Ancestor B; synthetic>",
  "confidence": "Likely",
  "hypothesis_group_id": "0x<32B; synthetic>",
  "citations": [
    { "source_id": "0x<32B>", "source_class": "ArchiveRegister",
      "label": "Archive Register #001 (synthetic)", "access": "Public",
      "locator": { "network": "IPFS", "cid": "<synthetic placeholder>" } },
    { "source_id": "0x<32B>", "source_class": "Manifest",
      "label": "Passenger Manifest #002 (synthetic)", "access": "Public" }
  ],
  "fields_root": "0x<32B root over salted fields; names/dates of Person A withheld>",
  "attestor_pnft": "<synthetic pNFT asset name>",
  "stream_id": "0x<32B>",
  "stream_seq": 7,
  "issued_at": { "year": 2026, "date_precision": "Exact" }
}
```

`Work` example (synthetic): `{ "domain": "Work", "kind": "Assert", "predicate": "CompletedToSpec", "subject_id": "<Job W-001 escrow id; synthetic>", "confidence": "Confirmed", "citations": [{ "source_class": "WorkEvidence", "label": "Evidence Bundle #E-001 (synthetic)", "access": "Encrypted" }], "fields_root": "<worker address and client identity withheld>" }`. The resulting `leaf_hash` (or the batch root) is what a client would pass as `work_auction.SubmitWork.evidence_hash`. **No real job, escrow, or evidence hash exists; the labor loop is not live.**

Attestation record (stored next to the claim, not in the leaf):
`{ "leaf_hash": "0x…", "sig_alg": "Ed25519", "leaf_signer_pk": "0x…", "signature": "0x…", "cose_sign1": "<optional CIP-8 envelope>" }`.

### 7.3 Phased rollout (aligned with UP-1 Part 3)

| Phase | Work | Exit gate |
|-------|------|-----------|
| **P0** (with UP-1 Phase 0) | Off-chain only: envelope types, Plutus-Data canonical encoder test vectors (Aiken vs TypeScript), salted leaf + field subtree, tree builder, proof generator/verifier, as a library in `service/`. Fix or deprecate the `records.ak` gaps in 1.3 and the `memory.ak` pNFT-token check (separate PRs). No chain writes. | Published test vectors pass in both implementations. CI green. No PII in fixtures (synthetic only). |
| **P1** (with UP-1 Phase 1a/1b) | `validators/provenance_anchor.ak` + `lib/ultralife/provenance.ak` with Aiken property tests (frozen fields, seq/prev chain, forged datum without token, pNFT-token check, Reserved fail-closed, level gate per Q1). Unsigned Mesh builder + MCP tool (`build_provenance_anchor`, unsigned only). One real preprod `OpenStream` + `Anchor` signed by the user's own key through the portal or CLI. | Real preprod tx hashes recorded in `docs/TESTNET_STATUS.md`. **Measured** ExUnits / tx size / min-ADA. Cross-vendor review (identity + chain). Ryan merges (repo gate only). |
| **P2** (with UP-1 Phase 2) | Delegated routine anchoring via `delegation_policy.ak` allowlist. Permissionless aggregator reference implementation (leaf-signature checking, gap detection). Optional on-chain `verify_inclusion` in one target (e.g., `work_auction` evidence) with measured ExUnits. `asset_impact` activities → root refactor. | Cross-vendor review. Red-team pass (forged leaves, omitted leaves, delegate overreach, wrong-stream writes). |
| **P2.5** (with UP-1 Phase 2.5) | `AuthScheme`-native successor pNFT binding, so `ScriptVerifier` owners can bind. Legacy hooks touching provenance removed (`asset_impact.CorrectImpacts` governance, `land_rights` governance path). | Same as UP-1 2.5. |
| **P3** (with UP-1 Phase 3) | ZK selective disclosure R&D. SLH-DSA leaf signing in clients (off-chain). Native SLH-DSA L1 verifier only after Cardano adds primitives. Hydra/Hydrozoa batching per 3.6. Hybrid PQ KEM for vault encryption. | Audit. No mainnet before P0–P2 have real preprod hashes. |

Standing rules: honesty block on every PR (Tested / CI / NOT verified). No invented tx, DNA, or evidence hashes. Synthetic fixtures only. Secrets in env only.

### 7.4 Open questions for Ryan: **all nine locked 2026-11-29** (see "Locked Decisions" at the top). Kept below for the record.

1. **Q1 Level gate:** may `Basic` pNFTs anchor provenance in their own stream (recommended: yes, own stream only, level shown to viewers), or require `Standard+`? If Standard+, nobody can anchor on preprod today. Same question for `Endorse` / `Contest`.
2. **Q2 Canonical encoding:** Plutus Data / `serialiseData` CBOR as the hashed form (recommended) vs JSON + JCS (RFC 8785)?
3. **Q3 Default storage:** public tier on IPFS (pinned) vs Arweave (pay-once permanent)? Default private tier: user-held encrypted vault vs portal-hosted ciphertext (custody disclosure required)?
4. **Q4 Aggregators:** permissionless from day 1 (recommended; leaf signatures prevent forgery), or self-batched only until P2?
5. **Q5 `records.ak`:** fix `PostRecord` / `PostMerkleRoot` / `RevealRecord` in place (new script hash) or deprecate `PostMerkleRoot` in favor of `provenance_anchor`?
6. **Q6 Pinning:** offer an optional `Pin` (always-fail address copy, permanent live UTxO, extra locked ADA), or rely on chain history only?
7. **Q7 Living-person rule:** default cutoff (100 vs 110 years without a death record) and whether the portal blocks public-tier upload of living-person claims outright.
8. **Q8 Counsel:** get a legal review of the GDPR / hash-commitment approach (5.4) before any living-person data is handled?
9. **Q9 Portal copy:** the `Standard` card on `main` mentions a "ZK provenance shard." Remove it, or define it later as a separate spec? This spec does not define one.
