# Preprod provenance rehearsal harness (UP-5)

Runs `docs/PREPROD_TEST_PLAN.md` steps 1–3 (`pnft` unique-id mint, `provenance_anchor`
`OpenStream` → `Anchor` 0→1→2 → `RotateAuth` → `CloseStream`).

**It never signs.** It builds unsigned CBOR. The user's own wallet signs (CIP-30 or
`cardano-cli` on the user's machine). It refuses to run if `WALLET_SEED_PHRASE` is set, and it
refuses non-preprod addresses.

```bash
cd scripts/preprod-rehearsal && npm ci
node preprod-provenance-rehearsal.mjs --mode=dry-run       # params, hashes, sizes, min-ADA, Merkle self-tests
node preprod-provenance-rehearsal.mjs --mode=offline-sim   # full tx chain vs SYNTHETIC UTxOs + `aiken tx simulate`
node gen-provenance-vectors.mjs && (cd ../.. && aiken check -m "ultralife/provenance_vectors.{..}")
```

Live preprod (one step at a time; read-only provider access; output is an unsigned tx file):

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

Notes
- Each unsigned tx has a validity window of 3,500 slots (~58 min). Sign and submit inside it, or rebuild.
- Coin selection only uses ADA-only UTxOs without a reference script, so the pNFT and any
  reference-script UTxO at the same address are never spent as fee inputs.
- The leaf signer defaults to the owner's payment key hash. Pass `--leaf-signer-pkh` to use a separate key.
- Rehearsal leaves are synthetic (`ULP preprod rehearsal synthetic claim seq=k i=j (no PII)`); salts are
  derived so anyone can re-check the proofs.
- State (`deployment-preprod-rehearsal.json`) and unsigned tx files (`rehearsal-out/`) are gitignored.
  Real tx hashes go into `docs/PREPROD_TEST_PLAN.md` only after confirmation on preprod.
- Parameter profile: `rehearsal-params.preprod.json`. `records` / `memory` use `UNDECIDED` placeholders
  (28 zero bytes) for `token_policy` / `bioregion_policy`. Their hashes are rehearsal-only.
- Not built yet: `records` `MintAttest` / `AttestControl` / `RevokeAttest` and `memory` regression builders
  (test plan section 4), and the pNFT negative cases 2.3–2.6 as signed txs.
