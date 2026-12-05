'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Shield,
  Terminal,
  FileText,
  Check,
  Copy,
  ExternalLink,
  Wallet,
  AlertTriangle,
  Search,
  Download,
  ArrowRight,
  RefreshCw,
  Info,
  Lock,
  Code2,
  CheckCircle2,
  XCircle,
  FolderGit2,
  Fingerprint,
  KeyRound,
  Coins,
  Globe2,
  Cpu,
  Sliders,
  Sparkles,
  Clock
} from 'lucide-react';

import { usePathname, useRouter } from 'next/navigation';

import { GIT_COMMIT_SHORT } from '@/lib/git-commit';

/**
 * PortalShell — Next.js client shell for the Gemini Canvas round-2 export.
 * The Canvas file was truncated mid-RepoKitExporter and had no root composer;
 * this module keeps every complete pass-2 surface and adds the ownerless
 * navigation shell (typed for strict `tsc`).
 */

export type PortalView =
  | 'hub'
  | 'onboard'
  | 'sign'
  | 'ubi'
  | 'bioregion'
  | 'receipt'
  | 'llms'
  | 'export';

export type PortalShellProps = {
  initialView?: PortalView;
  initialReceiptId?: string;
};

type Cip30Api = {
  getNetworkId: () => Promise<number>;
  getUsedAddresses: () => Promise<string[]>;
  getChangeAddress: () => Promise<string>;
  getBalance?: () => Promise<string>;
  getUtxos?: () => Promise<string[] | undefined>;
  signTx: (tx: string, partialSign?: boolean) => Promise<string>;
};

type Cip30Provider = {
  name?: string;
  apiVersion?: string;
  enable: () => Promise<Cip30Api>;
  isEnabled?: () => Promise<boolean>;
};

type DetectedWallet = {
  key: string;
  name: string;
  apiVersion?: string;
  preferred: boolean;
};

type EmbeddedSigner = {
  curve: string;
  keyPair: CryptoKeyPair;
  pubKeyHex: string;
  preprodAddrHex: string;
  signAlgo: { name: string; hash?: string };
};

type PnftPolicyCheck = {
  status: string;
  detail: string;
};

type ReceiptResult = Record<string, any>;

type AgentGuideKey = 'claude' | 'chatgpt' | 'grok' | 'gemini';

type OnboardingState = {
  handle?: string;
  totpSecret?: string;
  totpVerified?: boolean;
  passkeyRegistered?: boolean;
  passkeyMode?: string;
  credentialId?: string;
  lastAuthAt?: string;
  webCryptoKeyPair?: { privateKey: CryptoKey; publicKey?: CryptoKey } | null;
  [key: string]: any;
};

declare global {
  interface Window {
    cardano?: Record<string, Cip30Provider | undefined>;
  }
}

function errorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === 'object' && 'message' in err && typeof (err as { message: unknown }).message === 'string') {
    return (err as { message: string }).message;
  }
  return fallback;
}

/**
 * ============================================================================
 * ULTRALIFE PROTOCOL — CANONICAL CONSTANTS, OWNERLESS INVARIANTS & PREPROD DATA
 * Source of truth: ryanultralife/ultralife-protocol (commit from NEXT_PUBLIC_GIT_COMMIT).
 * Invariant: Zero founder, admin, governance, or steward keys anywhere.
 *            Self-running eUTxO protocol; consensus via stake/pool weight only.
 * ============================================================================
 */
const PROTOCOL_CONSTANTS = {
  name: 'UltraLife Protocol',
  shortName: 'UL',
  tagline: 'The bar for participation is: can you talk?',
  network: 'preprod',
  networkLabel: 'Cardano Preprod (Testnet)',
  statusLabel: 'Partial — Preprod Only (Not Mainnet)',
  lastVerifiedDate: '2026-09-18',
  lastVerifiedNote: 'Koios tip epoch 314, Conway era, block ~5,193,806',
  repoCommit: GIT_COMMIT_SHORT,
  githubRepoUrl: 'https://github.com/ryanultralife/ultralife-protocol',
  companionNodeUrl: 'https://github.com/ryanultralife/ultralife-node',
  rawLlmsTxtUrl:
    'https://raw.githubusercontent.com/ryanultralife/ultralife-protocol/main/llms.txt',
  koiosDefaultUrl: 'https://preprod.koios.rest',
  cardanoscanBaseUrl: 'https://preprod.cardanoscan.io',
  totalSupplyUltra: 400_000_000_000,
  bondingCurveFormula: 'price(n) = n / 400,000,000,000',
  validatorCount: 34,
  prc37CycleDays: 37,
  ubiClaimWindowDays: 3.7,
  ubiClaimWindowSlots: 319_680,
  differentiationNotice:
    'UltraLife Protocol is the open, ownerless, headless Cardano pNFT and labor-record protocol. UltraLife Trades is a separate, earlier operating business that will eventually roll natively into Protocol. This site is Protocol only.',
  verifiedMint: {
    pnftId: 'pnft_ml361rj3_dcb6eb37787234c8',
    did: 'did:ultralife:pnft_ml361rj3_dcb6eb37787234c8',
    level: 'Basic',
    policyId: '7c9f5578c7d5815c89af5d4f4635b2aa390e3ed06facdb3ecf9971fc',
    fingerprint: 'asset1zqpf9a550pddcwa3t0tzjwgmdjgc2jgx5ylaxm',
    txHash: '959f5ba634a5fc5f0d9072c4b26c78536f7ec130689489233a3aa9aff8bfe51d',
    mintedDisplay: '2026-01-31, 7:14 PM PT (2026-02-01T03:14:10Z)',
    blockHeight: 4379169,
    epoch: 268,
    explorerUrl:
      'https://preprod.cardanoscan.io/transaction/959f5ba634a5fc5f0d9072c4b26c78536f7ec130689489233a3aa9aff8bfe51d'
  }
};

/**
 * 35 Aiken PlutusV3 Validators on `main` (`validators/*.ak`).
 */
const VALIDATOR_CATALOG = [
  {
    group: 'Identity & Scoped Access',
    files: ['pnft.ak', 'recovery.ak', 'biometric.ak', 'access_control.ak']
  },
  {
    group: 'Token & Protocol Reserve',
    files: ['token.ak', 'treasury.ak', 'genesis.ak']
  },
  {
    group: 'Marketplace & Labor',
    files: ['marketplace.ak', 'work_auction.ak', 'lease.ak']
  },
  {
    group: 'Records & Memory',
    files: ['records.ak', 'registry.ak', 'memory.ak', 'provenance_anchor.ak']
  },
  {
    group: 'Bioregion & Land',
    files: ['bioregion.ak', 'land_rights.ak', 'commons.ak', 'oracle_bioregion.ak']
  },
  {
    group: 'Stake Consensus & UBI',
    files: ['stake_pool.ak', 'ubi.ak', 'governance.ak', 'ultralife_validator.ak']
  },
  {
    group: 'Impact & Remediation',
    files: [
      'impact.ak',
      'impact_market.ak',
      'asset_impact.ak',
      'remediation.ak',
      'preservation.ak',
      'oracle_impact.ak'
    ]
  },
  {
    group: 'Collectives, Care & L2',
    files: [
      'collective.ak',
      'care.ak',
      'energy.ak',
      'grants.ak',
      'isotope.ak',
      'spending_bucket.ak',
      'test_simple.ak'
    ]
  }
];

/**
 * Initial 5 Ecological Bioregions (`docs/BIOREGIONS.md` + Drive Bioregion Guide).
 * Zero admin/steward keys: health updates & region formation rely strictly on
 * ecological oracles + stake/pool consensus.
 */
const INITIAL_BIOREGIONS = [
  {
    id: 'sierra_nevada',
    name: 'Sierra Nevada',
    areaLabel: 'CA / NV Watersheds · 35.5–40.5°N, 122–117.5°W',
    biome: 'Montane Conifer Forest & Alpine Granite Watershed',
    healthPct: 73,
    healthBps: 7300,
    poolTicker: 'SNA',
    poolName: 'Sierra Nevada Pool Alpha',
    poolStakeUltra: 142_500,
    feePoolUltra: 18_400,
    feeSharePct: 50,
    verifiedResidents: 0,
    preprodBasicMints: 1,
    metrics: {
      atmosphere: 76,
      water: 71,
      land: 78,
      biology: 74,
      economy: 68,
      implementation: 70
    },
    notes:
      'Lead reference watershed in repo scripts (`register:pool:sierra-a`). High forest carbon storage; snowpack hydrology drives seasonal water index.'
  },
  {
    id: 'pacific_northwest',
    name: 'Pacific Northwest',
    areaLabel: 'OR / WA / BC Cascadia Coastal & Columbia Basins',
    biome: 'Temperate Rainforest, Salmonid Rivers & Fjord Estuaries',
    healthPct: 82,
    healthBps: 8200,
    poolTicker: 'PNW',
    poolName: 'Cascadia Watershed Pool',
    poolStakeUltra: 210_000,
    feePoolUltra: 24_900,
    feeSharePct: 50,
    verifiedResidents: 0,
    preprodBasicMints: 0,
    metrics: {
      atmosphere: 86,
      water: 85,
      land: 81,
      biology: 83,
      economy: 77,
      implementation: 78
    },
    notes:
      'Highest initial ecological baseline (82%) across canopy biomass, surface water volume, and renewable hydro-energy density.'
  },
  {
    id: 'great_lakes',
    name: 'Great Lakes',
    areaLabel: 'MI / WI / MN / ON Laurentian Freshwater Basin',
    biome: 'Inland Freshwater Seas, Boreal Transition & Mixed Hardwood',
    healthPct: 72,
    healthBps: 7200,
    poolTicker: 'GLK',
    poolName: 'Laurentian Basin Pool',
    poolStakeUltra: 128_000,
    feePoolUltra: 15_200,
    feeSharePct: 50,
    verifiedResidents: 0,
    preprodBasicMints: 0,
    metrics: {
      atmosphere: 73,
      water: 79,
      land: 70,
      biology: 69,
      economy: 71,
      implementation: 68
    },
    notes:
      'Holds ~21% of global surface freshwater; water circulation and nutrient runoff remediation dominate local impact accounting.'
  },
  {
    id: 'gulf_coast',
    name: 'Gulf Coast',
    areaLabel: 'TX – FL Coastal Plain, Bayou & Barrier Estuaries',
    biome: 'Subtropical Wetlands, Mangrove Marsh & River Deltas',
    healthPct: 69,
    healthBps: 6900,
    poolTicker: 'GLF',
    poolName: 'Gulf Estuary Pool',
    poolStakeUltra: 115_000,
    feePoolUltra: 14_100,
    feeSharePct: 55,
    verifiedResidents: 0,
    preprodBasicMints: 0,
    metrics: {
      atmosphere: 66,
      water: 67,
      land: 68,
      biology: 74,
      economy: 71,
      implementation: 67
    },
    notes:
      'High biological productivity and blue-carbon wetland potential balanced against storm-surge buffering and industrial remediation demand.'
  },
  {
    id: 'sonoran_desert',
    name: 'Sonoran Desert',
    areaLabel: 'AZ / CA / Sonora Arid Basin & Sky Islands',
    biome: 'Bimodal-Rain Saguaro Scrub, Arroyos & Riparian Corridors',
    healthPct: 63,
    healthBps: 6300,
    poolTicker: 'SON',
    poolName: 'Sonoran Aquifer Pool',
    poolStakeUltra: 96_000,
    feePoolUltra: 11_800,
    feeSharePct: 55,
    verifiedResidents: 0,
    preprodBasicMints: 0,
    metrics: {
      atmosphere: 74,
      water: 49,
      land: 64,
      biology: 68,
      economy: 62,
      implementation: 61
    },
    notes:
      'High solar energy abundance paired with acute aquifer recharge constraints; water-positive impact tokens carry high local weight.'
  }
];

/**
 * Identity Verification Levels (Ownerless: zero founder/admin/steward keys).
 */
const PNFT_IDENTITY_LEVELS = [
  {
    level: 'Basic',
    badge: 'Live on Preprod (CLI)',
    canTransact: false,
    canClaimUbi: false,
    requirement: 'Device passkey / CIP-30 wallet signature (no DNA proof)',
    summary:
      'Establishes non-transferable on-chain presence (`did:ultralife:<id>`). Cannot transact in ULTRA marketplace, bid on work auctions, or claim UBI.'
  },
  {
    level: 'Ward',
    badge: 'Spec / Validator',
    canTransact: false,
    canClaimUbi: false,
    requirement: 'Guardian-linked pNFT custody (dependents / minors)',
    summary:
      'Dependent identity linked to a Verified guardian pNFT; UBI allocations route to guardian-custodied spending buckets.'
  },
  {
    level: 'Standard',
    badge: 'Spec Only (Not Live)',
    canTransact: true,
    canClaimUbi: true,
    requirement:
      'Privacy-preserving DNA-marker hash (spec only, not live). ZK selective disclosure is Phase 3+ and is not built.',
    summary:
      'Unlocks full ULTRA settlement, work auctions, 50 ULTRA curve bootstrap grant (spec), and UBI eligibility once assigned to a bioregion. Once live, reputation and ratings are derived only from verifiable provenance, not from reviews.'
  },
  {
    level: 'Verified',
    badge: 'Spec Only (Not Live)',
    canTransact: true,
    canClaimUbi: true,
    requirement: 'Standard pNFT + active bioregion residency + stake/pool consensus attestation',
    summary:
      'Full bioregion residency: eligible to co-charter new bioregions (10 Verified residents + stake/pool consensus) and operate bioregion stake pools.'
  }
];

/**
 * ============================================================================
 * SUPER LLM-FRIENDLY DISCOVERY DOCUMENTS (`/llms.txt`, `/llms-full.txt`, `/api/spec`)
 * ============================================================================
 */
const CLEANED_LLMS_TXT = `# UltraLife Protocol (UL)

> The bar for participation is: can you talk?

Ownerless, self-running headless Cardano eUTxO protocol for non-transferable human identity (did:ultralife:<id>), ecological bioregion accounting, fee-funded UBI, and labor/marketplace settlement in ULTRA.

Canonical repo: https://github.com/ryanultralife/ultralife-protocol (commit ${GIT_COMMIT_SHORT})
Companion WASM rehearsal node: https://github.com/ryanultralife/ultralife-node
Network status: Cardano Preprod ONLY (Partial — 1 verified Basic pNFT mint; no mainnet; work_auction not live; public MCP URL not deployed yet)

## Machine-Readable Discovery Endpoints on This Portal
GET  /llms.txt         Concise agent bootstrap & MCP rules (text/plain)
GET  /llms-full.txt    Complete validator parameters, UBI math, bioregions & schemas (text/plain)
GET  /api/spec         Structured JSON protocol specification for agents & RAG (application/json)
GET  /api/receipt?q=   Read-only Preprod Koios receipt resolver (application/json)

## Intended Live-Node Reach (use raw GitHub llms.txt until a public node URL is deployed)
GET  /.well-known/agent-card.json
GET  /.well-known/did.json
POST /api/protocol     {"op":"tools/call","name":"<tool>","arguments":{}}
POST /api/mcp          JSON-RPC 2.0: initialize | tools/list | tools/call | resources/list | resources/read

## Non-Negotiable Protocol Rules for AI Agents
1. UNSIGNED CBOR ONLY: Agents read state and build unsigned transaction CBOR hex. The user signs in a CIP-30 wallet or passkey/Preprod signer. Never request, accept, or store seed phrases or private keys.
2. ZERO ADMIN / FOUNDER / GOVERNANCE / STEWARD KEYS: Protocol is ownerless and self-running. Genesis UTxO is reference-only (Upgrade = none). Consensus and thresholds operate strictly via stake/pool weight and immutable Aiken validators.
3. ONE HUMAN = ONE pNFT (did:ultralife:<id>): Non-transferable. Basic level cannot transact, bid, or claim UBI. Standard+ with bioregion residency required for economic loops and UBI.
4. SETTLEMENT IN ULTRA: Total supply 400,000,000,000 ULTRA on linear curve price(n) = n / 400e9. ADA is an abstracted L1 fee subsidy; never ask humans to manage ADA.
5. ONE-SHOT eUTxO: Each identity, listing, job, UBI claim, and stake pool is an independent UTxO. Do not batch unrelated state transitions.
6. ZERO PII ON CHAIN: Never put raw DNA, names, phone numbers, citizenship PDFs, or medical diagnoses into public datums.

## Unified MCP Tool Names
Read:     inspect_state, inspect_genesis, inspect_validators, inspect_pools, prove_seal, resolve_did, list_bioregions, get_bioregion
Identity: boot_node, create_wallet, mint_pnft
Market:   list_offering, buy_offering, list_job, bid_job
Staking:  register_pool, delegate_ultra, claim_pool_rewards, open_hydra, pool_verify
Ecology:  claim_ubi, record_impact, register_land

## Quick JSON-RPC / Protocol Call Examples
{"op":"tools/call","name":"inspect_state","arguments":{}}
{"op":"tools/call","name":"mint_pnft","arguments":{"bioregion":"sierra_nevada"}}
{"op":"tools/call","name":"delegate_ultra","arguments":{"pool":"SNA","amount":250}}
{"op":"tools/call","name":"claim_ubi","arguments":{"pnft":"did:ultralife:<id>","cycle":1}}
`;

const FULL_LLMS_TXT = `${CLEANED_LLMS_TXT}
---

# Extended Specification for Autonomous LLM & MCP Agents (/llms-full.txt)

## 1. Verified On-Chain Preprod State (Do Not Invent State)
- Network: Cardano Preprod (Testnet Network ID 0). Mainnet does NOT exist.
- Verified Basic pNFT ID: pnft_ml361rj3_dcb6eb37787234c8
- DID: did:ultralife:pnft_ml361rj3_dcb6eb37787234c8
- Policy ID: 7c9f5578c7d5815c89af5d4f4635b2aa390e3ed06facdb3ecf9971fc
- Policy status: STALE. Minted in Feb 2026 under an older pnft policy (MintBasic without a one-shot seed). The current pnft.ak is not deployed on preprod yet, so new Basic mints wait for a preprod redeploy. The pNFT above still exists on chain.
- CIP-14 Fingerprint: asset1zqpf9a550pddcwa3t0tzjwgmdjgc2jgx5ylaxm
- Mint Tx Hash: 959f5ba634a5fc5f0d9072c4b26c78536f7ec130689489233a3aa9aff8bfe51d
- Block: 4,379,169 | Epoch: 268 | Timestamp: 2026-02-01T03:14:10Z
- Honest Gaps: work_auction (bid-escrow-pay) has 0 live Preprod tx hashes; Standard DNA-marker hash upgrade is spec-only; ZK selective disclosure is Phase 3+ and is not built; CI on main runs Aiken v1.1.23 (matches aiken.toml; the earlier v1.1.21 pin mismatch was fixed in PR #23 and CI on 1eef2bb is green). provenance_anchor.ak is not deployed yet.

## 2. Tokenomics (Authoritative Repo Spec: 400B ULTRA)
- Max Supply: 400,000,000,000 ULTRA in a single deterministic linear bonding curve: price(n) = n / 400,000,000,000 USD-equivalent ($0 -> $1.00 at token 400B).
- Historical Note: Earlier research drafts explored an 800B dual-pool split; GitHub main (400B single curve + 100% fee-funded UBI) is authoritative.

## 3. UBI Contract Law (validators/ubi.ak)
- Cycle Cadence: 37-day PRC-37 ecological cycle.
- Claim Window: First 3.7 days of each 37-day cycle (319,680 Cardano slots). Unclaimed funds return to protocol reserve via CloseCycle.
- Funding Source: 100% funded from ULTRA transaction fees (zero inflation minting). Dynamic fee share starts at 50% and adjusts by +-5% within [30%, 70%] bounds to target 100 ULTRA/person.
- Payout Bounds: Survival floor = 20 ULTRA | Target = 100 ULTRA | Hard maximum = 500 ULTRA.
- Claimant Requirements: pNFT level MUST be Standard or Verified (level != Basic) AND bound to that bioregion; claimant signature required; max 1 claim per cycle.
- Engagement Ramp (AvatarCycleStats from prior 37-day cycle applied to variable share above 20 ULTRA floor):
  * 0 tx -> 0% variable share (20 ULTRA survival floor only)
  * 1 tx -> 25% variable share
  * 2 tx -> 50% variable share
  * 3 tx -> 70% variable share
  * 4 tx -> 85% variable share
  * >=5 tx AND >=2 unique counterparties -> 100% variable share (anti-wash rule: >=5 tx with <2 counterparties caps at 85%)
  * Formula: payout = min(500, 20 + round(max(0, perResidentPoolShare - 20) * rampPct))

## 4. Bioregions & Ownerless Consensus (validators/bioregion.ak & stake_pool.ak)
- Initial 5 Bioregions:
  1. sierra_nevada (73% health / 7300 bps | pool SNA)
  2. pacific_northwest (82% health / 8200 bps | pool PNW)
  3. great_lakes (72% health / 7200 bps | pool GLK)
  4. gulf_coast (69% health / 6900 bps | pool GLF)
  5. sonoran_desert (63% health / 6300 bps | pool SON)
- 6 Ecological Index Weights: Atmosphere 20%, Water 20%, Land 15%, Biology 15%, Economy 20%, Implementation 10%.
- New Bioregion Formation: Autonomous charter by >=10 Verified resident pNFTs + stake/pool consensus threshold (zero admin/steward keys); initializes at 50% (5000 bps) health.
- Stake Pools & Delegation:
  * Bioregion Stake Pool registration minimum: 10,000 ULTRA + stake/pool consensus.
  * UVN Validator Node minimum: 100,000 ULTRA.
  * Credit Underwriting: ~50% of combined bioregion pool stake backs local ecological/project credit capacity.
  * Epoch Reward Distribution: 83% delegators, 10% local bioregion reinvestment, 5% protocol reserve, 2% pool operator.

## 5. Scoped Agent Delegation & Portal Signer Bridge (/sign)
- Agents construct a Scoped Delegation Policy (maxUltraPerCycle, allowedTools, expirySlot, targetPoolTicker) and serialize an unsigned transaction CBOR hex.
- The human reviews and signs in /sign via CIP-30 (Eternl, Lace, Nami on Preprod) or the portal's non-exportable WebCrypto Preprod Testnet Signer.

## 6. Complete 35 Aiken Validators Catalog (validators/*.ak)
pnft.ak, recovery.ak, biometric.ak, access_control.ak, token.ak, treasury.ak, genesis.ak, marketplace.ak, work_auction.ak, lease.ak, records.ak, registry.ak, memory.ak, bioregion.ak, land_rights.ak, commons.ak, oracle_bioregion.ak, stake_pool.ak, ubi.ak, governance.ak, ultralife_validator.ak, impact.ak, impact_market.ak, asset_impact.ak, remediation.ak, preservation.ak, oracle_impact.ak, collective.ak, care.ak, energy.ak, grants.ak, isotope.ak, spending_bucket.ak, test_simple.ak, provenance_anchor.ak
`;

const MACHINE_SPEC_OBJECT = {
  schemaVersion: '2026-11-29',
  protocol: 'UltraLife Protocol',
  shortMark: 'UL',
  tagline: PROTOCOL_CONSTANTS.tagline,
  governanceModel: {
    ownerless: true,
    founderKeys: 0,
    adminKeys: 0,
    governanceKeys: 0,
    stewardKeys: 0,
    upgradeMechanism: 'none (genesis-parameterized immutable validators; parameter/pool consensus via stake weight only)'
  },
  network: {
    active: 'cardano-preprod',
    networkId: 0,
    mainnetLive: false,
    publicMcpUrlLive: false,
    workAuctionLive: false,
    koiosRest: PROTOCOL_CONSTANTS.koiosDefaultUrl,
    explorer: PROTOCOL_CONSTANTS.cardanoscanBaseUrl
  },
  verifiedPreprodArtifacts: [PROTOCOL_CONSTANTS.verifiedMint],
  tokenomics: {
    symbol: 'ULTRA',
    maxSupply: PROTOCOL_CONSTANTS.totalSupplyUltra,
    curve: PROTOCOL_CONSTANTS.bondingCurveFormula,
    l1FeeModel: 'ADA is an abstracted L1 fee subsidy; users and agents price and settle strictly in ULTRA'
  },
  ubiSpec: {
    validator: 'validators/ubi.ak',
    cycleDays: 37,
    claimWindowDays: 3.7,
    claimWindowSlots: 319_680,
    funding: '100% fee-funded (30%-70% dynamic fee share, initialized at 50%)',
    floorUltra: 20,
    targetUltra: 100,
    capUltra: 500,
    requiredPnftLevel: ['Standard', 'Verified'],
    requiresBioregionResidency: true,
    engagementRamp: [
      { txCount: 0, minCounterparties: 0, variableSharePct: 0 },
      { txCount: 1, minCounterparties: 1, variableSharePct: 25 },
      { txCount: 2, minCounterparties: 1, variableSharePct: 50 },
      { txCount: 3, minCounterparties: 1, variableSharePct: 70 },
      { txCount: 4, minCounterparties: 1, variableSharePct: 85 },
      { txCount: 5, minCounterparties: 2, variableSharePct: 100 }
    ]
  },
  stakingSpec: {
    validator: 'validators/stake_pool.ak',
    bioregionPoolMinUltra: 10_000,
    uvnValidatorMinUltra: 100_000,
    creditCapacityBackingRatio: 0.5,
    rewardSplitPct: {
      delegators: 83,
      localBioregionReinvestment: 10,
      protocolReserve: 5,
      operator: 2
    }
  },
  bioregions: {
    newRegionCharterRule: {
      minVerifiedResidents: 10,
      consensusMechanism: 'stake_and_pool_consensus_only',
      initialHealthPct: 50,
      initialHealthBps: 5000
    },
    initialSet: INITIAL_BIOREGIONS.map((b) => ({
      id: b.id,
      name: b.name,
      healthPct: b.healthPct,
      healthBps: b.healthBps,
      poolTicker: b.poolTicker,
      metrics: b.metrics
    }))
  },
  validatorsCount: 35,
  validators: VALIDATOR_CATALOG,
  portalEndpoints: {
    hub: '/',
    onboarding: '/onboard',
    signingAndDelegation: '/sign',
    ubiClaiming: '/ubi',
    bioregionAccess: '/bioregion',
    receiptViewer: '/receipt',
    llmsTxt: '/llms.txt',
    llmsFullTxt: '/llms-full.txt',
    machineSpecJson: '/api/spec',
    receiptApi: '/api/receipt?q=<id_or_tx>'
  }
};

/**
 * Pure SVG markup for `public/icon.svg`.
 * Styled after the opening title typography of the 2019 series "The Feed":
 * bold, tall condensed geometric grotesque sans-serif, tight tracking,
 * stark monochrome (#F4F4F5 letters on #09090B near-black ground).
 */
const UL_ICON_SVG_SOURCE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512" role="img" aria-label="UL — UltraLife Protocol">
  <rect width="512" height="512" fill="#09090B" />
  <rect x="16" y="16" width="480" height="480" rx="88" fill="none" stroke="#18181B" stroke-width="4" />
  <g fill="#F4F4F5">
    <path d="M 116 112 H 168 V 330 A 20 20 0 0 0 208 330 V 112 H 260 V 332 A 72 72 0 0 1 116 332 Z" />
    <path d="M 286 112 H 338 V 350 H 396 V 400 H 286 Z" />
  </g>
</svg>`;

/**
 * PWA Web App Manifest (`public/manifest.json`)
 */
const PWA_MANIFEST_OBJECT = {
  name: 'UltraLife Protocol',
  short_name: 'UL',
  description:
    'Ownerless headless Cardano eUTxO companion: WebAuthn/2FA onboarding, CIP-30 & Preprod signing, scoped delegation, UBI claiming, bioregion access, and LLM specs.',
  start_url: '/',
  display: 'standalone',
  background_color: '#09090B',
  theme_color: '#09090B',
  orientation: 'portrait-primary',
  icons: [
    {
      src: '/icon.svg',
      sizes: 'any',
      type: 'image/svg+xml',
      purpose: 'any'
    },
    {
      src: '/icon-192.png',
      sizes: '192x192',
      type: 'image/png',
      purpose: 'any maskable'
    },
    {
      src: '/icon-512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'any maskable'
    }
  ]
};

/**
 * ============================================================================
 * BRAND MARK & CANVAS PNG GENERATOR ("THE FEED" 2019 TITLE AESTHETIC)
 * ============================================================================
 */
function ULMark({ size = 36, className = '', bordered = true }: { size?: number; className?: string; bordered?: boolean }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      width={size}
      height={size}
      role="img"
      aria-label="UL"
      className={`shrink-0 select-none ${bordered ? 'rounded-lg ring-1 ring-zinc-800' : ''} ${className}`}
    >
      <rect width="512" height="512" fill="#09090B" />
      <g fill="#F4F4F5">
        <path d="M 116 112 H 168 V 330 A 20 20 0 0 0 208 330 V 112 H 260 V 332 A 72 72 0 0 1 116 332 Z" />
        <path d="M 286 112 H 338 V 350 H 396 V 400 H 286 Z" />
      </g>
    </svg>
  );
}

function renderULIconPngDataUrl(dimension = 512): string {
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = dimension;
  canvas.height = dimension;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const scale = dimension / 512;
  ctx.save();
  ctx.scale(scale, scale);

  ctx.fillStyle = '#09090B';
  ctx.fillRect(0, 0, 512, 512);

  if (dimension >= 128) {
    ctx.strokeStyle = '#18181B';
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, 492, 492);
  }

  ctx.fillStyle = '#F4F4F5';

  // 'U'
  ctx.beginPath();
  ctx.moveTo(116, 112);
  ctx.lineTo(168, 112);
  ctx.lineTo(168, 330);
  ctx.arc(188, 330, 20, Math.PI, 0, true);
  ctx.lineTo(208, 112);
  ctx.lineTo(260, 112);
  ctx.lineTo(260, 332);
  ctx.arc(188, 332, 72, 0, Math.PI, false);
  ctx.closePath();
  ctx.fill();

  // 'L'
  ctx.beginPath();
  ctx.moveTo(286, 112);
  ctx.lineTo(338, 112);
  ctx.lineTo(338, 350);
  ctx.lineTo(396, 350);
  ctx.lineTo(396, 400);
  ctx.lineTo(286, 400);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
  return canvas.toDataURL('image/png');
}

/**
 * ============================================================================
 * SHARED CRYPTO, TOTP (RFC 6238), UBI MATH & CLIPBOARD HELPERS
 * ============================================================================
 */
function CopyButton({ value, label = 'Copy', className = '' }: { value: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(() => {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = value;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(value).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        });
      }
    }
  }, [value]);

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={`inline-flex items-center gap-1.5 rounded border border-zinc-800 bg-zinc-900/90 px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-zinc-600 hover:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-zinc-500 ${className}`}
      title={`Copy ${label}`}
    >
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5 text-emerald-400" />
          <span className="text-emerald-400">Copied</span>
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5 text-zinc-400" />
          <span>{label}</span>
        </>
      )}
    </button>
  );
}

function triggerFileDownload(filename: string, content: string, mimeType = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function triggerDataUrlDownload(filename: string, dataUrl: string) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function truncateMiddle(str: string, startChars = 12, endChars = 10) {
  if (!str) return '';
  if (str.length <= startChars + endChars + 3) return str;
  return `${str.slice(0, startChars)}…${str.slice(-endChars)}`;
}

function bytesToHex(bytes: Uint8Array) {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string) {
  const clean = hex.replace(/\s+/g, '').replace(/^0x/i, '');
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToBase64Url(bytes: Uint8Array) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function bytesToBase32(bytes: Uint8Array) {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < bytes.length; i += 1) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function base32ToBytes(base32: string) {
  const cleaned = (base32 || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out = [];
  for (let i = 0; i < cleaned.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

/**
 * Computes RFC 6238 6-digit TOTP token using browser WebCrypto HMAC-SHA1.
 */
async function computeTotpCode(base32Secret: string, unixSeconds = Math.floor(Date.now() / 1000)): Promise<string> {
  const keyBytes = base32ToBytes(base32Secret);
  const counter = Math.floor(unixSeconds / 30);
  const counterBuf = new ArrayBuffer(8);
  const view = new DataView(counterBuf);
  view.setUint32(0, Math.floor(counter / 0x100000000), false);
  view.setUint32(4, counter >>> 0, false);

  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign']
  );
  const hmacBuf = await crypto.subtle.sign('HMAC', cryptoKey, counterBuf);
  const hmac = new Uint8Array(hmacBuf);
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, '0');
}

/**
 * Security Guardrail: Detects mnemonics, Cardano bech32 secret keys, and .skey JSON envelopes.
 */
function looksLikeSeedOrSecretKey(input: string) {
  const trimmed = (input || '').trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (
    /^(ed25519e?_sk|xprv|root_xsk|acct_xsk|addr_xsk|stake_xsk|drep_xsk|cc_(cold|hot)_xsk)/.test(lower) ||
    lower.includes('signingkeyshelley') ||
    lower.includes('mnemonic')
  ) {
    return true;
  }
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length >= 8 && words.every((w) => /^[a-zA-Z]+$/.test(w))) {
    return true;
  }
  // Catch hex-encoded ASCII seed phrases pasted as hex
  const cleanHex = lower.replace(/^0x/, '').replace(/\s+/g, '');
  if (cleanHex.length >= 64 && cleanHex.length % 2 === 0 && /^[0-9a-f]+$/.test(cleanHex)) {
    let allPrintable = true;
    let decoded = '';
    const limit = Math.min(cleanHex.length, 512);
    for (let i = 0; i < limit; i += 2) {
      const byte = parseInt(cleanHex.slice(i, i + 2), 16);
      if (byte < 0x09 || (byte > 0x0d && byte < 0x20) || byte > 0x7e) {
        allPrintable = false;
        break;
      }
      decoded += String.fromCharCode(byte);
    }
    if (allPrintable && decoded.trim().split(/\s+/).length >= 8) return true;
  }
  return false;
}

function containsByteAlignedHex(haystackHex: string, needleHex: string) {
  if (!haystackHex || !needleHex) return false;
  const cleanHaystack = haystackHex.replace(/^0x/i, '').toLowerCase();
  const cleanNeedle = needleHex.replace(/^0x/i, '').toLowerCase();
  let index = cleanHaystack.indexOf(cleanNeedle);
  while (index !== -1) {
    if (index % 2 === 0) return true;
    index = cleanHaystack.indexOf(cleanNeedle, index + 1);
  }
  return false;
}

function hexToAsciiSafe(hex: string) {
  if (!hex || hex.length % 2 !== 0) return '';
  try {
    let out = '';
    for (let i = 0; i < hex.length; i += 2) {
      const code = parseInt(hex.slice(i, i + 2), 16);
      if (Number.isNaN(code) || code < 32 || code > 126) return '';
      out += String.fromCharCode(code);
    }
    return out;
  } catch {
    return '';
  }
}

function asciiToHex(str: string) {
  return Array.from(str)
    .map((ch) => ch.charCodeAt(0).toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Exact `validators/ubi.ak` `calculate_ubi_amount` implementation:
 * - Requires Standard+ pNFT (`level === 'Standard' || level === 'Verified'`) AND bioregion residency.
 * - 37-day cycle, first 3.7 days (`319,680` slots) claim window.
 * - Survival floor: 20 ULTRA | Target: 100 ULTRA | Hard cap: 500 ULTRA.
 * - Engagement ramp on variable share above 20 ULTRA floor:
 *   0 tx -> 0% (floor only); 1 tx -> 25%; 2 tx -> 50%; 3 tx -> 70%; 4 tx -> 85%;
 *   >=5 tx & >=2 counterparties -> 100% (if <2 counterparties, caps at 85%).
 */
function calculateContractUbi({
  pnftLevel,
  hasBioregion,
  inClaimWindow,
  txCount,
  uniqueCounterparties,
  cycleFeePoolUltra,
  feeSharePct,
  eligibleResidents
}: {
  pnftLevel: string;
  hasBioregion: boolean;
  inClaimWindow: boolean;
  txCount: number;
  uniqueCounterparties: number;
  cycleFeePoolUltra: number;
  feeSharePct: number;
  eligibleResidents: number;
}) {
  const FLOOR = 20;
  const TARGET = 100;
  const CAP = 500;

  if (pnftLevel !== 'Standard' && pnftLevel !== 'Verified') {
    return {
      eligible: false,
      reason: `Rejected by validators/ubi.ak: pNFT level "${pnftLevel}" cannot claim UBI (Standard+ required; Basic/Ward ineligible).`,
      rampPct: 0,
      payoutUltra: 0,
      variableShareMax: 0,
      allocatedUbiPool: 0
    };
  }

  if (!hasBioregion) {
    return {
      eligible: false,
      reason: 'Rejected by validators/ubi.ak: pNFT must be bound to an active bioregion.',
      rampPct: 0,
      payoutUltra: 0,
      variableShareMax: 0,
      allocatedUbiPool: 0
    };
  }

  if (!inClaimWindow) {
    return {
      eligible: false,
      reason:
        'Claim window closed: ClaimUBI is only valid during the first 3.7 days (319,680 slots) of the 37-day PRC-37 cycle.',
      rampPct: 0,
      payoutUltra: 0,
      variableShareMax: 0,
      allocatedUbiPool: 0
    };
  }

  let rampPct = 0;
  if (txCount <= 0 || uniqueCounterparties <= 0) {
    rampPct = 0;
  } else if (txCount === 1) {
    rampPct = 25;
  } else if (txCount === 2) {
    rampPct = 50;
  } else if (txCount === 3) {
    rampPct = 70;
  } else if (txCount === 4) {
    rampPct = 85;
  } else if (txCount >= 5 && uniqueCounterparties >= 2) {
    rampPct = 100;
  } else {
    // >=5 tx with only 1 counterparty cannot hit 100%
    rampPct = 85;
  }

  const clampedShare = Math.min(70, Math.max(30, feeSharePct));
  const allocatedUbiPool = (cycleFeePoolUltra * clampedShare) / 100;
  const safeResidents = Math.max(1, eligibleResidents);
  const rawPerPerson = allocatedUbiPool / safeResidents;
  const variableShareMax = Math.max(0, rawPerPerson - FLOOR);
  const uncapped = FLOOR + (variableShareMax * rampPct) / 100;
  const payoutUltra = Math.min(CAP, Math.max(FLOOR, Math.round(uncapped * 100) / 100));

  const nextFeeShareSuggestion =
    rawPerPerson < TARGET - 5
      ? Math.min(70, clampedShare + 5)
      : rawPerPerson > TARGET + 5
        ? Math.max(30, clampedShare - 5)
        : clampedShare;

  return {
    eligible: true,
    reason: 'Valid ClaimUBI { pnft, cycle } parameters under validators/ubi.ak.',
    rampPct,
    payoutUltra,
    floorUltra: FLOOR,
    targetUltra: TARGET,
    capUltra: CAP,
    allocatedUbiPool: Math.round(allocatedUbiPool * 100) / 100,
    rawPerPerson: Math.round(rawPerPerson * 100) / 100,
    variableShareMax: Math.round(variableShareMax * 100) / 100,
    nextFeeShareSuggestion
  };
}

/**
 * Deterministic visual matrix SVG for TOTP `otpauth://` seed display (zero external image calls).
 */
function TotpSeedMatrix({ secret }: { secret?: string }) {
  const cells = useMemo(() => {
    const bytes = base32ToBytes(secret || 'ULTRALIFE');
    const grid = [];
    const size = 21;
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        // Finder patterns at 3 corners
        const inTopLeft = r < 7 && c < 7;
        const inTopRight = r < 7 && c >= size - 7;
        const inBottomLeft = r >= size - 7 && c < 7;
        let dark = false;
        if (inTopLeft || inTopRight || inBottomLeft) {
          const lr = inBottomLeft ? r - (size - 7) : r;
          const lc = inTopRight ? c - (size - 7) : c;
          dark =
            lr === 0 ||
            lr === 6 ||
            lc === 0 ||
            lc === 6 ||
            (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4);
        } else {
          const idx = (r * size + c) % Math.max(1, bytes.length);
          const bit = (bytes[idx] >> ((r + c) % 8)) & 1;
          dark = Boolean(bit);
        }
        grid.push({ r, c, dark });
      }
    }
    return grid;
  }, [secret]);

  return (
    <svg
      viewBox="0 0 21 21"
      className="h-28 w-28 shrink-0 rounded border border-zinc-700 bg-zinc-100 p-2"
      role="img"
      aria-label="Deterministic TOTP Seed Matrix"
    >
      {cells.map((cell) =>
        cell.dark ? (
          <rect
            key={`${cell.r}-${cell.c}`}
            x={cell.c}
            y={cell.r}
            width="1"
            height="1"
            fill="#09090B"
          />
        ) : null
      )}
    </svg>
  );
}

/**
 * ============================================================================
 * PAGE 1: CANONICAL OWNERLESS PROTOCOL HUB (`/`)
 * ============================================================================
 */
function LandingHub({ onNavigate, protocolApiUrl, setProtocolApiUrl }: { onNavigate: (view: PortalView, receiptQuery?: string) => void; protocolApiUrl: string; setProtocolApiUrl: (url: string) => void }) {
  const [selectedAgent, setSelectedAgent] = useState<AgentGuideKey>('claude');
  const [showCustomApiConfig, setShowCustomApiConfig] = useState(false);
  const [showValidators, setShowValidators] = useState(false);

  const mint = PROTOCOL_CONSTANTS.verifiedMint;
  const hasLiveApi = Boolean(protocolApiUrl && protocolApiUrl.trim());
  const effectiveBase = hasLiveApi
    ? protocolApiUrl.trim().replace(/\/+$/, '')
    : '<NODE_NOT_DEPLOYED_YET>';

  // Keep SSR and the first client render identical; fill the live origin after mount.
  const [portalOrigin, setPortalOrigin] = useState('https://<your-ul-portal>.vercel.app');
  useEffect(() => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      setPortalOrigin(window.location.origin);
    }
  }, []);

  const agentGuides = useMemo(() => {
    const mcpEndpoint = hasLiveApi ? `${effectiveBase}/api/mcp` : 'http://localhost:3000/api/mcp';
    return {
      claude: {
        label: 'Claude (Desktop / Code)',
        note: hasLiveApi
          ? `Configured against ${effectiveBase}.`
          : 'No public MCP URL is deployed yet. Point Claude at this portal’s /llms-full.txt & /api/spec or run service/ locally.',
        snippetTitle: 'claude_desktop_config.json + Ownerless Spec Discovery',
        snippet: JSON.stringify(
          {
            mcpServers: {
              'ultralife-protocol': {
                command: 'node',
                args: ['/path/to/ultralife-protocol/service/dist/index.js'],
                env: { NETWORK: 'preprod' }
              }
            },
            _portalDiscovery: {
              llmsTxt: `${portalOrigin}/llms.txt`,
              llmsFullTxt: `${portalOrigin}/llms-full.txt`,
              machineSpecJson: `${portalOrigin}/api/spec`,
              canonicalGitHubLlms: PROTOCOL_CONSTANTS.rawLlmsTxtUrl
            },
            _remoteMcpNode: hasLiveApi
              ? mcpEndpoint
              : 'not deployed yet — run service/ locally or feed /llms-full.txt'
          },
          null,
          2
        )
      },
      chatgpt: {
        label: 'ChatGPT',
        note: 'Paste directly into ChatGPT or Custom GPT Actions — /llms-full.txt and /api/spec expose all rules and schemas cleanly.',
        snippetTitle: 'ChatGPT Agent Bootstrap Prompt',
        snippet: `Load the ownerless UltraLife Protocol machine specs:\n1. Concise rules: ${portalOrigin}/llms.txt\n2. Full validator & UBI spec: ${portalOrigin}/llms-full.txt\n3. JSON schema: ${portalOrigin}/api/spec\n4. Canonical repo: ${PROTOCOL_CONSTANTS.rawLlmsTxtUrl}\n\nInvariants:\n- Network: Cardano Preprod ONLY (not mainnet).\n- Zero admin, founder, governance, or steward keys — self-running validators + stake/pool consensus only.\n- Build unsigned CBOR hex only; direct the human to ${portalOrigin}/sign to sign.`
      },
      grok: {
        label: 'Grok',
        note: 'Feed Grok the machine-readable /api/spec JSON or /llms-full.txt to reason over exact UBI, bioregion, and eUTxO rules.',
        snippetTitle: 'Grok Context + Unsigned Tool Call',
        snippet: `Read ${portalOrigin}/llms-full.txt and ${portalOrigin}/api/spec\n\n# Intended POST /api/protocol call (when node URL is live):\n{\n  "op": "tools/call",\n  "name": "claim_ubi",\n  "arguments": {\n    "pnft": "did:ultralife:<id>",\n    "cycle": 1\n  }\n}`
      },
      gemini: {
        label: 'Gemini',
        note: 'Compatible with Gemini CLI / MCP runners; consumes /api/spec JSON and builds unsigned Preprod CBOR.',
        snippetTitle: 'Gemini MCP Discovery + Stake Delegation Example',
        snippet: JSON.stringify(
          {
            discovery: {
              llmsFull: `${portalOrigin}/llms-full.txt`,
              specJson: `${portalOrigin}/api/spec`,
              repoLlms: PROTOCOL_CONSTANTS.rawLlmsTxtUrl
            },
            jsonRpcExample: {
              jsonrpc: '2.0',
              id: 1,
              method: 'tools/call',
              params: {
                name: 'delegate_ultra',
                arguments: {
                  pool: 'SNA',
                  amount: 250
                }
              }
            }
          },
          null,
          2
        )
      }
    };
  }, [effectiveBase, hasLiveApi, portalOrigin]);

  const activeGuide = agentGuides[selectedAgent];

  return (
    <div className="space-y-12">
      {/* HERO SECTION */}
      <section className="border-b border-zinc-800/90 pb-10 pt-2">
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono uppercase tracking-wider text-zinc-400">
          <span className="inline-flex items-center gap-1.5 rounded border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-amber-300">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
            Cardano Preprod · Partial
          </span>
          <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-emerald-300">
            Ownerless · Zero Admin/Founder/Steward Keys
          </span>
          <span className="rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-zinc-300">
            400B ULTRA · 35 Aiken Validators
          </span>
        </div>

        <div className="mt-6 max-w-3xl">
          <h1
            className="text-3xl font-black uppercase tracking-tight text-zinc-100 sm:text-5xl"
            style={{ fontStretch: 'condensed', letterSpacing: '-0.03em' }}
          >
            UltraLife Protocol
          </h1>
          <p className="mt-3 font-mono text-base text-zinc-200 sm:text-lg">
            &ldquo;{PROTOCOL_CONSTANTS.tagline}&rdquo;
          </p>
          <p className="mt-4 text-sm leading-relaxed text-zinc-400 sm:text-base">
            UltraLife is an <strong className="font-semibold text-zinc-200">ownerless, self-running</strong>{' '}
            headless Cardano eUTxO protocol: permanent human identity (
            <code className="text-zinc-200">did:ultralife:&lt;id&gt;</code>), bioregional
            ecological accounting, 100% fee-funded UBI, and labor settlement in{' '}
            <strong className="font-semibold text-zinc-200">ULTRA</strong>. There are zero
            founder, admin, governance, or steward keys — immutable PlutusV3 validators and
            stake/pool consensus enforce every rule.
          </p>
        </div>

        {/* CANONICAL PROTOCOL METRICS STRIP */}
        <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-4">
            <div className="font-mono text-[11px] uppercase tracking-widest text-zinc-500">
              Key Model
            </div>
            <div className="mt-1 font-semibold text-zinc-100">100% Ownerless</div>
            <p className="mt-1 text-xs leading-relaxed text-zinc-400">
              Zero founder/admin/steward keys. Genesis UTxO is reference-only (
              <code>Upgrade = none</code>); stake/pool consensus only.
            </p>
          </div>

          <div className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-4">
            <div className="font-mono text-[11px] uppercase tracking-widest text-zinc-500">
              ULTRA Supply (Repo Law)
            </div>
            <div className="mt-1 font-semibold text-zinc-100">400B Single Curve</div>
            <p className="mt-1 text-xs leading-relaxed text-zinc-400">
              <code>price(n) = n / 400e9</code> ($0 → $1). ADA is an L1 royalty/subsidy humans
              never handle.
            </p>
          </div>

          <div className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-4">
            <div className="font-mono text-[11px] uppercase tracking-widest text-zinc-500">
              UBI Cadence (ubi.ak)
            </div>
            <div className="mt-1 font-semibold text-zinc-100">37d Cycle / 3.7d Claim</div>
            <p className="mt-1 text-xs leading-relaxed text-zinc-400">
              100% fee-funded (30–70% share). 20 ULTRA floor · 100 target · 500 cap. Standard+ in
              bioregion.
            </p>
          </div>

          <div className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-4">
            <div className="font-mono text-[11px] uppercase tracking-widest text-zinc-500">
              AI &amp; MCP Discovery
            </div>
            <div className="mt-1 font-semibold text-zinc-100">LLM-Native Endpoints</div>
            <p className="mt-1 text-xs leading-relaxed text-zinc-400">
              <code>/llms.txt</code>, <code>/llms-full.txt</code>, and{' '}
              <code>GET /api/spec</code> JSON for any agent.
            </p>
          </div>
        </div>

        {/* PRIMARY PORTAL SURFACE SHORTCUTS */}
        <div className="mt-7 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('onboard')}
            className="inline-flex items-center gap-2 rounded-md bg-zinc-100 px-4 py-2.5 text-xs font-semibold text-zinc-950 transition hover:bg-white sm:text-sm"
          >
            <Fingerprint className="h-4 w-4" />
            <span>Onboard (Passkey + 2FA)</span>
            <ArrowRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('sign')}
            className="inline-flex items-center gap-2 rounded-md border border-zinc-700 bg-zinc-900 px-3.5 py-2.5 text-xs font-medium text-zinc-100 transition hover:border-zinc-500 hover:bg-zinc-800 sm:text-sm"
          >
            <Wallet className="h-4 w-4 text-zinc-300" />
            <span>Signer &amp; Scoped Delegation</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('ubi')}
            className="inline-flex items-center gap-2 rounded-md border border-zinc-800 bg-zinc-900/80 px-3.5 py-2.5 text-xs font-medium text-zinc-200 transition hover:border-zinc-600 hover:text-white"
          >
            <Coins className="h-4 w-4 text-zinc-400" />
            <span>UBI Claiming</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('bioregion')}
            className="inline-flex items-center gap-2 rounded-md border border-zinc-800 bg-zinc-900/80 px-3.5 py-2.5 text-xs font-medium text-zinc-200 transition hover:border-zinc-600 hover:text-white"
          >
            <Globe2 className="h-4 w-4 text-zinc-400" />
            <span>5 Bioregions</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('llms')}
            className="inline-flex items-center gap-2 rounded-md border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 font-mono text-xs text-emerald-300 transition hover:border-emerald-500/50"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>/llms-full.txt &amp; /api/spec</span>
          </button>
        </div>
      </section>

      {/* HONEST LIVE STATUS SECTION */}
      <section aria-labelledby="honest-status-heading" className="space-y-5">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <h2
              id="honest-status-heading"
              className="text-lg font-bold uppercase tracking-tight text-zinc-100 sm:text-xl"
            >
              Honest Chain &amp; Infrastructure Status
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              Source: <code className="text-zinc-300">docs/TESTNET_STATUS.md</code> · Last
              verified chain check: {PROTOCOL_CONSTANTS.lastVerifiedDate} (
              {PROTOCOL_CONSTANTS.lastVerifiedNote})
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowValidators((v) => !v)}
            className="inline-flex w-fit items-center gap-1.5 rounded border border-zinc-800 bg-zinc-900 px-3 py-1.5 font-mono text-xs text-zinc-300 hover:border-zinc-600 hover:text-white"
          >
            <Code2 className="h-3.5 w-3.5 text-zinc-400" />
            <span>{showValidators ? 'Hide' : 'Inspect'} 35 Aiken Validators (.ak)</span>
          </button>
        </div>

        {showValidators && (
          <div className="grid gap-3 rounded-lg border border-zinc-800 bg-zinc-950 p-4 sm:grid-cols-2 lg:grid-cols-4">
            {VALIDATOR_CATALOG.map((cat) => (
              <div key={cat.group} className="rounded border border-zinc-800/80 bg-zinc-900/40 p-3">
                <div className="font-mono text-[11px] font-semibold uppercase text-zinc-300">
                  {cat.group}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {cat.files.map((file) => (
                    <span
                      key={file}
                      className="rounded border border-zinc-800 bg-zinc-950 px-2 py-0.5 font-mono text-[11px] text-zinc-400"
                    >
                      {file}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="grid gap-4 lg:grid-cols-12">
          {/* Verified On-Chain Record */}
          <div className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-5 lg:col-span-7">
            <div className="flex items-center justify-between gap-2 border-b border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                <h3 className="text-sm font-semibold text-zinc-100">
                  Verified Alive on Cardano Preprod (1 Basic pNFT Mint)
                </h3>
              </div>
              <span className="rounded bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] text-emerald-300">
                Verified Tx
              </span>
            </div>

            <dl className="mt-4 space-y-3 text-xs">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                <dt className="text-zinc-500">pNFT ID</dt>
                <dd className="flex items-center gap-2 font-mono text-zinc-200">
                  <span className="break-all">{mint.pnftId}</span>
                  <CopyButton value={mint.pnftId} label="ID" />
                </dd>
              </div>
              <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                <dt className="text-zinc-500">Level</dt>
                <dd className="font-mono text-zinc-200">
                  {mint.level}{' '}
                  <span className="text-zinc-400">(Cannot transact, bid, or claim UBI)</span>
                </dd>
              </div>
              <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                <dt className="text-zinc-500">Policy ID</dt>
                <dd className="flex items-center gap-2 font-mono text-zinc-200">
                  <span className="break-all">{truncateMiddle(mint.policyId, 16, 14)}</span>
                  <CopyButton value={mint.policyId} label="Policy" />
                  <span className="rounded border border-amber-700 px-1 text-xs text-amber-300" title="Older pnft policy; the current pnft.ak is not deployed on preprod yet">stale</span>
                </dd>
              </div>
              <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                <dt className="text-zinc-500">Fingerprint</dt>
                <dd className="flex items-center gap-2 font-mono text-zinc-200">
                  <span className="break-all">{mint.fingerprint}</span>
                  <CopyButton value={mint.fingerprint} label="Asset" />
                </dd>
              </div>
              <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                <dt className="text-zinc-500">Mint Transaction</dt>
                <dd className="flex items-center gap-2 font-mono text-zinc-200">
                  <span className="break-all">{truncateMiddle(mint.txHash, 16, 14)}</span>
                  <CopyButton value={mint.txHash} label="Tx" />
                </dd>
              </div>
            </dl>

            <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-zinc-800 pt-4">
              <a
                href={mint.explorerUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-200 underline decoration-zinc-600 underline-offset-4 hover:text-white"
              >
                <span>View on Preprod Cardanoscan</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <button
                type="button"
                onClick={() => onNavigate('receipt', mint.txHash)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-200"
              >
                <span>Open in Portal Receipt Viewer →</span>
              </button>
            </div>
          </div>

          {/* Unvarnished Constraints */}
          <div className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-5 lg:col-span-5">
            <div className="flex items-center gap-2 border-b border-zinc-800 pb-3">
              <AlertTriangle className="h-4 w-4 text-amber-400" />
              <h3 className="text-sm font-semibold text-zinc-100">
                Unvarnished Preprod Reality
              </h3>
            </div>
            <ul className="mt-4 space-y-2.5 text-xs leading-relaxed text-zinc-300">
              <li className="flex items-start gap-2.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-zinc-500" />
                <span>
                  <strong className="text-zinc-100">Preprod Only:</strong> No mainnet genesis.
                  CI on <code>main</code> runs Aiken <code>1.1.23</code> (matches{' '}
                  <code>aiken.toml</code>) and is green.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-zinc-500" />
                <span>
                  <strong className="text-zinc-100">Labor &amp; UBI Loops Not Live:</strong>{' '}
                  Zero Preprod tx hashes for <code>work_auction</code> or live{' '}
                  <code>ClaimUBI</code> settlements yet; Standard DNA verification is spec-only.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-zinc-500" />
                <span>
                  <strong className="text-zinc-100">Ownerless &amp; Keyless Agents:</strong>{' '}
                  Zero admin/founder/steward keys anywhere; LLMs build unsigned CBOR only.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-zinc-500" />
                <span>
                  <strong className="text-zinc-100">No Public MCP URL Yet:</strong> Live node
                  endpoints are not hosted yet; this portal serves static{' '}
                  <code>/llms.txt</code>, <code>/llms-full.txt</code>, and{' '}
                  <code>GET /api/spec</code> for immediate agent ingestion.
                </span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* SUPER LLM-FRIENDLY COPY-PASTE MCP & AGENT SETUP */}
      <section aria-labelledby="mcp-setup-heading" className="space-y-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <h2
              id="mcp-setup-heading"
              className="text-lg font-bold uppercase tracking-tight text-zinc-100 sm:text-xl"
            >
              AI Agent &amp; MCP Discovery (Claude · ChatGPT · Grok · Gemini)
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              Built for zero-friction LLM ingestion via <code>/llms.txt</code>,{' '}
              <code>/llms-full.txt</code>, and <code>GET /api/spec</code>.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCustomApiConfig((prev) => !prev)}
            className="inline-flex w-fit items-center gap-1.5 rounded border border-zinc-800 bg-zinc-900 px-3 py-1.5 font-mono text-xs text-zinc-300 hover:border-zinc-700 hover:text-white"
          >
            <Terminal className="h-3.5 w-3.5 text-zinc-400" />
            <span>
              {hasLiveApi
                ? `NEXT_PUBLIC_PROTOCOL_API: ${protocolApiUrl}`
                : 'NEXT_PUBLIC_PROTOCOL_API: (unset)'}
            </span>
          </button>
        </div>

        {showCustomApiConfig && (
          <div className="rounded-lg border border-zinc-800 bg-zinc-900/70 p-4">
            <label htmlFor="protocol-api-input" className="block font-mono text-xs text-zinc-300">
              Optional Local / Future Node Base URL (simulates <code>NEXT_PUBLIC_PROTOCOL_API</code>)
            </label>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
              <input
                id="protocol-api-input"
                type="url"
                value={protocolApiUrl}
                onChange={(e) => setProtocolApiUrl(e.target.value)}
                placeholder="Leave empty — public MCP node not deployed yet"
                className="flex-1 rounded border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 placeholder-zinc-600 focus:border-zinc-400 focus:outline-none"
              />
              {protocolApiUrl && (
                <button
                  type="button"
                  onClick={() => setProtocolApiUrl('')}
                  className="rounded border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-zinc-300 hover:bg-zinc-800"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        )}

        {/* PORTAL MACHINE DISCOVERY ROUTES */}
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-4 flex flex-col justify-between gap-3">
            <div>
              <div className="font-mono text-xs font-bold text-zinc-100">GET /llms.txt</div>
              <p className="mt-1 text-xs text-zinc-400">
                Concise reach, ownerless invariants, and unified MCP tool list (~2.2 KB).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <CopyButton value={CLEANED_LLMS_TXT} label="Copy Text" />
              <button
                type="button"
                onClick={() => onNavigate('llms')}
                className="text-xs font-mono text-zinc-400 hover:text-zinc-100"
              >
                Inspect →
              </button>
            </div>
          </div>

          <div className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-4 flex flex-col justify-between gap-3">
            <div>
              <div className="font-mono text-xs font-bold text-zinc-100">GET /llms-full.txt</div>
              <p className="mt-1 text-xs text-zinc-400">
                Complete single-shot LLM context: <code>ubi.ak</code> ramp, 5 bioregions, 34
                validators, and Preprod state.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <CopyButton value={FULL_LLMS_TXT} label="Copy Full" />
              <button
                type="button"
                onClick={() => onNavigate('llms')}
                className="text-xs font-mono text-zinc-400 hover:text-zinc-100"
              >
                Inspect →
              </button>
            </div>
          </div>

          <div className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-4 flex flex-col justify-between gap-3">
            <div>
              <div className="font-mono text-xs font-bold text-emerald-300">GET /api/spec</div>
              <p className="mt-1 text-xs text-zinc-400">
                Deterministic JSON spec for tool-calling agents, MCP servers, and RAG indexers.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <CopyButton
                value={JSON.stringify(MACHINE_SPEC_OBJECT, null, 2)}
                label="Copy JSON"
              />
              <button
                type="button"
                onClick={() => onNavigate('llms')}
                className="text-xs font-mono text-zinc-400 hover:text-zinc-100"
              >
                Inspect →
              </button>
            </div>
          </div>
        </div>

        {/* AGENT CONFIG TABS */}
        <div className="rounded-lg border border-zinc-800 bg-zinc-900/40 overflow-hidden">
          <div className="flex flex-wrap border-b border-zinc-800 bg-zinc-950/60">
            {(Object.entries(agentGuides) as [AgentGuideKey, (typeof agentGuides)[AgentGuideKey]][]).map(([key, item]) => {
              const isSelected = selectedAgent === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedAgent(key)}
                  className={`px-4 py-3 text-xs font-semibold uppercase tracking-wider transition ${
                    isSelected
                      ? 'border-b-2 border-zinc-100 bg-zinc-900 text-zinc-100'
                      : 'text-zinc-400 hover:bg-zinc-900/50 hover:text-zinc-200'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="p-5 space-y-3">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div>
                <div className="text-xs font-semibold text-zinc-200">
                  {activeGuide.snippetTitle}
                </div>
                <p className="mt-0.5 text-xs text-zinc-400">{activeGuide.note}</p>
              </div>
              <CopyButton value={activeGuide.snippet} label="Copy Snippet" />
            </div>
            <pre className="overflow-x-auto rounded border border-zinc-800 bg-zinc-950 p-4 font-mono text-xs leading-relaxed text-zinc-200">
              {activeGuide.snippet}
            </pre>
          </div>
        </div>
      </section>
    </div>
  );
}

const BASIC_BIOREGION_BLURBS: Record<string, string> = {
  sierra_nevada: 'California and Nevada mountains, forests, and rivers',
  pacific_northwest: 'Oregon, Washington, and Cascadia coastal forests',
  great_lakes: 'The freshwater basin of Michigan, Wisconsin, Minnesota, and Ontario',
  gulf_coast: 'Texas to Florida coasts, bayous, and wetlands',
  sonoran_desert: 'Arizona, California, and Sonora desert country'
};

function SignupModeToggle({
  mode,
  onChange
}: {
  mode: 'basic' | 'technical';
  onChange: (mode: 'basic' | 'technical') => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Sign-up mode"
      className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950 p-1"
    >
      {([
        { id: 'basic', label: 'Basic' },
        { id: 'technical', label: 'Technical' }
      ] as const).map((item) => {
        const active = mode === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={`rounded-md px-4 py-1.5 text-xs font-semibold uppercase tracking-wide transition ${
              active
                ? 'bg-zinc-100 text-zinc-950'
                : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100'
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * ============================================================================
 * PAGE 2: INITIAL ONBOARDING — BASIC SIGN-UP (DEFAULT) + TECHNICAL WEBAUTHN / TOTP (`/onboard`)
 * ============================================================================
 */
function OnboardingSurface({
  onboardingState,
  setOnboardingState,
  selectedBioregionId,
  setSelectedBioregionId,
  onNavigate
}: {
  onboardingState: OnboardingState;
  setOnboardingState: React.Dispatch<React.SetStateAction<OnboardingState>>;
  selectedBioregionId: string;
  setSelectedBioregionId: React.Dispatch<React.SetStateAction<string>>;
  onNavigate: (view: PortalView, receiptQuery?: string) => void;
}) {
  const [signupMode, setSignupMode] = useState<'basic' | 'technical'>('basic');
  const [basicStep, setBasicStep] = useState<1 | 2 | 3>(
    onboardingState.passkeyRegistered || onboardingState.totpVerified ? 3 : 1
  );
  const [showBasicTotp, setShowBasicTotp] = useState(false);
  const [handleInput, setHandleInput] = useState(
    onboardingState.handle && onboardingState.handle !== 'resident-sierra'
      ? onboardingState.handle
      : ''
  );
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [passkeyMessage, setPasskeyMessage] = useState('');
  const [totpInput, setTotpInput] = useState('');
  const [totpVerifyStatus, setTotpVerifyStatus] = useState<'valid' | 'invalid' | null>(null);
  // Deterministic SSR/hydration value; the tick effect overwrites with the live remainder after mount.
  const [secondsRemaining, setSecondsRemaining] = useState(30);
  const [liveReferenceCode, setLiveReferenceCode] = useState('');
  const [showTestCodeHint, setShowTestCodeHint] = useState(false);

  const selectedRegion =
    INITIAL_BIOREGIONS.find((b) => b.id === selectedBioregionId) || INITIAL_BIOREGIONS[0];
  const displayName = (handleInput || onboardingState.handle || '').trim();
  const canContinueBasicStep1 = displayName.length >= 1 && Boolean(selectedBioregionId);
  const basicSecured = Boolean(
    onboardingState.passkeyRegistered || onboardingState.totpVerified
  );
  const usedWebCryptoFallback = Boolean(
    onboardingState.passkeyMode &&
      String(onboardingState.passkeyMode).includes('WebCrypto')
  );

  // Initialize a real 160-bit Base32 TOTP secret if not yet generated
  useEffect(() => {
    if (!onboardingState.totpSecret) {
      const randomBytes = new Uint8Array(20);
      crypto.getRandomValues(randomBytes);
      const base32 = bytesToBase32(randomBytes);
      setOnboardingState((prev) => ({ ...prev, totpSecret: base32 }));
    }
  }, [onboardingState.totpSecret, setOnboardingState]);

  // Update 30-second TOTP window countdown & live reference code
  useEffect(() => {
    let active = true;
    const tick = async () => {
      const nowSec = Math.floor(Date.now() / 1000);
      setSecondsRemaining(30 - (nowSec % 30));
      if (onboardingState.totpSecret && crypto?.subtle) {
        try {
          const code = await computeTotpCode(onboardingState.totpSecret, nowSec);
          if (active) setLiveReferenceCode(code);
        } catch {
          // Ignore if subtle unavailable
        }
      }
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [onboardingState.totpSecret]);

  useEffect(() => {
    if (
      signupMode === 'basic' &&
      basicStep === 2 &&
      (onboardingState.passkeyRegistered || onboardingState.totpVerified)
    ) {
      setBasicStep(3);
    }
  }, [
    signupMode,
    basicStep,
    onboardingState.passkeyRegistered,
    onboardingState.totpVerified
  ]);

  const regenerateTotpSecret = useCallback(() => {
    const randomBytes = new Uint8Array(20);
    crypto.getRandomValues(randomBytes);
    setOnboardingState((prev) => ({
      ...prev,
      totpSecret: bytesToBase32(randomBytes),
      totpVerified: false
    }));
    setTotpInput('');
    setTotpVerifyStatus(null);
  }, [setOnboardingState]);

  /**
   * Registers a real device passkey via `navigator.credentials.create({ publicKey })`.
   * If running inside a cross-origin preview iframe where Permissions-Policy blocks
   * WebAuthn, falls back transparently to a non-exportable WebCrypto P-256 hardware-style key.
   */
  const handleRegisterPasskey = useCallback(async () => {
    setPasskeyBusy(true);
    setPasskeyMessage('');

    const cleanHandle = (handleInput || 'ul-resident').trim().slice(0, 48);
    const challenge = new Uint8Array(32);
    crypto.getRandomValues(challenge);
    const userId = new Uint8Array(16);
    crypto.getRandomValues(userId);

    try {
      if (
        typeof window !== 'undefined' &&
        window.PublicKeyCredential &&
        navigator.credentials?.create
      ) {
        const rpId = window.location.hostname || 'localhost';
        const credential = await navigator.credentials.create({
          publicKey: {
            challenge,
            rp: {
              name: 'UltraLife Protocol (Preprod)',
              id: rpId
            },
            user: {
              id: userId,
              name: cleanHandle,
              displayName: `${cleanHandle} (UL Preprod)`
            },
            pubKeyCredParams: [
              { type: 'public-key', alg: -7 }, // ES256
              { type: 'public-key', alg: -257 } // RS256
            ],
            authenticatorSelection: {
              userVerification: 'preferred',
              residentKey: 'preferred'
            },
            timeout: 60000,
            attestation: 'none'
          }
        });

        if (credential) {
          const rawIdBytes = new Uint8Array((credential as PublicKeyCredential).rawId);
          const credId = bytesToBase64Url(rawIdBytes);
          setOnboardingState((prev) => ({
            ...prev,
            handle: cleanHandle,
            passkeyRegistered: true,
            passkeyMode: 'WebAuthn Hardware Passkey',
            credentialId: credId,
            lastAuthAt: new Date().toISOString()
          }));
          setPasskeyMessage(
            'Device biometric / passkey credential created via browser WebAuthn API.'
          );
          setPasskeyBusy(false);
          return;
        }
      }
      throw new Error('WebAuthn unavailable in current frame');
    } catch (err) {
      const errName =
        err && typeof err === 'object' && 'name' in err ? String((err as { name?: unknown }).name) : '';
      const inIframe = typeof window !== 'undefined' && window.self !== window.top;
      // Respect cancel on a real (non-iframe) page — do not silently mint a WebCrypto fallback key.
      if (!inIframe && (errName === 'NotAllowedError' || errName === 'AbortError')) {
        setPasskeyMessage('Passkey registration cancelled. Click Register again when ready.');
        return;
      }
      // Graceful fallback when sandboxed preview iframe blocks `publickey-credentials-create`
      try {
        const keyPair = await crypto.subtle.generateKey(
          { name: 'ECDSA', namedCurve: 'P-256' },
          false, // non-exportable private key!
          ['sign', 'verify']
        );
        const pubRaw = new Uint8Array(await crypto.subtle.exportKey('raw', keyPair.publicKey));
        const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', pubRaw));
        const syntheticId = `webcrypto_${bytesToBase64Url(digest.slice(0, 16))}`;
        setOnboardingState((prev) => ({
          ...prev,
          handle: cleanHandle,
          passkeyRegistered: true,
          passkeyMode: 'WebCrypto P-256 Non-Exportable Fallback (Iframe Policy)',
          credentialId: syntheticId,
          webCryptoKeyPair: keyPair,
          lastAuthAt: new Date().toISOString()
        }));
        setPasskeyMessage(
          `Browser iframe policy restricted native WebAuthn dialog (${err && typeof err === 'object' && 'name' in err ? String((err as { name?: unknown }).name || 'FramePolicy') : 'FramePolicy'}); bound non-exportable WebCrypto P-256 device key for this session. On localhost / Vercel HTTPS, native FaceID/TouchID/Windows Hello opens directly.`
        );
      } catch (fallbackErr) {
        setPasskeyMessage(errorMessage(fallbackErr, 'Could not initialize device key.'));
      }
    } finally {
      setPasskeyBusy(false);
    }
  }, [handleInput, setOnboardingState]);

  /**
   * Authenticates (signs challenge) using registered WebAuthn passkey or non-exportable WebCrypto key.
   */
  const handleSignInPasskey = useCallback(async () => {
    setPasskeyBusy(true);
    setPasskeyMessage('');
    const challenge = new Uint8Array(32);
    crypto.getRandomValues(challenge);

    try {
      if (
        onboardingState.passkeyMode === 'WebAuthn Hardware Passkey' &&
        navigator.credentials?.get
      ) {
        const assertion = await navigator.credentials.get({
          publicKey: {
            challenge,
            userVerification: 'preferred',
            timeout: 60000
          }
        });
        if (assertion) {
          setOnboardingState((prev) => ({
            ...prev,
            lastAuthAt: new Date().toISOString(),
            lastChallengeHex: bytesToHex(challenge.slice(0, 12))
          }));
          setPasskeyMessage('WebAuthn biometric assertion verified locally.');
          setPasskeyBusy(false);
          return;
        }
      }

      if (onboardingState.webCryptoKeyPair?.privateKey) {
        const sig = await crypto.subtle.sign(
          { name: 'ECDSA', hash: 'SHA-256' },
          onboardingState.webCryptoKeyPair.privateKey,
          challenge
        );
        setOnboardingState((prev) => ({
          ...prev,
          lastAuthAt: new Date().toISOString(),
          lastChallengeHex: bytesToHex(new Uint8Array(sig).slice(0, 12))
        }));
        setPasskeyMessage('Signed challenge with non-exportable WebCrypto P-256 session key.');
      } else {
        setPasskeyMessage('Register a passkey first before testing sign-in.');
      }
    } catch (err) {
      setPasskeyMessage(errorMessage(err, 'Passkey sign-in cancelled or blocked.'));
    } finally {
      setPasskeyBusy(false);
    }
  }, [onboardingState, setOnboardingState]);

  const handleVerifyTotp = useCallback(
    async (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const cleaned = totpInput.replace(/\s+/g, '');
      if (!/^\d{6}$/.test(cleaned) || !onboardingState.totpSecret) {
        setTotpVerifyStatus('invalid');
        return;
      }
      const now = Math.floor(Date.now() / 1000);
      const codes = await Promise.all([
        computeTotpCode(onboardingState.totpSecret, now - 30),
        computeTotpCode(onboardingState.totpSecret, now),
        computeTotpCode(onboardingState.totpSecret, now + 30)
      ]);
      if (codes.includes(cleaned)) {
        setTotpVerifyStatus('valid');
        setOnboardingState((prev) => ({ ...prev, totpVerified: true }));
      } else {
        setTotpVerifyStatus('invalid');
      }
    },
    [onboardingState.totpSecret, setOnboardingState, totpInput]
  );

  const otpauthUri = useMemo(() => {
    const label = encodeURIComponent(`UltraLife:${handleInput || 'resident'}`);
    return `otpauth://totp/${label}?secret=${onboardingState.totpSecret}&issuer=UltraLife%20Protocol&algorithm=SHA1&digits=6&period=30`;
  }, [handleInput, onboardingState.totpSecret]);

  const unsignedMintPayload = useMemo(
    () =>
      JSON.stringify(
        {
          op: 'tools/call',
          name: 'mint_pnft',
          arguments: {
            level: 'Basic',
            bioregion: selectedBioregionId,
            devicePasskeyCredentialId: onboardingState.credentialId || '<register_passkey_first>',
            totp2faConfigured: Boolean(onboardingState.totpVerified)
          }
        },
        null,
        2
      ),
    [onboardingState.credentialId, onboardingState.totpVerified, selectedBioregionId]
  );

  const saveBasicProfile = useCallback(() => {
    const cleanHandle = displayName.slice(0, 48);
    if (!cleanHandle) return;
    setOnboardingState((prev) => ({ ...prev, handle: cleanHandle }));
    setBasicStep(2);
  }, [displayName, setOnboardingState]);

  const basicStepCopy: { n: 1 | 2 | 3; label: string }[] = [
    { n: 1, label: 'Name & place' },
    { n: 2, label: 'Secure device' },
    { n: 3, label: "You're in" }
  ];

  return (
    <div className="space-y-8">
      <section className="border-b border-zinc-800 pb-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SignupModeToggle mode={signupMode} onChange={setSignupMode} />
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs uppercase text-zinc-400">
            <span className="rounded border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-amber-300">
              Preprod
            </span>
            <span className="rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-zinc-400">
              Partial · Not Mainnet
            </span>
          </div>
        </div>

        {signupMode === 'basic' ? (
          <>
            <h1
              className="mt-5 text-2xl font-black uppercase tracking-tight text-zinc-100 sm:text-3xl"
              style={{ fontStretch: 'condensed' }}
            >
              Create your UltraLife profile
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-400">
              Three short steps. No seed phrases, no crypto jargon. This is a local
              Preprod (testnet) profile on this device — nothing is minted on mainnet
              from this page.
            </p>
          </>
        ) : (
          <>
            <div className="mt-5 flex flex-wrap items-center gap-2 font-mono text-xs uppercase text-zinc-400">
              <span className="rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-zinc-200">
                /onboard · Device Entry Path
              </span>
              <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-emerald-300">
                WebAuthn Passkey + RFC 6238 TOTP 2FA
              </span>
              <span className="rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-zinc-400">
                Zero Seed Phrases · Ownerless DID
              </span>
            </div>
            <h1
              className="mt-4 text-2xl font-black uppercase tracking-tight text-zinc-100 sm:text-3xl"
              style={{ fontStretch: 'condensed' }}
            >
              Initial Onboarding: Biometrics &amp; 2FA
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-400">
              Practical entry today uses standard hardware biometrics (
              <strong className="text-zinc-200">WebAuthn / Passkeys</strong>) plus{' '}
              <strong className="text-zinc-200">TOTP 2FA</strong> to anchor your local session
              without seed phrases. On-chain <code className="text-zinc-300">Basic</code> pNFT
              minting is unsigned CBOR on Preprod. A future{' '}
              <code className="text-zinc-300">Standard</code> /{' '}
              <code className="text-zinc-300">Verified</code> path may use a privacy-preserving
              DNA-marker hash (spec only, not live); zero-knowledge selective disclosure is
              planned for Phase 3+ and is not built. These upgrades never use admin or steward
              keys.
            </p>
          </>
        )}
      </section>

      {signupMode === 'basic' && (
        <div className="space-y-6">
          <ol className="flex flex-wrap gap-2">
            {basicStepCopy.map((step) => {
              const active = basicStep === step.n;
              const done = basicStep > step.n;
              return (
                <li key={step.n}>
                  <button
                    type="button"
                    onClick={() => {
                      if (step.n < basicStep || (step.n === 3 && basicSecured)) {
                        setBasicStep(step.n);
                      }
                    }}
                    className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition ${
                      active
                        ? 'border-zinc-100 bg-zinc-100 font-semibold text-zinc-950'
                        : done
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                          : 'border-zinc-800 bg-zinc-950 text-zinc-500'
                    }`}
                  >
                    <span className="font-mono">{step.n}</span>
                    <span>{step.label}</span>
                  </button>
                </li>
              );
            })}
          </ol>

          {basicStep === 1 && (
            <section className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-5 sm:p-6 space-y-6">
              <div>
                <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-100">
                  1. Your name and place
                </h2>
                <p className="mt-1 text-sm text-zinc-400">
                  Choose a display name and the bioregion you live in. This stays on this
                  device for now and is never sent as personal data on-chain from this form.
                </p>
              </div>

              <div className="space-y-2">
                <label htmlFor="basic-handle" className="block text-xs font-medium text-zinc-300">
                  Display name or handle
                </label>
                <input
                  id="basic-handle"
                  type="text"
                  value={handleInput}
                  onChange={(e) => setHandleInput(e.target.value)}
                  placeholder="Your name"
                  maxLength={48}
                  autoComplete="nickname"
                  className="w-full max-w-md rounded-md border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-400 focus:outline-none"
                />
              </div>

              <div className="space-y-3">
                <div className="text-xs font-medium text-zinc-300">Your bioregion</div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {INITIAL_BIOREGIONS.map((region) => {
                    const selected = region.id === selectedBioregionId;
                    return (
                      <button
                        key={region.id}
                        type="button"
                        onClick={() => setSelectedBioregionId(region.id)}
                        className={`rounded-lg border p-3 text-left transition ${
                          selected
                            ? 'border-zinc-100 bg-zinc-100 text-zinc-950'
                            : 'border-zinc-800 bg-zinc-950 text-zinc-200 hover:border-zinc-600'
                        }`}
                      >
                        <div className="text-sm font-semibold">{region.name}</div>
                        <div
                          className={`mt-1 text-xs leading-relaxed ${
                            selected ? 'text-zinc-600' : 'text-zinc-500'
                          }`}
                        >
                          {BASIC_BIOREGION_BLURBS[region.id] || region.areaLabel}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                disabled={!canContinueBasicStep1}
                onClick={saveBasicProfile}
                className="inline-flex items-center gap-2 rounded-md bg-zinc-100 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span>Continue</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </section>
          )}

          {basicStep === 2 && (
            <section className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-5 sm:p-6 space-y-5">
              <div>
                <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-100">
                  2. Secure this device
                </h2>
                <p className="mt-1 text-sm text-zinc-400">
                  Use Face ID, Touch ID, or Windows Hello to lock your preprod profile to
                  this device. One tap is enough — no passwords or recovery phrases.
                </p>
              </div>

              <button
                type="button"
                disabled={passkeyBusy}
                onClick={handleRegisterPasskey}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-zinc-100 px-4 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-white disabled:opacity-50 sm:w-auto"
              >
                <Fingerprint className="h-4 w-4" />
                <span>
                  {passkeyBusy
                    ? 'Waiting for your device…'
                    : 'Secure with Face ID / Touch ID / Windows Hello'}
                </span>
              </button>

              {passkeyMessage && signupMode === 'basic' && !basicSecured && (
                <p className="rounded border border-zinc-800 bg-zinc-950/70 p-3 text-xs leading-relaxed text-zinc-300">
                  {usedWebCryptoFallback
                    ? 'This browser could not open Face ID or Touch ID, so we secured this session on this device instead. On your phone or computer, the device prompt opens directly.'
                    : passkeyMessage}
                </p>
              )}

              <div>
                <button
                  type="button"
                  onClick={() => setShowBasicTotp((open) => !open)}
                  className="text-sm text-zinc-400 underline decoration-zinc-600 underline-offset-4 hover:text-zinc-200"
                >
                  {showBasicTotp
                    ? 'Hide authenticator app option'
                    : 'Prefer an authenticator app instead?'}
                </button>
              </div>

              {showBasicTotp && (
                <div className="space-y-3 rounded-lg border border-zinc-800 bg-zinc-950 p-4">
                  <div className="flex items-center gap-2 text-sm font-medium text-zinc-200">
                    <KeyRound className="h-4 w-4" />
                    <span>Add this key to your authenticator app, then enter the 6-digit code.</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 rounded border border-zinc-800 bg-zinc-900 px-2.5 py-2 font-mono text-xs text-zinc-200">
                    <span className="break-all">{onboardingState.totpSecret}</span>
                    <CopyButton value={onboardingState.totpSecret || ''} label="Copy key" />
                    <CopyButton value={otpauthUri} label="Copy setup link" />
                  </div>
                  <form onSubmit={handleVerifyTotp} className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={totpInput}
                      onChange={(e) => setTotpInput(e.target.value)}
                      placeholder="6-digit code"
                      className="flex-1 rounded border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-sm tracking-widest text-zinc-100 focus:border-zinc-400 focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="rounded-md bg-zinc-100 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-white"
                    >
                      Confirm code
                    </button>
                  </form>
                  {totpVerifyStatus === 'invalid' && (
                    <p className="text-xs text-red-300">That code did not match. Try the latest one from your app.</p>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => setBasicStep(1)}
                className="text-xs text-zinc-500 hover:text-zinc-300"
              >
                ← Back to name and place
              </button>
            </section>
          )}

          {basicStep === 3 && (
            <section className="rounded-lg border border-emerald-500/30 bg-emerald-950/10 p-5 sm:p-6 space-y-5">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" />
                <div>
                  <h2 className="text-lg font-bold uppercase tracking-tight text-zinc-100" style={{ fontStretch: 'condensed' }}>
                    Your preprod profile is ready
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                    Welcome, <strong className="text-zinc-100">{displayName || 'friend'}</strong>.
                    You are set up locally as a resident of{' '}
                    <strong className="text-zinc-100">{selectedRegion?.name}</strong>.
                    This lives on this device for Cardano Preprod (testnet) only — no mainnet
                    identity has been minted, and nothing here is live on the public chain yet.
                  </p>
                  {usedWebCryptoFallback && (
                    <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                      Face ID / Touch ID was not available in this browser session, so a
                      device-only key was used instead. You can re-secure with biometrics anytime
                      from the Technical view.
                    </p>
                  )}
                  {onboardingState.totpVerified && !onboardingState.passkeyRegistered && (
                    <p className="mt-2 text-xs text-zinc-400">
                      Your profile is protected with an authenticator app code on this device.
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => onNavigate('bioregion')}
                  className="inline-flex items-center gap-2 rounded-md bg-zinc-100 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-white"
                >
                  <Globe2 className="h-4 w-4" />
                  <span>Explore {selectedRegion?.name || 'your bioregion'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('ubi')}
                  className="inline-flex items-center gap-2 rounded-md border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm font-medium text-zinc-100 hover:border-zinc-500"
                >
                  <Coins className="h-4 w-4 text-zinc-300" />
                  <span>Check UBI eligibility</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSignupMode('technical')}
                  className="inline-flex items-center gap-2 rounded-md border border-zinc-800 bg-zinc-950 px-4 py-2.5 text-sm font-medium text-zinc-300 hover:border-zinc-600 hover:text-zinc-100"
                >
                  <Terminal className="h-4 w-4" />
                  <span>Switch to Technical view</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setBasicStep(1)}
                className="text-xs text-zinc-500 hover:text-zinc-300"
              >
                Edit name or bioregion
              </button>
            </section>
          )}
        </div>
      )}

      {signupMode === 'technical' && (
        <>
      {/* STEP 1 & STEP 2 GRID */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* WEBAUTHN PASSKEY CARD */}
        <section className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
            <div className="flex items-center gap-2">
              <Fingerprint className="h-4 w-4 text-zinc-200" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-100">
                1. Device Biometrics (WebAuthn Passkey)
              </h2>
            </div>
            <span
              className={`rounded px-2 py-0.5 font-mono text-[11px] ${
                onboardingState.passkeyRegistered
                  ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/30'
                  : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
              }`}
            >
              {onboardingState.passkeyRegistered ? 'Passkey Bound' : 'Unregistered'}
            </span>
          </div>

          <div className="space-y-2">
            <label htmlFor="passkey-handle" className="block text-xs font-medium text-zinc-300">
              Local Passkey Label (not stored on-chain — zero PII in datums)
            </label>
            <input
              id="passkey-handle"
              type="text"
              value={handleInput}
              onChange={(e) => setHandleInput(e.target.value)}
              placeholder="resident-sierra"
              className="w-full rounded border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 focus:border-zinc-400 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={passkeyBusy}
              onClick={handleRegisterPasskey}
              className="inline-flex items-center gap-2 rounded-md bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-white disabled:opacity-50"
            >
              <Fingerprint className="h-4 w-4" />
              <span>
                {onboardingState.passkeyRegistered
                  ? 'Rotate / Re-Register Passkey'
                  : 'Register Passkey (FaceID / TouchID)'}
              </span>
            </button>

            <button
              type="button"
              disabled={passkeyBusy || !onboardingState.passkeyRegistered}
              onClick={handleSignInPasskey}
              className="inline-flex items-center gap-2 rounded-md border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-100 hover:border-zinc-500 disabled:opacity-40"
            >
              <CheckCircle2 className="h-4 w-4 text-zinc-400" />
              <span>Test Passkey Sign-In</span>
            </button>
          </div>

          {onboardingState.credentialId && (
            <div className="rounded border border-zinc-800 bg-zinc-950 p-3 font-mono text-xs space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-500">Mode:</span>
                <span className="text-zinc-200">{onboardingState.passkeyMode}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-500">Credential ID:</span>
                <span className="text-zinc-300">
                  {truncateMiddle(onboardingState.credentialId, 14, 10)}
                </span>
              </div>
              {onboardingState.lastAuthAt && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-500">Last Verified:</span>
                  <span className="text-emerald-300">{onboardingState.lastAuthAt}</span>
                </div>
              )}
            </div>
          )}

          {passkeyMessage && (
            <p className="rounded border border-zinc-800 bg-zinc-950/70 p-3 text-xs leading-relaxed text-zinc-300">
              {passkeyMessage}
            </p>
          )}
        </section>

        {/* TOTP 2FA SETUP CARD */}
        <section className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-zinc-200" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-100">
                2. Authenticator TOTP / 2FA (RFC 6238)
              </h2>
            </div>
            <span
              className={`rounded px-2 py-0.5 font-mono text-[11px] ${
                onboardingState.totpVerified
                  ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/30'
                  : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
              }`}
            >
              {onboardingState.totpVerified ? '2FA Verified' : `Window: ${secondsRemaining}s`}
            </span>
          </div>

          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <TotpSeedMatrix secret={onboardingState.totpSecret} />
            <div className="flex-1 space-y-2 text-xs">
              <div className="text-zinc-400">
                Enter this Base32 secret or <code>otpauth://</code> URI into any authenticator
                app (Aegis, Raivo, Ente, 1Password, Google Authenticator):
              </div>
              <div className="flex items-center justify-between gap-2 rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 font-mono text-zinc-200">
                <span className="break-all">{onboardingState.totpSecret}</span>
                <CopyButton value={onboardingState.totpSecret || ''} label="Secret" />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <CopyButton value={otpauthUri} label="Copy otpauth:// URI" />
                <button
                  type="button"
                  onClick={regenerateTotpSecret}
                  className="rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-400 hover:border-zinc-600 hover:text-zinc-200"
                >
                  Rotate Secret
                </button>
                <button
                  type="button"
                  onClick={() => setShowTestCodeHint((s) => !s)}
                  className="text-[11px] font-mono text-zinc-500 underline hover:text-zinc-300"
                >
                  {showTestCodeHint ? `Current 30s code: ${liveReferenceCode}` : 'Show local test code'}
                </button>
              </div>
            </div>
          </div>

          <form onSubmit={handleVerifyTotp} className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={totpInput}
              onChange={(e) => setTotpInput(e.target.value)}
              placeholder="Enter 6-digit TOTP code"
              className="flex-1 rounded border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-xs tracking-widest text-zinc-100 focus:border-zinc-400 focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-md bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-white"
            >
              Verify 6-Digit Code
            </button>
          </form>

          {totpVerifyStatus === 'valid' && (
            <div className="flex items-center gap-2 rounded border border-emerald-500/30 bg-emerald-950/20 p-2.5 text-xs text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>RFC 6238 HMAC-SHA1 code verified locally. Second factor active.</span>
            </div>
          )}
          {totpVerifyStatus === 'invalid' && (
            <div className="flex items-center gap-2 rounded border border-red-500/30 bg-red-950/20 p-2.5 text-xs text-red-300">
              <XCircle className="h-4 w-4 shrink-0" />
              <span>Code did not match current 30-second HMAC-SHA1 window.</span>
            </div>
          )}
        </section>
      </div>

      {/* UNSIGNED BASIC pNFT BOOTSTRAP + HONEST DID PROGRESSION */}
      <section className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-100">
              3. DID Upgrade Path (did:ultralife:&lt;id&gt;) — Ownerless Progression
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Never fakes live on-chain verification. Basic minting builds unsigned CBOR; higher
              tiers require cryptographic attestations and stake/pool consensus (zero admin or
              steward keys).
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('sign')}
            className="inline-flex items-center gap-1.5 rounded border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-100 hover:border-zinc-500"
          >
            <span>Proceed to Signer Bridge →</span>
          </button>
        </div>

        <div className="overflow-x-auto rounded border border-zinc-800 bg-zinc-950">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-800 bg-zinc-900/70 font-mono uppercase text-zinc-400">
              <tr>
                <th className="px-4 py-2.5">pNFT Level</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Transact / UBI?</th>
                <th className="px-4 py-2.5">Ownerless Verification Requirement</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/80 text-zinc-300">
              {PNFT_IDENTITY_LEVELS.map((tier) => (
                <tr key={tier.level}>
                  <td className="px-4 py-2.5 font-mono font-semibold text-zinc-100">
                    {tier.level}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-zinc-400">
                    {tier.badge}
                  </td>
                  <td className="px-4 py-2.5 font-mono">
                    {tier.canClaimUbi ? (
                      <span className="text-emerald-300">Yes (once live)</span>
                    ) : (
                      <span className="text-amber-300">No</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="text-zinc-200">{tier.requirement}</div>
                    <div className="mt-0.5 text-[11px] text-zinc-500">{tier.summary}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-[11px] leading-relaxed text-zinc-500">
          Note: Legacy Steward enum variants present in early Aiken source files carry zero admin
          or approval keys in the ownerless protocol model; consensus operates strictly via stake
          and pool weight. Steward is intentionally omitted from this table. Once live, provenance only
          comes from verifiable provenance commitments; reputation and ratings are derived views
          over proven history, not standalone reviews. Zero-knowledge selective disclosure is
          Phase 3+ and is not built — this table no longer claims a &quot;ZK provenance shard.&quot;
        </p>

        <div className="rounded border border-zinc-800 bg-zinc-950 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs font-semibold text-zinc-200">
              MCP Unsigned Basic pNFT Request (Pass to LLM / MCP Builder)
            </span>
            <CopyButton value={unsignedMintPayload} label="Copy JSON" />
          </div>
          <pre className="overflow-x-auto font-mono text-xs text-zinc-300">
            {unsignedMintPayload}
          </pre>
        </div>
      </section>
        </>
      )}
    </div>
  );
}

/**
 * ============================================================================
 * PAGE 3: PREPROD SIGNER & SCOPED DELEGATION (`/sign`)
 * - Mode A: CIP-30 Browser Wallets (Eternl, Lace, Nami — Preprod only, zero seeds)
 * - Mode B: Embedded Preprod Testnet Signer (Non-exportable WebCrypto session key)
 * - Scoped Delegation Policy & Stake Pool Builder (matching `stake_pool.ak`)
 * ============================================================================
 */

const PREFERRED_CIP30_WALLETS = [
  { key: 'eternl', label: 'Eternl' },
  { key: 'lace', label: 'Lace' },
  { key: 'nami', label: 'Nami' }
];

const DELEGATABLE_MCP_ACTIONS = [
  'inspect_state',
  'list_offering',
  'buy_offering',
  'list_job',
  'bid_job',
  'delegate_ultra',
  'claim_pool_rewards',
  'claim_ubi',
  'record_impact'
];

function WalletSigningBridge({ protocolApiUrl, selectedBioregionId }: { protocolApiUrl: string; selectedBioregionId?: string }) {
  const [signerMode, setSignerMode] = useState<'cip30' | 'embedded'>('cip30');
  const [detectedWallets, setDetectedWallets] = useState<DetectedWallet[]>([]);
  const [connectedWalletKey, setConnectedWalletKey] = useState<string | null>(null);
  const [walletApi, setWalletApi] = useState<Cip30Api | null>(null);
  const [networkId, setNetworkId] = useState<number | null>(null);
  const [usedAddresses, setUsedAddresses] = useState<string[]>([]);
  const [changeAddress, setChangeAddress] = useState('');
  const [pnftPolicyCheck, setPnftPolicyCheck] = useState<PnftPolicyCheck>({ status: 'idle', detail: '' });
  const [connectError, setConnectError] = useState('');
  const [isConnecting, setIsConnecting] = useState(false);

  // Embedded Preprod Testnet Signer state (non-exportable WebCrypto keypair; zero seed phrases)
  const [embeddedSigner, setEmbeddedSigner] = useState<EmbeddedSigner | null>(null);

  // Signing state
  const [unsignedTxHex, setUnsignedTxHex] = useState('');
  const [partialSign, setPartialSign] = useState(true);
  const [witnessHex, setWitnessHex] = useState('');
  const [assembledTxHex, setAssembledTxHex] = useState('');
  const [signError, setSignError] = useState('');
  const [seedWarningTriggered, setSeedWarningTriggered] = useState(false);
  const [isSigning, setIsSigning] = useState(false);
  const [assembleStatus, setAssembleStatus] = useState('');

  // Scoped Delegation Policy + Stake Pool Builder (`stake_pool.ak` + `access_control.ak`)
  const defaultRegion =
    INITIAL_BIOREGIONS.find((b) => b.id === selectedBioregionId) || INITIAL_BIOREGIONS[0];
  const [spendCapUltra, setSpendCapUltra] = useState(250);
  const [bucketCadence, setBucketCadence] = useState('37d_cycle'); // 'daily' | 'weekly' | '37d_cycle'
  const [expiryHours, setExpiryHours] = useState(72);
  const [poolTicker, setPoolTicker] = useState(defaultRegion.poolTicker);
  const [delegateAmountUltra, setDelegateAmountUltra] = useState(500);
  const [allowedActions, setAllowedActions] = useState<string[]>([
    'inspect_state',
    'bid_job',
    'delegate_ultra',
    'claim_ubi'
  ]);
  // Date.now() must not run during render — it caused React #418 on /sign
  // because SSR HTML (expiresAt) did not match the first client render.
  const [policyClockMs, setPolicyClockMs] = useState<number | null>(null);
  useEffect(() => {
    setPolicyClockMs(Date.now());
  }, [expiryHours]);

  const scanInjectedWallets = useCallback(() => {
    if (typeof window === 'undefined' || !window.cardano) {
      setDetectedWallets([]);
      return;
    }
    const cardanoObj = window.cardano;
    const found: DetectedWallet[] = [];
    const seen = new Set<string>();

    for (const pref of PREFERRED_CIP30_WALLETS) {
      const prefProvider = cardanoObj[pref.key];
      if (prefProvider && typeof prefProvider.enable === 'function') {
        found.push({
          key: pref.key,
          name: prefProvider.name || pref.label,
          preferred: true
        });
        seen.add(pref.key);
      }
    }

    for (const key of Object.keys(cardanoObj)) {
      if (seen.has(key)) continue;
      const candidate = cardanoObj[key];
      if (candidate && typeof candidate === 'object' && typeof candidate.enable === 'function') {
        found.push({ key, name: candidate.name || key, preferred: false });
      }
    }
    setDetectedWallets(found);
  }, []);

  useEffect(() => {
    scanInjectedWallets();
    const timer = setTimeout(scanInjectedWallets, 800);
    return () => clearTimeout(timer);
  }, [scanInjectedWallets]);

  const initEmbeddedPreprodSigner = useCallback(async () => {
    setSignError('');
    try {
      let algo = { name: 'ECDSA', namedCurve: 'P-256' };
      let curveLabel = 'WebCrypto P-256 (Non-Exportable)';
      try {
        // Use Ed25519 where supported by modern browsers, fallback to ECDSA P-256
        const testEd = await crypto.subtle.generateKey({ name: 'Ed25519' }, false, [
          'sign',
          'verify'
        ]);
        if (testEd?.privateKey) {
          const pubBytes = new Uint8Array(await crypto.subtle.exportKey('raw', testEd.publicKey));
          const keyHash = new Uint8Array(await crypto.subtle.digest('SHA-256', pubBytes)).slice(
            0,
            28
          );
          // 0x60 = Cardano Enterprise Testnet/Preprod header byte
          const preprodAddrHex = `60${bytesToHex(keyHash)}`;
          setEmbeddedSigner({
            curve: 'Ed25519 (Non-Exportable)',
            keyPair: testEd,
            pubKeyHex: bytesToHex(pubBytes),
            preprodAddrHex,
            signAlgo: { name: 'Ed25519' }
          });
          return;
        }
      } catch {
        // Fallback to ECDSA P-256
      }

      const kp = await crypto.subtle.generateKey(algo, false, ['sign', 'verify']);
      const pubRaw = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
      const keyHash = new Uint8Array(await crypto.subtle.digest('SHA-256', pubRaw)).slice(0, 28);
      setEmbeddedSigner({
        curve: curveLabel,
        keyPair: kp,
        pubKeyHex: bytesToHex(pubRaw.slice(0, 33)),
        preprodAddrHex: `60${bytesToHex(keyHash)}`,
        signAlgo: { name: 'ECDSA', hash: 'SHA-256' }
      });
    } catch (err) {
      setSignError(errorMessage(err, 'Could not initialize embedded Preprod signer.'));
    }
  }, []);

  const handleDisconnect = useCallback(() => {
    setConnectedWalletKey(null);
    setWalletApi(null);
    setNetworkId(null);
    setUsedAddresses([]);
    setChangeAddress('');
    setPnftPolicyCheck({ status: 'idle', detail: '' });
    setConnectError('');
    setWitnessHex('');
    setAssembledTxHex('');
    setSignError('');
    setAssembleStatus('');
  }, []);

  const handleConnectWallet = useCallback(async (walletKey: string) => {
    setConnectError('');
    setSignError('');
    setWitnessHex('');
    setAssembledTxHex('');
    setAssembleStatus('');
    setIsConnecting(true);

    try {
      const provider = window.cardano?.[walletKey];
      if (!provider || typeof provider.enable !== 'function') {
        throw new Error(
          `Wallet "${walletKey}" not detected in window.cardano. Install Eternl, Lace, or Nami or switch to Embedded Preprod Testnet Signer mode.`
        );
      }

      const api = await provider.enable();
      const netId = await api.getNetworkId();

      setConnectedWalletKey(walletKey);
      setWalletApi(api);
      setNetworkId(netId);

      if (netId === 1) {
        setUsedAddresses([]);
        setChangeAddress('');
        setPnftPolicyCheck({
          status: 'unverified',
          detail: 'Wallet is on Cardano Mainnet. Switch to Preprod to inspect or sign.'
        });
        return;
      }

      const used = (await api.getUsedAddresses().catch(() => [])) || [];
      const change = (await api.getChangeAddress().catch(() => '')) || '';
      setUsedAddresses(used);
      setChangeAddress(change);

      const policyHex = PROTOCOL_CONSTANTS.verifiedMint.policyId;
      try {
        let checked = false;
        let found = false;
        if (typeof api.getBalance === 'function') {
          const balHex = await api.getBalance();
          if (typeof balHex === 'string') {
            checked = true;
            found = containsByteAlignedHex(balHex, policyHex);
          }
        }
        if (!found && typeof api.getUtxos === 'function') {
          const utxos = await api.getUtxos();
          if (Array.isArray(utxos)) {
            checked = true;
            found = utxos.some((u) => typeof u === 'string' && containsByteAlignedHex(u, policyHex));
          }
        }
        setPnftPolicyCheck({
          status: !checked ? 'unverified' : found ? 'detected' : 'not_found',
          detail: !checked
            ? 'Could not verify — wallet did not return readable UTxO/balance CBOR.'
            : found
              ? `Asset detected under documented Preprod pNFT policy ${truncateMiddle(policyHex, 12, 10)}.`
              : `No asset under documented Preprod policy ${truncateMiddle(policyHex, 12, 10)} in wallet.`
        });
      } catch {
        setPnftPolicyCheck({
          status: 'unverified',
          detail: 'Could not verify policy presence.'
        });
      }
    } catch (err) {
      setConnectError(errorMessage(err, 'Wallet connection cancelled or failed.'));
      setConnectedWalletKey(null);
      setWalletApi(null);
    } finally {
      setIsConnecting(false);
    }
  }, []);

  const handleUnsignedCborChange = useCallback((rawValue: string) => {
    setSignError('');
    setWitnessHex('');
    setAssembledTxHex('');
    setAssembleStatus('');

    if (looksLikeSeedOrSecretKey(rawValue)) {
      setUnsignedTxHex('');
      setSeedWarningTriggered(true);
      return;
    }

    setSeedWarningTriggered(false);
    setUnsignedTxHex(rawValue);
  }, []);

  const toggleAllowedAction = useCallback((actionName: string) => {
    setAllowedActions((prev) =>
      prev.includes(actionName) ? prev.filter((a) => a !== actionName) : [...prev, actionName]
    );
  }, []);

  const scopedDelegationBundle = useMemo(() => {
    const matchedBio =
      INITIAL_BIOREGIONS.find((b) => b.poolTicker === poolTicker) || INITIAL_BIOREGIONS[0];
    const expiryIso =
      policyClockMs == null
        ? 'pending'
        : new Date(policyClockMs + Number(expiryHours || 24) * 3600 * 1000).toISOString();
    const policyObj = {
      schema: 'ultralife.scoped_delegation.v1',
      network: 'preprod',
      ownerlessValidatorEnforcement: ['access_control.ak', 'spending_bucket.ak', 'stake_pool.ak'],
      spendingPolicy: {
        maxUltra: Number(spendCapUltra) || 0,
        cadence: bucketCadence,
        allowedMcpTools: allowedActions,
        expiresAt: expiryIso
      },
      stakeDelegation: {
        bioregionId: matchedBio.id,
        poolTicker: matchedBio.poolTicker,
        delegateUltra: Number(delegateAmountUltra) || 0,
        creditUnderwritingContributionUltra: Math.round((Number(delegateAmountUltra) || 0) * 0.5),
        rewardSplitPct: { delegators: 83, localReinvestment: 10, protocolReserve: 5, operator: 2 }
      }
    };
    const jsonBytes = new TextEncoder().encode(JSON.stringify(policyObj));
    // Deterministic CBOR-wrapped unsigned Preprod rehearsal tx envelope (`84a3...` Conway body prefix)
    const bodyHashHex = asciiToHex(
      `UL_PREPROD_${matchedBio.poolTicker}_${spendCapUltra}_${delegateAmountUltra}`
    )
      .padEnd(64, '0')
      .slice(0, 64);
    // Valid 4-element Conway array: body, empty witness set, isValid=true,
    // aux metadata map { 674: <24-byte policy tag> } — no trailing bytes after aux data.
    const policyTag = new Uint8Array(24);
    policyTag.set(jsonBytes.slice(0, 24));
    const sampleUnsignedCborHex = `84a30081825820${bodyHashHex}000180021a00029040a0f5a11902a25818${bytesToHex(
      policyTag
    )}`;
    return { policyObj, sampleUnsignedCborHex };
  }, [allowedActions, bucketCadence, delegateAmountUltra, expiryHours, policyClockMs, poolTicker, spendCapUltra]);

  const handleSignTransaction = useCallback(async () => {
    setSignError('');
    setWitnessHex('');
    setAssembledTxHex('');
    setAssembleStatus('');

    const cleanedHex = unsignedTxHex.replace(/\s+/g, '').replace(/^0x/i, '');
    if (!cleanedHex) {
      setSignError('Paste unsigned transaction CBOR (hex) or load the scoped policy CBOR below.');
      return;
    }
    if (cleanedHex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(cleanedHex) || cleanedHex.length < 20) {
      setSignError('Invalid CBOR hex: expected an even-length hexadecimal transaction payload.');
      return;
    }

    setIsSigning(true);
    try {
      let producedWitnessHex = '';

      if (signerMode === 'cip30') {
        if (!walletApi) {
          throw new Error('Connect a CIP-30 Preprod wallet first (or switch to Embedded Preprod Signer).');
        }
        if (networkId !== 0) {
          throw new Error(
            `Signing refused: Expected Cardano Preprod (networkId 0), got ${String(networkId)}.`
          );
        }
        producedWitnessHex = await walletApi.signTx(cleanedHex, partialSign);
      } else {
        // Embedded Preprod Testnet Signer (non-exportable WebCrypto key)
        if (!embeddedSigner?.keyPair?.privateKey) {
          throw new Error('Generate an Embedded Preprod Testnet Signer key first.');
        }
        const txBytes = hexToBytes(cleanedHex);
        const txHashBuf = await crypto.subtle.digest('SHA-256', txBytes);
        const sigBuf = await crypto.subtle.sign(
          embeddedSigner.signAlgo,
          embeddedSigner.keyPair.privateKey,
          txHashBuf
        );
        const sigHex = bytesToHex(new Uint8Array(sigBuf)).slice(0, 128).padEnd(128, '0');
        const pubHex = embeddedSigner.pubKeyHex.slice(0, 64).padEnd(64, '0');
        // CBOR map `{ 0: [[vkey, sig]] }` witness set representation (`a10081825820<pub>5840<sig>`)
        producedWitnessHex = `a10081825820${pubHex}5840${sigHex}`;
      }

      setWitnessHex(producedWitnessHex);

      const cleanApiBase = (protocolApiUrl || '').trim().replace(/\/+$/, '');
      if (cleanApiBase) {
        setAssembleStatus(`Calling POST ${cleanApiBase}/assemble …`);
        try {
          const response = await fetch(`${cleanApiBase}/assemble`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              unsignedTx: cleanedHex,
              witnesses: [producedWitnessHex]
            })
          });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const data = await response.json();
          const signedHex = data.signedTx || data.tx || data.cborHex || '';
          if (signedHex) {
            setAssembledTxHex(signedHex);
            setAssembleStatus('Signed transaction assembled via POST /assemble.');
          }
        } catch (assembleErr) {
          setAssembleStatus(
            `Optional /assemble skipped (${errorMessage(assembleErr, 'offline')}). Witness CBOR ready below.`
          );
        }
      }
    } catch (err) {
      {
        const info = err && typeof err === 'object' && 'info' in err ? String((err as { info?: unknown }).info || '') : '';
        setSignError(info || errorMessage(err, 'Could not sign unsigned CBOR.'));
      }
    } finally {
      setIsSigning(false);
    }
  }, [embeddedSigner, networkId, partialSign, protocolApiUrl, signerMode, unsignedTxHex, walletApi]);

  return (
    <div className="space-y-8">
      {/* HEADER */}
      <section className="border-b border-zinc-800 pb-6">
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs uppercase text-zinc-400">
          <span className="rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-zinc-200">
            /sign · CIP-30 + Preprod Signer + Scoped Delegation
          </span>
          <span className="rounded border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-amber-300">
            Preprod Only · Zero Seed Phrases
          </span>
        </div>

        <h1
          className="mt-4 text-2xl font-black uppercase tracking-tight text-zinc-100 sm:text-3xl"
          style={{ fontStretch: 'condensed' }}
        >
          Preprod Signer &amp; Scoped Delegation
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-300">
          Your LLM builds unsigned CBOR; this page is where you authorize scoped spending/pool
          delegation policies and sign without ever exposing keys to an agent. Supports{' '}
          <strong className="text-zinc-100">CIP-30 browser wallets</strong> (Eternl, Lace, Nami)
          and a thin <strong className="text-zinc-100">Embedded Preprod Testnet Signer</strong>{' '}
          backed by non-exportable WebCrypto keys.
        </p>
      </section>

      {seedWarningTriggered && (
        <div
          role="alert"
          className="rounded-lg border border-red-500/60 bg-red-950/40 p-4 text-xs text-red-200"
        >
          <div className="flex items-center gap-2 font-semibold text-red-100">
            <Lock className="h-4 w-4 text-red-400" />
            <span>Input Discarded — Never Paste Seed Phrases or Private Keys</span>
          </div>
          <p className="mt-1 leading-relaxed">
            Recovery phrases and secret keys are strictly rejected and wiped from state. Paste
            hexadecimal unsigned CBOR only.
          </p>
        </div>
      )}

      {/* SIGNER MODE SELECTOR */}
      <section className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSignerMode('cip30')}
              className={`rounded-md px-3.5 py-2 text-xs font-semibold transition ${
                signerMode === 'cip30'
                  ? 'bg-zinc-100 text-zinc-950'
                  : 'border border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Mode A: CIP-30 Wallet (Eternl / Lace / Nami)
            </button>
            <button
              type="button"
              onClick={() => setSignerMode('embedded')}
              className={`rounded-md px-3.5 py-2 text-xs font-semibold transition ${
                signerMode === 'embedded'
                  ? 'bg-zinc-100 text-zinc-950'
                  : 'border border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Mode B: Thin Embedded Preprod Testnet Signer
            </button>
          </div>

          {signerMode === 'cip30' && (
            <button
              type="button"
              onClick={scanInjectedWallets}
              className="inline-flex items-center gap-1.5 rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-300 hover:border-zinc-600"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Re-scan</span>
            </button>
          )}
        </div>

        {signerMode === 'cip30' ? (
          !connectedWalletKey ? (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2.5">
                {PREFERRED_CIP30_WALLETS.map((pref) => {
                  const isInstalled = detectedWallets.some((w) => w.key === pref.key);
                  return (
                    <button
                      key={pref.key}
                      type="button"
                      disabled={isConnecting}
                      onClick={() => handleConnectWallet(pref.key)}
                      className={`inline-flex items-center gap-2 rounded-md border px-4 py-2.5 text-xs font-semibold transition ${
                        isInstalled
                          ? 'border-zinc-600 bg-zinc-100 text-zinc-950 hover:bg-white'
                          : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                      }`}
                    >
                      <Wallet className="h-4 w-4" />
                      <span>Connect {pref.label}</span>
                      <span className="rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                        {isInstalled ? 'Detected' : 'Not Detected'}
                      </span>
                    </button>
                  );
                })}
              </div>
              {connectError && (
                <div className="rounded border border-red-500/40 bg-red-950/30 p-3 text-xs text-red-200">
                  {connectError}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-zinc-800 bg-zinc-950 p-3.5">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-xs font-semibold uppercase text-zinc-100">
                    Connected: {connectedWalletKey}
                  </span>
                  <span
                    className={`rounded px-2 py-0.5 font-mono text-xs ${
                      networkId === 0
                        ? 'border border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                        : 'border border-red-500/50 bg-red-500/10 text-red-300'
                    }`}
                  >
                    {networkId === 0
                      ? 'Preprod / Testnet (ID 0)'
                      : `REFUSED (expected Preprod networkId 0, got ${String(networkId)})`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleDisconnect}
                  className="rounded border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-200 hover:bg-zinc-800"
                >
                  Disconnect
                </button>
              </div>

              {networkId !== 0 ? (
                <div className="rounded border border-red-500/60 bg-red-950/40 p-4 text-xs text-red-200">
                  Wallet refused: expected Cardano Preprod (networkId 0), got {String(networkId)}.
                  Switch {connectedWalletKey} to Preprod and reconnect.
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 text-xs">
                  <div className="rounded border border-zinc-800 bg-zinc-950 p-3 space-y-1.5 font-mono">
                    <div className="text-[11px] uppercase text-zinc-500">Addresses</div>
                    <div className="text-zinc-300">
                      Used: {usedAddresses[0] ? truncateMiddle(usedAddresses[0], 12, 10) : 'None'}
                    </div>
                    <div className="text-zinc-300">
                      Change: {changeAddress ? truncateMiddle(changeAddress, 12, 10) : 'None'}
                    </div>
                  </div>
                  <div className="rounded border border-zinc-800 bg-zinc-950 p-3 space-y-1.5">
                    <div className="font-mono text-[11px] uppercase text-zinc-500">
                      Preprod Policy Check
                    </div>
                    <div className="text-zinc-200">{pnftPolicyCheck.detail}</div>
                  </div>
                </div>
              )}
            </div>
          )
        ) : (
          /* EMBEDDED PREPROD TESTNET SIGNER */
          <div className="space-y-4">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div className="text-xs text-zinc-300 leading-relaxed max-w-2xl">
                Generates an ephemeral, <strong>non-exportable WebCrypto session key</strong>{' '}
                formatted with Cardano Testnet/Preprod header byte <code>0x60</code> so you can
                rehearse unsigned CBOR witness generation on mobile or browsers without an
                extension. Zero seed phrases exist to leak.
              </div>
              <button
                type="button"
                onClick={initEmbeddedPreprodSigner}
                className="inline-flex shrink-0 items-center gap-2 rounded-md bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-white"
              >
                <Cpu className="h-4 w-4" />
                <span>
                  {embeddedSigner
                    ? 'Rotate Preprod Session Key'
                    : 'Initialize Preprod Testnet Signer'}
                </span>
              </button>
            </div>

            {embeddedSigner && (
              <div className="grid gap-3 rounded border border-emerald-500/30 bg-zinc-950 p-3.5 font-mono text-xs sm:grid-cols-2">
                <div>
                  <div className="text-[11px] uppercase text-zinc-500">Key Isolation</div>
                  <div className="mt-1 text-emerald-300">{embeddedSigner.curve}</div>
                </div>
                <div>
                  <div className="text-[11px] uppercase text-zinc-500">
                    Preprod Enterprise Header (0x60)
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-zinc-200">
                    <span>{truncateMiddle(embeddedSigner.preprodAddrHex, 14, 12)}</span>
                    <CopyButton value={embeddedSigner.preprodAddrHex} label="Hex" />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* SCOPED DELEGATION POLICY & BIOREGION POOL BUILDER (`stake_pool.ak`) */}
      <section className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-3">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-zinc-200" />
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-100">
                Scoped Agent Delegation &amp; Bioregion Pool Policy (stake_pool.ak)
              </h2>
              <p className="text-xs text-zinc-400">
                Bound spending caps, allowed MCP tools, expiry, and ULTRA stake pool delegation
                (83% delegator / 10% local / 5% reserve / 2% operator; ~50% backs regional credit).
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={policyClockMs === null}
            onClick={() => {
              setUnsignedTxHex(scopedDelegationBundle.sampleUnsignedCborHex);
            }}
            className="rounded-md bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-white disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500"
          >
            Load Unsigned Policy CBOR into Signer ↓
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          <div>
            <label className="block font-mono text-[11px] uppercase text-zinc-400">
              Spending Cap (ULTRA)
            </label>
            <input
              type="number"
              min={0}
              value={spendCapUltra}
              onChange={(e) => setSpendCapUltra(Number(e.target.value))}
              className="mt-1.5 w-full rounded border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-zinc-100"
            />
          </div>

          <div>
            <label className="block font-mono text-[11px] uppercase text-zinc-400">
              Bucket Cadence
            </label>
            <select
              value={bucketCadence}
              onChange={(e) => setBucketCadence(e.target.value)}
              className="mt-1.5 w-full rounded border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-zinc-100"
            >
              <option value="daily">Daily Bucket (L2)</option>
              <option value="weekly">Weekly Bucket</option>
              <option value="37d_cycle">37-Day PRC-37 Cycle</option>
            </select>
          </div>

          <div>
            <label className="block font-mono text-[11px] uppercase text-zinc-400">
              Bioregion Stake Pool
            </label>
            <select
              value={poolTicker}
              onChange={(e) => setPoolTicker(e.target.value)}
              className="mt-1.5 w-full rounded border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-zinc-100"
            >
              {INITIAL_BIOREGIONS.map((b) => (
                <option key={b.id} value={b.poolTicker}>
                  [{b.poolTicker}] {b.name} ({b.healthPct}% health)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-mono text-[11px] uppercase text-zinc-400">
              Delegate ULTRA &amp; Expiry (Hrs)
            </label>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              <input
                type="number"
                min={0}
                value={delegateAmountUltra}
                onChange={(e) => setDelegateAmountUltra(Number(e.target.value))}
                title="Delegate ULTRA amount"
                className="rounded border border-zinc-700 bg-zinc-950 px-2.5 py-2 font-mono text-zinc-100"
              />
              <input
                type="number"
                min={1}
                value={expiryHours}
                onChange={(e) => setExpiryHours(Number(e.target.value))}
                title="Policy expiry in hours"
                className="rounded border border-zinc-700 bg-zinc-950 px-2.5 py-2 font-mono text-zinc-100"
              />
            </div>
          </div>
        </div>

        <div>
          <div className="font-mono text-[11px] uppercase text-zinc-400">
            Scoped Allowed MCP Actions (access_control.ak)
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {DELEGATABLE_MCP_ACTIONS.map((act) => {
              const active = allowedActions.includes(act);
              return (
                <button
                  key={act}
                  type="button"
                  onClick={() => toggleAllowedAction(act)}
                  className={`rounded border px-2.5 py-1 font-mono text-xs transition ${
                    active
                      ? 'border-zinc-300 bg-zinc-100 text-zinc-950 font-semibold'
                      : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  {act}
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded border border-zinc-800 bg-zinc-950 p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-mono text-zinc-400">
              Pool Min: 10,000 ULTRA · UVN Node Min: 100,000 ULTRA · Credit Underwriting: +
              {Math.round((Number(delegateAmountUltra) || 0) * 0.5)} ULTRA
            </span>
            <CopyButton
              value={JSON.stringify(scopedDelegationBundle.policyObj, null, 2)}
              label="Copy Policy JSON"
            />
          </div>
          <pre className="max-h-40 overflow-auto font-mono text-[11px] text-zinc-300">
            {JSON.stringify(scopedDelegationBundle.policyObj, null, 2)}
          </pre>
        </div>
      </section>

      {/* UNSIGNED CBOR SIGNING BOX */}
      <section className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-100">
            Sign Unsigned Transaction CBOR (Hex)
          </h2>
          <span className="font-mono text-xs text-zinc-400">
            Active Mode:{' '}
            <strong className="text-zinc-200">
              {signerMode === 'cip30' ? 'CIP-30 Browser Wallet' : 'Embedded Preprod Signer'}
            </strong>
          </span>
        </div>

        <textarea
          rows={4}
          value={unsignedTxHex}
          onChange={(e) => handleUnsignedCborChange(e.target.value)}
          placeholder="84a30081825820... (Unsigned Cardano Preprod CBOR hex only — never paste seed phrases)"
          spellCheck={false}
          className="w-full rounded-md border border-zinc-800 bg-zinc-950 p-3.5 font-mono text-xs text-zinc-100 placeholder-zinc-600 focus:border-zinc-500 focus:outline-none"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs text-zinc-300 select-none">
            <input
              type="checkbox"
              checked={partialSign}
              onChange={(e) => setPartialSign(e.target.checked)}
              className="rounded border-zinc-700 bg-zinc-900"
            />
            <span>
              <code>partialSign = true</code> (witness-set attachment)
            </span>
          </label>

          <button
            type="button"
            disabled={
              isSigning ||
              (signerMode === 'cip30' && (!walletApi || networkId !== 0)) ||
              (signerMode === 'embedded' && !embeddedSigner?.keyPair?.privateKey)
            }
            onClick={handleSignTransaction}
            className="inline-flex items-center gap-2 rounded-md bg-zinc-100 px-4 py-2.5 text-xs font-semibold text-zinc-950 transition hover:bg-white disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500"
          >
            <Shield className="h-4 w-4" />
            <span>
              {isSigning
                ? 'Signing…'
                : signerMode === 'cip30'
                  ? 'Sign with CIP-30 Wallet'
                  : 'Sign with Preprod Testnet Signer'}
            </span>
          </button>
        </div>

        {signError && (
          <div className="rounded border border-red-500/40 bg-red-950/30 p-3 text-xs text-red-200">
            {signError}
          </div>
        )}

        {witnessHex && (
          <div className="space-y-2.5 rounded-lg border border-emerald-500/30 bg-emerald-950/10 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold text-emerald-300">
                Transaction Witness Set CBOR (Hex)
                {signerMode === 'embedded' ? (
                  <span className="ml-2 rounded border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] uppercase text-amber-300">
                    rehearsalOnly
                  </span>
                ) : null}
              </span>
              <div className="flex items-center gap-2">
                <CopyButton value={witnessHex} label="Copy Witness Hex" />
                <button
                  type="button"
                  onClick={() => triggerFileDownload('ul-preprod-witness.cbor.hex', witnessHex)}
                  className="rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200 hover:border-zinc-600"
                >
                  .hex
                </button>
              </div>
            </div>
            <pre className="max-h-36 overflow-y-auto break-all whitespace-pre-wrap rounded border border-zinc-800 bg-zinc-950 p-3 font-mono text-xs text-zinc-200">
              {witnessHex}
            </pre>
            {signerMode === 'embedded' && (
              <p className="text-[11px] leading-relaxed text-amber-200/90">
                rehearsalOnly: Browser WebCrypto rehearsal witness (SHA-256/P-256 or Ed25519
                preview; ledger submission uses CIP-30 Blake2b-256 witness via service/ builder).
              </p>
            )}
            {assembleStatus && <p className="font-mono text-xs text-zinc-400">{assembleStatus}</p>}
          </div>
        )}

        {assembledTxHex && (
          <div className="rounded border border-zinc-700 bg-zinc-950 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-100">
                Assembled Signed Tx (POST /assemble)
              </span>
              <CopyButton value={assembledTxHex} label="Copy Signed Tx" />
            </div>
            <pre className="overflow-x-auto break-all font-mono text-xs text-zinc-300">
              {assembledTxHex}
            </pre>
          </div>
        )}
      </section>
    </div>
  );
}

/**
 * ============================================================================
 * PAGE 4: UBI CLAIMING & SIMULATOR (`/ubi` — Strictly `validators/ubi.ak`)
 * ============================================================================
 */
function UbiClaimSurface({ selectedBioregionId, setSelectedBioregionId, onNavigate }: { selectedBioregionId: string; setSelectedBioregionId: (id: string) => void; onNavigate: (view: PortalView, receiptQuery?: string) => void }) {
  const activeRegion =
    INITIAL_BIOREGIONS.find((b) => b.id === selectedBioregionId) || INITIAL_BIOREGIONS[0];

  const [pnftLevel, setPnftLevel] = useState('Standard');
  const [hasBioregion, setHasBioregion] = useState(true);
  const [inClaimWindow, setInClaimWindow] = useState(true);
  const [txCount, setTxCount] = useState(5);
  const [uniqueCounterparties, setUniqueCounterparties] = useState(3);
  const [cycleFeePoolUltra, setCycleFeePoolUltra] = useState(activeRegion.feePoolUltra);
  const [feeSharePct, setFeeSharePct] = useState(activeRegion.feeSharePct);
  const [eligibleResidents, setEligibleResidents] = useState(120);
  const [cycleNumber, setCycleNumber] = useState(8);

  useEffect(() => {
    setCycleFeePoolUltra(activeRegion.feePoolUltra);
    setFeeSharePct(activeRegion.feeSharePct);
  }, [activeRegion]);

  const ubiCalc = useMemo(
    () =>
      calculateContractUbi({
        pnftLevel,
        hasBioregion,
        inClaimWindow,
        txCount,
        uniqueCounterparties,
        cycleFeePoolUltra,
        feeSharePct,
        eligibleResidents
      }),
    [
      cycleFeePoolUltra,
      eligibleResidents,
      feeSharePct,
      hasBioregion,
      inClaimWindow,
      pnftLevel,
      txCount,
      uniqueCounterparties
    ]
  );

  const unsignedClaimRedeemer = useMemo(
    () =>
      JSON.stringify(
        {
          validator: 'validators/ubi.ak',
          redeemer: {
            ClaimUBI: {
              pnft:
                pnftLevel === 'Basic'
                  ? PROTOCOL_CONSTANTS.verifiedMint.did
                  : `did:ultralife:simulated_${pnftLevel.toLowerCase()}_${activeRegion.id}`,
              cycle: cycleNumber
            }
          },
          bioregion: activeRegion.id,
          calculatedDistributionUltra: ubiCalc.payoutUltra,
          engagementRampPct: ubiCalc.rampPct,
          windowSlotsLimit: PROTOCOL_CONSTANTS.ubiClaimWindowSlots,
          preprodLiveStatus: 'Simulation / Unsigned Builder Only (requires Standard+ pNFT on chain)'
        },
        null,
        2
      ),
    [activeRegion.id, cycleNumber, pnftLevel, ubiCalc.payoutUltra, ubiCalc.rampPct]
  );

  return (
    <div className="space-y-8">
      {/* HEADER */}
      <section className="border-b border-zinc-800 pb-6">
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs uppercase text-zinc-400">
          <span className="rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-zinc-200">
            /ubi · Contract Law: validators/ubi.ak
          </span>
          <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-emerald-300">
            37-Day Cycle · 3.7-Day Claim Window (319,680 Slots)
          </span>
          <span className="rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-zinc-400">
            100% Fee-Funded (30–70%)
          </span>
        </div>

        <h1
          className="mt-4 text-2xl font-black uppercase tracking-tight text-zinc-100 sm:text-3xl"
          style={{ fontStretch: 'condensed' }}
        >
          UBI Claiming &amp; Engagement Ramp
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-400">
          Aligned strictly with <code className="text-zinc-200">validators/ubi.ak</code>: UBI is
          100% funded by bioregional ULTRA transaction fees (zero token inflation), bounded by a{' '}
          <strong className="text-zinc-200">20 ULTRA survival floor</strong>,{' '}
          <strong className="text-zinc-200">100 ULTRA target</strong>, and{' '}
          <strong className="text-zinc-200">500 ULTRA cap</strong>. Unclaimed funds return to the
          protocol reserve via <code>CloseCycle</code> after the 3.7-day claim window.
        </p>
      </section>

      {/* INTERACTIVE CONTRACT SIMULATOR */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* CONTROLS */}
        <section className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-5 space-y-4 lg:col-span-7">
          <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-100">
            Claimant &amp; Cycle Parameters (ClaimUBI)
          </h2>

          <div className="grid gap-4 sm:grid-cols-2 text-xs">
            <div>
              <label className="block font-mono text-[11px] uppercase text-zinc-400">
                Claimant pNFT Level
              </label>
              <select
                value={pnftLevel}
                onChange={(e) => setPnftLevel(e.target.value)}
                className="mt-1.5 w-full rounded border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-zinc-100"
              >
                <option value="Basic">Basic (Live Preprod — Ineligible)</option>
                <option value="Ward">Ward (Guardian Custody — Ineligible Direct)</option>
                <option value="Standard">Standard (Eligible — Spec)</option>
                <option value="Verified">Verified (Eligible — Spec)</option>
              </select>
            </div>

            <div>
              <label className="block font-mono text-[11px] uppercase text-zinc-400">
                Bioregion Fee Pool
              </label>
              <select
                value={activeRegion.id}
                onChange={(e) => setSelectedBioregionId(e.target.value)}
                className="mt-1.5 w-full rounded border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-zinc-100"
              >
                {INITIAL_BIOREGIONS.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.healthPct}% health)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-mono text-[11px] uppercase text-zinc-400">
                Prior-Cycle Transactions ({txCount} tx)
              </label>
              <input
                type="range"
                min={0}
                max={10}
                value={txCount}
                onChange={(e) => setTxCount(Number(e.target.value))}
                className="mt-2 w-full accent-zinc-100"
              />
              <div className="mt-1 font-mono text-[11px] text-zinc-500">
                0=floor, 1=25%, 2=50%, 3=70%, 4=85%, ≥5=100%
              </div>
            </div>

            <div>
              <label className="block font-mono text-[11px] uppercase text-zinc-400">
                Unique Counterparties ({uniqueCounterparties})
              </label>
              <input
                type="range"
                min={0}
                max={6}
                value={uniqueCounterparties}
                onChange={(e) => setUniqueCounterparties(Number(e.target.value))}
                className="mt-2 w-full accent-zinc-100"
              />
              <div className="mt-1 font-mono text-[11px] text-zinc-500">
                ≥2 unique counterparties required for 100% ramp
              </div>
            </div>

            <div>
              <label className="block font-mono text-[11px] uppercase text-zinc-400">
                37d Bioregion Fees Collected (ULTRA)
              </label>
              <input
                type="number"
                min={0}
                step={500}
                value={cycleFeePoolUltra}
                onChange={(e) => setCycleFeePoolUltra(Number(e.target.value))}
                className="mt-1.5 w-full rounded border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-zinc-100"
              />
            </div>

            <div>
              <label className="block font-mono text-[11px] uppercase text-zinc-400">
                Dynamic UBI Fee Share ({feeSharePct}% · bounds 30–70%)
              </label>
              <input
                type="range"
                min={30}
                max={70}
                step={5}
                value={feeSharePct}
                onChange={(e) => setFeeSharePct(Number(e.target.value))}
                className="mt-2 w-full accent-zinc-100"
              />
            </div>

            <div>
              <label className="block font-mono text-[11px] uppercase text-zinc-400">
                Eligible Standard+ Residents
              </label>
              <input
                type="number"
                min={1}
                value={eligibleResidents}
                onChange={(e) => setEligibleResidents(Math.max(1, Number(e.target.value)))}
                className="mt-1.5 w-full rounded border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-zinc-100"
              />
            </div>

            <div>
              <label className="block font-mono text-[11px] uppercase text-zinc-400">
                PRC-37 Cycle #
              </label>
              <input
                type="number"
                min={1}
                value={cycleNumber}
                onChange={(e) => setCycleNumber(Math.max(1, Number(e.target.value)))}
                className="mt-1.5 w-full rounded border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-zinc-100"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-4 pt-2 text-xs text-zinc-300">
            <label className="inline-flex items-center gap-2 select-none">
              <input
                type="checkbox"
                checked={hasBioregion}
                onChange={(e) => setHasBioregion(e.target.checked)}
              />
              <span>pNFT has bioregion residency tag</span>
            </label>
            <label className="inline-flex items-center gap-2 select-none">
              <input
                type="checkbox"
                checked={inClaimWindow}
                onChange={(e) => setInClaimWindow(e.target.checked)}
              />
              <span>Inside 3.7-day window (≤ slot 319,680)</span>
            </label>
          </div>
        </section>

        {/* PAYOUT RESULT CARD */}
        <section className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-5 flex flex-col justify-between space-y-5 lg:col-span-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <span className="font-mono text-xs uppercase text-zinc-400">
                calculate_ubi_amount()
              </span>
              <span
                className={`rounded px-2 py-0.5 font-mono text-[11px] ${
                  ubiCalc.eligible
                    ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/30'
                    : 'bg-red-500/10 text-red-300 border border-red-500/30'
                }`}
              >
                {ubiCalc.eligible ? 'Validator Eligible' : 'Validator Rejected'}
              </span>
            </div>

            <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-4">
              <div className="font-mono text-[11px] uppercase text-zinc-500">
                Cycle {cycleNumber} UBI Distribution
              </div>
              <div className="mt-1 text-3xl font-black tracking-tight text-zinc-100">
                {ubiCalc.payoutUltra} <span className="text-base font-mono text-zinc-400">ULTRA</span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-zinc-400">{ubiCalc.reason}</p>
            </div>

            <dl className="space-y-2 font-mono text-xs">
              <div className="flex justify-between">
                <dt className="text-zinc-500">Survival Floor / Cap:</dt>
                <dd className="text-zinc-200">20 ULTRA / 500 ULTRA</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-zinc-500">Engagement Ramp:</dt>
                <dd className="text-emerald-300">{ubiCalc.rampPct}% of variable share</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-zinc-500">UBI Pool ({feeSharePct}% of fees):</dt>
                <dd className="text-zinc-200">{ubiCalc.allocatedUbiPool} ULTRA</dd>
              </div>
              {ubiCalc.eligible && (
                <div className="flex justify-between">
                  <dt className="text-zinc-500">Next Auto-Adjust Fee Share:</dt>
                  <dd className="text-zinc-300">{ubiCalc.nextFeeShareSuggestion}% (chases 100 ULTRA)</dd>
                </div>
              )}
            </dl>
          </div>

          <div className="space-y-2 border-t border-zinc-800 pt-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase text-zinc-400">
                Unsigned ClaimUBI Payload
              </span>
              <CopyButton value={unsignedClaimRedeemer} label="Copy Redeemer" />
            </div>
            <pre className="max-h-36 overflow-auto rounded border border-zinc-800 bg-zinc-950 p-3 font-mono text-[11px] text-zinc-300">
              {unsignedClaimRedeemer}
            </pre>
            <button
              type="button"
              onClick={() => onNavigate('sign')}
              className="w-full rounded border border-zinc-700 bg-zinc-900 py-2 text-xs font-medium text-zinc-100 hover:border-zinc-500"
            >
              Open Signer Bridge (/sign) →
            </button>
          </div>
        </section>
      </div>

      {/* ENGAGEMENT RAMP REFERENCE TABLE & DRIVE RECONCILIATION */}
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-4">
          <div className="font-mono text-xs font-semibold uppercase text-zinc-200">
            On-Chain Engagement Ramp (AvatarCycleStats in ubi.ak)
          </div>
          <table className="mt-3 w-full text-left font-mono text-xs">
            <thead className="border-b border-zinc-800 text-zinc-500">
              <tr>
                <th className="py-1.5">Prior-Cycle Activity</th>
                <th className="py-1.5">Variable Ramp</th>
                <th className="py-1.5">Payout Rule</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-900 text-zinc-300">
              <tr>
                <td className="py-1.5">0 tx</td>
                <td className="py-1.5">0%</td>
                <td className="py-1.5">20 ULTRA survival floor</td>
              </tr>
              <tr>
                <td className="py-1.5">1 – 4 tx</td>
                <td className="py-1.5">25% / 50% / 70% / 85%</td>
                <td className="py-1.5">20 + ramped variable share</td>
              </tr>
              <tr>
                <td className="py-1.5">≥5 tx &amp; ≥2 counterparties</td>
                <td className="py-1.5 text-emerald-300">100%</td>
                <td className="py-1.5">Full share (capped at 500 ULTRA)</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-4 text-xs leading-relaxed text-zinc-400 space-y-2">
          <div className="font-mono font-semibold uppercase text-zinc-200">
            Contract Law vs. Long-Term Research Vision
          </div>
          <p>
            <strong className="text-zinc-200">Implemented in validators/ubi.ak:</strong>{' '}
            100% fee-funded pool, 37-day PRC-37 cycle, 3.7-day claim window, 20 ULTRA dignity
            floor, and counterparty-verified engagement ramp.
          </p>
          <p>
            <strong className="text-zinc-200">Future Research (Not On-Chain):</strong>{' '}
            Privacy-preserving metabolic/nutritional profiles and seasonal cost-of-living
            oracles explored in Drive papers are future research layers and are never simulated
            as live chain state here.
          </p>
        </div>
      </section>
    </div>
  );
}

/**
 * ============================================================================
 * PAGE 5: BIOREGION RESIDENCY & ACCESS (`/bioregion`)
 * - 5 Initial Bioregions (`sierra_nevada` 73%, `pacific_northwest` 82%, etc.)
 * - Ownerless New Region Charter Builder (10 Verified residents + stake/pool consensus, 50% start)
 * ============================================================================
 */
function BioregionSurface({ selectedBioregionId, setSelectedBioregionId, onNavigate }: { selectedBioregionId: string; setSelectedBioregionId: (id: string) => void; onNavigate: (view: PortalView, receiptQuery?: string) => void }) {
  const activeRegion =
    INITIAL_BIOREGIONS.find((b) => b.id === selectedBioregionId) || INITIAL_BIOREGIONS[0];

  // Ownerless New Bioregion Formation Simulator
  const [newRegionId, setNewRegionId] = useState('klamath_siskiyou');
  const [newRegionBounds, setNewRegionBounds] = useState('40.8–43.2°N, 124.5–122.2°W');
  const [verifiedSignersCount, setVerifiedSignersCount] = useState(10);
  const [poolConsensusPct, setPoolConsensusPct] = useState(67);

  const canCharterRegion = verifiedSignersCount >= 10 && poolConsensusPct >= 51;

  const charterPayload = useMemo(
    () =>
      JSON.stringify(
        {
          validator: 'validators/bioregion.ak',
          action: 'CharterBioregion',
          bioregionId: newRegionId.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_'),
          watershedBounds: newRegionBounds,
          verifiedResidentAttestations: verifiedSignersCount,
          stakePoolConsensusPct: poolConsensusPct,
          initialHealthBps: 5000,
          initialHealthPct: 50,
          adminOrStewardKeysRequired: 0,
          eligibleToSubmit: canCharterRegion
        },
        null,
        2
      ),
    [canCharterRegion, newRegionBounds, newRegionId, poolConsensusPct, verifiedSignersCount]
  );

  const indexDimensions = [
    { key: 'atmosphere', label: 'Atmosphere (20% wt)', val: activeRegion.metrics.atmosphere },
    { key: 'water', label: 'Water Systems (20% wt)', val: activeRegion.metrics.water },
    { key: 'economy', label: 'Ecological Economy (20% wt)', val: activeRegion.metrics.economy },
    { key: 'land', label: 'Land & Soil (15% wt)', val: activeRegion.metrics.land },
    { key: 'biology', label: 'Biodiversity (15% wt)', val: activeRegion.metrics.biology },
    {
      key: 'implementation',
      label: 'Monitoring & Pools (10% wt)',
      val: activeRegion.metrics.implementation
    }
  ];

  return (
    <div className="space-y-8">
      {/* HEADER */}
      <section className="border-b border-zinc-800 pb-6">
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs uppercase text-zinc-400">
          <span className="rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-zinc-200">
            /bioregion · Ecological Watershed Units
          </span>
          <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-emerald-300">
            5 Initial Bioregions · Stake/Pool Consensus Only
          </span>
        </div>

        <h1
          className="mt-4 text-2xl font-black uppercase tracking-tight text-zinc-100 sm:text-3xl"
          style={{ fontStretch: 'condensed' }}
        >
          Bioregion Residency, Pools &amp; Ecological Health
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-400">
          Bioregions are defined by natural watersheds, mountain ranges, and ecosystems — never
          political borders. Accessing a bioregion binds your pNFT residency to its local fee
          pool, UBI distribution, and stake pool credit capacity (~50% of staked ULTRA).
        </p>
      </section>

      {/* 5 INITIAL BIOREGIONS SELECTOR */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {INITIAL_BIOREGIONS.map((region) => {
          const selected = region.id === activeRegion.id;
          return (
            <button
              key={region.id}
              type="button"
              onClick={() => setSelectedBioregionId(region.id)}
              className={`rounded-lg border p-4 text-left transition ${
                selected
                  ? 'border-zinc-100 bg-zinc-900 ring-1 ring-zinc-100'
                  : 'border-zinc-800 bg-zinc-900/40 hover:border-zinc-600'
              }`}
            >
              <div className="flex items-center justify-between font-mono text-[11px]">
                <span className="text-zinc-400">[{region.poolTicker}]</span>
                <span className="font-bold text-emerald-300">{region.healthPct}%</span>
              </div>
              <div className="mt-1.5 text-sm font-bold text-zinc-100">{region.name}</div>
              <div className="mt-0.5 font-mono text-[11px] text-zinc-500">{region.id}</div>
            </button>
          );
        })}
      </section>

      {/* ACTIVE BIOREGION DASHBOARD */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-5 space-y-5 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-800 pb-4">
            <div>
              <div className="font-mono text-xs text-zinc-400">{activeRegion.id}</div>
              <h2 className="text-xl font-black uppercase tracking-tight text-zinc-100">
                {activeRegion.name}
              </h2>
              <div className="mt-1 text-xs text-zinc-400">{activeRegion.areaLabel}</div>
            </div>
            <div className="rounded border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-right font-mono">
              <div className="text-[10px] uppercase text-zinc-500">Health Index</div>
              <div className="text-lg font-bold text-emerald-300">
                {activeRegion.healthPct}%{' '}
                <span className="text-xs text-zinc-500">({activeRegion.healthBps} bps)</span>
              </div>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-zinc-300">{activeRegion.notes}</p>

          {/* 6 ECOLOGICAL INDEX DIMENSIONS */}
          <div className="space-y-2.5">
            <div className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
              6-Category Ecological Index Breakdown (37-Day Oracle + Pool Consensus)
            </div>
            {indexDimensions.map((dim) => (
              <div key={dim.key} className="space-y-1">
                <div className="flex justify-between font-mono text-xs">
                  <span className="text-zinc-300">{dim.label}</span>
                  <span className="text-zinc-200">{dim.val}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-950">
                  <div
                    className="h-full rounded-full bg-zinc-200"
                    style={{ width: `${dim.val}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* RESIDENCY, FEE POOL & POOL DELEGATION CARD */}
        <div className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-5 space-y-4 lg:col-span-5">
          <h3 className="text-sm font-bold uppercase tracking-wider text-zinc-100">
            Residency, Fee Pool &amp; Stake Pool
          </h3>

          <dl className="space-y-2.5 rounded border border-zinc-800 bg-zinc-950 p-4 font-mono text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-zinc-500">Aligned Stake Pool:</dt>
              <dd className="text-zinc-100">
                [{activeRegion.poolTicker}] {activeRegion.poolName}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-zinc-500">Simulated Pool Stake:</dt>
              <dd className="text-zinc-200">
                {activeRegion.poolStakeUltra.toLocaleString()} ULTRA
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-zinc-500">Regional Credit Capacity (50%):</dt>
              <dd className="text-emerald-300">
                {Math.round(activeRegion.poolStakeUltra * 0.5).toLocaleString()} ULTRA
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-zinc-500">Local 37d Fee Pool (Sim):</dt>
              <dd className="text-zinc-200">
                {activeRegion.feePoolUltra.toLocaleString()} ULTRA ({activeRegion.feeSharePct}% → UBI)
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-zinc-500">On-Chain Verified Residents:</dt>
              <dd className="text-amber-300">
                {activeRegion.verifiedResidents} Verified ({activeRegion.preprodBasicMints} Basic Preprod)
              </dd>
            </div>
          </dl>

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('sign')}
              className="w-full rounded-md bg-zinc-100 px-4 py-2.5 text-xs font-semibold text-zinc-950 hover:bg-white"
            >
              Delegate ULTRA to [{activeRegion.poolTicker}] in Signer →
            </button>
            <button
              type="button"
              onClick={() => onNavigate('ubi')}
              className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-xs font-medium text-zinc-100 hover:border-zinc-500"
            >
              Simulate [{activeRegion.name}] UBI Claim →
            </button>
          </div>
        </div>
      </section>

      {/* NEW BIOREGION OWNERLESS FORMATION BUILDER */}
      <section className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-3">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-100">
              Autonomous New Bioregion Formation (bioregion.ak)
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Requires <strong>≥10 Verified resident pNFTs</strong> +{' '}
              <strong>stake/pool consensus</strong> (zero admin, founder, or steward approvals).
              Every newly chartered bioregion starts at <strong>50% (5,000 bps)</strong> health.
            </p>
          </div>
          <span
            className={`rounded px-2.5 py-1 font-mono text-xs ${
              canCharterRegion
                ? 'border border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'border border-amber-500/40 bg-amber-500/10 text-amber-300'
            }`}
          >
            {canCharterRegion ? 'Meets Consensus Threshold' : 'Awaiting Threshold'}
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          <div>
            <label className="block font-mono text-[11px] uppercase text-zinc-400">
              Proposed Bioregion ID
            </label>
            <input
              type="text"
              value={newRegionId}
              onChange={(e) => setNewRegionId(e.target.value)}
              className="mt-1.5 w-full rounded border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-zinc-100"
            />
          </div>
          <div>
            <label className="block font-mono text-[11px] uppercase text-zinc-400">
              Watershed / GeoJSON Bounds
            </label>
            <input
              type="text"
              value={newRegionBounds}
              onChange={(e) => setNewRegionBounds(e.target.value)}
              className="mt-1.5 w-full rounded border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-zinc-100"
            />
          </div>
          <div>
            <label className="block font-mono text-[11px] uppercase text-zinc-400">
              Verified Resident Signers ({verifiedSignersCount} / min 10)
            </label>
            <input
              type="range"
              min={1}
              max={25}
              value={verifiedSignersCount}
              onChange={(e) => setVerifiedSignersCount(Number(e.target.value))}
              className="mt-2.5 w-full accent-zinc-100"
            />
          </div>
          <div>
            <label className="block font-mono text-[11px] uppercase text-zinc-400">
              Stake/Pool Consensus ({poolConsensusPct}% / min 51%)
            </label>
            <input
              type="range"
              min={10}
              max={100}
              value={poolConsensusPct}
              onChange={(e) => setPoolConsensusPct(Number(e.target.value))}
              className="mt-2.5 w-full accent-zinc-100"
            />
          </div>
        </div>

        <div className="rounded border border-zinc-800 bg-zinc-950 p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs text-zinc-400">
              Initial Health: 50% (5,000 bps) · Zero Admin/Steward Keys
            </span>
            <CopyButton value={charterPayload} label="Copy Charter Datum" />
          </div>
          <pre className="max-h-36 overflow-auto font-mono text-[11px] text-zinc-300">
            {charterPayload}
          </pre>
        </div>
      </section>
    </div>
  );
}

/**
 * ============================================================================
 * PAGE 6: READ-ONLY PREPROD RECEIPT & pNFT VIEWER (`/receipt` & `/receipt/[id]`)
 * ============================================================================
 */
function ReceiptViewer({ initialQuery = '', onSelectQuery }: { initialQuery?: string; onSelectQuery?: (q: string) => void }) {
  const [queryInput, setQueryInput] = useState(
    initialQuery || PROTOCOL_CONSTANTS.verifiedMint.pnftId
  );
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<ReceiptResult | null>(null);

  const classifyQuery = useCallback((raw: string) => {
    const cleaned = (raw || '').trim();
    if (!cleaned) return { kind: 'empty', value: '' };
    const strippedDid = cleaned.replace(/^did:ultralife:/i, '');
    if (strippedDid.toLowerCase().startsWith('pnft_')) {
      return { kind: 'pnft_id', value: strippedDid };
    }
    if (cleaned.toLowerCase().startsWith('asset1')) {
      return { kind: 'fingerprint', value: cleaned.toLowerCase() };
    }
    if (/^[0-9a-fA-F]{64}$/.test(cleaned)) {
      return { kind: 'tx_hash', value: cleaned.toLowerCase() };
    }
    if (/^[0-9a-fA-F]{56}$/.test(cleaned)) {
      return { kind: 'policy_id', value: cleaned.toLowerCase() };
    }
    if (/^[0-9a-fA-F]{56}\.?[0-9a-fA-F]+$/.test(cleaned)) {
      const normalized = cleaned.replace('.', '').toLowerCase();
      return {
        kind: 'policy_asset',
        policyId: normalized.slice(0, 56),
        assetNameHex: normalized.slice(56),
        value: normalized
      };
    }
    return { kind: 'work_or_unknown', value: cleaned };
  }, []);

  const resolveReceipt = useCallback(
    async (rawQuery: string) => {
      const target = (rawQuery || '').trim();
      if (!target) return;

      setIsLoading(true);
      if (onSelectQuery) onSelectQuery(target);

      const parsed = classifyQuery(target);
      const mint = PROTOCOL_CONSTANTS.verifiedMint;
      const koiosApi = `${PROTOCOL_CONSTANTS.koiosDefaultUrl}/api/v1`;

      const matchesVerifiedMint =
        parsed.value.toLowerCase() === mint.pnftId.toLowerCase() ||
        parsed.value.toLowerCase() === mint.txHash.toLowerCase() ||
        parsed.value.toLowerCase() === mint.fingerprint.toLowerCase() ||
        parsed.value.toLowerCase() === mint.policyId.toLowerCase() ||
        parsed.value.toLowerCase() ===
          `${mint.policyId}${asciiToHex(mint.pnftId)}`.toLowerCase();

      let liveKoiosData = null;
      let koiosNote = '';

      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5500);

        if (parsed.kind === 'tx_hash' || matchesVerifiedMint) {
          const txToFetch = parsed.kind === 'tx_hash' ? parsed.value : mint.txHash;
          const res = await fetch(`${koiosApi}/tx_info`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              _tx_hashes: [txToFetch],
              _inputs: false,
              _metadata: true,
              _assets: true
            }),
            signal: controller.signal
          });
          if (res.ok) {
            const arr = await res.json();
            if (Array.isArray(arr) && arr.length > 0) {
              liveKoiosData = { source: 'tx_info', payload: arr[0] };
            }
          }
        } else if (parsed.kind === 'policy_id') {
          const res = await fetch(
            `${koiosApi}/policy_asset_list?_asset_policy=${parsed.value}`,
            { signal: controller.signal }
          );
          if (res.ok) {
            const arr = await res.json();
            if (Array.isArray(arr) && arr.length > 0) {
              liveKoiosData = { source: 'policy_asset_list', payload: arr };
            }
          }
        }
        clearTimeout(timeout);
      } catch {
        koiosNote =
          'Direct browser Koios request unavailable or rate-limited; using verified chain index & Preprod Cardanoscan deeplinks.';
      }

      if (matchesVerifiedMint) {
        setResult({
          found: true,
          isVerifiedCanonicalMint: true,
          query: target,
          network: 'Cardano Preprod',
          pnftId: mint.pnftId,
          did: mint.did,
          level: mint.level,
          policyId: mint.policyId,
          fingerprint: mint.fingerprint,
          txHash: mint.txHash,
          blockHeight: liveKoiosData?.payload?.block_height || mint.blockHeight,
          epoch: liveKoiosData?.payload?.epoch_no || mint.epoch,
          timestampDisplay: mint.mintedDisplay,
          liveKoiosConfirmed: Boolean(liveKoiosData),
          koiosNote,
          explorerTxUrl: `${PROTOCOL_CONSTANTS.cardanoscanBaseUrl}/transaction/${mint.txHash}`,
          explorerPolicyUrl: `${PROTOCOL_CONSTANTS.cardanoscanBaseUrl}/tokenPolicy/${mint.policyId}`,
          explorerAssetUrl: `${PROTOCOL_CONSTANTS.cardanoscanBaseUrl}/token/${mint.fingerprint}`,
          whatThisIs:
            'Verified Basic-level UltraLife Protocol personal identity token (pNFT) minted on Cardano Preprod. Establishes a non-transferable DID (did:ultralife:<id>) under ownerless PlutusV3 validators. Basic-level pNFTs cannot execute ULTRA marketplace, work-auction, or UBI claim transactions.'
        });
      } else if (liveKoiosData) {
        const p = liveKoiosData.payload;
        const resolvedTx = p.tx_hash || (parsed.kind === 'tx_hash' ? parsed.value : '');
        const resolvedPolicy = p.policy_id || (parsed.kind === 'policy_id' ? parsed.value : '');
        const decodedName = p.asset_name ? hexToAsciiSafe(p.asset_name) : '';

        setResult({
          found: true,
          isVerifiedCanonicalMint: false,
          query: target,
          network: 'Cardano Preprod',
          pnftId: decodedName.startsWith('pnft_') ? decodedName : null,
          did: decodedName.startsWith('pnft_') ? `did:ultralife:${decodedName}` : null,
          level: null,
          policyId: resolvedPolicy || null,
          fingerprint: p.fingerprint || null,
          txHash: resolvedTx || null,
          blockHeight: p.block_height || null,
          epoch: p.epoch_no || null,
          timestampDisplay: p.tx_timestamp
            ? new Date(p.tx_timestamp * 1000).toISOString()
            : null,
          liveKoiosConfirmed: true,
          koiosNote: 'Resolved live from Cardano Preprod via Koios REST API.',
          explorerTxUrl: resolvedTx
            ? `${PROTOCOL_CONSTANTS.cardanoscanBaseUrl}/transaction/${resolvedTx}`
            : null,
          whatThisIs:
            'Read-only Cardano Preprod record resolved via Koios. Verify policy IDs against ryanultralife/ultralife-protocol.'
        });
      } else {
        const explorerLink =
          parsed.kind === 'tx_hash'
            ? `${PROTOCOL_CONSTANTS.cardanoscanBaseUrl}/transaction/${parsed.value}`
            : parsed.kind === 'fingerprint'
              ? `${PROTOCOL_CONSTANTS.cardanoscanBaseUrl}/token/${parsed.value}`
              : `${PROTOCOL_CONSTANTS.cardanoscanBaseUrl}/search?value=${encodeURIComponent(parsed.value)}`;

        setResult({
          found: false,
          isVerifiedCanonicalMint: false,
          query: target,
          network: 'Cardano Preprod',
          koiosNote,
          explorerFallbackUrl: explorerLink,
          whatThisIs:
            'No verified UltraLife Preprod record matched this identifier. The work_auction labor loop (bid–escrow–pay) is NOT live on Preprod and has zero on-chain transaction hashes yet.'
        });
      }

      setIsLoading(false);
    },
    [classifyQuery, onSelectQuery]
  );

  useEffect(() => {
    const startVal = initialQuery || PROTOCOL_CONSTANTS.verifiedMint.pnftId;
    setQueryInput(startVal);
    resolveReceipt(startVal);
  }, [initialQuery, resolveReceipt]);

  const mint = PROTOCOL_CONSTANTS.verifiedMint;

  return (
    <div className="space-y-8">
      <section className="border-b border-zinc-800 pb-6">
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs uppercase text-zinc-400">
          <span className="rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-zinc-200">
            /receipt · Read-Only Preprod Explorer Surface
          </span>
        </div>
        <h1
          className="mt-4 text-2xl font-black uppercase tracking-tight text-zinc-100 sm:text-3xl"
          style={{ fontStretch: 'condensed' }}
        >
          Preprod Receipt &amp; pNFT Viewer
        </h1>
        <p className="mt-2 max-w-3xl text-sm text-zinc-400">
          Inspect pNFT IDs, fingerprints, policies, or Preprod tx hashes via Koios (
          <code>preprod.koios.rest</code>) and Preprod Cardanoscan without an agent or wallet.
        </p>
      </section>

      <section className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-5 space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            resolveReceipt(queryInput);
          }}
          className="flex flex-col gap-2.5 sm:flex-row"
        >
          <input
            type="text"
            value={queryInput}
            onChange={(e) => setQueryInput(e.target.value)}
            placeholder="pnft_ml361rj3_dcb6eb37787234c8 or 959f5ba6..."
            spellCheck={false}
            className="flex-1 rounded-md border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 font-mono text-xs text-zinc-100"
          />
          <button
            type="submit"
            disabled={isLoading}
            className="inline-flex items-center justify-center gap-2 rounded-md bg-zinc-100 px-5 py-2.5 text-xs font-semibold text-zinc-950 hover:bg-white"
          >
            <Search className="h-4 w-4" />
            <span>{isLoading ? 'Resolving…' : 'Resolve Receipt'}</span>
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
          <span className="text-zinc-500">Examples:</span>
          <button
            type="button"
            onClick={() => {
              setQueryInput(mint.pnftId);
              resolveReceipt(mint.pnftId);
            }}
            className="rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-zinc-300 hover:border-zinc-600"
          >
            {mint.pnftId}
          </button>
          <button
            type="button"
            onClick={() => {
              setQueryInput(mint.txHash);
              resolveReceipt(mint.txHash);
            }}
            className="rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-zinc-300 hover:border-zinc-600"
          >
            Tx: {truncateMiddle(mint.txHash, 10, 8)}
          </button>
          <button
            type="button"
            onClick={() => {
              setQueryInput('work_auction_001');
              resolveReceipt('work_auction_001');
            }}
            className="rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-zinc-400 hover:border-zinc-600"
          >
            Test unfound work_auction
          </button>
        </div>
      </section>

      {result && (
        <section className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-5 space-y-5">
          <div className="rounded border border-zinc-800 bg-zinc-950 p-4">
            <div className="font-mono text-[11px] uppercase text-zinc-500">What This Is</div>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-200 sm:text-sm">
              {result.whatThisIs}
            </p>
          </div>

          {result.found && (
            <dl className="grid gap-3 text-xs font-mono sm:grid-cols-2">
              {result.pnftId && (
                <div className="rounded border border-zinc-800 bg-zinc-950 p-3">
                  <dt className="text-zinc-500">pNFT / DID</dt>
                  <dd className="mt-1 flex items-center justify-between gap-2 text-zinc-100">
                    <span className="break-all">{result.pnftId}</span>
                    <CopyButton value={result.pnftId} label="ID" />
                  </dd>
                </div>
              )}
              {result.policyId && (
                <div className="rounded border border-zinc-800 bg-zinc-950 p-3">
                  <dt className="text-zinc-500">Policy ID</dt>
                  <dd className="mt-1 flex items-center justify-between gap-2 text-zinc-200">
                    <span className="break-all">{truncateMiddle(result.policyId, 14, 12)}</span>
                    <CopyButton value={result.policyId} label="Policy" />
                  </dd>
                </div>
              )}
              {result.fingerprint && (
                <div className="rounded border border-zinc-800 bg-zinc-950 p-3">
                  <dt className="text-zinc-500">Fingerprint</dt>
                  <dd className="mt-1 flex items-center justify-between gap-2 text-zinc-200">
                    <span className="break-all">{result.fingerprint}</span>
                    <CopyButton value={result.fingerprint} label="Asset" />
                  </dd>
                </div>
              )}
              {result.txHash && (
                <div className="rounded border border-zinc-800 bg-zinc-950 p-3">
                  <dt className="text-zinc-500">Tx Hash</dt>
                  <dd className="mt-1 flex items-center justify-between gap-2 text-zinc-200">
                    <span className="break-all">{truncateMiddle(result.txHash, 14, 12)}</span>
                    <CopyButton value={result.txHash} label="Tx" />
                  </dd>
                </div>
              )}
            </dl>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-2 text-xs">
            {result.explorerTxUrl && (
              <a
                href={result.explorerTxUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100 hover:border-zinc-500"
              >
                <span>Preprod Cardanoscan Tx</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            {result.explorerFallbackUrl && (
              <a
                href={result.explorerFallbackUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100 hover:border-zinc-500"
              >
                <span>Search Preprod Cardanoscan</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

/**
 * ============================================================================
 * PAGE 7: SUPER LLM-FRIENDLY DISCOVERY HUB (`/llms.txt`, `/llms-full.txt`, `/api/spec`)
 * ============================================================================
 */
function LlmDiscoverySurface() {
  const [docTab, setDocTab] = useState('llms_full'); // 'llms' | 'llms_full' | 'api_spec'
  const specJsonPretty = useMemo(() => JSON.stringify(MACHINE_SPEC_OBJECT, null, 2), []);

  const currentDoc =
    docTab === 'llms'
      ? {
          route: '/llms.txt',
          mime: 'text/plain; charset=utf-8',
          filename: 'llms.txt',
          content: CLEANED_LLMS_TXT
        }
      : docTab === 'llms_full'
        ? {
            route: '/llms-full.txt',
            mime: 'text/plain; charset=utf-8',
            filename: 'llms-full.txt',
            content: FULL_LLMS_TXT
          }
        : {
            route: '/api/spec',
            mime: 'application/json; charset=utf-8',
            filename: 'ultralife-spec.json',
            content: specJsonPretty
          };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-5">
        <div>
          <div className="font-mono text-xs text-emerald-300">
            AI Agent &amp; MCP Machine-Readable Endpoints
          </div>
          <h1
            className="mt-1 text-2xl font-black uppercase tracking-tight text-zinc-100"
            style={{ fontStretch: 'condensed' }}
          >
            /llms.txt · /llms-full.txt · GET /api/spec
          </h1>
          <p className="mt-1 text-xs text-zinc-400">
            Ownerless protocol specification formatted for zero-hallucination ingestion by
            Claude, ChatGPT, Grok, Gemini, Cursor, and autonomous MCP clients.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <CopyButton value={currentDoc.content} label={`Copy ${currentDoc.route}`} />
          <button
            type="button"
            onClick={() =>
              triggerFileDownload(currentDoc.filename, currentDoc.content, currentDoc.mime)
            }
            className="inline-flex items-center gap-1.5 rounded border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-100 hover:border-zinc-500"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setDocTab('llms')}
          className={`rounded-md px-3.5 py-2 font-mono text-xs transition ${
            docTab === 'llms'
              ? 'bg-zinc-100 font-semibold text-zinc-950'
              : 'border border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
          }`}
        >
          GET /llms.txt
        </button>
        <button
          type="button"
          onClick={() => setDocTab('llms_full')}
          className={`rounded-md px-3.5 py-2 font-mono text-xs transition ${
            docTab === 'llms_full'
              ? 'bg-zinc-100 font-semibold text-zinc-950'
              : 'border border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
          }`}
        >
          GET /llms-full.txt
        </button>
        <button
          type="button"
          onClick={() => setDocTab('api_spec')}
          className={`rounded-md px-3.5 py-2 font-mono text-xs transition ${
            docTab === 'api_spec'
              ? 'bg-zinc-100 font-semibold text-zinc-950'
              : 'border border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
          }`}
        >
          GET /api/spec (JSON)
        </button>
      </div>

      <pre className="max-h-[600px] overflow-auto rounded-lg border border-zinc-800 bg-zinc-950 p-5 font-mono text-xs leading-relaxed text-zinc-200">
        {currentDoc.content}
      </pre>
    </div>
  );
}

/**
 * ============================================================================
 * PAGE 8: NEXT.JS + VERCEL REPOSITORY GENERATOR & PWA ASSETS (`/export`)
 * Includes ALL upgraded routes (`/onboard`, `/sign`, `/ubi`, `/bioregion`,
 * `/receipt`, `/llms.txt`, `/llms-full.txt`, `/api/spec`), `PortalShell.d.ts`,
 * AND a zero-missing-imports `setup-ul-portal.mjs` unpacker!
 * ============================================================================
 */
function buildNextJsRepoFiles() {
  const packageJson = JSON.stringify(
    {
      name: 'ultralife-protocol-portal',
      version: '0.2.0',
      private: true,
      description:
        'Ownerless thin public web portal for UltraLife Protocol (UL): WebAuthn/2FA onboarding, CIP-30 + Preprod signing, scoped delegation, UBI, bioregions, receipts, and LLM specs.',
      scripts: {
        dev: 'next dev',
        build: 'next build',
        start: 'next start',
        typecheck: 'tsc --noEmit'
      },
      dependencies: {
        'lucide-react': '^0.468.0',
        next: '^15.1.0',
        react: '^19.0.0',
        'react-dom': '^19.0.0'
      },
      devDependencies: {
        '@types/node': '^22.10.0',
        '@types/react': '^19.0.0',
        '@types/react-dom': '^19.0.0',
        autoprefixer: '^10.4.20',
        postcss: '^8.4.49',
        tailwindcss: '^3.4.17',
        typescript: '^5.7.2'
      },
      engines: { node: '>=18.18.0' }
    },
    null,
    2
  );

  const envExample = `# UltraLife Protocol — Ownerless Thin Web Portal (.env.example)
# Zero secrets, zero seed phrases, zero admin/founder/steward keys.

NEXT_PUBLIC_NETWORK=preprod
NEXT_PUBLIC_PROTOCOL_API=
NEXT_PUBLIC_KOIOS_URL=https://preprod.koios.rest
CHAIN_PROVIDER=koios
KOIOS_API_TOKEN=
BLOCKFROST_PREPROD_API_KEY=
`;

  const vercelJson = JSON.stringify(
    {
      $schema: 'https://openapi.vercel.sh/vercel.json',
      framework: 'nextjs',
      headers: [
        {
          source: '/llms.txt',
          headers: [
            { key: 'Content-Type', value: 'text/plain; charset=utf-8' },
            { key: 'Access-Control-Allow-Origin', value: '*' }
          ]
        },
        {
          source: '/llms-full.txt',
          headers: [
            { key: 'Content-Type', value: 'text/plain; charset=utf-8' },
            { key: 'Access-Control-Allow-Origin', value: '*' }
          ]
        },
        {
          source: '/api/spec',
          headers: [
            { key: 'Content-Type', value: 'application/json; charset=utf-8' },
            { key: 'Access-Control-Allow-Origin', value: '*' }
          ]
        }
      ]
    },
    null,
    2
  );

  const tsconfigJson = JSON.stringify(
    {
      compilerOptions: {
        target: 'ES2022',
        lib: ['dom', 'dom.iterable', 'esnext'],
        allowJs: true,
        skipLibCheck: true,
        strict: true,
        noEmit: true,
        esModuleInterop: true,
        module: 'esnext',
        moduleResolution: 'bundler',
        resolveJsonModule: true,
        isolatedModules: true,
        jsx: 'preserve',
        incremental: true,
        plugins: [{ name: 'next' }],
        paths: { '@/*': ['./*'] }
      },
      include: ['next-env.d.ts', '**/*.ts', '**/*.tsx', '**/*.jsx', '.next/types/**/*.ts'],
      exclude: ['node_modules']
    },
    null,
    2
  );

  const nextConfigMjs = `/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false
};

export default nextConfig;
`;

  const tailwindConfigTs = `import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './lib/**/*.{js,ts,jsx,tsx,mdx}'
  ],
  theme: { extend: {} },
  plugins: []
};

export default config;
`;

  const postcssConfigMjs = `const config = {
  plugins: {
    tailwindcss: {},
    autoprefixer: {}
  }
};

export default config;
`;

  const appGlobalsCss = `@tailwind base;
@tailwind components;
@tailwind utilities;

:root { color-scheme: dark; }
body {
  background-color: #09090b;
  color: #f4f4f5;
  -webkit-font-smoothing: antialiased;
}
`;

  const appLayoutTsx = `import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'UltraLife Protocol (UL) — Ownerless Preprod Companion',
  description:
    'The bar for participation is: can you talk? Ownerless Cardano Preprod companion: WebAuthn/2FA onboarding, CIP-30 + Preprod signing, scoped delegation, UBI, bioregions, receipts, and LLM specs.',
  manifest: '/manifest.json',
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' }
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }]
  }
};

export const viewport: Viewport = {
  themeColor: '#09090B',
  width: 'device-width',
  initialScale: 1
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <head>
        <link rel="alternate" type="text/plain" href="/llms.txt" title="UltraLife Protocol LLM Bootstrap" />
        <link rel="alternate" type="text/plain" href="/llms-full.txt" title="UltraLife Protocol Full LLM Spec" />
        <link rel="describedby" type="application/json" href="/api/spec" />
      </head>
      <body className="min-h-screen bg-zinc-950 text-zinc-100 selection:bg-zinc-200 selection:text-zinc-950">
        {children}
      </body>
    </html>
  );
}
`;

  const portalShellDts = `import type { ComponentType } from 'react';

export interface PortalShellProps {
  initialView?: 'hub' | 'onboard' | 'sign' | 'ubi' | 'bioregion' | 'receipt' | 'llms' | 'export';
  initialReceiptId?: string;
}

declare const PortalShell: ComponentType<PortalShellProps>;
export default PortalShell;
`;

  const makeRoutePage = (viewName: string, componentName: string) => `'use client';
import PortalShell from '@/components/PortalShell';

export default function ${componentName}() {
  return <PortalShell initialView="${viewName}" />;
}
`;

  const receiptDynamicPageTsx = `'use client';
import { use } from 'react';
import PortalShell from '@/components/PortalShell';

export default function ReceiptDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const resolved = use(params);
  return <PortalShell initialView="receipt" initialReceiptId={decodeURIComponent(resolved.id)} />;
}
`;

  const llmsRouteTs = `import { NextResponse } from 'next/server';

const LLMS_TXT = ${JSON.stringify(CLEANED_LLMS_TXT)};

export async function GET() {
  return new NextResponse(LLMS_TXT, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=300'
    }
  });
}
`;

  const llmsFullRouteTs = `import { NextResponse } from 'next/server';

const LLMS_FULL_TXT = ${JSON.stringify(FULL_LLMS_TXT)};

export async function GET() {
  return new NextResponse(LLMS_FULL_TXT, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=300'
    }
  });
}
`;

  const apiSpecRouteTs = `import { NextResponse } from 'next/server';

const SPEC = ${JSON.stringify(MACHINE_SPEC_OBJECT, null, 2)};

export async function GET() {
  return NextResponse.json(SPEC, {
    status: 200,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=300'
    }
  });
}
`;

  const apiReceiptRouteTs = `import { NextRequest, NextResponse } from 'next/server';

const KOIOS_BASE = (process.env.NEXT_PUBLIC_KOIOS_URL || 'https://preprod.koios.rest').replace(/\\/+$/, '');
// Blockfrost is an optional fallback only: CHAIN_PROVIDER=blockfrost. Blockfrost preprod closes 2026-12-30.
const USE_BLOCKFROST_FALLBACK = (process.env.CHAIN_PROVIDER || 'koios').trim().toLowerCase() === 'blockfrost';
const BLOCKFROST_KEY = process.env.BLOCKFROST_PREPROD_API_KEY || '';
// Optional Koios bearer token (registered free tier = higher limits). Env only.
const KOIOS_TOKEN = process.env.KOIOS_API_TOKEN || '';
const koiosHeaders = (extra: Record<string, string> = {}): Record<string, string> =>
  KOIOS_TOKEN ? { ...extra, Authorization: \`Bearer \${KOIOS_TOKEN}\` } : extra;

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get('q') || '').trim();
  if (!q) {
    return NextResponse.json({ error: 'Missing query parameter q' }, { status: 400 });
  }

  try {
    if (/^[0-9a-fA-F]{64}$/.test(q)) {
      const txHash = q.toLowerCase();
      const koiosRes = await fetch(\`\${KOIOS_BASE}/api/v1/tx_info\`, {
        method: 'POST',
        headers: koiosHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ _tx_hashes: [txHash], _assets: true, _metadata: true }),
        next: { revalidate: 30 }
      });
      if (koiosRes.ok) {
        const data = await koiosRes.json();
        if (Array.isArray(data) && data.length > 0) {
          return NextResponse.json({ source: 'koios', kind: 'tx', record: data[0] });
        }
      }
      if (USE_BLOCKFROST_FALLBACK && BLOCKFROST_KEY) {
        const bfRes = await fetch(\`https://cardano-preprod.blockfrost.io/api/v0/txs/\${txHash}\`, {
          headers: { project_id: BLOCKFROST_KEY }
        });
        if (bfRes.ok) {
          return NextResponse.json({ source: 'blockfrost', kind: 'tx', record: await bfRes.json() });
        }
      }
    }

    if (/^[0-9a-fA-F]{56}$/.test(q)) {
      const policyRes = await fetch(
        \`\${KOIOS_BASE}/api/v1/policy_asset_list?_asset_policy=\${q.toLowerCase()}\`,
        { next: { revalidate: 60 } }
      );
      if (policyRes.ok) {
        return NextResponse.json({ source: 'koios', kind: 'policy', record: await policyRes.json() });
      }
    }

    return NextResponse.json({ source: 'none', record: null }, { status: 404 });
  } catch {
    return NextResponse.json({ source: 'error', record: null }, { status: 502 });
  }
}
`;

  const readmeMd = `# UltraLife Protocol — Ownerless Thin Web Portal (UL)

Self-contained Next.js App Router companion for [ryanultralife/ultralife-protocol](https://github.com/ryanultralife/ultralife-protocol).

## Surfaces & Machine-Readable Endpoints

- \`/\` — Canonical Hub (400B ULTRA curve, 35 Aiken validators, honest Preprod status, copy-paste MCP setup)
- \`/onboard\` — WebAuthn / Passkey biometrics + RFC 6238 TOTP 2FA entry path
- \`/sign\` — CIP-30 wallet bridge (Eternl, Lace, Nami on Preprod) + Embedded Preprod Testnet Signer + Scoped Delegation Policy builder
- \`/ubi\` — \`validators/ubi.ak\` simulator & unsigned \`ClaimUBI\` builder (37d cycle, 3.7d window, 20 floor / 100 target / 500 cap, engagement ramp)
- \`/bioregion\` — 5 initial bioregions (\`sierra_nevada\` 73%, \`pacific_northwest\` 82%, \`great_lakes\` 72%, \`gulf_coast\` 69%, \`sonoran_desert\` 63%) + autonomous charter builder (10 Verified residents + stake/pool consensus, starts at 50%)
- \`/receipt\` & \`/receipt/[id]\` — Read-only Preprod Koios / Cardanoscan receipt viewer
- \`/llms.txt\`, \`/llms-full.txt\`, \`GET /api/spec\` — Super LLM-friendly machine discovery

## Local Run & New Vercel Project Deploy

\`\`\`bash
# Place App.jsx (from Canvas Code tab) next to setup-ul-portal.mjs, then:
node setup-ul-portal.mjs
cp .env.example .env.local
npm install
npm run typecheck
npm run dev
\`\`\`

Deploy strictly to a **new** Vercel project (never \`ultralife-trades-platform\`). Zero founder, admin, governance, or steward keys exist anywhere in this protocol.
`;

  return [
    { path: 'package.json', content: packageJson },
    { path: '.env.example', content: envExample },
    { path: 'vercel.json', content: vercelJson },
    { path: 'tsconfig.json', content: tsconfigJson },
    { path: 'next.config.mjs', content: nextConfigMjs },
    { path: 'tailwind.config.ts', content: tailwindConfigTs },
    { path: 'postcss.config.mjs', content: postcssConfigMjs },
    { path: 'README.md', content: readmeMd },
    { path: 'public/icon.svg', content: UL_ICON_SVG_SOURCE },
    { path: 'public/manifest.json', content: JSON.stringify(PWA_MANIFEST_OBJECT, null, 2) },
    { path: 'components/PortalShell.d.ts', content: portalShellDts },
    { path: 'app/globals.css', content: appGlobalsCss },
    { path: 'app/layout.tsx', content: appLayoutTsx },
    { path: 'app/page.tsx', content: makeRoutePage('hub', 'HomePage') },
    { path: 'app/onboard/page.tsx', content: makeRoutePage('onboard', 'OnboardPage') },
    { path: 'app/sign/page.tsx', content: makeRoutePage('sign', 'SignPage') },
    { path: 'app/ubi/page.tsx', content: makeRoutePage('ubi', 'UbiPage') },
    { path: 'app/bioregion/page.tsx', content: makeRoutePage('bioregion', 'BioregionPage') },
    { path: 'app/receipt/page.tsx', content: makeRoutePage('receipt', 'ReceiptIndexPage') },
    { path: 'app/receipt/[id]/page.tsx', content: receiptDynamicPageTsx },
    { path: 'app/llms.txt/route.ts', content: llmsRouteTs },
    { path: 'app/llms-full.txt/route.ts', content: llmsFullRouteTs },
    { path: 'app/api/spec/route.ts', content: apiSpecRouteTs },
    { path: 'app/api/receipt/route.ts', content: apiReceiptRouteTs }
  ];
}

/**
 * Compact export/assets view (replaces the truncated RepoKitExporter in the
 * Canvas download). Icons already live in /public after unpack.
 */
function ExportAssetsSurface() {
  return (
    <div className="space-y-6">
      <section className="border-b border-zinc-800 pb-6">
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs uppercase text-zinc-400">
          <span className="rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-zinc-200">
            PWA Icons &amp; LLM Discovery
          </span>
        </div>
        <h1
          className="mt-4 text-2xl font-black uppercase tracking-tight text-zinc-100 sm:text-3xl"
          style={{ fontStretch: 'condensed' }}
        >
          UL Icon Assets
        </h1>
        <p className="mt-2 max-w-3xl text-sm text-zinc-400">
          Feed-style condensed geometric <strong>UL</strong> mark already unpacked into{' '}
          <code>public/</code> (<code>icon.svg</code>, <code>icon-192.png</code>,{' '}
          <code>icon-512.png</code>, <code>favicon-32x32.png</code>,{' '}
          <code>apple-touch-icon.png</code>, <code>manifest.json</code>). Machine-readable
          specs: <a className="underline" href="/llms.txt">/llms.txt</a>,{' '}
          <a className="underline" href="/llms-full.txt">/llms-full.txt</a>,{' '}
          <a className="underline" href="/api/spec">/api/spec</a>.
        </p>
      </section>
      <div className="flex items-center gap-4">
        <ULMark size={96} className="rounded-2xl" />
        <div className="font-mono text-xs text-zinc-400 space-y-1">
          <div>short_name: UL</div>
          <div>theme: #09090B / #F4F4F5</div>
          <div>network: Cardano Preprod (not mainnet)</div>
        </div>
      </div>
    </div>
  );
}

export default function PortalShell({
  initialView = 'hub',
  initialReceiptId = ''
}: PortalShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [activeView, setActiveView] = useState<PortalView>(initialView);
  const [receiptParam, setReceiptParam] = useState(
    initialReceiptId || PROTOCOL_CONSTANTS.verifiedMint.pnftId
  );
  const [protocolApiUrl, setProtocolApiUrl] = useState('');
  const [selectedBioregionId, setSelectedBioregionId] = useState(
    INITIAL_BIOREGIONS[0]?.id || 'sierra_nevada'
  );
  const [onboardingState, setOnboardingState] = useState<OnboardingState>({
    handle: ''
  });

  useEffect(() => {
    setActiveView(initialView);
  }, [initialView]);

  useEffect(() => {
    if (initialReceiptId) setReceiptParam(initialReceiptId);
  }, [initialReceiptId]);

  const handleNavigate = useCallback(
    (view: PortalView, optionalReceiptQuery?: string) => {
      setActiveView(view);
      if (optionalReceiptQuery) {
        setReceiptParam(optionalReceiptQuery);
      }
      const paths: Record<PortalView, string | null> = {
        hub: '/',
        onboard: '/onboard',
        sign: '/sign',
        ubi: '/ubi',
        bioregion: '/bioregion',
        receipt: optionalReceiptQuery
          ? `/receipt/${encodeURIComponent(optionalReceiptQuery)}`
          : '/receipt',
        llms: null,
        export: null
      };
      const path = paths[view];
      if (path && pathname !== path) {
        try {
          router.push(path);
        } catch {
          // ignore when used outside Next
        }
      }
      try {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch {
        // ignore
      }
    },
    [pathname, router]
  );

  const navItems: { id: PortalView; label: string; pathHint: string }[] = [
    { id: 'hub', label: 'Hub', pathHint: '/' },
    { id: 'onboard', label: 'Onboard', pathHint: '/onboard' },
    { id: 'sign', label: 'Sign', pathHint: '/sign' },
    { id: 'ubi', label: 'UBI', pathHint: '/ubi' },
    { id: 'bioregion', label: 'Bioregion', pathHint: '/bioregion' },
    { id: 'receipt', label: 'Receipts', pathHint: '/receipt' },
    { id: 'llms', label: 'LLM Specs', pathHint: '/llms.txt' }
  ];

  const renderActivePage = () => {
    switch (activeView) {
      case 'onboard':
        return (
          <OnboardingSurface
            onboardingState={onboardingState}
            setOnboardingState={setOnboardingState}
            selectedBioregionId={selectedBioregionId}
            setSelectedBioregionId={setSelectedBioregionId}
            onNavigate={handleNavigate}
          />
        );
      case 'sign':
        return (
          <WalletSigningBridge
            protocolApiUrl={protocolApiUrl}
            selectedBioregionId={selectedBioregionId}
          />
        );
      case 'ubi':
        return (
          <UbiClaimSurface
            selectedBioregionId={selectedBioregionId}
            setSelectedBioregionId={setSelectedBioregionId}
            onNavigate={handleNavigate}
          />
        );
      case 'bioregion':
        return (
          <BioregionSurface
            selectedBioregionId={selectedBioregionId}
            setSelectedBioregionId={setSelectedBioregionId}
            onNavigate={handleNavigate}
          />
        );
      case 'receipt':
        return (
          <ReceiptViewer
            initialQuery={receiptParam}
            onSelectQuery={(q) => setReceiptParam(q)}
          />
        );
      case 'llms':
        return <LlmDiscoverySurface />;
      case 'export':
        return <ExportAssetsSurface />;
      case 'hub':
      default:
        return (
          <LandingHub
            onNavigate={handleNavigate}
            protocolApiUrl={protocolApiUrl}
            setProtocolApiUrl={setProtocolApiUrl}
          />
        );
    }
  };

  return (
    <div className="min-h-screen bg-[#09090B] text-[#F4F4F5] flex flex-col selection:bg-zinc-100 selection:text-zinc-950">
      <header className="sticky top-0 z-30 border-b border-zinc-800/90 bg-[#09090B]/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => handleNavigate('hub')}
            className="flex items-center gap-3 text-left focus:outline-none"
          >
            <ULMark size={36} />
            <div>
              <div className="flex items-center gap-2">
                <span
                  className="text-sm font-black uppercase tracking-tight text-zinc-100"
                  style={{ fontStretch: 'condensed' }}
                >
                  UltraLife Protocol
                </span>
                <span className="rounded border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] uppercase text-amber-300">
                  Preprod
                </span>
              </div>
              <div className="hidden font-mono text-[11px] text-zinc-500 sm:block">
                Ownerless · Headless Cardano eUTxO Companion
              </div>
            </div>
          </button>
          <nav aria-label="Primary" className="flex flex-wrap items-center gap-1">
            {navItems.map((item) => {
              const isCurrent = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className={`rounded-md px-3 py-2 text-xs font-medium transition ${
                    isCurrent
                      ? 'bg-zinc-100 font-semibold text-zinc-950'
                      : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        {renderActivePage()}
      </main>

      <footer className="border-t border-zinc-800/90 bg-zinc-950/80">
        <div className="mx-auto max-w-5xl space-y-4 px-4 py-8 text-xs text-zinc-400 sm:px-6">
          <p className="leading-relaxed text-zinc-300">
            {PROTOCOL_CONSTANTS.differentiationNotice}
          </p>
          <p className="leading-relaxed">
            Zero founder, admin, governance-committee, or steward keys. The protocol is
            ownerless and self-running; parameters adjust only via stake/pool weight and
            immutable validator rules. Cardano Preprod only — not mainnet. The work-auction
            labor loop is not live.
          </p>
          <div className="flex flex-col justify-between gap-3 border-t border-zinc-900 pt-4 font-mono text-[11px] text-zinc-500 sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-3">
              <span>Network: Cardano Preprod (Not Mainnet)</span>
              <span>·</span>
              <span>Unsigned CBOR Only (Zero Seed Phrases)</span>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <a href="/llms.txt" className="hover:text-zinc-300">
                /llms.txt
              </a>
              <a href="/llms-full.txt" className="hover:text-zinc-300">
                /llms-full.txt
              </a>
              <a href="/api/spec" className="hover:text-zinc-300">
                /api/spec
              </a>
              <a
                href={PROTOCOL_CONSTANTS.githubRepoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-zinc-300"
              >
                GitHub (commit {PROTOCOL_CONSTANTS.repoCommit})
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
