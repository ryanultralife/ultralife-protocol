# Preprod rehearsal & adversarial simulation harness

Runs `docs/PREPROD_TEST_PLAN.md` steps 1–4 locally (and builds unsigned CBOR for live preprod steps 1–3):
- `preprod-provenance-rehearsal.mjs`: `pnft` unique-id mint + `provenance_anchor` (`OpenStream` → `Anchor` 0→1→2 → `RotateAuth` → `CloseStream`).
- `rehearsal-records-memory.mjs`: `pnft` tx-level negative cases (§2.3–2.6) + `records` (`MintAttest`, `AttestControl`, `RevokeAttest`, `CreateRecord`/`MintRow`, `PostMerkleRoot`, datum-only `AvatarStats`) and `memory` (`RecordInterpretation`, `MarkEmergence`, `Archive`) (§4.1–4.10).
- `chaos-adversarial-sim.mjs`: 25-case tx-level adversarial/chaos simulation suite across `pnft`, `provenance_anchor`, `records`, and `memory`.

**None of these scripts sign.** They build unsigned CBOR only. The user's own wallet signs (CIP-30 or
`cardano-cli` on the user's machine). Every script refuses to run if `WALLET_SEED_PHRASE` is set, and
refuses non-preprod addresses / `NETWORK=mainnet`.

```bash
cd scripts/preprod-rehearsal && npm ci
node preprod-provenance-rehearsal.mjs --mode=dry-run         # params, hashes, sizes, min-ADA, Merkle self-tests (27/27)
node preprod-provenance-rehearsal.mjs --mode=offline-sim     # pnft + provenance_anchor vs SYNTHETIC UTxOs + aiken tx simulate (25/25)
node rehearsal-records-memory.mjs --mode=offline-sim         # §2.3–2.6 pnft negatives + §4.1–4.10 records/memory vs SYNTHETIC UTxOs (27/27)
node chaos-adversarial-sim.mjs --mode=offline-sim            # 25-case chaos/adversarial suite across pnft, provenance_anchor, records, memory
node gen-provenance-vectors.mjs && (cd ../.. && aiken check -m "ultralife/provenance_vectors.{..}")
```

Or run all local offline suites together:

```bash
cd scripts/preprod-rehearsal && npm run sim-all
```

Live preprod (steps 1–3, one step at a time; read-only provider access; output is an unsigned tx file):

```bash
# Provider: keyless Koios by default. Blockfrost only if CHAIN_PROVIDER=blockfrost and BLOCKFROST_API_KEY is set (env only, never in git). Blockfrost preprod closes 2026-12-30.
node preprod-provenance-rehearsal.mjs --mode=build-unsigned --step mint-pnft   --address addr_test1...
node preprod-provenance-rehearsal.mjs --mode=submit --unsigned rehearsal-out/<file> --witness <cip30-witness.hex>
#   or: --mode=submit --signed-cbor <full signed tx, raw hex or cardano-cli envelope>
node preprod-provenance-rehearsal.mjs --mode=build-unsigned --step open-stream --address addr_test1... [--delegate-pkh <28B>]
node preprod-provenance-rehearsal.mjs --mode=build-unsigned --step anchor      --address addr_test1...            # seq 0→1
node preprod-provenance-rehearsal.mjs --mode=build-unsigned --step anchor      --address addr_test1... --signer-pkh <delegate>  # seq 1→2
node preprod-provenance-rehearsal.mjs --mode=build-unsigned --step rotate-auth --address addr_test1... --new-leaf-signer-pkh <28B>
node preprod-provenance-rehearsal.mjs --mode=build-unsigned --step close-stream --address addr_test1...
# Optional reference scripts (one big script per tx; they do not fit together):
node preprod-provenance-rehearsal.mjs --mode=build-unsigned --step deploy-refs --scripts pnft_policy --address addr_test1...
```

## Honesty & status

- **Built and verified offline (`aiken tx simulate` against synthetic UTxOs):**
  - `pnft` `MintBasic` positive + negative cases §2.3–2.6 (caller-chosen name, quantity 2, extra asset name, datum `pnft_id` mismatch, `dna_hash = Some(...)`).
  - `provenance_anchor` full lifecycle (`OpenStream`, `Anchor` owner/delegate, `RotateAuth`, `CloseStream`/`BurnStream`) + negative cases.
  - `records` §4.1–4.8 (`MintAttest`, `AttestControl`, `RevokeAttest`, `CreateRecord`/`MintRow`, `PostMerkleRoot`, datum-only `Attest`/`AvatarStats` rejections) — **rehearsal-only applied hash**.
  - `memory` §4.9–4.10 (`RecordInterpretation`, `MarkEmergence`, `Archive`) — **rehearsal-only applied hash**.
  - 25-case chaos/adversarial suite (`chaos-adversarial-sim.mjs`): 19 defenses held; 6 concrete validator findings reproduced below.
- **NOT verified (remains open):**
  - **Zero live preprod signed transactions** have been submitted or confirmed. All ExUnits and sizes from `--mode=offline-sim` are local synthetic measurements only.
  - **`records` and `memory` script hashes are REHEARSAL-ONLY**: `rehearsal-params.preprod.json` uses `UNDECIDED` placeholders (28 zero bytes) for `token_policy` and `bioregion_policy`. Their hashes are NOT deployed preprod scripts and will change once those params are decided.
  - **Mainnet** is out of scope (requires real preprod bid→escrow→evidence→pay tx hashes, cross-vendor review, and owner sign-off).

## Chaos suite findings (reproduced via `aiken tx simulate`)

Running `node chaos-adversarial-sim.mjs --mode=offline-sim` surfaces 6 concrete protocol findings on the current compiled Plutus V3 validators (19 other adversarial attacks are rejected at phase-2 as expected):

| ID | Validator | Severity | Location | Summary |
|---|---|---|---|---|
| `CHAOS-MEM-02` | `memory` | **CRITICAL** | `validators/memory.ak:79-99` | `RecordInterpretation` is a spend handler that never checks `datum == None`. Any authentic pNFT holder can spend and wipe another user's live `InterpretationDatum` UTxO and drain its locked ADA. |
| `CHAOS-REC-06` | `records` | **HIGH** | `validators/records.ak:752-764` | `verify_token_spend` only checks that some tx input carries `qty > 0` of `config.token_policy`. Spending a native token from a pubkey address does not execute its policy, so any holder of 1 token can self-spend it and mint arbitrary `ROW`-authenticated `TransactionRecord` rows (e.g. 1T fake Labor volume) with fabricated pNFTs and no token-validator execution. |
| `CHAOS-MEM-01` | `memory` | **HIGH** | `validators/memory.ak:242-278` | `verify_fee` accepts 1 token sent to any output (including attacker's own change) and ignores `config.resonance_pool`; `verify_new_datum` does not check output address == `own_cred`, `resonance == 0`, or `interpreter == Individual`. |
| `CHAOS-MEM-03` | `memory` | **HIGH** | `validators/memory.ak:100-113, 281-296` | `Resonate` / `verify_resonance` does not check output address == `own_cred`, `single_own_input`, or preservation of `content_hash`, `interpreter`, `interpreter_id`, `created_at`, or `cycle`. |
| `CHAOS-MEM-04` | `memory` | **MEDIUM/HIGH** | `validators/memory.ak:128-137`, `lib/ultralife/prc37.ak:18,43,141` | Reproduces gap G3 live: Plutus V3 validity bounds are POSIX ms while `cycle_slots = 3_196_800` is in seconds, so a 37-day cycle elapses in 53.3 minutes and `vitality_decay_per_cycle = 1000` drops `initial_vitality = 100` to `0` (archivable in 54 minutes). |
| `CHAOS-PNFT-04` | `pnft` | **LOW/MEDIUM** | `validators/pnft.ak:707-720` | `verify_basic_datum` enforces `pnft_id`, `owner`, `level == Basic`, `bioregion == None`, `dna_hash == None`, but leaves `guardian`, `ward_since`, `upgraded_at`, `consumer_impact`, `nutrition_profile`, and `created_at` unconstrained on Basic mint. |

## Operational notes
- Each unsigned tx has a validity window of 3,500 slots (~58 min). Sign and submit inside it, or rebuild.
- Coin selection only uses ADA-only UTxOs without a reference script, so the pNFT and any reference-script UTxO at the same address are never spent as fee inputs.
- The leaf signer defaults to the owner's payment key hash. Pass `--leaf-signer-pkh` to use a separate key.
- Rehearsal leaves are synthetic (`ULP preprod rehearsal synthetic claim seq=k i=j (no PII)`); salts are derived so anyone can re-check the proofs.
- State (`deployment-preprod-rehearsal.json`) and unsigned tx files (`rehearsal-out/`) are gitignored. Real tx hashes go into `docs/PREPROD_TEST_PLAN.md` only after confirmation on preprod.
