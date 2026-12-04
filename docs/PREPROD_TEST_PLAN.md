# Preprod Deployment & End-to-End Test Plan (UP-4)

Prepared 2026-11-29 (PT) on branch `grok-bot/predeploy-hardening-r2`, after Ryan's "Que and complete. Let's move to testing."

## Honesty status (read first)

| Item | Status |
|------|--------|
| Executed | **Nothing in this plan has been executed.** No step below has run on preprod. |
| Tx hashes | **None.** Every hash, script hash, ExUnits, size, and min-ADA cell is blank until a real preprod tx exists. Never fill a cell from an estimate. |
| Code under test | `main` + this branch (pre-deploy hardening r2). Unit-tested with `aiken check` only (see the PR honesty block). |
| Signing | Agents build **unsigned CBOR only**. The user's own wallet signs (CIP-30 in the portal `/sign`, or `cardano-cli` on the user's machine). `WALLET_SEED_PHRASE` never goes on an agent box. |
| Mainnet | Out of scope. Mainnet still needs real preprod bid → escrow → evidence → pay hashes, cross-vendor review, and Ryan's sign-off. |

## 0. Prerequisites

| # | Prerequisite | Owner | Status |
|---|--------------|-------|--------|
| P1 | Chain provider: **Koios** by default (keyless, no signup). Blockfrost is an optional fallback (`CHAIN_PROVIDER=blockfrost`) and its preprod service closes 2026-12-30, so no Blockfrost key is needed. | — | done (Koios default, UP-6) |
| P2 | Funded preprod wallet (tADA from the Cardano testnet faucet). Rough budget, **estimate only**: ~150 tADA for reference-script UTxOs + ~30 tADA for rehearsal txs and collateral. | Ryan | not done |
| P3 | Second funded preprod wallet for negative tests (stranger / stale-key role) and the `recovery.ak` `k_new` role. | Ryan | not done |
| P4 | Signing path: CIP-30 wallet (Eternl / Lace) on preprod via portal `/sign`, **or** `cardano-cli transaction sign` on Ryan's own machine with keys that never leave it. | Ryan | not done |
| P5 | Parameter ceremony (new hashes; see 1.1). The existing `scripts/apply-testnet-params.mjs` and `scripts/deploy-references.mjs` read `WALLET_SEED_PHRASE` and sign locally. They may only run on Ryan's own machine, or be replaced by an unsigned-CBOR deploy builder (gap G1). | Ryan / protocol lane | gap |
| P6 | Unsigned builders for the rehearsal txs (gap G2): `MintBasic` (service `buildMintPnft` exists, seed-derived; not run on chain), `OpenStream` / `Anchor` / `RotateAuth` / `CloseStream`, records `MintAttest` / `AttestControl` / `RevokeAttest`, and an off-chain Merkle + inclusion-proof library matching the byte layouts in `docs/PROVENANCE_ROLLUP_SPEC.md`. | protocol lane | gap |
| P7 | This PR merged by Ryan (Ryan signs merges). Deploy only from the merged `main` commit; record its SHA. | Ryan | not done |

Known gaps this plan depends on:
- **G1** No unsigned deploy path for reference scripts and parameter application.
- **G2** No unsigned builders for provenance streams or records `ATTEST` rows; no TS Merkle / proof library yet.
- **G3** Time units: Plutus V3 validity ranges are POSIX **milliseconds**. The new bound is 3,600,000 ms (3600 slots × 1 s). `prc37` cycle math (`cycle_slots = 3_196_800`) is in seconds/slots but is fed millisecond values by `records.ak` / `memory.ak` (pre-existing, not changed here). Record the observed cycle number on preprod and flag it.

## 1. Deploy updated reference scripts

### 1.1 Parameter order (hashes change; nothing reuses old preprod hashes)

`pnft.ak` changed, so the pNFT policy hash changes, and every script parameterized by it changes too:

1. `pnft_policy(PnftConfig)` and `pnft_spend(PnftConfig)` → new **pNFT policy id**.
2. `provenance_anchor(pnft_policy)` → new script hash (= stream state-token policy).
3. `records(RecordsConfig { token_policy, pnft_policy, bioregion_policy })` → new script hash (= `ATTEST` / `ROW` token policy).
4. `memory(MemoryConfig { …, pnft_policy, … })` → new hash.
5. Consumers parameterized by the records hash, if exercised later: `isotope(records_script)`, `ubi(records_contract)`, `work_auction(records_contract)`.

The existing preprod Basic pNFT (`pnft_ml361rj3_dcb6eb37787234c8`, policy `7c9f5578…71fc`) was minted under the **old** policy. It is not valid under the new one. The rehearsal mints a fresh Basic pNFT (step 2).

### 1.2 Record table (fill only from real txs)

| Script | Params (hex) | Script hash | Ref-script tx hash | Ref UTxO | Script size (bytes) |
|--------|--------------|-------------|--------------------|----------|---------------------|
| `pnft_policy` | | | | | |
| `pnft_spend` | | | | | |
| `provenance_anchor` | | | | | |
| `records` | | | | | |
| `memory` | | | | | |

Check: each script hash recomputed locally from `plutus.json` + params equals the on-chain reference-script hash.

## 2. `pnft.ak` unique `pnft_id` mint gate

Rule under test: `pnft_id = "pn" (0x706e) ‖ seed.tx_id[0..28] ‖ u16be(seed.output_index)`; the seed must be spent; exactly one token with that name; datum `pnft_id` matches; owner signs; pNFT lands at the owner's own address; `Basic`, `dna_hash = None`.

| # | Case | Expected | Tx hash | ExUnits (mem / cpu) | Size | Min-ADA | Result |
|---|------|----------|---------|---------------------|------|---------|--------|
| 2.1 | `MintBasic { owner, seed }` with a fresh ADA-only seed UTxO (service `buildMintPnft`, user signs) | accepted; asset name = derived id | | | | | |
| 2.2 | Same seed again (already spent) | rejected by ledger (input gone) | n/a | | | | |
| 2.3 | Caller-chosen name (e.g. reuse 2.1's name with a different seed) | script failure (phase-2) | | | | | |
| 2.4 | Mint quantity 2, or a second asset name | script failure | | | | | |
| 2.5 | Datum `pnft_id` ≠ minted name | script failure | | | | | |
| 2.6 | `dna_hash = Some(…)` on a Basic mint | script failure (no fake DNA) | | | | | |

Negative cases: build with collateral you can afford to lose, or evaluate with `cardano-cli transaction build` / Ogmios `evaluateTx` and record the evaluation error **instead** of submitting. Write "evaluated, not submitted" in Result.

## 3. `provenance_anchor.ak` full lifecycle (with the step-2 Basic pNFT)

The pNFT UTxO is attached as a **reference input** in every step.

| # | Step | Expected | Tx hash | ExUnits | Size | Min-ADA (head) | Result |
|---|------|----------|---------|---------|------|----------------|--------|
| 3.1 | `OpenStream { pnft_id, Lineage, seed }`, empty stream (`leaf_count 0`, `empty_root`) | head at script with ADA + 1 state token; `stream_id` = spec layout | | | | | |
| 3.2 | Off-chain: recompute `stream_id` from `(pnft_id, domain_tag, seed)` with the spec bytes | equals the minted asset name | n/a | | | | |
| 3.3 | `Anchor` seq 0 → 1 (synthetic, non-PII leaves; salted) | `seq 1`, `prev_root = empty_root`, `prev_anchor` = 3.1 head | | | | | |
| 3.4 | Off-chain: inclusion proof for one leaf of batch 1 verifies against the seq-1 root; tampered leaf / sibling / wrong index fail | verify true / false as expected | n/a | | | | |
| 3.5 | `Anchor` seq 1 → 2 by the stream **delegate** | accepted; delegate cannot `RotateAuth` / `CloseStream` | | | | | |
| 3.6 | `RotateAuth` (owner): new `leaf_signer` + new delegate | `seq` unchanged (2); `prev_anchor` updated | | | | | |
| 3.7 | Off-chain verifier rule: batch-2 leaves verify against the `leaf_signer` of the 3.5 head (the Anchor that made seq 2), not the 3.6 head | as specified | n/a | | | | |
| 3.8 | Negative: `CloseStream` signed by a stranger / by the delegate | script failure | | | | | |
| 3.9 | Negative: `CloseStream` without the pNFT reference input | script failure | | | | | |
| 3.10 | `CloseStream` by the current pNFT owner, state token burned (`BurnStream`) | head spent; token supply 0; history stays on chain | | | | | |

Optional recovery race (needs a working `recovery.ak` owner-rotation builder; **not built**): rotate `PnftDatum.owner` k_old → k_new, then confirm `CloseStream` signed by k_old fails, and `RotateAuth` + `CloseStream` by k_new succeed. Recommended wallet behaviour: bundle `RotateAuth` into the recovery tx.

## 4. `records.ak` / `memory.ak` security regression on preprod

| # | Check | Expected | Tx hash / eval | Result |
|---|-------|----------|----------------|--------|
| 4.1 | `MintAttest` (issuer signs, `expiry_slot` > window hi, validity window ≤ 1 h) | one live `Attest` row with 1 `ATTEST` token | | |
| 4.2 | `AttestControl` with validity range wider than 1 h (e.g. lo = 0) | script failure | | |
| 4.3 | `AttestControl` with `expiry_slot` ≤ window hi | script failure | | |
| 4.4 | Pay an `Attest` datum straight to the records address (no token), then reference it from a restricted isotope `Produce` / work_auction `VerifyWork` | ignored by consumers (control check fails) | | |
| 4.5 | `RevokeAttest` by issuer (burn −1) / by stranger | accepted / script failure | | |
| 4.6 | `PostMerkleRoot` on any row | script failure ("deprecated: use provenance_anchor Anchor") | | |
| 4.7 | `CreateRecord` minting 1 `ROW` onto the Record row; same without the `ROW` mint | accepted / script failure | | |
| 4.8 | UBI engagement read from a datum-only `AvatarStats` row (no `ROW` token) | treated as no stats (floor only) | eval | |
| 4.9 | `memory` `RecordInterpretation` with a forged pNFT (datum, no policy token) / with an unbounded validity range | script failure / script failure | | |
| 4.10 | `memory` `MarkEmergence` with a tampered continuing datum; `Archive` by a stranger | script failure / script failure | | |

## 5. Bridge to the `work_auction` labor loop

Target: real preprod **bid → escrow → evidence → pay** tx hashes (the mainnet gate).

- **Blocked by design today:** `work_auction` requires `can_transact` (`level != Basic`). The step-2 pNFT is `Basic`, so it **cannot** post, bid, or escrow. `Standard` needs a real DNA-verification path with oracle attestations; that path is **spec only and not offered**. No fake DNA, no fake upgrade.
- What can run now with a Basic pNFT: steps 2–4 above, plus refusal checks (a Basic pNFT's `CreateRequest` / `SubmitBid` must be rejected).
- `VerifyWork` no longer takes attestations from its redeemer; restricted (non-`Unrestricted`) jobs need a live `ATTEST` row from 4.1 as a reference input. Unrestricted trades jobs need none.
- Decision for Ryan before the labor loop: which non-Basic upgrade path is acceptable on preprod (e.g. a clearly labeled preprod-only test oracle set). Until that is decided and built, the labor-loop rehearsal stays blocked and must be reported as blocked.

## 6. Reporting

For every executed step, post in the PR / `NOTES.md`: date and time (PT), network (preprod), tx hash, script hash used, ExUnits from the node's evaluation, tx size, min-ADA, and pass / fail. Cells with no real tx stay blank.

## 7. UP-5 harness status (2026-11-29 PT, from `main` `c33715fd`)

Harness: `scripts/preprod-rehearsal/` (README there). **Still nothing executed on preprod. No tx hashes.**

### 7.1 Parameter application (local, `aiken blueprint apply`, Aiken v1.1.23)

`plutus.json` rebuilt from `c33715fd` is byte-identical to the committed one. Each applied hash below
agrees three ways: Aiken blueprint, `aiken blueprint hash`, and JS `blake2b_224(0x03 || compiledCode)`.
Profile: `scripts/preprod-rehearsal/rehearsal-params.preprod.json`.

| Order | Script | Param (CBOR) | Unapplied hash / bytes | Applied hash | Applied bytes |
|---|---|---|---|---|---|
| 1 | `pnft_policy` | `PnftConfig { #"", [], 1 }` = `d8799f408001ff` | `238f9029…b88c` / 9,969 | `9e0b09f3adc01c20244ad0815d0ee0e1ae1c7ce579ced42d29361d12` | 9,981 |
| 1 | `pnft_spend` | same | `d0364f2b…b5d8` / 1,232 | `e5ee7e9f0c70df3a5e8646fed3a404b9cbf33f1cd28c532f5b874f28` | 1,244 |
| 2 | `provenance_anchor` | `pnft_policy` hash | `f205dcf2…5b4d` / 8,156 | `0ebc2e588bed2bd4ff8f0334888ea8b24e99750520fc6f3427137bb7` | 8,191 |
| 3 | `records` | `{ UNDECIDED, pnft_policy, UNDECIDED }` | `99f763fa…9dba` / 12,877 | `115679cd…ab6f` (rehearsal-only) | 12,975 |
| 4 | `memory` | `{ UNDECIDED, "", pnft_policy, 100, #"" }` | `2e07160e…d6dc` / 5,540 | `9ffb9ff7…47af` (rehearsal-only) | 5,613 |

- `dna_oracle = []`, `oracle_threshold = 1`: no `UpgradeStandard` is possible under this policy. Intended. No DNA oracle.
- `bioregion_registry = #""`: a real value is circular (bioregion takes `pnft_policy`). `MintBasic` does not read it.
- `records.token_policy` needs a one-shot `token.token_policy(GenesisConfig { genesis_utxo, … })`, and
  `records.bioregion_policy` needs a deployed bioregion. Until decided, `records` / `memory` hashes are rehearsal-only.

### 7.2 Min-ADA (computed with CSL from live preprod `coinsPerUTxOByte = 4310`, read via Koios; not on chain)

| UTxO | Min-ADA |
|---|---|
| ref script `pnft_policy` | 44.030960 tADA |
| ref script `pnft_spend` | 6.374490 tADA |
| ref script `provenance_anchor` | 36.316060 tADA |
| ref script `records` | 56.935100 tADA |
| ref script `memory` | 25.204880 tADA |
| all five ref scripts | 168.861490 tADA |
| stream head (seq 2, delegate set) | 2.525660 tADA |
| Basic pNFT UTxO | 1.736930 tADA |

`pnft_policy` + `provenance_anchor` (18,172 B) do not fit one tx (`maxTxSize` 16,384). One big script per deploy tx.
The rehearsal can also attach scripts inline (no reference deploy needed for steps 2–3).

### 7.3 Off-chain parity and local simulation

- `lib/ultralife/provenance_vectors.ak` (generated): 18/18 Aiken tests pin the JS `leaf_hash`, `node_hash`,
  Merkle root and proofs, `derive_stream_id`, `pnft_id`, and Plutus-Data CBOR of `AnchorDatum`, `PnftDatum`,
  and the redeemers to the on-chain code. Full `aiken check`: 291/291.
- `--mode=dry-run`: 27/27 checks (hashes, sizes, min-ADA, seq 1 / seq 2 proofs, tamper / wrong-index / cross-batch rejections).
- `--mode=offline-sim`: 25/25. Every tx built by the same code as the live path, against **synthetic** UTxOs, evaluated by
  `aiken tx simulate` with the preprod slot config and live preprod cost models. Local numbers, not preprod measurements:

| Step | Unsigned size | ExUnits (mem / cpu) |
|---|---|---|
| `MintBasic` (inline script) | 10,620 B | 234,691 / 78,674,448 |
| `OpenStream` (inline) | 9,015 B | 455,311 / 169,098,405 |
| `Anchor` 0→1 (owner) | 9,023 B | 496,394 / 170,659,405 |
| `Anchor` 1→2 (delegate) | 9,023 B | 512,320 / 176,198,133 |
| `RotateAuth` (owner) | 9,087 B | 433,940 / 146,061,624 |
| `CloseStream` + `BurnStream` | 8,602 B | 219,764 / 68,376,089 + 44,762 / 12,484,803 |
| NEG `RotateAuth` by delegate | — | script failure (expected) |
| NEG `CloseStream` by stranger | — | script failure (expected) |

One vkey witness adds 106 B. With reference scripts, each tx drops by roughly the script size.

### 7.4 Gaps now

- G1: closed for reference scripts (`--step deploy-refs`, unsigned). Parameter application runs locally with the Aiken CLI.
- G2: closed for `MintBasic` and the provenance lifecycle plus the Merkle / proof library. **Open** for `records` / `memory` (section 4).
- P1: Koios is the default provider (`CHAIN_PROVIDER=koios`); Blockfrost is only used if `CHAIN_PROVIDER=blockfrost` (preprod closes 2026-12-30). Koios reads and Ogmios evaluation were exercised (see PR); Koios submit has not been exercised yet.
