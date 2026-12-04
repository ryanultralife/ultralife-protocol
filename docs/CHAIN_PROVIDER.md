# Chain provider: Koios by default, Blockfrost as an optional fallback

**Date:** 2026-12-04 (UP-6)
**Status:** code on `grok-bot/koios-provider`, PR open for review. Cross-vendor review required. Ryan signs merges.

## Why

Blockfrost announced it is shutting down. Quoted from the notice: preview closes December 15, 2026; preprod and IPFS close December 30, 2026; mainnet closes January 31, 2027. Existing keys keep working until each network's closing date, and the service is in maintenance mode (no new accounts).

## Decision

- **Koios is the default chain data provider** for `scripts/` (Mesh), `service/` (Lucid-Evolution builders, indexer) and `portal/` (`/api/receipt`). It is keyless on the public tier and needs no signup.
- One env switch selects the provider:

  | Variable | Values | Default | Notes |
  |---|---|---|---|
  | `CHAIN_PROVIDER` | `koios` \| `blockfrost` | `koios` | Unknown values fail fast with a clear error. |
  | `KOIOS_API_TOKEN` | Koios bearer token | unset | Optional. Only for higher rate limits (Koios registered "Free" tier). Env only, never logged. |
  | `KOIOS_URL` | base URL override | per-network Koios URL | Optional, e.g. a self-hosted mirror. |
  | `BLOCKFROST_API_KEY` / `BLOCKFROST_KEY` / `BLOCKFROST_PREPROD_API_KEY` | Blockfrost project key | unset | Only read when `CHAIN_PROVIDER=blockfrost`. |

- **Blockfrost stays only as an optional, env-selected fallback** (`CHAIN_PROVIDER=blockfrost`). It stops working on preprod on **2026-12-30**. Remove the Blockfrost branches and the `@blockfrost/blockfrost-js` dependency after that date (see "Removal plan").
- No new paid provider or account was added. Future swaps (self-hosted Ogmios + Kupo, Dolos as a Mini-Blockfrost drop-in, Demeter) would be one new env-selected branch in each factory; callers do not change.

## Where the switch lives

| Stack | File | What it returns |
|---|---|---|
| Mesh (`scripts/*.mjs`) | `scripts/lib/chain-provider.mjs` | A Mesh provider (`KoiosProvider` or `BlockfrostProvider`) plus `fetchBlockchainTip()`, `fetchCostModels()` (live Plutus cost models), `evaluateTx()` (Koios `/ogmios`) and `chainProviderName`. `hasChainProvider()` replaces the old "BLOCKFROST_API_KEY is set" gates. |
| Lucid-Evolution (`service/src/builder/index.ts`, `service/src/builder/work-auction.ts`, `service/src/builder/composable.ts`, `service/src/web/build.ts`, `service/src/scripts/deploy-reference-scripts.ts`, `service/src/scripts/seed-testnet.ts`) | `service/src/chain/lucid-providers.ts` | `@lucid-evolution/lucid` `Koios` (default) or `Blockfrost`. |
| Indexer (`service/src/indexer/index.ts`) | `service/src/chain/indexer-api.ts` | `ChainReadApi` with the three Blockfrost-shaped calls the indexer uses (`addressesUtxos`, `assetsAddresses`, `assetsPolicyByIdAll`), backed by Koios `address_utxos`, `asset_utxos`, `policy_asset_list`. |
| Rehearsal harness (`scripts/preprod-rehearsal/`) | same file | Keyless Koios unless `CHAIN_PROVIDER=blockfrost`. Previously it preferred Blockfrost whenever a Blockfrost key was present. |
| Portal `/api/receipt` | `portal/app/api/receipt/route.ts` | Koios first; Blockfrost tx-hash fallback only when `CHAIN_PROVIDER=blockfrost` and `BLOCKFROST_PREPROD_API_KEY` is set. Optional `KOIOS_API_TOKEN` header. |

## Known limitations

- **Resolved (UP-7, 2026-12-04, stacked on UP-6):** lucid-cardano 0.10 could not initialize with today's live protocol parameters (`Lucid.new` failed in CSL 11 with `CostModel operation 166 out of bounds. Max is 166`; live V1 cost model has 332 entries) and could not represent PlutusV3 reference scripts. `service/src/builder/index.ts`, `service/src/builder/work-auction.ts` and `service/src/scripts/seed-testnet.ts` now use Lucid-Evolution. The `lucid-cardano` dependency, its jest mock and the custom Koios adapter `service/src/chain/lucid-cardano-koios.ts` are removed.
- **Unsigned CBOR accessor:** Lucid-Evolution's `TxSignBuilder` has no `toString()`. `service/src/builder/unsigned-tx.ts` wraps it so `result.tx.toString()` still returns the unsigned CBOR hex for MCP tools (plus `toCBOR()` and `toHash()`).
- **Read-only payer:** Lucid-Evolution `complete()` needs a wallet for coin selection and change. `UltraLifeTxBuilder.selectPayer(address)` selects the address and its on-chain UTxOs without a signing key (same as `ComposableTxBuilder.selectPayer`). The MCP server does not call it, so MCP build tools that reach `complete()` still need a payer selected.
- **Plutus Data CBOR encoding:** Constr, list and bytes encodings are byte-identical between lucid-cardano 0.10.11 and Lucid-Evolution 0.5.5 in checked samples. Map encodings differ (definite-length map in lucid-cardano, indefinite-length in Lucid-Evolution); the migrated builders do not encode Plutus maps.
- **Reference scripts by out-ref (Koios):** Lucid-Evolution 0.5.5's Koios `utxosByOutRef` uses Koios `/tx_info`, which omits reference-script bytes, so `scriptRef` came back undefined. `service/src/chain/reference-scripts.ts` refills it from Koios `/utxo_info` (extended) for the builder's reference-script lookup. `utxosAt` already returns `scriptRef` (PlutusV3).
- **Pre-existing builder limits (not caused by this migration):** several `UltraLifeTxBuilder` methods put `generateId()` ids such as `offering_<hex>` into Plutus bytes fields via `fromHex`, which fails with `hex string expected` before a tx is built. `buildMintPnft` reaches evaluation through the V3 pNFT policy reference script, but the deployed preprod policy exits with an error for the builder's MintBasic datum/redeemer. `buildMintPnft` also computed `owner` from a bech32 substring; it now uses the address payment credential.
- **Submit through Koios was not exercised live** in this PR (no transaction was signed or submitted). Koios `/submittx` is wired in Mesh `KoiosProvider`, Lucid-Evolution `Koios` and the rehearsal harness.
- Koios `/ogmios` evaluation is reachable through the Mesh wrapper. A locally built **unsigned** plain-payment tx (no scripts, not signed, not submitted) evaluated successfully and returned `[]` (no redeemers). A Plutus-script evaluation through this path was not exercised; evaluating the already-confirmed Basic pNFT mint tx fails as expected because its inputs are spent (`Unknown transaction input (missing from UTxO set)`).
- Koios public tier limits (per koios.rest/tiers): 5,000 requests/day, 100 requests per 10 s burst per IP (HTTP 429 for ~60 s), 30 s query timeout. No rate limit was hit during this PR's checks.

## IPFS

No code in this repo uses Blockfrost IPFS (`rg -i 'ipfs.blockfrost'` finds nothing). `scripts/publish-ipfs.mjs` already supports Pinata, Web3.Storage, Infura, a local daemon, and public gateways. Nothing to switch. Any pinning choice that needs an account or payment is a Ryan spend decision.

## Removal plan (after 2026-12-30)

1. Delete the `blockfrost` branches in `scripts/lib/chain-provider.mjs`, `service/src/chain/*`, the rehearsal harness and portal `/api/receipt`.
2. Remove `@blockfrost/blockfrost-js` from `scripts/package.json` and `service/package.json`, and the Blockfrost jest mock in `service/`.
3. Drop `BLOCKFROST_*` from the `.env.example` files.
