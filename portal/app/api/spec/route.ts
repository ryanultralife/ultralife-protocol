import { NextResponse } from 'next/server';

import { GIT_COMMIT_SHORT } from '@/lib/git-commit';

const SPEC = {
  "schemaVersion": "2026-11-29",
  "protocol": "UltraLife Protocol",
  "shortMark": "UL",
  "tagline": "The bar for participation is: can you talk?",
  "governanceModel": {
    "ownerless": true,
    "founderKeys": 0,
    "adminKeys": 0,
    "governanceKeys": 0,
    "stewardKeys": 0,
    "upgradeMechanism": "none (genesis-parameterized immutable validators; parameter/pool consensus via stake weight only)"
  },
  "network": {
    "active": "cardano-preprod",
    "networkId": 0,
    "mainnetLive": false,
    "publicMcpUrlLive": false,
    "workAuctionLive": false,
    "koiosRest": "https://preprod.koios.rest",
    "explorer": "https://preprod.cardanoscan.io"
  },
  "verifiedPreprodArtifacts": [
    {
      "pnftId": "pnft_ml361rj3_dcb6eb37787234c8",
      "did": "did:ultralife:pnft_ml361rj3_dcb6eb37787234c8",
      "level": "Basic",
      "policyId": "7c9f5578c7d5815c89af5d4f4635b2aa390e3ed06facdb3ecf9971fc",
      "fingerprint": "asset1zqpf9a550pddcwa3t0tzjwgmdjgc2jgx5ylaxm",
      "txHash": "959f5ba634a5fc5f0d9072c4b26c78536f7ec130689489233a3aa9aff8bfe51d",
      "mintedDisplay": "2026-01-31, 7:14 PM PT (2026-02-01T03:14:10Z)",
      "blockHeight": 4379169,
      "epoch": 268,
      "explorerUrl": "https://preprod.cardanoscan.io/transaction/959f5ba634a5fc5f0d9072c4b26c78536f7ec130689489233a3aa9aff8bfe51d"
    }
  ],
  "tokenomics": {
    "symbol": "ULTRA",
    "maxSupply": 400000000000,
    "curve": "price(n) = n / 400,000,000,000",
    "l1FeeModel": "ADA is an abstracted L1 fee subsidy; users and agents price and settle strictly in ULTRA"
  },
  "ubiSpec": {
    "validator": "validators/ubi.ak",
    "cycleDays": 37,
    "claimWindowDays": 3.7,
    "claimWindowSlots": 319680,
    "funding": "100% fee-funded (30%-70% dynamic fee share, initialized at 50%)",
    "floorUltra": 20,
    "targetUltra": 100,
    "capUltra": 500,
    "requiredPnftLevel": [
      "Standard",
      "Verified"
    ],
    "requiresBioregionResidency": true,
    "engagementRamp": [
      {
        "txCount": 0,
        "minCounterparties": 0,
        "variableSharePct": 0
      },
      {
        "txCount": 1,
        "minCounterparties": 1,
        "variableSharePct": 25
      },
      {
        "txCount": 2,
        "minCounterparties": 1,
        "variableSharePct": 50
      },
      {
        "txCount": 3,
        "minCounterparties": 1,
        "variableSharePct": 70
      },
      {
        "txCount": 4,
        "minCounterparties": 1,
        "variableSharePct": 85
      },
      {
        "txCount": 5,
        "minCounterparties": 2,
        "variableSharePct": 100
      }
    ]
  },
  "stakingSpec": {
    "validator": "validators/stake_pool.ak",
    "bioregionPoolMinUltra": 10000,
    "uvnValidatorMinUltra": 100000,
    "creditCapacityBackingRatio": 0.5,
    "rewardSplitPct": {
      "delegators": 83,
      "localBioregionReinvestment": 10,
      "protocolReserve": 5,
      "operator": 2
    }
  },
  "bioregions": {
    "newRegionCharterRule": {
      "minVerifiedResidents": 10,
      "consensusMechanism": "stake_and_pool_consensus_only",
      "initialHealthPct": 50,
      "initialHealthBps": 5000
    },
    "initialSet": [
      {
        "id": "sierra_nevada",
        "name": "Sierra Nevada",
        "healthPct": 73,
        "healthBps": 7300,
        "poolTicker": "SNA",
        "metrics": {
          "atmosphere": 76,
          "water": 71,
          "land": 78,
          "biology": 74,
          "economy": 68,
          "implementation": 70
        }
      },
      {
        "id": "pacific_northwest",
        "name": "Pacific Northwest",
        "healthPct": 82,
        "healthBps": 8200,
        "poolTicker": "PNW",
        "metrics": {
          "atmosphere": 86,
          "water": 85,
          "land": 81,
          "biology": 83,
          "economy": 77,
          "implementation": 78
        }
      },
      {
        "id": "great_lakes",
        "name": "Great Lakes",
        "healthPct": 72,
        "healthBps": 7200,
        "poolTicker": "GLK",
        "metrics": {
          "atmosphere": 73,
          "water": 79,
          "land": 70,
          "biology": 69,
          "economy": 71,
          "implementation": 68
        }
      },
      {
        "id": "gulf_coast",
        "name": "Gulf Coast",
        "healthPct": 69,
        "healthBps": 6900,
        "poolTicker": "GLF",
        "metrics": {
          "atmosphere": 66,
          "water": 67,
          "land": 68,
          "biology": 74,
          "economy": 71,
          "implementation": 67
        }
      },
      {
        "id": "sonoran_desert",
        "name": "Sonoran Desert",
        "healthPct": 63,
        "healthBps": 6300,
        "poolTicker": "SON",
        "metrics": {
          "atmosphere": 74,
          "water": 49,
          "land": 64,
          "biology": 68,
          "economy": 62,
          "implementation": 61
        }
      }
    ]
  },
  "validatorsCount": 35,
  "validators": [
    {
      "group": "Identity & Scoped Access",
      "files": [
        "pnft.ak",
        "recovery.ak",
        "biometric.ak",
        "access_control.ak"
      ]
    },
    {
      "group": "Token & Protocol Reserve",
      "files": [
        "token.ak",
        "treasury.ak",
        "genesis.ak"
      ]
    },
    {
      "group": "Marketplace & Labor",
      "files": [
        "marketplace.ak",
        "work_auction.ak",
        "lease.ak"
      ]
    },
    {
      "group": "Records & Memory",
      "files": [
        "records.ak",
        "registry.ak",
        "memory.ak",
        "provenance_anchor.ak"
      ]
    },
    {
      "group": "Bioregion & Land",
      "files": [
        "bioregion.ak",
        "land_rights.ak",
        "commons.ak",
        "oracle_bioregion.ak"
      ]
    },
    {
      "group": "Stake Consensus & UBI",
      "files": [
        "stake_pool.ak",
        "ubi.ak",
        "governance.ak",
        "ultralife_validator.ak"
      ]
    },
    {
      "group": "Impact & Remediation",
      "files": [
        "impact.ak",
        "impact_market.ak",
        "asset_impact.ak",
        "remediation.ak",
        "preservation.ak",
        "oracle_impact.ak"
      ]
    },
    {
      "group": "Collectives, Care & L2",
      "files": [
        "collective.ak",
        "care.ak",
        "energy.ak",
        "grants.ak",
        "isotope.ak",
        "spending_bucket.ak",
        "test_simple.ak"
      ]
    }
  ],
  "portalEndpoints": {
    "hub": "/",
    "onboarding": "/onboard",
    "signingAndDelegation": "/sign",
    "ubiClaiming": "/ubi",
    "bioregionAccess": "/bioregion",
    "receiptViewer": "/receipt",
    "llmsTxt": "/llms.txt",
    "llmsFullTxt": "/llms-full.txt",
    "machineSpecJson": "/api/spec",
    "receiptApi": "/api/receipt?q=<id_or_tx>"
  }
};

export async function GET() {
  return NextResponse.json({ ...SPEC, gitCommit: GIT_COMMIT_SHORT }, {
    status: 200,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=300'
    }
  });
}
