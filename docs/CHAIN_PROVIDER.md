# Chain provider: Koios by default, Blockfrost as an optional fallback

**Date:** 2026-12-04 (UP-6)
**Status:** code on `grok-bot/koios-provider`, PR open for review. Cross-vendor review required. Ryan signs merges.

## Why

Blockfrost announced it is shutting down. Quoted from the notice: preview closes December 15, 2026; preprod and IPFS close December 30, 2026; mainnet closes January 31, 2027. Existing keys keep working until each network's closing date, and the service is in maintenance mode (no new accounts).

## Decision

- **Koios is the default chain data provider** for `scripts/` (Mesh), `service/` (Lucid-Evolution and lucid-cardano builders, indexer) and `portal/` (`/api/receipt`). It is keyless on the public tier and needs no signup.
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
| Lucid-Evolution (`service/src/builder/composable.ts`, `service/src/web/build.ts`, `service/src/scripts/deploy-reference-scripts.ts`) | `service/src/chain/lucid-providers.ts` | `@lucid-evolution/lucid` `Koios` (default) or `Blockfrost`. |
| lucid-cardano (`service/src/builder/index.ts`, `service/src/scripts/seed-testnet.ts`) | `service/src/chain/lucid-cardano-koios.ts`, `service/src/chain/lucid-providers.ts` | A Koios implementation of lucid-cardano's `Provider` interface (lucid-cardano 0.10 ships no Koios provider), or lucid-cardano `Blockfrost`. |
| Indexer (`service/src/indexer/index.ts`) | `service/src/chain/indexer-api.ts` | `ChainReadApi` with the three Blockfrost-shaped calls the indexer uses (`addressesUtxos`, `assetsAddresses`, `assetsPolicyByIdAll`), backed by Koios `address_utxos`, `asset_utxos`, `policy_asset_list`. |
| Rehearsal harness (`scripts/preprod-rehearsal/`) | same file | Keyless Koios unless `CHAIN_PROVIDER=blockfrost`. Previously it preferred Blockfrost whenever a Blockfrost key was present. |
| Portal `/api/receipt` | `portal/app/api/receipt/route.ts` | Koios first; Blockfrost tx-hash fallback only when `CHAIN_PROVIDER=blockfrost` and `BLOCKFROST_PREPROD_API_KEY` is set. Optional `KOIOS_API_TOKEN` header. |

## Known limitations

- **lucid-cardano 0.10 cannot initialize with today's live protocol parameters**, on any provider. `Lucid.new` builds cost models with CSL 11, which rejects the current-size V1 cost model (`CostModel operation 166 out of bounds. Max is 166`; live Koios returns 332 V1 entries). This predates this change and is not caused by Koios. The MCP server calls `builder.initialize()` on this lucid-cardano builder at startup when `LOCAL_MODE=false`. Suggested follow-up: move `service/src/builder/index.ts` to Lucid-Evolution (which initializes fine on Koios) or retire lucid-cardano.
- **lucid-cardano cannot represent PlutusV3 reference scripts** (its `Script` type is Native | PlutusV1 | PlutusV2). The Koios adapter returns such UTxOs without `scriptRef`, so balance/read queries work, but a tx that must spend through a V3 reference script cannot use that UTxO as the reference input in lucid-cardano. Lucid-Evolution handles V3 reference scripts.
- **Submit through Koios was not exercised live** in this PR (no transaction was signed or submitted). Koios `/submittx` is wired in Mesh `KoiosProvider`, Lucid-Evolution `Koios`, the lucid-cardano adapter and the rehearsal harness.
- Koios `/ogmios` evaluation is reachable through the Mesh wrapper. A locally built **unsigned** plain-payment tx (no scripts, not signed, not submitted) evaluated successfully and returned `[]` (no redeemers). A Plutus-script evaluation through this path was not exercised; evaluating the already-confirmed Basic pNFT mint tx fails as expected because its inputs are spent (`Unknown transaction input (missing from UTxO set)`).
- Koios public tier limits (per koios.rest/tiers): 5,000 requests/day, 100 requests per 10 s burst per IP (HTTP 429 for ~60 s), 30 s query timeout. No rate limit was hit during this PR's checks.

## IPFS

No code in this repo uses Blockfrost IPFS (`rg -i 'ipfs.blockfrost'` finds nothing). `scripts/publish-ipfs.mjs` already supports Pinata, Web3.Storage, Infura, a local daemon, and public gateways. Nothing to switch. Any pinning choice that needs an account or payment is a Ryan spend decision.

## Removal plan (after 2026-12-30)

1. Delete the `blockfrost` branches in `scripts/lib/chain-provider.mjs`, `service/src/chain/*`, the rehearsal harness and portal `/api/receipt`.
2. Remove `@blockfrost/blockfrost-js` from `scripts/package.json` and `service/package.json`, and the Blockfrost jest mock in `service/`.
3. Drop `BLOCKFROST_*` from the `.env.example` files.
