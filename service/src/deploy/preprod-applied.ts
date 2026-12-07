/**
 * Applied script hashes for the preprod REHEARSAL parameter profile.
 *
 * These are computed, not deployed. They come from `aiken blueprint apply`
 * on the committed plutus.json (Aiken v1.1.23) with the profile in
 * scripts/preprod-rehearsal/rehearsal-params.preprod.json, and are recorded in
 * docs/PREPROD_TEST_PLAN.md §7.1. The rehearsal dry-run re-derives them three
 * ways (CLI, blueprint, JS), and src/__tests__/config-deploy.test.ts re-applies
 * the params to plutus.json and checks every value below.
 *
 * No reference-script UTxO exists on preprod for any of these yet. Reference
 * scripts therefore stay "not deployed" until a deploy manifest
 * (deployment.json / CONTRACTS_DEPLOYMENT_PATH) or REF_SCRIPT_* env names a
 * real out-ref. Nothing here is a tx hash or a UTxO.
 *
 * NOT here (still undecided, never invented):
 *   - records / memory: their token_policy and records.bioregion_policy are
 *     UNDECIDED, so their applied hashes are rehearsal-only and WILL change.
 *   - pnft.bioregion_registry: empty in this profile; decision needed before
 *     mainnet. MintBasic does not read it, but it is part of the pnft hash.
 *
 * The pNFT already on preprod (policy 7c9f5578…71fc) was minted under OLDER
 * pnft source (MintBasic { owner }, caller-chosen asset name) with different
 * params. It is not this policy, and the builder refuses it.
 */
export const PREPROD_APPLIED = {
  network: 'preprod' as const,
  paramsProfile: 'scripts/preprod-rehearsal/rehearsal-params.preprod.json',
  /** PnftConfig { bioregion_registry: #"", dna_oracle: [], oracle_threshold: 1 } */
  pnftParamsCbor: 'd8799f408001ff',
  scriptHashes: {
    pnft_policy: '9e0b09f3adc01c20244ad0815d0ee0e1ae1c7ce579ced42d29361d12',
    pnft_spend: 'e5ee7e9f0c70df3a5e8646fed3a404b9cbf33f1cd28c532f5b874f28',
    provenance_anchor: '0ebc2e588bed2bd4ff8f0334888ea8b24e99750520fc6f3427137bb7',
  },
};

/**
 * Preprod pNFT policy deployed in Feb 2026 from older pnft source. Its
 * MintBasic redeemer has one field (owner); current source has two (owner,
 * seed). Building the current MintBasic against it crashes (Mint[0]).
 */
export const INCOMPATIBLE_PNFT_POLICIES: Record<string, string> = {
  '7c9f5578c7d5815c89af5d4f4635b2aa390e3ed06facdb3ecf9971fc':
    'preprod pNFT policy from older pnft source (MintBasic { owner }, no one-shot seed); current MintBasic { owner, seed } crashes against it',
};
