# Signer + Scoped Delegation Spec (UP-1)

Protocol-native thin signer and validator-enforced scoped delegation for UltraLife Protocol.
Covers the initial **biometric / 2FA onboarding path (pre-DID)**, the `work_auction` labor loop, **UBI claiming**, and **bioregion identity / local access**.

Requested by Ryan via Cofounder, 2026-11-29. Written against `main` @ `053ecd56` (2026-09-22). Branch: `grok-bot/ul-protocol`.

**Core principle (Ryan, 2026-11-29): UltraLife Protocol is innate and self-running.** It has zero founder/admin keys, zero protocol-wide owner keys, zero governance committee, and zero steward-gated protocol privileges. In this spec, **"owner" always means one individual user's own pNFT / vault key acting on that user's own assets.** It never means a protocol-wide key. See 0.0.

---

## Honesty & Verification Status

| Item | Status |
|------|--------|
| Status | **Architecture spec only.** Not implemented. Not deployed. No new validator exists. |
| Tested | **No.** |
| CI | **Not run** for this doc. `main` CI is failing (last 3 runs on `main`, 2026-09-22, all `failure`). `.github/workflows/ci.yml` runs `cargo install aiken --version 1.1.21` while `aiken.toml` pins `compiler = "v1.1.23"`. |
| NOT verified | Aiken compilation of any type or helper below; WebAuthn passkey registration/login, WebAuthn PRF (`hmac-secret`) support across browsers/authenticators, PRF-derived Ed25519 signing, TOTP 2FA, and any KMS/enclave signer (none built); Plutus V3 ExUnits and tx size for the delegation path; CIP-30 browser harness; passkey / WebAuthn signature verification; end-to-end preprod bid→escrow→pay tx hashes; any UBI claim or bioregion residency tx on preprod. |
| Labor loop | **NOT live.** No preprod bid-escrow-pay tx hashes. |
| UBI | **NOT live.** No UBI pool, no claim, no claim tx on preprod. `scripts/ubi.mjs` reads and writes local `deployment.json` only. It builds no chain tx. |
| Bioregion | **NOT live** as residency or access. `bioregion_policy` is listed as deployed in `docs/TESTNET_STATUS.md`. No bioregion beacon, residency record, or residency tx is documented. `scripts/bioregion.mjs` is local `deployment.json` only. |
| Identity | Only documented mint is **one Basic pNFT** (`pnft_ml361rj3_dcb6eb37787234c8`, tx `959f5ba6…fe51d`, `docs/TESTNET_STATUS.md`). |
| Basic | **Cannot transact.** `can_transact(level) = level != Basic` (`lib/ultralife/types.ak`). Basic cannot claim UBI (see Part 1.6). |
| DNA | No fake DNA. `Standard` is protocol spec, not offered. `build_mint_pnft` is Basic-only. |
| Onboarding | **Not built.** Biometric/2FA onboarding (0.3) is a portal-session design. It does not fake DNA, set a level, or bypass `can_transact`. No DID layer exists or is required. |
| Mainnet | **None.** No mainnet deploy without real preprod hashes, removal of the legacy admin/committee/steward/oracle hooks listed in 1.10, and Ryan's sign-off on the repo merge and one-time deployment tx (an operational gate only; see 0.0). |
| Crypto-agility | **Spec only.** `AuthScheme`, rotation and migration redeemers, rescue commitments, WOTS+/SLH-DSA verifiers: none compiled. **No ExUnits or tx-size benchmark** for any hash-based path. SLH-DSA sizes and the 16,384-byte tx limit are cited, not measured. Key rotation not tested. Today `PnftDatum.owner` is hardcoded Ed25519. Prompted by the MIT CSAIL Lattice Frontier Workshop / Cryptography Incident Review Group news as relayed; those materials were not reviewed here. |
| Admin keys | **Target: none.** **Today: the repo still has them.** `genesis.ak` founder keys, `pnft.ak` fixed DNA-oracle key set, `treasury.ak` multisig + governance emergency withdraw, `governance.ak` level-weighted proposals and votes, steward gates in `bioregion.ak` / `oracle_bioregion.ak` / `stake_pool.ak` / `recovery.ak`, a governance-only `ResolveDispute` in `work_auction.ak`, an `admin` field in the `ultralife_validator.ak` fee pool, and more. Full list in 1.10. These are legacy gaps, not the target. |
| Signing | Each user's own pNFT/vault key signs that user's own on-chain actions. Ryan signs GitHub merges and, before launch, the deployment txs. **That gives him zero ongoing on-chain admin or founder authority** once immutable validators are deployed. On preprod tests Ryan signs as an ordinary user with his own pNFT. The standing Grok protocol bot stays keyless (`docs/RED_TEAM.md`). |

---

## 0. Scope & Architectural Boundary

### 0.0 Core principle: innate, self-running, no admin keys

Ryan, 2026-11-29 (via Cofounder): he does **not** want to own UltraLife. The protocol must run on its own.

**Target architecture rules:**
1. **Zero founder/admin keys.** No validator parameter, datum field, or redeemer may give a named key, multisig, or "admin" address power over other users' assets, identity, parameters, or scripts.
2. **Zero protocol-wide owner keys.** There is no "protocol owner." Ryan has no protocol key.
3. **Zero governance committee, steward council, or admin multisig.** No proposal or vote by a privileged set can move funds, change rules, resolve disputes, or upgrade identities.
4. **Zero steward-gated protocol privileges.** A pNFT level may limit what a user can do for themselves (e.g., `can_transact`). A level must never grant power over other users or the protocol.
5. **"Owner" / "owner-only" = one individual user's own key.** That is the `PnftDatum.owner` of that user's pNFT, or the `DelegationDatum.owner` of that user's own vault, acting only on that user's own pNFT, vault, escrow, claims, and rights. Everywhere this spec says "owner-signed," read: *the user's own pNFT owner key*.
6. **Ryan's only role is operational and pre-launch.** He signs GitHub merges, and the one-time deployment txs that publish reference scripts. Signing a merge or a deployment tx **confers zero ongoing on-chain admin or founder authority** once validators are deployed. To make that true on chain:
   - Deployed scripts take no admin key parameter.
   - Reference-script UTxOs go to an always-fail (unspendable) address, so no deployer can remove or replace them.
   - Minting policies cannot be re-parameterized by anyone.
   - **Today's repo does not meet this.** See 1.10. Where reference scripts sit on preprod today is NOT verified.

**How the protocol evolves without an owner:**
- **Validator rules are immutable once deployed.** A script hash never changes behavior.
- **Parameters** (fee rates, caps, UBI shares) change only through rules already written into the script. One example is the existing `ubi.ak` fee-share adjustment between `min_ubi_fee_share_bps` and `max_ubi_fee_share_bps`, driven by on-chain stats. Or they change through stake-based consensus, below.
- **Script evolution:** publish a **new immutable script hash**. Users **opt in** by migrating their own UTxOs with their own key. Validators should carry an owner-signed `Migrate` path that only moves a user's own UTxO to a successor hash named in a stake-consensus-ratified registry entry. Nobody can migrate anyone else.
- **Stake-based consensus**, not committees: protocol-level changes (successor-script registry entries, parameter tables not covered by formulas) are ratified only by a **stake-weighted tally**. That is ULTRA / ADA stake delegated to bioregion pools and validators (`stake_pool.ak`, `ultralife_validator.ak` validator network), counted on chain by an immutable tally validator, with quorum and threshold fixed at deploy. **This tally validator does not exist in the repo.** `governance.ak` is pNFT-level-weighted (Verified+ propose, Steward weight 3), not stake-weighted, so it is legacy (1.10).
- **Open design, not decided:** stake weighting concentrates influence with large holders. Mitigations (per-pool caps, time-locked stake, quadratic weighting) are open questions.
- **Outside UltraLife's control:** Cardano L1 itself changes through Cardano's own on-chain governance (SPOs, DReps). UltraLife can't remove that and doesn't claim to.

### 0.1 Why a thin signer + on-chain policy, not a wallet

A general-purpose wallet means seed custody, key rotation, recovery, coin selection UX, multi-asset display, and staking. Each one adds attack surface and none of it is UltraLife-specific. CIP-30 wallets (Eternl, Lace, etc.) and hardware wallets already do it.

What UltraLife needs is narrower:

1. **Policy on L1, not trust in an agent or server.** Spending caps, allowed actions, expiry, and revocation live in an Aiken datum. The Cardano ledger enforces them. A compromised agent or server can at most do what the datum allows.
2. **No seed on agent boxes.** Agents build unsigned CBOR (they already do: `service/src/builder/work-auction.ts` returns `status: 'UNSIGNED'`, `llm_cannot_sign: true`). A bounded preprod hot key is the only key an agent runner may ever hold, and only under Phase 2.
3. **A thin portal** that decodes CBOR independently, shows what will happen, and hands the tx to the user's own wallet (CIP-30), hardware/CLI signer, or a passkey path. No protocol key is involved at any point.

This keeps the model in `docs/LLM_SECURITY_MODEL.md` ("LLM builds unsigned, user signs, chain validates") and adds one thing: a scoped, revocable delegate.

### 0.2 Lane & brand boundary

Ryan clarified on 2026-11-29 that UltraLife Trades is an early operating effort to implement UltraLife Protocol and will eventually roll natively into Protocol. Until then:

- This spec changes nothing in `ultralife-trades-platform`. No Trades-repo changes, no Trades branding here, no ads.
- The portal described here is a Protocol surface. Trades may consume its unsigned-CBOR contract later through a signed handoff.
- Worker ads stay off until real jobs exist.

### 0.3 Initial User Onboarding Path (Now, Pre-DID)

Added 2026-11-29 at Ryan's direction (via Cofounder): *"Start with standard device biometrics (WebAuthn/passkeys) or 2FA to onboard users now, before any future DID layer."*

**Status: spec only.** No portal, passkey registration, 2FA, PRF key derivation, or KMS signer exists in this repo. Nothing below is built or tested.

#### 0.3.1 Day-1 / Phase 1 onboarding

- **Primary:** WebAuthn passkey with the device's own biometric or PIN: Face ID, Touch ID, Windows Hello, or Android biometrics. Registration and login use `navigator.credentials.create()` / `.get()` with `userVerification: "required"`. The biometric never leaves the device. The portal stores only the credential ID and public key.
- **Fallback 2FA:** a TOTP authenticator app (RFC 6238), with email/SMS OTP only as a last-resort recovery channel. TOTP proves "same person as before." It is a shared secret held by the server, so **it cannot derive or protect a non-custodial signing key on its own** (see 1B-ii).
- **Zero DID dependency.** No DID method, VC wallet, or DNA oracle is needed to sign up.
- **Zero browser-extension wallet required to sign up.** A CIP-30 wallet is optional (Path 1A).
- What onboarding produces: an authenticated **portal account** (`account_id`, passkey credential IDs, optional TOTP enrolment). It is an off-chain session identity. It is **not** a pNFT, not a level, and not proof of personhood.

#### 0.3.2 How biometrics/2FA connects to on-chain signing

The portal session and the Cardano signing key are **separate things**. Biometrics/2FA unlocks the session. Something else must produce an Ed25519 witness, because Cardano L1 verifies Ed25519 key witnesses, and Aiken stdlib v3.0.0 has no P-256 (passkey curve) verifier (Part 2.5).

**Path 1A: non-custodial (power users; Ryan as a preprod tester).**
Biometrics/2FA logs into the portal. Transactions are signed by the user's own CIP-30 wallet (Part 2.3) or by `cardano-cli` / a hardware wallet (Part 2.4). The portal never holds a key. **This is the recommended path for every user's high-value owner-only actions in 1.7 / 1.8.** Their own key signs. No protocol key exists.

**Path 1B: zero-wallet onboarding (regular users).** Two realistic bridges. Both sign only scoped, low-value, routine actions. High-value and identity-mutating moves stay gated (owner-only list in 1.7, plus a Path 1A signer or an explicit step-up).

| | **1B-i: WebAuthn PRF-derived / client-wrapped Ed25519 key** | **1B-ii: passkey/2FA-gated KMS or enclave signer** |
|---|---|---|
| How | At registration, the portal asks the passkey for a PRF output (WebAuthn `prf` extension, CTAP `hmac-secret`) with a fixed salt. HKDF(PRF) produces a 32-byte seed, or a wrapping key that encrypts a randomly generated Ed25519 seed stored as ciphertext server-side. The key is rebuilt **in the browser** after each biometric check and signs locally. | The Ed25519 key lives in a cloud KMS/HSM or a secure enclave (or is split by MPC). The signer releases a witness only after a fresh WebAuthn assertion, or a TOTP for the 2FA-only user, plus a server-side policy check against the decoded CBOR (Part 2.2). |
| Custody | Non-custodial. The server stores only ciphertext and cannot sign. | **Custodial or co-custodial.** The operator could sign. That must be disclosed in plain words at signup. |
| Works with TOTP-only users | No. TOTP cannot derive a key. | Yes. This is the only bridge for 2FA-only users. |
| Recovery | Register 2+ passkeys and wrap the same seed under each one's PRF. Synced passkeys (iCloud Keychain, Google Password Manager) help. Losing every passkey loses the key unless a printed backup or a guardian recovery (`validators/recovery.ak`) is set. | Re-authenticate with a backup passkey, or TOTP plus a recovery code. The operator restores access. That is the custody tradeoff. |
| Risks | PRF support varies by browser, OS, and authenticator (**NOT verified here**). XSS in the portal can use the key while unlocked. | Operator compromise, insider risk, legal/regulatory exposure for holding user keys. Needs an audit before real value. |
| Recommended for | Default zero-wallet path where PRF is supported. | Fallback when PRF is unavailable, or for TOTP-only users. Preprod / low value only until audited. |

**Bounding the blast radius in Path 1B.**
- Whichever bridge is used, its key should be the **`delegate`** in a `DelegationDatum` (Part 1.3) under caps and an allowlist, not the owner of anything valuable, wherever the user also has a 1A owner key.
- For users with no other key, the 1B key is the pNFT `owner`, and the portal enforces a low per-action limit off-chain until delegation exists.
- `recovery.ak` has `RotateKey { new_owner }` (own key) and guardian recovery, where guardians are chosen by the user. It also has `StewardRecovery` (protocol stewards), which is a legacy steward gate (1.10) and must not be part of the target. They are the intended on-chain route to move a pNFT from a 1B key to a hardware or CIP-30 key later without re-minting. **Not tested; not verified on preprod.**

#### 0.3.3 Strict honesty boundary

Onboarding with biometrics/2FA:
- **Establishes an authenticated portal user.** It can later bind to a `Basic` pNFT through `pnft.MintBasic { owner }`, where `owner` is the 1A wallet key hash or the 1B key hash, and the owner must sign (`validate_mint_basic` checks `extra_signatories`).
- **Does NOT fake DNA.** Passkey or biometric success is not DNA verification. It never sets `dna_hash` or `level`. `UpgradeStandard` today needs attestations from a fixed `dna_oracle` key set in `PnftConfig` (`verify_oracle_attestations`). That set is a privileged oracle-key hook, flagged legacy in 1.10. No DNA oracle is live. Its keyless replacement is open design.
- **Does NOT bypass `can_transact`.** A Basic pNFT still cannot post or bid in `work_auction`, cannot claim UBI (`datum.level != Basic` in `ubi.ak`), and cannot open a delegation vault (Part 1.4), whatever the login method.
- **Does NOT need a DID layer to ship.**
- What a newly onboarded Basic user can honestly do on preprod: log in, mint a Basic pNFT, view their identity card, and read protocol state. Transacting waits for a real non-Basic upgrade path.

#### 0.3.4 Future DID layer (Phase 3+), on top of this foundation

A DID / verifiable-credential / DNA-oracle layer adds **claims about** the existing identity. It does not replace it:
- The **pNFT asset name** stays the stable protocol identifier. The DID document (e.g. a `did:key` or a Cardano-anchored method; choice open) lists the pNFT `owner` key as a `verificationMethod` and the pNFT as a service or alias. No re-onboarding, no re-mint.
- **Credentials land in existing rails:** `records.ak` `RecordSchema.Credential` for a hashed VC commitment (no plaintext), and `pnft.UpgradeStandard` / `UpgradeVerified` for level changes with oracle signatures. Delegation vaults keep working because they bind to `owner_pnft` + `owner`, not to a DID.
- **Passkeys and portal accounts carry over.** The same account gains a DID. The same keys sign. Key moves go through `recovery.ak` `RotateKey`, so `DelegationDatum.owner` is updated by an owner-signed `UpdatePolicy` in the same flow.
- Nothing in Phase 1 depends on which DID method is picked later.

---

## Part 1: Aiken Validator-Enforced Scoped Delegation

### 1.1 Existing primitives (read at `053ecd56`)

| File | What it gives us | Reuse? |
|------|------------------|--------|
| `lib/ultralife/types.ak` | `VerificationLevel { Basic, Ward, Standard, Verified, Steward }`, `PnftDatum { pnft_id, owner: VerificationKeyHash, level, bioregion: Option<ByteArray>, dna_hash, guardian, ... }`, `can_transact`, `can_propose`, `voting_weight`, `UbiPoolDatum`, `UbiClaimDatum` | **Yes.** The delegation datum binds to `pnft_id` + `owner`. Level gate reuses `can_transact`. |
| `validators/pnft.ak` | `PnftRedeemer`: `MintBasic`, `MintWard`, `UpgradeStandard`, `UpgradeWardToStandard`, `UpgradeVerified`, `UpgradeSteward`, `TransferGuardianship`, `Burn`. Every path checks `list.has(tx.extra_signatories, datum.owner)`. **Also:** upgrades rely on a fixed `dna_oracle` key list + `oracle_threshold` (`PnftConfig`), and `UpgradeSteward` relies on Steward endorsements. | Owner checks stay (user's own key). The oracle-key and steward-endorsement hooks are **legacy (1.10)**. |
| `validators/work_auction.ak` | `WorkAuctionRedeemer` (`CreateRequest`…`ResolveDispute`), `find_signer_pnft` (pNFT in inputs/ref inputs, owner in `extra_signatories`), `expect can_transact(...)` on `CreateRequest`/`SubmitBid`, `get_pnft_owner` + `extra_signatories` on `StartWork`/`ReleasePayment`/etc. | **Yes.** Replace the owner-signature check with one `authorized(...)` helper. Level gate unchanged. |
| `validators/ubi.ak` | `UbiRedeemer { FundPool, ClaimUBI { pnft, cycle }, CloseCycle }`. `validate_claim_ubi` requires pNFT in ref inputs with bioregion match and `level != Basic`, owner in `extra_signatories`, payout to owner's key credential. | **Yes.** Swap `claimant_signed` for `authorized(...)`. Payout destination check stays. |
| `validators/bioregion.ak` | `BioregionRedeemer { CreateBioregion, RegisterResidency, TransferResidency, UpdateHealth, UpdateMetadata }`. Residency paths check owner in `extra_signatories`. `UpdateHealth` needs a Steward signer from this bioregion. `UpdateMetadata` needs `governance_approval`. `CreateBioregion` needs Verified+ founders. | Residency stays with the user's own key. Steward / governance / founder gates are **legacy (1.10)**. |
| `validators/land_rights.ak` | `GrantAccess`, `RevokeAccess`, `UpdateAccess`, `TransferRight`, `TransferStewardship`, ... `verify_pnft_signed` uses `extra_signatories`. | Owner-only for rights changes. Paying a posted `access_fee` can be delegated under cap. |
| `validators/commons.ak` | `IssuePermit`, `RecordExtraction`, `RecordService`, `PayWages`, ... | `RecordExtraction` against an existing owner-held permit can be delegated. `IssuePermit` / `AssignOperator` stay owner-only. |
| `validators/records.ak` | `PostRecord { record: RecordDatum }` with `RecordAuth { holders, key_hashes, threshold, recovery }` (`lib/ultralife/control.ak`). | **Yes** for engagement/attestation records. See 1.7: `spine_ok` checks only that `key_hashes` entries are 28 bytes. It does not check a signature today. |
| `validators/governance.ak` | `CreateProposal` (needs `can_propose`, Verified+), `Vote` (`voting_weight` by pNFT level), `Execute`, `Close`. `ProposalType` includes `Budget`, `Policy`, `Emergency`, `Constitutional`. | **Legacy (1.10).** A level-weighted governance body is not part of the target. Delegation never touches it. |
| `validators/spending_bucket.ak` | `SpendingBucketDatum { owner_pnft, buckets, ... }`, `BucketPeriod`, period rollover, `spent_this_period` accounting, `get_current_time` from `validity_range.lower_bound`. | **Pattern reuse only.** See 1.2. |
| `lib/ultralife/control.ak` | Plant export control: `ControlBlock`, `ControlAttest` (issuer key hash + `expiry_slot`), `control_allows`. | **Pattern reuse only.** Same "key hash + expiry slot, fail closed" shape. Do not overload it with authority. |
| `lib/ultralife/prc37.ak` | `current_cycle`, `cycle_start`, `in_ubi_window` (37-day cycles). | **Yes.** UBI auto-claim timing and window alignment. |

### 1.2 Recommendation: a new `validators/delegation_policy.ak` + `lib/ultralife/delegation.ak`

**Recommend a dedicated validator.** Do not extend `spending_bucket.ak` or `control.ak`.

Why not `spending_bucket.ak`:
- It is the Hydra personal-finance layer (`EnterHydra`/`ExitHydra`, `EmergencyWithdraw`). Mixing agent authority into it widens a validator that already has ten redeemers.
- `verify_pnft_owner` checks only that the pNFT token is in some input. It does not check a signature. A delegate path needs explicit key checks.
- `get_current_time` returns `0` on a `NegativeInfinity` lower bound. Delegation must reject non-finite bounds.

Why not `control.ak`: it is plant export control, shared by isotope lots, `work_auction` needs, and marketplace offerings. Authority over a person's funds is a different concern.

What we do reuse: the `spending_bucket` rollover pattern (period start + spent-this-period), the `control.ak` "issuer key hash + expiry slot, fail closed" pattern, and `prc37` cycle helpers.

Shape:
- `validators/delegation_policy.ak`: one multi-purpose validator with `mint` (state token) and `spend` (vault + policy). Script hash = policy id.
- `lib/ultralife/delegation.ak`: `authorized(tx, pnft_id, owner, config) -> Bool`, imported by target validators.

### 1.3 Proposed types (unverified Aiken; not compiled)

```aiken
// lib/ultralife/delegation.ak (proposed)
use aiken/crypto.{ScriptHash, VerificationKeyHash}
use cardano/assets.{AssetName, PolicyId}

/// One allowed action: a target script plus a redeemer constructor index.
/// Example: (work_auction_hash, 3) = SubmitBid.
pub type AllowedAction {
  target: ScriptHash,
  constructor: Int,
}

pub type Caps {
  /// Max value out of the vault in one tx.
  per_tx_lovelace: Int,
  per_tx_ultra: Int,
  /// Max value out per rolling window.
  window_lovelace: Int,
  window_ultra: Int,
  /// Window length in ms (POSIX time, matches validity_range).
  window_ms: Int,
  /// Max fee the vault may cover per tx.
  max_fee_lovelace: Int,
  /// Max validity interval width, e.g. 7_200_000 (2h; work-auction-chain.mjs sets
  /// invalidHereafter(slot + 7200)). Stops "now" spoofing.
  max_validity_ms: Int,
}

pub type DelegationDatum {
  // --- owner/policy fields (immutable under ExecuteDelegated) ---
  owner_pnft: AssetName,
  /// Crypto-agile (1.11): never a hardcoded single signature type.
  owner: AuthScheme,
  delegate: AuthScheme,
  /// Optional one-time hash-based rescue (1.11.4).
  rescue: Option<RescueCommit>,
  allowed: List<AllowedAction>,
  caps: Caps,
  /// POSIX ms. Delegate path dead after this.
  valid_until: Int,
  /// Bumped by UpdatePolicy/Revoke. Lets off-chain caches detect change.
  nonce: Int,
  revoked: Bool,
  // --- accounting fields (the only ones ExecuteDelegated may change) ---
  window_start: Int,
  spent_lovelace: Int,
  spent_ultra: Int,
}

pub type DelegationRedeemer {
  /// Delegate acts. Policy fields frozen; accounting updated.
  ExecuteDelegated
  /// Owner acts directly through the vault. No caps.
  OwnerExecute
  /// Owner changes delegate/allowlist/caps/expiry. nonce + 1.
  UpdatePolicy { new: DelegationDatum }
  /// Owner kills the delegate. revoked = True, nonce + 1. Funds may be withdrawn in the same tx.
  Revoke
  /// Crypto-agility (1.11.2). All owner-only, user-initiated.
  RotateOwnerKey { new_owner: AuthScheme }
  RotateDelegateKey { new_delegate: AuthScheme }
  Migrate { successor: ScriptHash }
  /// One-time; only to the pre-committed successor (1.11.4).
  Rescue { preimage: ByteArray }
}

pub type RescueCommit {
  /// blake2b_256(preimage ++ successor ++ new_owner_hash)
  commitment: ByteArray,
  successor: ScriptHash,
  new_owner_hash: ByteArray,
}

// AuthScheme and auth_ok: see 1.11.1.

pub type DelegationMint {
  /// Mint one state token, asset name = owner_pnft. Owner signs. Owner pNFT
  /// is a reference input with can_transact(level).
  Open
  /// Burn the state token. Owner signs.
  Close
}

pub type DelegationConfig {
  pnft_policy: PolicyId,
  token_policy: PolicyId,
  token_name: AssetName,
}
```

Action allowlist note: a bitmask is cheaper but ties bits to constructor order. `List<AllowedAction>` with `(script hash, constructor index)` is explicit and also covers `ubi`, `records`, `commons`, `land_rights`. Keep the list short (≤ 8). ExUnits are NOT verified.

### 1.4 How enforcement works (eUTxO)

**State token.** `Open` mints exactly one token under the delegation policy with asset name `owner_pnft`, and sends it to the delegation script address with an inline `DelegationDatum` where `owner == PnftDatum.owner` of the referenced pNFT and `can_transact(level)` holds. Owner must sign. A datum without this token is ignored by everyone. That stops forged policy UTxOs.

**`ExecuteDelegated` (spend), all must hold:**
1. `!revoked`.
2. `tx.extra_signatories` contains `delegate`.
3. Both validity bounds are `Finite`. `upper - lower <= caps.max_validity_ms`. `upper <= valid_until`.
4. Owner pNFT (`pnft_policy`, `owner_pnft`) is a **reference input** whose `PnftDatum.owner == datum.owner` and `can_transact(level)`. If the user's own pNFT is ever downgraded or burned, the delegate dies with it.
5. **Action allowlist via `tx.redeemers`** (Plutus V3 exposes `Pairs<ScriptPurpose, Redeemer>`). Every `Spend`/`Mint`/`Withdraw` purpose other than this script must belong to a script in `allowed`, and its redeemer's constructor index must be in `allowed` for that script. Any other script purpose fails. So the delegate cannot spend the vault into an un-allowlisted script, mint pNFTs, or touch governance.
6. **Rolling cap.** `out = value(vault input) - value(continuing output)`, split into lovelace and ULTRA. If `lower >= window_start + window_ms`, the window resets: `window_start' = lower`, spent counters restart from 0. Then require `out_lovelace <= per_tx_lovelace`, `out_ultra <= per_tx_ultra`, `spent_lovelace' = spent_lovelace + out_lovelace <= window_lovelace`, and the same for ULTRA.
7. **Fee bound.** `tx.fee <= max_fee_lovelace`. The fee counts inside `out_lovelace` when the vault pays it.
8. **Continuing output invariant.** Exactly one output at this script holding the state token. Its inline datum equals the input datum with only `window_start`, `spent_lovelace`, `spent_ultra` changed (`DelegationDatum { ..old, window_start: w, spent_lovelace: s, spent_ultra: u } == new`). No reference script. No extra tokens dropped in.
9. **No token theft.** The state token never leaves the script under `ExecuteDelegated`.

**`OwnerExecute` / `UpdatePolicy` / `Revoke`:** `owner` in `extra_signatories`. `UpdatePolicy` requires `new.nonce == old.nonce + 1` and `new.owner == old.owner`, `new.owner_pnft == old.owner_pnft`. `Revoke` sets `revoked = True`, `nonce + 1`. It can withdraw all funds in the same tx. Revocation costs the user one tx with their own key and is final the moment it lands.

### 1.5 How target validators recognize a delegated action (`lib/ultralife/delegation.ak`)

```aiken
/// Owner signed, or a live delegation vault for this pNFT is spent in this tx.
pub fn authorized(
  tx: Transaction,
  pnft_id: AssetName,
  owner: VerificationKeyHash,
  delegation_policy: PolicyId,
) -> Bool {
  list.has(tx.extra_signatories, owner) || list.any(
    tx.inputs,
    fn(i) {
      // State token proves the datum came through Open (owner-signed).
      quantity_of(i.output.value, delegation_policy, pnft_id) == 1 && when i.output.address.payment_credential is {
        Script(h) -> h == delegation_policy
        _ -> False
      }
    },
  )
}
```

The target only checks that the vault UTxO for this pNFT is **spent** in the same tx. Spending it runs `delegation_policy.spend`, which enforces delegate signature, expiry, allowlist (including this target's redeemer constructor), caps, and the owner pNFT reference input. So the target gets the delegate checks by composition, without duplicating them.

**Why this cannot weaken `can_transact`:**
- `work_auction` keeps `expect can_transact(requester.level)` / `expect can_transact(bidder.level)` against the **owner's** pNFT datum. Delegation does not change whose pNFT is checked.
- `Open` refuses a Basic owner pNFT, and `ExecuteDelegated` re-checks `can_transact` on every use. **A Basic pNFT cannot open a delegation and cannot be represented by one.**
- `find_signer_pnft` today matches the pNFT whose owner is in `extra_signatories`. For a delegated tx, the target must instead look up the pNFT by **asset name** (`pnft_id` from the redeemer or datum) as a reference input, then call `authorized(tx, pnft_id, datum.owner, ...)`. That lookup is the spoofing guard: the delegate never appears as the owner.
- A delegate cannot point at someone else's pNFT. The state token's asset name is `owner_pnft`. Only that owner could have minted it.

Target-side change, per validator (proposed, not written):

| Validator | Today | Proposed |
|-----------|-------|----------|
| `work_auction.ak` | `find_signer_pnft` + `extra_signatories` | Lookup by `pnft_id`, then `authorized(...)`. `ReleasePayment` keeps `requester_signed \|\| auto_release`, where `requester_signed` becomes `authorized(...)`. |
| `ubi.ak` | `claimant_signed = list.has(tx.extra_signatories, pnft_data.owner)` | `claimant_ok = authorized(tx, pnft, pnft_data.owner, ...)`. **Payout check `verify_tokens_to_claimant(..., pnft_data.owner)` unchanged.** |
| `records.ak` | No signature check on `PostRecord` | Require `authorized(...)` for the subject's pNFT, or a signature from one of `auth.key_hashes`. |
| `commons.ak` `RecordExtraction` | Permit holder signs | `authorized(...)` for the permit holder's pNFT. |
| `land_rights.ak` access-fee path | Holder signs | `authorized(...)` only for paying a posted `access_fee`. |
| `pnft.ak`, `bioregion.ak` residency, land `Transfer*`/`GrantAccess`/`RevokeAccess`/`UpdateAccess` | User's own key signs | **No change. Never call `authorized`.** These stay `extra_signatories` of the user's own key only. (`governance.ak` is legacy and out of scope, 1.10.) |

### 1.6 UBI claiming under delegation

**Real on-chain rule today (`validators/ubi.ak`, `verify_claimant_pnft`), verbatim:**

```aiken
// Verify bioregion matches and level is Standard+
if datum.bioregion == Some(bioregion) && datum.level != Basic {
```

So **Basic cannot claim UBI**, and the pNFT must already carry `bioregion == Some(pool.bioregion)`. `PnftDatum.bioregion` is documented as `None for Basic`. The only documented pNFT is Basic with no bioregion. **Nobody can claim UBI on preprod today.** Ward passes `level != Basic` on paper. Whether Ward should claim is a pre-deploy design question (Appendix), not something this spec decides. It is immutable once deployed.

**Delegated auto-claim (routine):**
- Allowlist entry `(ubi_hash, constructor_of(ClaimUBI))`.
- Delegated tx: spend UBI pool UTxO with `ClaimUBI { pnft, cycle }`, owner pNFT as reference input (already required), vault UTxO spent with `ExecuteDelegated`, delegate signs.
- **Payout cannot be redirected.** `verify_tokens_to_claimant` sums ULTRA only to outputs whose payment credential is `VerificationKey(pnft_data.owner)`. The delegate's key is not the owner key. The delegation path adds no destination parameter. UBI goes to the claimant's own key address or the tx fails.
- The vault pays at most `max_fee_lovelace`. A claim moves no vault funds beyond the fee. An extra delegation rule: when the only non-vault purpose is `ubi.ClaimUBI`, require `out_ultra == 0`.
- Timing: the agent runner uses `prc37.in_ubi_window` / `cycle_start` to submit once per cycle. Double claims fail on chain (`verify_no_prior_claim`).

**User's own key only (never delegated):** changing the bioregion that makes the pNFT eligible. **UBI payout redirection is not an owner power either.** The immutable `ubi.ak` rule pays only the claimant's own key credential, and no one, Ryan included, can change that without a new script hash that users opt into. **Legacy:** `FundPool` / `CloseCycle` currently lean on treasury/governance hooks (1.10). The target is formula-driven funding from fee flows and permissionless cycle close after the window.

**Review finding (unverified, needs compile + test):** `verify_no_prior_claim`, `verify_claim_record`, and `verify_pool_datum_updated` each run `expect claim: UbiClaimDatum = data` (or `UbiPoolDatum`) inside `list.any` over **all** reference inputs or outputs. The claim tx must carry a `PnftDatum` reference input and both a pool output and a claim-record output. If a datum of another shape is visited first, the `expect` fails the whole tx. As written, `ClaimUBI` may be unsatisfiable or order-dependent. This must be fixed with a tolerant decode (`if data is UbiClaimDatum`, or a typed tag) and tested before UBI delegation means anything. Same pattern appears in `bioregion.ak` (`verify_residency_datum`, `verify_residency_record`) and `land_rights.ak` (`validate_grant_access`).

### 1.7 Bioregion identity & local access under delegation

**Real on-chain rules today:**
- `RegisterResidency` (`bioregion.ak`, `validate_register_residency`): the comment says "pNFT must be Standard level", **but the code does not check level.** It checks only `owner_signed && datum_updated && record_created`. On paper a Basic owner could register residency. This is a gap. Recommend adding `can_transact(level)` (or `level_weight >= Standard`) before any residency work. Not fixed here.
- `RegisterResidency` does **not** write `PnftDatum.bioregion`. UBI eligibility reads `PnftDatum.bioregion`. So registering residency alone does not make anyone UBI-eligible. Setting `PnftDatum.bioregion` happens through pNFT upgrade paths, which are owner-signed. Open question: these two records need one source of truth, fixed before deploy because the rule is immutable after.
- `TransferResidency`: pNFT must currently be resident here, owner signs.
- `CreateBioregion` (beacon mint): founders need `Verified`+. **Legacy founder/level gate (1.10).**
- `UpdateHealth`: needs a `Steward` pNFT from this bioregion to sign. **Legacy steward gate (1.10).** The target is oracle-free or stake-bonded evidence under immutable rules.
- Land: `RegisterLand` needs `can_steward_land` (Verified+). Subsurface/water rights need Verified+. Other rights need `level != Basic`.

**Routine, delegable (under caps + allowlist):**

| Action | Validator / redeemer | Bound |
|--------|---------------------|-------|
| Engagement / attestation record (e.g., `TagEvent`, `Task`, `Run`) for the user's own pNFT | `records.PostRecord` | No vault value out beyond fee. Needs the `records.ak` auth fix in 1.5. |
| Pay a posted land `access_fee` to enter a parcel that already allows the level | `land_rights` access path | `per_tx` + window ULTRA cap. Payee is the land datum's right-holder (named `primary_steward` in code), not chosen by the delegate. |
| Log extraction under an **existing** owner-held permit | `commons.RecordExtraction` | Quantity bounded by the permit's own `quantity_limit`. |
| Read bioregion / pNFT state | Off-chain (Koios / Blockfrost) | No tx. |

**User's own key only (the individual's own pNFT owner key, never `authorized`, never a protocol key):**
- `bioregion.RegisterResidency`, `bioregion.TransferResidency`: the user's own residency and migration.
- `land_rights.TransferRight`, `LeaseRight`, `GrantAccess`, `RevokeAccess`, `UpdateAccess`, `RegisterLand`, `RegisterTraditionalClaim`: only for rights the user personally holds.
- `commons.IssuePermit`, `AssignOperator`, `AddWorker`, `RemoveWorker`, `Decommission`: only where the user is the commons' own operator. Today several of these also require `verify_governance_approval` (legacy, 1.10).
- `pnft.MintBasic`, `MintWard`, `TransferGuardianship`, `Burn`, and the user's own side of `UpgradeStandard` / `UpgradeVerified` / `UpgradeSteward`. The attestation half of upgrades (oracle keys, steward endorsements) is legacy (1.10).
- `delegation_policy.Open`, `Close`, `UpdatePolicy`, `Revoke`: only on the user's own vault.

**Nobody's key (immutable rules or stake consensus only; legacy code in 1.10):**
- Bioregion health and metadata (`UpdateHealth`, `UpdateMetadata`), bioregion creation gates.
- `governance.*` proposals, votes, execution: replaced by the stake-weighted tally in 0.0.
- Treasury emergency withdrawals, oracle price updates, dispute resolution, slashing.
- Any UBI payout destination. Fixed by the immutable `ubi.ak` rule.

User-own-key actions are enforced twice: the target validators never call `authorized`, and the delegation allowlist should never list them. A bad allowlist cannot open them because the target still demands the user's own key.

### 1.8 Routine vs owner-signed: work_auction

| Step | Redeemer (constructor) | Delegated preprod hot key? | Notes |
|------|------------------------|----------------------------|-------|
| post_job | `CreateRequest` (0) | Yes, under cap | Owner pNFT must pass `can_transact`. |
| update/cancel | `UpdateRequest` (2) / `CancelRequest` (1) | Yes / Yes | Budget increase counts against cap. |
| bid | `SubmitBid` (3) | Yes (worker side) | Worker's own vault. Bidder `can_transact`. |
| withdraw bid | `WithdrawBid` (4) | Yes | |
| accept_bid (funds escrow) | `AcceptBid` (5) | Yes **only if** escrow amount ≤ `per_tx_ultra` and window cap | Escrow funding comes out of the vault, so the cap applies directly. |
| reject bid | `RejectBid` (6) | Yes | |
| start | `StartWork` (7) | Yes (worker) | |
| submit_work | `SubmitWork` (8) | Yes (worker) | Evidence hash must be real. No invented hashes. |
| verify | `VerifyWork` (9) | **Requester's own key** for now | Judgment call with attestations. |
| release_payment | `ReleasePayment` (10) | Requester's own key above cap. Auto-release path already exists (an immutable rule, no one's key). | Recommend requester-key-only on preprod until hashes exist. |
| refund / dispute | `RequestRefund` (11), `InitiateDispute` (12): party's own key. `ResolveDispute` (13): **today only the governance contract (legacy, 1.10).** | Not delegated | Target: immutable resolution (deadline refund, auto-release, fixed split on timeout) or a stake-bonded arbiter pool. No committee. |

Constructor indices follow declaration order in `WorkAuctionRedeemer` and match `scripts/work-auction-chain.mjs` (`CreateRequest` = 0, `SubmitBid` = 3, `AcceptBid` = 5, `StartWork` = 7, `SubmitWork` = 8, `ReleasePayment` = 10). Others are NOT verified against compiled `plutus.json`.

### 1.9 Threat model & failure modes

| Threat | Bound |
|--------|-------|
| Agent hot key stolen | At most `per_tx` and `window` caps, only on allowlisted (script, constructor) pairs, only until `valid_until`. The user revokes with their own key in one tx. Max loss = vault balance, which the user sizes. |
| Delegate redirects UBI | Impossible by design. `ubi.ak` pays only `VerificationKey(pnft_data.owner)`. |
| Delegate mutates identity / residency / votes | Targets never call `authorized`. Owner key required. |
| Forged policy datum at the script address | Ignored without the state token. Token mint needs the owner signature. |
| Datum tampering on continuing output | Record-update equality on all frozen fields (1.4 step 8). |
| Time spoofing (stretching the window or expiry) | Finite bounds only. Width ≤ `max_validity_ms`. `upper ≤ valid_until`. Window resets keyed on `lower`. |
| UTxO contention | One vault UTxO per pNFT serializes delegated txs. Fine for one agent. Shard as `owner_pnft ++ shard_byte` if needed. |
| Fee draining | `max_fee_lovelace`, counted in the cap. |
| Collateral draining | Delegate supplies collateral from its own small preprod UTxO. Set `total_collateral` + collateral return. Loss bounded by that UTxO. |
| Downgraded / burned owner pNFT | Re-checked every use (reference input + `can_transact`). |
| Hot key on the standing Grok bot | **Not allowed.** `docs/RED_TEAM.md`: the standing protocol bot stays keyless. The delegate runs as a separate preprod process with one burner key. |
| Reference-input `expect` crashes (1.6) | Fix before relying on UBI/bioregion delegation. |
| Signature scheme broken (EC or lattice) | `AuthScheme` + user-initiated rotation to a `ScriptVerifier` (1.11.1–1.11.2). Unrevealed key hashes stay safe longer (1.11.5). One-time hash rescue to a pre-committed successor (1.11.4). Does not fix Cardano L1 itself. |
| Privileged key compromise (founder, oracle, multisig, governance) | **Eliminated in the target** by having no such keys. **Present today** (1.10). Any of those keys is a single point of capture until removed. |

### 1.10 Legacy admin / committee / steward / founder / oracle hooks in today's repo (remove or refactor before mainnet)

Read at `main` `053ecd56`. Not compiled, not tested. These conflict with 0.0. They are documented here so the spec stays honest about what the repo contains today versus the target.

| File | Hook today | Why it conflicts | Target refactor |
|------|-----------|------------------|-----------------|
| `validators/genesis.ak` | `GenesisConfig.founding_oracles`, `founding_stewards` (wallet keys). Redeemers `FounderSelfVerify`, `FounderBecomeSteward`, `GenesisVerifyDNA { founder_attestations }`, `GenesisEndorseSteward { founder_endorsements }`. Decentralization handoff gated on `steward_threshold`. The header says "Founder keys have special powers (can verify DNA, endorse Stewards, etc.)". | Founder keys | Delete founder paths. No genesis privilege. Identity levels come only from the keyless attestation design (open). |
| `validators/pnft.ak` | `PnftConfig.dna_oracle: List<VerificationKeyHash>` + `oracle_threshold` gate `UpgradeStandard` and related upgrades (`verify_oracle_attestations`). `UpgradeSteward` needs Steward endorsements (`verify_steward_endorsements`). | Fixed oracle-key set; steward gate | Replace with a keyless or stake-bonded, slashable attestation (open design). No fixed key list in params. Drop protocol-privileged `Steward` endorsement. |
| `validators/governance.ak` | `CreateProposal` (Verified+ via `can_propose`), `Vote` weighted by pNFT level (`voting_weight`: Steward 3), `Execute`. `ProposalType { Budget, Policy, Emergency, Constitutional }`. | Level-weighted governance body | Retire. Replace with the immutable stake-weighted tally + successor-script registry (0.0). |
| `validators/treasury.ak` | `TreasuryConfig.multisig: MultisigConfig { signers, threshold }`. `UpdateOracle` (multisig), `EmergencyWithdraw { governance_proof }` via `governance_contract`. | Admin multisig; governance withdrawal | Price from an on-chain feed or formula, no emergency withdrawal, or stake-ratified only. |
| `validators/ultralife_validator.ak` | Fee pool datum `admin: ByteArray` ("Administrator (governance contract)"). `verify_slash_authority` accepts the governance address appearing **in reference inputs** or as a signer. | Admin field; governance slashing. Also, a reference input can be added by anyone, so this check looks bypassable (unverified). | Slashing only by immutable fraud-proof rules. Remove `admin`. |
| `validators/work_auction.ak` | `ResolveDispute`: "Only governance contract can resolve disputes" (`verify_from_governance(tx, config.governance_contract)`). | Committee dispute power | Immutable timeout rules or a stake-bonded arbiter pool chosen by the parties. |
| `validators/bioregion.ak` | `UpdateHealth` needs a Steward signer (`verify_steward_approval`). `UpdateMetadata` needs `governance_approval` (`governance_contract`). `CreateBioregion` needs Verified+ founders (`verify_founders`). | Steward / governance / founder gates | Evidence-based immutable rules or stake consensus. |
| `validators/oracle_bioregion.ak` | `StewardHealthUpdate { steward_pnft }`, `governance_contract` in config. | Steward gate | Same as above. |
| `validators/oracle_impact.ak` | Issuer must be Verified/Steward. Some paths `expect issuer.level == Steward`. | Steward gate on attestations | Stake-bonded attesters. Level limits self only. |
| `validators/stake_pool.ak` | Pool registration needs a Steward endorsement from the bioregion (`verify_steward_endorsement`). | Steward gate on pool entry | Permissionless pool registration with a bond. |
| `validators/recovery.ak` | `StewardRecovery { vouching_stewards }`. | Protocol stewards can move a user's pNFT | Keep `RotateKey` and user-chosen guardians only. |
| `validators/commons.ak` | `verify_governance_approval` (`governance_script` in inputs) on establishment and other paths. | Governance gate | Operator-own-key plus immutable rules. |
| `validators/asset_impact.ak` | `CorrectImpacts { governance_approval }` via `governance_contract`. | Governance correction power | Append-only corrections by the original attester, or stake-ratified. |
| `validators/land_rights.ak` | `verify_governance_approval(...)` on some paths. Land stewardship requires Verified+ (`can_steward_land`). | Governance gate (the level check is self-limiting and can stay) | Remove the governance path. |
| `validators/isotope.ak` | `IsotopeConfig.labs: List<AssetName>` (licensed converters). **Also:** `signer_is_lab` returns true if *any* signer exists and `labs` is non-empty. It does not check the signer is a listed lab. | Allowlisted operator set, plus what looks like a check bug (unverified) | Licensed-facility attestation via the `control.ak` `ControlAttest` pattern bound to the signer. Fix the check. |
| `lib/ultralife/types.ak` `PnftDatum.owner`, `validators/pnft.ak`, `validators/recovery.ak` `RotateKey` | Owner is a fixed Ed25519 `VerificationKeyHash`. Rotation only to another Ed25519 hash. | Single hardcoded signature scheme (1.11) | Successor pNFT policy with `AuthScheme` owner + user-signed `BridgeToSuccessor` (1.11.3). |
| `validators/ubi.ak` | `FundPool` / `CloseCycle` lean on treasury/governance roles (`UbiConfig.treasury`). | Treasury role | Formula funding from fees. Permissionless close after window. |

Before mainnet, every row needs either removal or a cross-vendor-reviewed refactor. That needs its own PR with an honesty block, cross-vendor review, and Ryan's merge.

### 1.11 Crypto-agility: key rotation, verifier upgrade, hash-based fallback, minimal key exposure

Added 2026-11-29 at Ryan's direction (via Cofounder). It follows the MIT CSAIL Lattice Frontier Workshop / Cryptography Incident Review Group news as relayed. **This spec has not reviewed those materials and makes no claim about any specific cryptographic break.** The design goal: no single signature assumption is hardcoded forever. Every upgrade is **user-initiated** (0.0). No admin, committee, or forced migration.

#### 1.11.1 `AuthScheme`: no hardcoded signature type in vault datums

`DelegationDatum.owner` and `.delegate` are `AuthScheme` values, not raw `VerificationKeyHash` (1.3). Proposed, unverified Aiken:

```aiken
pub type AuthScheme {
  /// Today's default. Satisfied when the key hash is in tx.extra_signatories.
  /// Cardano L1 checks the Ed25519 witness; the script sees only the 28-byte hash.
  Ed25519KeyHash(VerificationKeyHash)
  /// Opt-in script-based verifier. Satisfied when a stake script with this hash runs in
  /// the same tx (a zero-ADA withdrawal: tx.withdrawals has Script(h)) and its own logic
  /// checks the credential. This is how a future verifier (hash-based, or anything Plutus
  /// gains later) plugs in without changing this validator.
  ScriptVerifier(ScriptHash)
  /// Reserved for future schemes. This script always FAILS on it (fail closed).
  /// Only a successor script hash, opted into by the user, can give it meaning.
  Reserved { tag: Int, payload: ByteArray }
}

pub fn auth_ok(tx: Transaction, s: AuthScheme) -> Bool {
  when s is {
    Ed25519KeyHash(k) -> list.has(tx.extra_signatories, k)
    ScriptVerifier(h) -> pairs.has_key(tx.withdrawals, Script(h))
    Reserved { .. } -> False
  }
}
```

Every `owner` / `delegate` check in 1.4–1.5 becomes `auth_ok(tx, datum.owner)` / `auth_ok(tx, datum.delegate)`.

The owner-pNFT binding in 1.4 step 4 becomes: `Ed25519KeyHash(k)` must equal `PnftDatum.owner`, or, for `ScriptVerifier`, the pNFT's own owner field must name the same verifier. Today's `PnftDatum.owner` is a `VerificationKeyHash`, so only the Ed25519 arm can bind until `pnft.ak` changes (see 1.11.3).

**Rescue commitment** (optional field `rescue: Option<RescueCommit>`, see 1.11.4) is added to `DelegationDatum`.

#### 1.11.2 User-initiated rotation and migration redeemers

Added to `DelegationRedeemer` (1.3):

| Redeemer | Who | Effect |
|----------|-----|--------|
| `RotateOwnerKey { new_owner: AuthScheme }` | `auth_ok(owner)` (the user's current owner credential) | Continuing output identical except `owner`. `nonce + 1`. The portal prompts this after every owner-signed spend (1.11.5). |
| `RotateDelegateKey { new_delegate: AuthScheme }` | `auth_ok(owner)` | Swaps the agent hot key. Spend counters are kept. `nonce + 1`. |
| `Migrate { successor: ScriptHash }` | `auth_ok(owner)` | Burns this vault's state token and sends the funds to the user-chosen successor script. A successor ratified in the stake-consensus registry (0.0) is shown as "recommended." **Nobody else can migrate a user's vault.** |
| `Rescue { preimage: ByteArray }` | Anyone holding the preimage | One-time. Only to the pre-committed successor (1.11.4). |

The delegate can never call any of these. The allowlist check (1.4 step 5) excludes them, and they also check `auth_ok(owner)` directly.

#### 1.11.3 Same requirement for `pnft.ak` and `recovery.ak` (legacy gap)

- `PnftDatum.owner` (`lib/ultralife/types.ak`) is a fixed `VerificationKeyHash`. `pnft.ak` checks `list.has(tx.extra_signatories, datum.owner)` everywhere.
- `recovery.ak` `RotateKey { new_owner: VerificationKeyHash }` rotates only to another Ed25519 key hash.
- So the pNFT layer today **is** hardcoded to one signature scheme. Target:
  - A successor pNFT policy whose owner field is an `AuthScheme`.
  - A user-signed one-way `BridgeToSuccessor` path: burn the old pNFT, mint under the successor policy with the same `pnft_id`, `level`, and `bioregion`. No re-verification or re-onboarding.
  - Target validators must accept the successor policy through the stake-ratified registry, not an admin.
- Added to the legacy list (1.10). **Not designed in code, not compiled.**

#### 1.11.4 Hash-based fallback (SLH-DSA / SPHINCS+ and near-term hash commitments)

**Why hash-based:**
- Ed25519 (and P-256) rest on elliptic-curve discrete log, which a large quantum computer breaks with Shor's algorithm.
- ML-DSA / Dilithium rest on lattice problems. They are believed quantum-resistant, but they are a newer assumption, and a lattice cryptanalysis result would hit them.
- SLH-DSA (FIPS 205, from SPHINCS+) relies only on the security of the hash function (preimage and second-preimage resistance), the most conservative assumption available. That makes it the hedge against both EC and lattice failures.

**Honest Cardano constraints today:**
- L1 key witnesses, and therefore `tx.extra_signatories`, are **Ed25519 only**.
- Plutus V3 has no SLH-DSA, ML-DSA, or P-256 verify builtin. Aiken stdlib v3.0.0 exposes `verify_ed25519_signature`, secp256k1 ECDSA and Schnorr, and the hashes `blake2b_224`, `blake2b_256`, `sha2_256`, `sha3_256`, `keccak_256`.
- SLH-DSA signatures are about 7.8 KB (smallest, SHA2-128s) to about 49.8 KB (SHAKE/SHA2-256f). Cardano's `maxTxSize` protocol parameter is 16,384 bytes. The large parameter sets cannot fit at all. The smallest set might fit only alone in a tx, and verifying it in pure Plutus (thousands of hash calls) likely exceeds the per-tx ExUnit budget.
- So **full SLH-DSA on L1 is not practical** until Cardano adds native post-quantum witnesses or verify builtins. **None of these figures are benchmarked here** (signature sizes are from the FIPS 205 parameter sets; tx limit from current mainnet protocol parameters as generally documented, not re-queried today).

**Near-term (current Plutus V3 hash primitives; NOT verified, NOT benchmarked):**
- **Rescue commitment (recommended first).** At vault setup the user's own key stores `rescue = Some(RescueCommit { commitment, successor })`, where `commitment = blake2b_256(preimage ‖ successor ‖ new_owner_hash)`. The preimage is kept offline (paper or hardware). If Ed25519 is threatened before an L1 fix, the user submits `Rescue { preimage }`. The script checks the hash and moves the funds **only** to the pre-committed `successor` script, with owner `new_owner_hash`.
  - A mempool front-runner who sees the preimage gains nothing, because the destination is fixed inside the commitment.
  - One-time: the field is cleared after use.
  - Cost: one `blake2b_256` call plus output checks (cheap, not measured).
- **WOTS+ / few-time Merkle signatures (optional, R&D).** A W-OTS+ signature (n = 32, w = 16) is about 2.1 KB and needs up to about 1,000 hash calls to verify. It might fit a `ScriptVerifier` stake script for a one-time emergency rotation. A Merkle root over several one-time keys gives a few uses. **Size and ExUnits not measured. Treat as unproven.**
- **Limits, stated plainly:** if Ed25519 is broken at scale, Cardano L1 itself has a problem (every key-witnessed address). The commitment only protects UTxOs whose public key was never revealed (1.11.5), and only while L1 still enforces Plutus script logic. It does not fix L1.

**Long-term:** when Cardano L1 / Plutus exposes post-quantum or hash-based witness or verify primitives (a Cardano hard fork; outside UltraLife's control), deploy a native SLH-DSA verifier as a new immutable `ScriptVerifier` stake script hash. Users opt in with `RotateOwnerKey { new_owner: ScriptVerifier(slh_dsa_verifier) }`. No admin and no forced migration.

#### 1.11.5 Minimized public-key exposure on high-value vaults

- **What Cardano reveals:** an address and `extra_signatories` carry only `blake2b_224(pubkey)` (the `VerificationKeyHash`). The **public key** appears on chain only in the vkey witness when that key signs. A key that has never signed is exposed only as a hash. That holds up against Shor-style attacks, which need the public key.
- **Delegation helps directly.** In a delegated tx (1.4) the **delegate** signs and the owner's pNFT is only a reference input. The owner's public key is not revealed. So routine activity keeps the high-value owner key hidden.
- **Caveat today:** every direct pNFT-gated action in `work_auction` / `ubi` / `bioregion` puts `PnftDatum.owner` in `extra_signatories`, which reveals that key. Recommendation: keep high-value funds in a vault whose owner credential is a **separate** key from any key used for day-to-day signing. Or rotate after use (below).
- **Rules for the portal and operations:**
  1. **Per-user UTxO isolation.** One vault UTxO (plus optional shards) per user, holding only that user's funds. Never a shared omnibus vault. The portal refuses to build a tx that pools users.
  2. **Routine through capped delegates.** Small balance, per-tx and window caps, expiry (1.3). The delegate key is the one that gets exposed.
  3. **Rotate on every owner-signed spend.** After any tx the user's owner key signs, the portal auto-prompts `RotateOwnerKey` to a fresh, never-used key hash, ideally in the same tx. A key whose public key has been revealed is marked "exposed" in the identity card. The indexer checks for its witness on chain.
  4. **Never reuse an owner key hash across vaults.**
  5. **Optional rescue commitment** (1.11.4) on high-value vaults.
- These rules depend on wallet support for fresh keys (HD derivation in CIP-30 wallets or hardware). **Not tested.**

---

## Part 2: Thin Portal Signer & `work_auction` / UBI / Bioregion Integration

### 2.1 Contract between builders and the portal

Builders today:
- `service/src/builder/work-auction.ts` returns `WorkAuctionUnsigned { status: 'UNSIGNED', network: 'preprod', action, unsigned_cbor, datum, redeemer, llm_cannot_sign: true, no_fake_dna: true, no_mainnet: true, submitted_tx_hash: null }` or `WorkAuctionBlocked`.
- `scripts/work-auction-chain.mjs` `submitOrExport` prints `{ status: 'UNSIGNED', action, cbor }` and only signs under `--submit`.
- `service/src/mcp/tools.ts` wraps these as unsigned tools.
- UBI and bioregion: **no chain builder exists.** `scripts/ubi.mjs` / `scripts/bioregion.mjs` are local JSON. New builders are Phase 1b.

Proposed envelope (extends `WorkAuctionUnsigned`, backward compatible):

```json
{
  "status": "UNSIGNED",
  "network": "preprod",
  "action": "SubmitBid",
  "unsigned_cbor": "84a4...",
  "datum": {},
  "redeemer": {},
  "envelope_version": 1,
  "signer_class": "owner | delegate",
  "expected": {
    "required_signers": ["<owner vkh>"],
    "script_inputs": [{ "script_hash": "<work_auction>", "redeemer_constructor": 3 }],
    "outputs": [{ "address": "addr_test1...", "lovelace": "2000000", "ultra": "0" }],
    "reference_inputs": ["<pnft utxo>"]
  },
  "llm_summary": "free text, never trusted"
}
```

**Builder gap (observed, unverified on chain):** `service/src/builder/work-auction.ts` has no `addSigner` / required-signer call. `scripts/work-auction-chain.mjs` does call `requiredSignerHash(...)` once (line ~376). Every target validator checks `tx.extra_signatories`, so a tx without `required_signers` fails on chain. The service builder should set them, and the portal must refuse a tx whose `required_signers` lacks the key the validator expects.

### 2.2 Security rule: the portal decodes the CBOR itself

The portal MUST decode `unsigned_cbor` client-side (CSL, Mesh, Lucid, or Blaze) and render from the decoded body only: inputs, outputs (addresses, lovelace, ULTRA under `token_policy`), mint, fee, validity interval, `required_signers`, collateral, reference inputs, each script hash + redeemer constructor, and decoded inline datums. Then it diffs against `expected`. Any mismatch blocks signing. `llm_summary` is shown last, labeled unverified. This is the "user reviews before signing" step in `docs/LLM_SECURITY_MODEL.md`, done by code instead of trusting an LLM.

### 2.2a Portal login (aligned with 0.3)

Every mode starts with portal login by passkey (device biometric) or TOTP 2FA (0.3.1). Login gates the session only. Then signing goes through Mode A/B (Path 1A, non-custodial) or a Path 1B bridge (0.3.2: PRF-derived client key or gated KMS/enclave signer), limited to routine allowlisted actions. Owner-only actions (1.7) always need a Path 1A signer. A Path 1B signer passes through the same client-side CBOR decode and `expected` diff (2.2) before it signs.

### 2.3 Mode A: CIP-30 browser signer (preprod now, mainnet later)

```js
const api = await window.cardano[walletName].enable();
if ((await api.getNetworkId()) !== 0) throw new Error('Preprod only. Mainnet is refused until the mainnet deployment gate passes.');
const decoded = decodeTx(envelope.unsigned_cbor);    // CSL/Mesh, client-side
assertMatches(decoded, envelope.expected);           // hard gate
const witnessSet = await api.signTx(envelope.unsigned_cbor, /* partialSign */ true);
const signed = assembleTx(envelope.unsigned_cbor, witnessSet);
const txHash = await api.submitTx(signed);           // or return witness to the caller
// Record txHash only after it appears on preprod explorer. Never before.
```

`partialSign: true` because a delegated tx may also carry the delegate witness, and the owner wallet only adds the owner witness. `getNetworkId() === 1` is refused in code until a signed mainnet gate exists.

**Labor loop in the portal:**

| Step | Builder output | Phase 1 signer | Phase 2 signer |
|------|----------------|----------------|----------------|
| `post_job` (`CreateRequest`) | `buildWorkAuction` → UNSIGNED | Requester's own wallet, portal | Requester's delegate under cap |
| `bid` (`SubmitBid`) | UNSIGNED | Worker's wallet, portal | Worker's delegate |
| `accept_bid` (`AcceptBid`, funds escrow) | UNSIGNED | Requester's own wallet, portal | Requester's delegate only if ≤ cap, else the requester's own key |
| `start` (`StartWork`) | UNSIGNED | Worker | Worker's delegate |
| `submit_work` (`SubmitWork`) | UNSIGNED | Worker | Worker's delegate |
| `verify` (`VerifyWork`) | UNSIGNED | Requester's own key | **Requester's own key** |
| `release_payment` (`ReleasePayment`) | UNSIGNED | Requester's own key | **Requester's own key** above cap, or immutable auto-release |

On preprod, Ryan acts as an ordinary test requester with his own pNFT. That is a user key, not a protocol key. The first full run is signed entirely by the participants' own keys (Phase 0/1). Delegation comes only after real hashes exist.

**UBI in the portal:**
- Eligibility panel, read-only from chain: pNFT `level`, `PnftDatum.bioregion`, current cycle and `in_ubi_window` (`prc37`), whether a `UbiClaimDatum` already exists for `(pnft, cycle)`, pool `ubi_pool` / `claims_count`. If `level == Basic` or `bioregion == None`, show **"Not eligible: Basic cannot claim UBI"** with the verbatim rule. No "coming soon" claim button.
- Claim: builder returns an UNSIGNED `ClaimUBI` envelope. The portal decodes the ULTRA output to `VerificationKey(owner)` and shows that amount, from CBOR. It refuses if any ULTRA goes elsewhere. One click signs with the CIP-30 wallet.
- Delegated auto-claim toggle (Phase 2): shows the vault's allowlist entry `(ubi, ClaimUBI)`, `max_fee_lovelace`, `valid_until`, and a Revoke button. Turning it on is an owner-signed `UpdatePolicy`.

**Bioregion identity & local access in the portal:**
- Identity card, read-only: pNFT id, level, `PnftDatum.bioregion`, residency record (if any), and an explicit warning if the two disagree (1.7).
- Prove membership: present the pNFT UTxO as a reference input in a tx, or sign a CIP-8 `signData` challenge with the owner key for off-chain checks. No new token.
- Two visual zones:
  - **Routine local** (neutral styling, delegable): post engagement record, pay posted access fee, log extraction under an existing permit.
  - **Identity / high value** (red border, owner-only, typed confirmation, never auto-signed): register or transfer residency, the user's own land/commons rights changes, the user's own pNFT upgrades, and the user's own delegation policy changes. There is **no** governance-vote, steward, or admin zone: the portal exposes no protocol-privileged actions. Legacy governance/steward redeemers (1.10) are hidden and refused by the decoder.
- The portal labels the zone from the **decoded redeemer constructor and script hash**, not from the envelope's `action` string.

**Key hygiene in the portal (1.11.5):**
- After any owner-signed tx, prompt `RotateOwnerKey` to a fresh key hash (in the same tx when the wallet can derive one).
- Show each owner key as "unrevealed" or "exposed" (public key seen in an on-chain witness).
- Refuse to build txs that pool several users into one vault (no omnibus vaults).
- Default routine actions to the capped delegate.
- Offer an optional rescue-commitment setup with an offline preimage backup.
- `Migrate` and `Rescue` are in the identity / high-value zone, signed with the user's own key, never auto-signed.

### 2.4 Mode B: Preprod CLI / hardware signer

For headless or hardware signing without `WALLET_SEED_PHRASE` on any agent box:

1. Agent runs a builder with default unsigned output (`scripts/work-auction.mjs` / `work-auction-chain.mjs` already default to UNSIGNED; `--submit` is opt-in). It writes `tx.unsigned.json` as a `cardano-cli` text envelope (`Unwitnessed Tx ConwayEra`) plus the envelope JSON.
2. The file moves to the signing user's machine (Ryan, when he tests as a user) by a signed handoff (git branch or direct copy). Never chat.
3. The user decodes and checks with `cardano-cli conway transaction view --tx-file tx.unsigned.json` and the same `expected` diff tool the portal uses.
4. The user witnesses with their own hardware wallet (`cardano-hw-cli transaction witness`) or a cold `cardano-cli conway transaction witness --signing-key-file`, assembles, and submits.
5. The tx hash is recorded in `docs/TESTNET_STATUS.md` only after it shows on a preprod explorer.

### 2.5 Mode C: Passkey as the on-chain signer (future)

Passkeys are used **now** for login (0.3.1), and through the 0.3.2 Path 1B bridges for routine signing. This section covers the later step of making a passkey itself the authority that Cardano or a validator checks.

**Checked:** Aiken stdlib `v3.0.0` (pinned in `aiken.toml` / `aiken.lock`) `aiken/crypto` exposes `verify_ed25519_signature`, `verify_ecdsa_signature` (secp256k1), and `verify_schnorr_signature` (secp256k1). It has **no secp256r1 / P-256 verifier.** The stdlib `main` branch had none either on 2026-11-29. Whether any Plutus version adds a native secp256r1 builtin is **NOT verified** here. Treat on-chain P-256 as unavailable.

Options:

| Option | How | Pros | Cons |
|--------|-----|------|------|
| C1. On-chain P-256 (if a builtin lands) | Datum stores passkey pubkey. Redeemer carries `authenticatorData`, `clientDataJSON`, signature. Validator rebuilds `sha256(authenticatorData ‖ sha256(clientDataJSON))`, checks the challenge equals the tx-intent hash, verifies P-256. | True self-custody with a phone passkey. | No builtin today. Big redeemer (~300-600 bytes). JSON parsing on chain is costly. Challenge must bind to something the script can see. Tx body hash is not visible to scripts, so you bind to an intent (output + nonce). |
| C2. P-256 in pure Plutus | Big-int EC math in Aiken | No fork needed | Likely exceeds ExUnit budget. Not recommended. |
| C3. Passkey-gated signer (enclave / MPC) | Passkey unlocks an ed25519 key held in a secure enclave or split by MPC. The enclave signs normal Cardano witnesses. | Works today. Nothing changes on chain. Delegation caps still bound it. | Trust in the enclave/MPC operator. Needs an audit. |
| C4. Passkey as delegation `owner` approval | Passkey approves `UpdatePolicy`/`Revoke` through C3. Hardware wallet stays the root. | Smallest blast radius. | Two systems. |

**Recommendation:** C3 is the same thing as the 0.3.2 Path 1B-ii bridge. For on-chain authority, use C4 via C3 after Phase 2 delegation is proven on preprod. The user's hardware wallet stays the root of their own pNFT owner key. Revisit C1 only when a native secp256r1 builtin is confirmed in a released Plutus version and Aiken stdlib.

---

## Part 3: Phased Rollout (Preprod → Mainnet) & Review Gates

| Phase | Work | Exit gate |
|-------|------|-----------|
| **0** | Fix CI (Aiken install pin vs `compiler = "v1.1.23"`). Add `required_signers` to `service/src/builder/work-auction.ts`. Fix the datum-`expect` pattern in `ubi.ak` / `bioregion.ak` / `land_rights.ak`. Add the level check to `RegisterResidency`. First **manual** `work_auction` bid→escrow→pay on preprod, signed by each participant's own key (Ryan testing as a user). Needs a real Standard pNFT; no fake DNA. Today Standard depends on the legacy oracle-key hook, so this is blocked until a keyless upgrade path or an honest preprod-only test path exists. | Real preprod tx hashes recorded in `docs/TESTNET_STATUS.md`. CI green. Cross-vendor review on the `ubi`/`bioregion` fixes. |
| **1a** | Thin portal: **passkey (device biometric) / TOTP 2FA login (0.3.1)**, CIP-30 + client-side CBOR decoder + `expected` diff (Path 1A), consuming `work-auction.ts` and `work-auction-chain.mjs` output. Preprod hard gate. Optional Basic pNFT mint for new accounts (no DNA, no level change). | One labor loop completed through the portal via Path 1A, with each party's own key. Hashes recorded. A new user can sign up with a passkey and no wallet extension. |
| **1c** | Path 1B zero-wallet bridge on preprod: PRF-derived client key first, gated KMS/enclave signer as fallback, with custody disclosure, backup passkey, and recovery codes. Low-value routine actions only. | Bridge reviewed cross-vendor (identity + keys). Custody wording signed off by Ryan (public copy). |
| **1b** | UBI + bioregion chain builders (unsigned only): `ClaimUBI`, residency read, `records.PostRecord` engagement. Portal eligibility + identity panels. | One real preprod `ClaimUBI` by a non-Basic pNFT with bioregion set, signed by the claimant's own key, hash recorded. Until then UBI is labeled not live. |
| **2** | `validators/delegation_policy.ak` + `lib/ultralife/delegation.ak`. `authorized()` wired into `work_auction`, `ubi.ClaimUBI`, `records.PostRecord`, `commons.RecordExtraction`, land access-fee. User-own-key paths untouched. No admin path added. Aiken property tests: caps, window rollover, expiry, revoke, allowlist, UBI redirect attempt, residency attempt by delegate, Basic owner. One capped burner hot key on preprod, separate from the standing Grok bot. | **Cross-vendor review (Claude + Grok) required before merge** (identity + chain + payments). Ryan merges (repo gate only). Red-team pass per `docs/MORNING_PREPROD.md`. |
| **2.5** | **Remove or refactor every legacy hook in 1.10** (including the hardcoded Ed25519 `PnftDatum.owner` → `AuthScheme` successor policy + `BridgeToSuccessor`). Ship `AuthScheme`, `RotateOwnerKey` / `RotateDelegateKey` / `Migrate`, and the one-time rescue commitment, with Aiken property tests and **measured ExUnits and tx size**. WOTS+ `ScriptVerifier` stays R&D unless benchmarks fit. Legacy hooks to remove: founder keys, oracle-key sets, multisig, governance, steward gates. Build the immutable stake-weighted tally + successor-script registry (0.0). Lock reference scripts at an always-fail address. | Each refactor gets its own PR with an honesty block and cross-vendor review. A grep of deployed params shows no admin/founder/committee keys. |
| **3** | Native SLH-DSA / SPHINCS+ `ScriptVerifier` as an opt-in new script hash, **only after** Cardano L1 / Plutus adds post-quantum or hash-based witness or verify primitives (outside UltraLife's control). DID / VC / DNA-oracle layer (keyless or stake-bonded attesters, no fixed oracle keys) on top of 0.3 accounts and existing pNFTs (0.3.4), no re-onboarding. On-chain passkey authority R&D (C1/C4). External security audit of delegation, portal, and any Path 1B signer. | Audit report. Ryan signs the repo merge and one-time deployment tx, which gives him **no on-chain authority afterward**. No mainnet before Phases 0–2.5 are done with real preprod hashes. |

Standing rules for every phase: honesty block on every PR (Tested / CI / NOT verified). No invented tx, DNA, or evidence hashes. Secrets in env only. Ads stay off.

---

## Appendix: open questions for Ryan (route via UL Chief of Staff). Decide before deploy, because the rules are immutable after.

1. Should Ward pNFTs claim UBI? (`ubi.ak` allows any `level != Basic`.)
2. Which record is the residency source of truth: `PnftDatum.bioregion` or the `bioregion.ak` residency record?
3. Default caps for a preprod delegate (suggest: per-tx 50 ULTRA / 10 ADA, window 200 ULTRA / 25 ADA per 24h, `valid_until` 30 days, `max_fee_lovelace` 1 ADA).
4. Should `ReleasePayment` ever be delegated, or stay requester's own key + auto-release only?
5. Stake-consensus design: which stake counts (ULTRA, ADA delegated to bioregion pools, validator bond), quorum and threshold, and anti-concentration measures.
6. What replaces the fixed DNA-oracle key set for `Standard` without any privileged keys?
7. Should the rescue commitment be default-on for vaults above a size threshold, and what threshold?
