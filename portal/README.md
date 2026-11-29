# UltraLife Protocol — Ownerless Thin Web Portal (UL)

Self-contained Next.js App Router companion for [ryanultralife/ultralife-protocol](https://github.com/ryanultralife/ultralife-protocol).

## Surfaces & Machine-Readable Endpoints

- `/` — Canonical Hub (400B ULTRA curve, 34 Aiken validators, honest Preprod status, copy-paste MCP setup)
- `/onboard` — WebAuthn / Passkey biometrics + RFC 6238 TOTP 2FA entry path
- `/sign` — CIP-30 wallet bridge (Eternl, Lace, Nami on Preprod) + Embedded Preprod Testnet Signer + Scoped Delegation Policy builder
- `/ubi` — `validators/ubi.ak` simulator & unsigned `ClaimUBI` builder (37d cycle, 3.7d window, 20 floor / 100 target / 500 cap, engagement ramp)
- `/bioregion` — 5 initial bioregions (`sierra_nevada` 73%, `pacific_northwest` 82%, `great_lakes` 72%, `gulf_coast` 69%, `sonoran_desert` 63%) + autonomous charter builder (10 Verified residents + stake/pool consensus, starts at 50%)
- `/receipt` & `/receipt/[id]` — Read-only Preprod Koios / Cardanoscan receipt viewer
- `/llms.txt`, `/llms-full.txt`, `GET /api/spec` — Super LLM-friendly machine discovery

## Local Run & New Vercel Project Deploy

```bash
# Place App.jsx (from Canvas Code tab) next to setup-ul-portal.mjs, then:
node setup-ul-portal.mjs
cp .env.example .env.local
npm install
npm run typecheck
npm run dev
```

Deploy strictly to a **new** Vercel project (never `ultralife-trades-platform`). Zero founder, admin, governance, or steward keys exist anywhere in this protocol.
