/**
 * UltraLife Transaction Builder
 * 
 * Builds unsigned transactions for UltraLife operations.
 * Uses Lucid for transaction construction and references on-chain scripts.
 */

import {
  Lucid,
  Data,
  Constr,
  fromText,
  getAddressDetails,
  validatorToScriptHash,
} from '@lucid-evolution/lucid';
import type {
  LucidEvolution,
  ProtocolParameters,
  Provider,
  UTxO,
} from '@lucid-evolution/lucid';
import { asUnsignedTx, type UnsignedBuildResult } from './unsigned-tx.js';
import { createEvolutionProvider } from '../chain/lucid-providers.js';
import { withReferenceScripts } from '../chain/reference-scripts.js';
import { assertDeployedForActions } from '../config.js';
import { generateId, hexBytes, sha256Hex } from './ids.js';
import { INCOMPATIBLE_PNFT_POLICIES } from '../deploy/preprod-applied.js';
import type {
  UltraLifeConfig,
  PnftDatum,
  Offering,
  Need,
  Agreement,
  Collective,
  CompoundFlow,
  ByteArray,
  AssetName,
  Terms,
  CategoryRef,
  WhatOffered,
  LocationScope,
  TimeScope,
  VerificationMethod,
} from '../types/index.js';
import { UltraLifeIndexer } from '../indexer/index.js';
import {
  buildWorkAuction,
  type WorkAuctionAction,
  type WorkAuctionBuildResult,
  type WorkAuctionCtx,
} from './work-auction.js';

// =============================================================================
// DATUM/REDEEMER SCHEMAS (for Lucid's Data.to/from)
// =============================================================================

// These schemas define how to encode TypeScript objects to CBOR for Plutus

const VerificationLevelSchema = Data.Enum([
  Data.Literal('Basic'),
  Data.Literal('Ward'),
  Data.Literal('Standard'),
  Data.Literal('Verified'),
  Data.Literal('Steward'),
]);

const PnftDatumSchema = Data.Object({
  pnft_id: Data.Bytes(),
  owner: Data.Bytes(),
  level: VerificationLevelSchema,
  bioregion: Data.Nullable(Data.Bytes()),
  dna_hash: Data.Nullable(Data.Bytes()),
  guardian: Data.Nullable(Data.Bytes()),
  ward_since: Data.Nullable(Data.Integer()),
  created_at: Data.Integer(),
  upgraded_at: Data.Nullable(Data.Integer()),
  consumer_impacts: Data.Nullable(Data.Array(Data.Object({
    compound: Data.Bytes(),
    quantity: Data.Integer(),
    unit: Data.Bytes(),
  }))),
  care_credits: Data.Integer(),
});

const MintPnftRedeemerSchema = Data.Object({
  dna_hash: Data.Bytes(),
  verification_proof: Data.Bytes(),
});

const CompoundFlowSchema = Data.Object({
  compound: Data.Bytes(),
  quantity: Data.Integer(),
  unit: Data.Bytes(),
  measurement: Data.Bytes(),
  confidence: Data.Integer(),
});

const CategoryRefSchema = Data.Enum([
  Data.Object({ Registry: Data.Object({ code: Data.Bytes() }) }),
  Data.Object({ Custom: Data.Object({ description_hash: Data.Bytes() }) }),
]);

const WhatOfferedSchema = Data.Enum([
  Data.Object({ Thing: Data.Object({ 
    description_hash: Data.Bytes(), 
    quantity: Data.Nullable(Data.Integer()), 
    unit: Data.Nullable(Data.Bytes()) 
  }) }),
  Data.Object({ Work: Data.Object({ 
    description_hash: Data.Bytes(), 
    duration: Data.Nullable(Data.Integer()) 
  }) }),
  Data.Object({ Access: Data.Object({ 
    asset_id: Data.Bytes(), 
    access_type: Data.Bytes(), 
    duration: Data.Nullable(Data.Integer()) 
  }) }),
  Data.Object({ Knowledge: Data.Object({ description_hash: Data.Bytes() }) }),
  Data.Object({ Care: Data.Object({ 
    description_hash: Data.Bytes(), 
    duration: Data.Nullable(Data.Integer()) 
  }) }),
]);

const LocationScopeSchema = Data.Enum([
  Data.Object({ Specific: Data.Object({ bioregion: Data.Bytes(), location_hash: Data.Bytes() }) }),
  Data.Object({ Bioregional: Data.Object({ bioregion: Data.Bytes() }) }),
  Data.Object({ Mobile: Data.Object({ range: Data.Array(Data.Bytes()) }) }),
  Data.Literal('Remote'),
  Data.Literal('Anywhere'),
]);

const TimeScopeSchema = Data.Enum([
  Data.Literal('Now'),
  Data.Object({ Scheduled: Data.Object({ start: Data.Integer(), end: Data.Nullable(Data.Integer()) }) }),
  Data.Object({ Recurring: Data.Object({ pattern_hash: Data.Bytes() }) }),
  Data.Literal('OnDemand'),
]);

const TermsSchema = Data.Enum([
  Data.Object({ Priced: Data.Object({ amount: Data.Integer(), negotiable: Data.Boolean() }) }),
  Data.Object({ Range: Data.Object({ min: Data.Integer(), max: Data.Integer() }) }),
  Data.Object({ Auction: Data.Object({ starting: Data.Integer(), reserve: Data.Nullable(Data.Integer()) }) }),
  Data.Object({ Trade: Data.Object({ accepts_hash: Data.Bytes() }) }),
  Data.Object({ Gift: Data.Object({ conditions: Data.Nullable(Data.Bytes()) }) }),
  Data.Literal('CommunityService'),
]);

const OfferingDatumSchema = Data.Object({
  offering_id: Data.Bytes(),
  offerer: Data.Bytes(),
  category: CategoryRefSchema,
  what: WhatOfferedSchema,
  location: LocationScopeSchema,
  availability: TimeScopeSchema,
  terms: TermsSchema,
  expected_compounds: Data.Array(CompoundFlowSchema),
  evidence: Data.Array(Data.Bytes()),
  status: Data.Enum([
    Data.Literal('Active'),
    Data.Literal('Paused'),
    Data.Literal('Fulfilled'),
    Data.Literal('Expired'),
    Data.Literal('Cancelled'),
  ]),
  created_at: Data.Integer(),
});

const CollectiveDatumSchema = Data.Object({
  collective_id: Data.Bytes(),
  name_hash: Data.Bytes(),
  members: Data.Array(Data.Bytes()),
  resources: Data.Array(Data.Bytes()),
  governance_hash: Data.Bytes(),
  treasury: Data.Bytes(),
  bioregion: Data.Bytes(),
});

// =============================================================================
// TRANSACTION BUILDER
// =============================================================================

export class UltraLifeTxBuilder {
  private lucid: LucidEvolution | null = null;
  private provider: Provider | null = null;
  private protocolParameters: ProtocolParameters | null = null;
  private config: UltraLifeConfig;
  private indexer: UltraLifeIndexer;

  constructor(config: UltraLifeConfig, indexer: UltraLifeIndexer) {
    this.config = config;
    this.indexer = indexer;
  }

  /**
   * @param presetProtocolParameters Optional protocol parameters (e.g. cached, or
   * for offline tests). When omitted, they are fetched from the selected
   * chain provider (Koios by default).
   * @param provider Optional Lucid-Evolution provider (offline evaluation and
   * tests). Defaults to the CHAIN_PROVIDER selection.
   */
  async initialize(presetProtocolParameters?: ProtocolParameters, provider?: Provider): Promise<void> {
    this.provider = provider ?? createEvolutionProvider(this.config.network, this.config.blockfrostApiKey);
    this.protocolParameters = presetProtocolParameters ?? (await this.provider.getProtocolParameters());
    this.lucid = await Lucid(this.provider, this.lucidNetwork(), {
      presetProtocolParameters: this.protocolParameters,
    });
    console.log('Transaction builder initialized');
  }

  /**
   * Select the payer as a READ-ONLY wallet (address + its on-chain UTxOs), the
   * same pattern as ComposableTxBuilder.selectPayer. Lucid-Evolution's
   * `complete()` needs a wallet for coin selection and change; this supplies
   * one WITHOUT a signing key. The result is an UNSIGNED tx that the payer
   * signs later in their own wallet. The builder never holds a private key.
   */
  async selectPayer(address: string): Promise<void> {
    if (!this.lucid) throw new Error('Builder not initialized');
    const utxos = await this.lucid.utxosAt(address);
    this.lucid.selectWallet.fromAddress(address, utxos);
  }

  /**
   * A fresh builder for ONE call, with `address` selected as the read-only
   * payer. Shares this builder's provider and cached protocol parameters, but
   * has its own Lucid instance, so concurrent MCP calls cannot cross wallet
   * selection. Holds no key; the payer signs later in their own wallet.
   */
  async forPayer(address: string): Promise<UltraLifeTxBuilder> {
    if (!this.lucid || !this.provider || !this.protocolParameters) throw new Error('Builder not initialized');
    const b = new UltraLifeTxBuilder(this.config, this.indexer);
    b.provider = this.provider;
    b.protocolParameters = this.protocolParameters;
    b.lucid = await Lucid(this.provider, this.lucidNetwork(), { presetProtocolParameters: this.protocolParameters });
    await b.selectPayer(address);
    return b;
  }

  private lucidNetwork(): 'Mainnet' | 'Preview' | 'Preprod' {
    return this.config.network === 'mainnet' ? 'Mainnet' : this.config.network === 'preview' ? 'Preview' : 'Preprod';
  }

  // ===========================================================================
  // pNFT TRANSACTIONS
  // ===========================================================================

  /**
   * Build UNSIGNED tx to mint a Basic pNFT (MintBasic).
   * Not DNA-verified. Standard upgrade is a separate oracle-attested path (spec only, not offered).
   * Refuses dnaHash / verificationProof / non-Basic level. No fake DNA.
   */
  async buildMintPnft(params: {
    userAddress: string;
    dnaHash?: string;
    verificationProof?: string;
    level?: string;
  }): Promise<UnsignedBuildResult> {
    if (!this.lucid) throw new Error('Builder not initialized');

    if (params.dnaHash || params.verificationProof || (params.level && params.level !== 'Basic')) {
      throw new Error(
        'buildMintPnft mints Basic only (MintBasic, dna_hash None). Do not pass DNA or a higher level. Standard is the oracle-attested UpgradeStandard path (spec only), not this builder.'
      );
    }

    // Fail loudly (naming every missing key) if the applied pnft policy or its
    // reference script are still placeholders. Never substitutes a value.
    assertDeployedForActions(this.config, ['mint_pnft_basic']);

    const policyId = this.config.contracts.pnft_policy;
    if (!/^[0-9a-f]{56}$/.test(policyId)) {
      throw new Error('contracts.pnft_policy must be a 56-hex policy id');
    }
    if (INCOMPATIBLE_PNFT_POLICIES[policyId]) {
      throw new Error(`pnft_policy ${policyId} is not supported: ${INCOMPATIBLE_PNFT_POLICIES[policyId]}`);
    }
    const owner = this.addressToKeyHash(params.userAddress);

    // Reference script first. Its script must hash to pnft_policy, so a ref
    // script from an older deploy cannot stand in for the configured policy.
    const refScript = await this.getRefScriptUtxo('pnft_mint', policyId);

    // One-shot seed: a plain ADA-only UTxO of the user's wallet. pnft.ak
    // requires the seed to be spent here and derives the asset name from it,
    // so every pNFT name is unique (no caller-chosen ids).
    const walletUtxos = await this.lucid.utxosAt(params.userAddress);
    const seed = walletUtxos.find(
      (u) => Object.keys(u.assets).length === 1 && !u.scriptRef && !u.datum && !u.datumHash
    );
    if (!seed) {
      throw new Error('buildMintPnft needs an ADA-only UTxO in the user wallet to use as the one-shot seed');
    }
    const pnftId = pnftIdFromSeed(seed.txHash, seed.outputIndex); // hex, 32 bytes
    const assetName = pnftId;

    // created_at is not checked by MintBasic; it records POSIX seconds.
    const datum = basicPnftDatum(pnftId, owner, BigInt(Math.floor(Date.now() / 1000)));
    const redeemer = mintBasicRedeemer(owner, seed.txHash, seed.outputIndex);

    // Build transaction. pnft.ak requires the pNFT at the owner's own
    // VerificationKey address with the Basic datum, and the owner's signature.
    const tx = await this.lucid
      .newTx()
      .collectFrom([seed])
      .mintAssets(
        { [policyId + assetName]: 1n },
        redeemer
      )
      .readFrom([refScript])
      .pay.ToAddressWithData(
        params.userAddress,
        { kind: 'inline', value: datum },
        { [policyId + assetName]: 1n }
      )
      .addSignerKey(owner)
      .complete();

    return {
      tx: asUnsignedTx(tx),
      summary: {
        action: 'Mint pNFT',
        description: `Mint Basic pNFT (wallet signature only, not DNA-verified). Unsigned. User wallet must sign.`,
        pnftId,
        costs: {
          ada: '~2 ADA (min UTxO + fees)',
        },
        receives: {
          pnft: `${policyId}${assetName}`,
        },
      },
    };
  }

  /**
   * Build transaction to upgrade pNFT verification level
   */
  async buildUpgradePnft(params: {
    pnftId: string;
    newLevel: 'Verified' | 'Steward';
    proof: string;
  }): Promise<UnsignedBuildResult> {
    if (!this.lucid) throw new Error('Builder not initialized');

    // Get current pNFT datum
    const currentDatum = await this.indexer.getPnft(params.pnftId);
    if (!currentDatum) throw new Error('pNFT not found');

    // Find UTxO with pNFT
    const pnftUtxo = await this.findPnftUtxo(params.pnftId);
    if (!pnftUtxo) throw new Error('pNFT UTxO not found');

    // Build new datum using Constr
    const levelIndex = params.newLevel === 'Verified' ? 3 : 4; // Verified=3, Steward=4
    const currentSlotUpgrade = BigInt(Math.floor(Date.now() / 1000));
    const newDatum = Data.to(new Constr(0, [
      hexBytes(currentDatum.pnft_id, 'currentDatum.pnft_id'),
      hexBytes(currentDatum.owner, 'currentDatum.owner'),
      new Constr(levelIndex, []),
      currentDatum.bioregion ? new Constr(0, [hexBytes(currentDatum.bioregion, 'currentDatum.bioregion')]) : new Constr(1, []),
      currentDatum.dna_hash ? new Constr(0, [hexBytes(currentDatum.dna_hash, 'currentDatum.dna_hash')]) : new Constr(1, []),
      currentDatum.guardian ? new Constr(0, [hexBytes(currentDatum.guardian, 'currentDatum.guardian')]) : new Constr(1, []),
      currentDatum.ward_since ? new Constr(0, [BigInt(currentDatum.ward_since)]) : new Constr(1, []),
      BigInt(currentDatum.created_at),
      new Constr(0, [currentSlotUpgrade]),          // upgraded_at = Some(now)
      new Constr(1, []),                             // consumer_impacts
      currentDatum.care_credits,
    ]) as unknown as Data);

    // Build redeemer
    const redeemer = Data.to(new Constr(1, [ // UpgradeLevel variant
      params.newLevel === 'Verified' ? new Constr(2, []) : new Constr(3, []),
      hexBytes(params.proof, 'params.proof'),
    ]) as unknown as Data);

    const refScript = await this.getRefScriptUtxo('pnft_spend');

    const tx = await this.lucid
      .newTx()
      .collectFrom([pnftUtxo], redeemer)
      .readFrom([refScript])
      .pay.ToContract(
        this.config.contracts.pnft_spend,
        { kind: 'inline', value: newDatum },
        pnftUtxo.assets
      )
      .complete();

    return {
      tx: asUnsignedTx(tx),
      summary: {
        action: 'Upgrade pNFT',
        description: `Upgrade verification level to ${params.newLevel}`,
        pnftId: params.pnftId,
        costs: { ada: '~0.5 ADA (fees)' },
      },
    };
  }

  // ===========================================================================
  // OFFERING TRANSACTIONS
  // ===========================================================================

  /**
   * Build transaction to create a new offering
   */
  async buildCreateOffering(params: {
    offererPnft: string;
    category: CategoryRef;
    what: WhatOffered;
    location: LocationScope;
    availability: TimeScope;
    terms: Terms;
    expectedCompounds: CompoundFlow[];
    evidence: string[];
  }): Promise<UnsignedBuildResult> {
    if (!this.lucid) throw new Error('Builder not initialized');

    // Verify offerer has valid pNFT
    const pnft = await this.indexer.getPnft(params.offererPnft);
    if (!pnft) throw new Error('Offerer pNFT not found');
    if (pnft.level === 'Basic') throw new Error('Standard verification required');

    const offeringId = this.generateId('offering');

    // Build datum using Constr encoding
    const datum = Data.to(new Constr(0, [
      fromText(offeringId),                    // offering_id (generated text id)
      hexBytes(params.offererPnft, 'params.offererPnft'),             // offerer
      this.encodeCategoryRef(params.category), // category
      this.encodeWhatOffered(params.what),     // what
      this.encodeLocationScope(params.location), // location
      this.encodeTimeScope(params.availability), // availability
      this.encodeTerms(params.terms),          // terms
      [],                                      // expected_compounds (simplified)
      params.evidence.map(e => hexBytes(e, 'e')),    // evidence
      new Constr(0, []),                       // status (Active)
      BigInt(Math.floor(Date.now() / 1000)),  // created_at
    ]) as unknown as Data);

    const redeemer = Data.to(new Constr(0, [])); // CreateListing variant

    const refScript = await this.getRefScriptUtxo('marketplace');

    const tx = await this.lucid
      .newTx()
      .readFrom([refScript])
      .pay.ToContract(
        this.config.contracts.marketplace,
        { kind: 'inline', value: datum },
        { lovelace: 2_000_000n } // Min UTxO
      )
      .complete();

    return {
      tx: asUnsignedTx(tx),
      summary: {
        action: 'Create Offering',
        description: `List ${params.what.type} offering in marketplace`,
        offeringId,
        costs: { ada: '~2.5 ADA (min UTxO + fees)' },
      },
    };
  }

  /**
   * Build transaction to accept an offering (create agreement)
   */
  async buildAcceptOffering(params: {
    offeringId: string;
    accepterPnft: string;
    payment: bigint;
    completeBy: number;
    verification: VerificationMethod;
  }): Promise<UnsignedBuildResult> {
    if (!this.lucid) throw new Error('Builder not initialized');

    // Get offering
    const offering = await this.indexer.getOffering(params.offeringId);
    if (!offering) throw new Error('Offering not found');
    if (offering.status !== 'Active') throw new Error('Offering not active');

    // Verify accepter has valid pNFT
    const accepterPnft = await this.indexer.getPnft(params.accepterPnft);
    if (!accepterPnft) throw new Error('Accepter pNFT not found');

    const agreementId = this.generateId('agreement');

    // Build agreement datum using Constr encoding
    const agreementDatum = Data.to(new Constr(0, [
      fromText(agreementId),                   // agreement_id (generated text id)
      hexBytes(offering.offerer, 'offering.offerer'),               // party_a
      hexBytes(params.accepterPnft, 'params.accepterPnft'),            // party_b
      hexBytes(params.offeringId, 'params.offeringId'),              // deliverable_hash
      params.payment,                          // payment
      new Constr(1, []),                       // start_by (None)
      BigInt(params.completeBy),               // complete_by
      [],                                      // expected_compounds (simplified)
      new Constr(0, []),                       // verification (SelfReported)
      new Constr(0, [                          // escrow (Some)
        fromText(agreementId),                 // escrow_id (generated text id)
        params.payment,                        // amount
        fromText(agreementId),                 // release_conditions_hash (placeholder: generated text id)
      ]),
      new Constr(1, []),                       // status (Active)
      BigInt(Math.floor(Date.now() / 1000)),  // created_at
    ]) as Data);

    const refScripts = await Promise.all([
      this.getRefScriptUtxo('marketplace'),
      this.getRefScriptUtxo('work_auction'),
    ]);

    // This transaction:
    // 1. Updates offering status to InProgress
    // 2. Creates agreement datum
    // 3. Locks payment in escrow

    const tx = await this.lucid
      .newTx()
      .readFrom(refScripts)
      // Lock payment in escrow
      .pay.ToContract(
        this.config.contracts.work_auction,
        { kind: 'inline', value: agreementDatum },
        { [this.config.contracts.token_policy]: params.payment, lovelace: 2_000_000n }
      )
      .complete();

    return {
      tx: asUnsignedTx(tx),
      summary: {
        action: 'Accept Offering',
        description: `Accept offering and create agreement`,
        agreementId,
        offeringId: params.offeringId,
        costs: { 
          tokens: params.payment,
          ada: '~2.5 ADA (min UTxO + fees)',
        },
      },
    };
  }

  // ===========================================================================
  // COLLECTIVE TRANSACTIONS
  // ===========================================================================

  /**
   * Build transaction to create a collective ("business")
   */
  async buildCreateCollective(params: {
    founderPnft: string;
    name: string;
    bioregion: string;
    governanceRules: string; // IPFS hash
  }): Promise<UnsignedBuildResult> {
    if (!this.lucid) throw new Error('Builder not initialized');

    // Verify founder has valid pNFT
    const pnft = await this.indexer.getPnft(params.founderPnft);
    if (!pnft) throw new Error('Founder pNFT not found');
    if (pnft.level === 'Basic') throw new Error('Standard verification required');

    const collectiveId = this.generateId('collective');
    const treasuryAddress = await this.generateTreasuryAddress(collectiveId);

    // Build datum
    const datum = Data.to(new Constr(0, [
      fromText(collectiveId),
      fromText(params.name),
      [hexBytes(params.founderPnft, 'params.founderPnft')],
      [],
      hexBytes(params.governanceRules, 'params.governanceRules'),
      hexBytes(treasuryAddress, 'treasuryAddress'),
      hexBytes(params.bioregion, 'params.bioregion'),
    ]) as Data);

    const redeemer = Data.to(new Constr(0, [])); // CreateCollective variant

    const refScript = await this.getRefScriptUtxo('collective');

    const tx = await this.lucid
      .newTx()
      .readFrom([refScript])
      .pay.ToContract(
        this.config.contracts.collective,
        { kind: 'inline', value: datum },
        { lovelace: 2_000_000n }
      )
      .complete();

    return {
      tx: asUnsignedTx(tx),
      summary: {
        action: 'Create Collective',
        description: `Create collective "${params.name}" in bioregion`,
        collectiveId,
        treasuryAddress,
        costs: { ada: '~2.5 ADA (min UTxO + fees)' },
      },
    };
  }

  /**
   * Build transaction to add member to collective
   */
  async buildAddCollectiveMember(params: {
    collectiveId: string;
    newMemberPnft: string;
    approverPnft: string; // Existing member who approves
  }): Promise<UnsignedBuildResult> {
    if (!this.lucid) throw new Error('Builder not initialized');

    const collective = await this.indexer.getCollective(params.collectiveId);
    if (!collective) throw new Error('Collective not found');

    // Verify approver is member
    if (!collective.members.includes(params.approverPnft)) {
      throw new Error('Approver is not a member');
    }

    // Verify new member has valid pNFT
    const newMemberPnft = await this.indexer.getPnft(params.newMemberPnft);
    if (!newMemberPnft) throw new Error('New member pNFT not found');

    // Build new datum with added member
    const newMembers = [...collective.members, params.newMemberPnft];
    const newDatum = Data.to(new Constr(0, [
      hexBytes(collective.collective_id, 'collective.collective_id'),
      hexBytes(collective.name_hash, 'collective.name_hash'),
      newMembers.map(m => hexBytes(m, 'm')),
      collective.resources.map(r => hexBytes(r, 'r')),
      hexBytes(collective.governance_hash, 'collective.governance_hash'),
      hexBytes(collective.treasury, 'collective.treasury'),
      hexBytes(collective.bioregion, 'collective.bioregion'),
    ]) as unknown as Data);

    const redeemer = Data.to(new Constr(1, [hexBytes(params.newMemberPnft, 'params.newMemberPnft')]) as unknown as Data); // AddMember variant

    const refScript = await this.getRefScriptUtxo('collective');
    const collectiveUtxo = await this.findCollectiveUtxo(params.collectiveId);
    if (!collectiveUtxo) throw new Error('Collective UTxO not found');

    const tx = await this.lucid
      .newTx()
      .collectFrom([collectiveUtxo], redeemer)
      .readFrom([refScript])
      .pay.ToContract(
        this.config.contracts.collective,
        { kind: 'inline', value: newDatum },
        collectiveUtxo.assets
      )
      .complete();

    return {
      tx: asUnsignedTx(tx),
      summary: {
        action: 'Add Collective Member',
        description: `Add new member to collective`,
        collectiveId: params.collectiveId,
        newMember: params.newMemberPnft,
        costs: { ada: '~0.5 ADA (fees)' },
      },
    };
  }

  // ===========================================================================
  // TOKEN TRANSACTIONS
  // ===========================================================================

  /**
   * Build transaction to transfer tokens between pNFTs
   */
  async buildTransferTokens(params: {
    senderPnft: string;
    senderAddress: string;
    recipientPnft: string;
    recipientAddress: string;
    amount: bigint;
    purpose: string;
    compoundFlows?: CompoundFlow[];
  }): Promise<UnsignedBuildResult> {
    if (!this.lucid) throw new Error('Builder not initialized');

    // Verify both pNFTs exist
    const senderData = await this.indexer.getPnft(params.senderPnft);
    const recipientData = await this.indexer.getPnft(params.recipientPnft);
    if (!senderData) throw new Error('Sender pNFT not found');
    if (!recipientData) throw new Error('Recipient pNFT not found');

    // Check sender balance
    const balance = await this.indexer.getPnftTokenBalance(params.senderPnft);
    if (balance < params.amount) {
      throw new Error(`Insufficient balance: ${balance} < ${params.amount}`);
    }

    // Create transaction record datum using Constr encoding
    const recordId = this.generateId('record');
    const recordDatum = Data.to(new Constr(0, [
      fromText(recordId),                      // record_id (generated text id)
      hexBytes(params.senderPnft, 'params.senderPnft'),              // sender
      hexBytes(params.recipientPnft, 'params.recipientPnft'),           // recipient
      params.amount,                           // amount
      fromText(params.purpose),                // purpose
      [],                                      // compound_flows (simplified)
      BigInt(Math.floor(Date.now() / 1000)),  // timestamp
    ]) as Data);

    const refScripts = await Promise.all([
      this.getRefScriptUtxo('token'),
      this.getRefScriptUtxo('records'),
    ]);

    const tx = await this.lucid
      .newTx()
      .readFrom(refScripts)
      // Transfer tokens
      .pay.ToAddress(
        params.recipientAddress,
        { [this.config.contracts.token_policy]: params.amount }
      )
      // Create transaction record
      .pay.ToContract(
        this.config.contracts.records,
        { kind: 'inline', value: recordDatum },
        { lovelace: 2_000_000n }
      )
      .complete();

    return {
      tx: asUnsignedTx(tx),
      summary: {
        action: 'Transfer Tokens',
        description: `Transfer ${params.amount} tokens: ${params.purpose}`,
        recordId,
        from: params.senderPnft,
        to: params.recipientPnft,
        amount: params.amount,
        costs: { tokens: params.amount, ada: '~2.5 ADA (record + fees)' },
      },
    };
  }

  /**
   * Build transaction to purchase tokens from development pool
   */
  async buildPurchaseFromPool(params: {
    buyerAddress: string;
    adaAmount: bigint; // in lovelace
  }): Promise<UnsignedBuildResult> {
    if (!this.lucid) throw new Error('Builder not initialized');

    // Testnet rate: 1 ADA = 100 tokens (1 lovelace = 0.0001 tokens)
    const tokenAmount = params.adaAmount * 100n / 1_000_000n * 1_000_000n; // Convert to token units

    const tx = await this.lucid
      .newTx()
      // Send ADA to treasury
      .pay.ToAddress(
        this.config.contracts.treasury,
        { lovelace: params.adaAmount }
      )
      // Receive tokens (this would be handled by a pool contract in production)
      .pay.ToAddress(
        params.buyerAddress,
        { [this.config.contracts.token_policy]: tokenAmount }
      )
      .complete();

    return {
      tx: asUnsignedTx(tx),
      summary: {
        action: 'Purchase Tokens',
        description: `Purchase tokens from development pool`,
        costs: { ada: `${params.adaAmount / 1_000_000n} ADA` },
        receives: { tokens: tokenAmount },
      },
    };
  }

  // ===========================================================================
  // SPENDING BUCKET TRANSACTIONS
  // ===========================================================================

  /**
   * Build transaction to create a new spending bucket
   */
  async buildCreateBucket(params: {
    pnftId: string;
    name: string;
    template: string;
    allocation?: bigint;
    period?: string;
    rollover?: boolean;
    maxBalance?: bigint;
    initialFunding?: bigint;
  }): Promise<UnsignedBuildResult> {
    if (!this.lucid) throw new Error('Builder not initialized');

    // Verify owner has valid pNFT
    const pnft = await this.indexer.getPnft(params.pnftId);
    if (!pnft) throw new Error('pNFT not found');

    const bucketId = this.generateId('bucket');
    const initialFunding = params.initialFunding || 0n;

    // Get config from template
    const config = this.getBucketConfigFromTemplate(
      params.template,
      bucketId,
      params.name,
      params.allocation,
      params.period,
      params.rollover,
      params.maxBalance
    );

    // Build datum using Constr encoding
    const currentTime = BigInt(Math.floor(Date.now() / 1000));
    const bucketConfig = new Constr(0, [
      fromText(bucketId),                       // bucket_id (generated text id)
      fromText(params.name),                    // name_hash
      config.allocation,                        // allocation
      this.encodePeriod(config.period),         // period
      config.rollover ? 1n : 0n,               // rollover
      config.maxBalance,                        // max_balance
      config.minBalance,                        // min_balance
      [],                                       // allowed_categories
      0n,                                       // locked_until
    ]);
    const bucketState = new Constr(0, [
      bucketConfig,                             // config
      initialFunding,                           // balance
      currentTime,                              // period_start
      0n,                                       // spent_this_period
      0n,                                       // total_spent
      currentTime,                              // last_activity
    ]);
    const datum = Data.to(new Constr(0, [
      hexBytes(params.pnftId, 'params.pnftId'),                   // owner_pnft
      [bucketState],                            // buckets
      initialFunding,                           // total_funds
      new Constr(1, []),                        // hydra_head (None)
      currentTime,                              // last_settlement
      currentTime,                              // created_at
    ]) as Data);

    const refScript = await this.getRefScriptUtxo('spending_bucket');

    const txBuilder = this.lucid.newTx().readFrom([refScript]);

    // Add initial funding if provided
    if (initialFunding > 0n) {
      txBuilder.pay.ToContract(
        this.config.contracts.spending_bucket,
        { kind: 'inline', value: datum },
        { 
          [this.config.contracts.token_policy]: initialFunding,
          lovelace: 2_000_000n 
        }
      );
    } else {
      txBuilder.pay.ToContract(
        this.config.contracts.spending_bucket,
        { kind: 'inline', value: datum },
        { lovelace: 2_000_000n }
      );
    }

    const tx = await txBuilder.complete();

    return {
      tx: asUnsignedTx(tx),
      summary: {
        action: 'Create Spending Bucket',
        description: `Create "${params.name}" bucket (${params.template})`,
        pnftId: params.pnftId,
        costs: { 
          ada: '~2.5 ADA',
          tokens: initialFunding,
        },
      },
    };
  }

  /**
   * Build transaction to fund a bucket
   */
  async buildFundBucket(params: {
    pnftId: string;
    bucketId: string;
    amount: bigint;
  }): Promise<UnsignedBuildResult> {
    if (!this.lucid) throw new Error('Builder not initialized');

    const refScript = await this.getRefScriptUtxo('spending_bucket');
    const bucketUtxo = await this.findBucketUtxo(params.pnftId);
    if (!bucketUtxo) throw new Error('Bucket UTxO not found');

    const redeemer = Data.to(new Constr(1, [hexBytes(params.bucketId, 'params.bucketId'), params.amount]) as Data);

    const tx = await this.lucid
      .newTx()
      .collectFrom([bucketUtxo], redeemer)
      .readFrom([refScript])
      .pay.ToContract(
        this.config.contracts.spending_bucket,
        { kind: 'inline', value: bucketUtxo.datum! },
        { 
          ...bucketUtxo.assets,
          [this.config.contracts.token_policy]: 
            (bucketUtxo.assets[this.config.contracts.token_policy] || 0n) + params.amount
        }
      )
      .complete();

    return {
      tx: asUnsignedTx(tx),
      summary: {
        action: 'Fund Bucket',
        description: `Add ${params.amount} ULTRA to bucket`,
        pnftId: params.pnftId,
        costs: { tokens: params.amount },
      },
    };
  }

  /**
   * Build transaction to spend from a bucket
   */
  async buildSpendBucket(params: {
    pnftId: string;
    bucketId: string;
    recipientPnft: string;
    recipientAddress: string;
    amount: bigint;
    purpose?: string;
  }): Promise<UnsignedBuildResult> {
    if (!this.lucid) throw new Error('Builder not initialized');

    const refScript = await this.getRefScriptUtxo('spending_bucket');
    const bucketUtxo = await this.findBucketUtxo(params.pnftId);
    if (!bucketUtxo) throw new Error('Bucket UTxO not found');

    const purposeHash = params.purpose ? this.hashString(params.purpose) : '00';
    const redeemer = Data.to(new Constr(2, [
      hexBytes(params.bucketId, 'params.bucketId'),
      params.amount,
      hexBytes(params.recipientPnft, 'params.recipientPnft'),
      hexBytes(purposeHash, 'purposeHash'),
    ]) as Data);

    const tx = await this.lucid
      .newTx()
      .collectFrom([bucketUtxo], redeemer)
      .readFrom([refScript])
      // Updated bucket state
      .pay.ToContract(
        this.config.contracts.spending_bucket,
        { kind: 'inline', value: bucketUtxo.datum! }, // Would update balance
        { 
          ...bucketUtxo.assets,
          [this.config.contracts.token_policy]: 
            (bucketUtxo.assets[this.config.contracts.token_policy] || 0n) - params.amount
        }
      )
      // Payment to recipient
      .pay.ToAddress(
        params.recipientAddress,
        { [this.config.contracts.token_policy]: params.amount }
      )
      .complete();

    return {
      tx: asUnsignedTx(tx),
      summary: {
        action: 'Spend from Bucket',
        description: `Pay ${params.amount} ULTRA to ${params.recipientPnft}`,
        from: params.pnftId,
        to: params.recipientPnft,
        amount: params.amount,
        costs: { tokens: params.amount },
      },
    };
  }

  /**
   * Build transaction to transfer between buckets
   */
  async buildTransferBetweenBuckets(params: {
    pnftId: string;
    fromBucket: string;
    toBucket: string;
    amount: bigint;
  }): Promise<UnsignedBuildResult> {
    if (!this.lucid) throw new Error('Builder not initialized');

    const refScript = await this.getRefScriptUtxo('spending_bucket');
    const bucketUtxo = await this.findBucketUtxo(params.pnftId);
    if (!bucketUtxo) throw new Error('Bucket UTxO not found');

    const redeemer = Data.to(new Constr(4, [
      hexBytes(params.fromBucket, 'params.fromBucket'),
      hexBytes(params.toBucket, 'params.toBucket'),
      params.amount,
    ]) as Data);

    const tx = await this.lucid
      .newTx()
      .collectFrom([bucketUtxo], redeemer)
      .readFrom([refScript])
      .pay.ToContract(
        this.config.contracts.spending_bucket,
        { kind: 'inline', value: bucketUtxo.datum! }, // Would update bucket balances
        bucketUtxo.assets
      )
      .complete();

    return {
      tx: asUnsignedTx(tx),
      summary: {
        action: 'Transfer Between Buckets',
        description: `Move ${params.amount} ULTRA from ${params.fromBucket} to ${params.toBucket}`,
        pnftId: params.pnftId,
        amount: params.amount,
        costs: {},
      },
    };
  }

  // Bucket helper methods
  private getBucketConfigFromTemplate(
    template: string,
    bucketId: string,
    name: string,
    allocation?: bigint,
    period?: string,
    rollover?: boolean,
    maxBalance?: bigint,
  ): { allocation: bigint; period: string; rollover: boolean; maxBalance: bigint; minBalance: bigint } {
    const templates: Record<string, any> = {
      daily_spending: { allocation: 50_000_000n, period: 'Daily', rollover: true, maxBalance: 200_000_000n, minBalance: 0n },
      weekly_groceries: { allocation: 150_000_000n, period: 'Weekly', rollover: false, maxBalance: 150_000_000n, minBalance: 0n },
      monthly_bills: { allocation: 500_000_000n, period: 'Monthly', rollover: false, maxBalance: 500_000_000n, minBalance: 0n },
      emergency_fund: { allocation: 100_000_000n, period: 'Monthly', rollover: true, maxBalance: 5000_000_000n, minBalance: 1000_000_000n },
      savings_goal: { allocation: 200_000_000n, period: 'Monthly', rollover: true, maxBalance: 10000_000_000n, minBalance: 0n },
      allowance: { allocation: 10_000_000n, period: 'Daily', rollover: false, maxBalance: 10_000_000n, minBalance: 0n },
      business_expense: { allocation: 1000_000_000n, period: 'Monthly', rollover: true, maxBalance: 3000_000_000n, minBalance: 0n },
      custom: { allocation: allocation || 50_000_000n, period: period || 'Daily', rollover: rollover ?? true, maxBalance: maxBalance || 200_000_000n, minBalance: 0n },
    };
    return templates[template] || templates.custom;
  }

  private encodePeriod(period: string): any {
    const periods: Record<string, number> = { Daily: 0, Weekly: 1, Monthly: 2, Quarterly: 3, Yearly: 4 };
    return new Constr(periods[period] || 0, []);
  }

  private async findBucketUtxo(pnftId: string): Promise<UTxO | null> {
    if (!this.lucid) throw new Error('Builder not initialized');
    
    const utxos = await this.lucid.utxosAt(this.config.contracts.spending_bucket);
    // Find UTxO with this pNFT's bucket
    // Simplified - would decode and match in production
    return utxos.length > 0 ? utxos[0] : null;
  }


  // ===========================================================================
  // WORK AUCTION (unsigned Mesh txs; no local JSON live path)
  // ===========================================================================

  private workAuctionCtx(): WorkAuctionCtx {
    return {
      lucid: this.lucid,
      config: this.config,
      indexer: this.indexer,
      getRefScriptUtxo: (name: string) => {
        const known = name as keyof UltraLifeConfig['referenceScripts'];
        if (!(known in this.config.referenceScripts)) {
          return Promise.reject(new Error(`Unknown reference script: ${name}`));
        }
        return this.getRefScriptUtxo(known);
      },
      findPnftUtxo: (pnftId: string) => this.findPnftUtxo(pnftId),
    };
  }

  private async buildWorkAuctionAction(
    action: WorkAuctionAction,
    params: Record<string, unknown>,
    summary: TxSummary,
  ): Promise<{ tx?: unknown; summary: TxSummary; unsigned?: WorkAuctionBuildResult }> {
    const result = await buildWorkAuction(this.workAuctionCtx(), action, params);
    if (result.status === 'BLOCKED') {
      throw new Error(result.missing.join('; ') || `Work auction ${action} blocked`);
    }
    return { unsigned: result, summary };
  }

  async buildPostJob(params: Record<string, unknown>): Promise<{ tx?: unknown; summary: TxSummary; unsigned?: WorkAuctionBuildResult }> {
    return this.buildWorkAuctionAction('post_job', params, {
      action: 'Post Job',
      description: 'UNSIGNED CreateRequest — user wallet must sign on preprod',
      costs: { ada: '~2.5 ADA' },
    });
  }

  async buildBid(params: Record<string, unknown>): Promise<{ tx?: unknown; summary: TxSummary; unsigned?: WorkAuctionBuildResult }> {
    return this.buildWorkAuctionAction('bid', params, {
      action: 'Bid',
      description: 'UNSIGNED SubmitBid — user wallet must sign',
      costs: { ada: '~2 ADA' },
    });
  }

  async buildAcceptBid(params: Record<string, unknown>): Promise<{ tx?: unknown; summary: TxSummary; unsigned?: WorkAuctionBuildResult }> {
    return this.buildWorkAuctionAction('accept_bid', params, {
      action: 'Accept Bid',
      description: 'UNSIGNED AcceptBid escrow lock',
      costs: { ada: '~2 ADA' },
    });
  }

  async buildSubmitWork(params: Record<string, unknown>): Promise<{ tx?: unknown; summary: TxSummary; unsigned?: WorkAuctionBuildResult }> {
    return this.buildWorkAuctionAction('submit_work', params, {
      action: 'Submit Work',
      description: 'UNSIGNED SubmitWork — evidence required, no demo hash',
      costs: { ada: '~2 ADA' },
    });
  }

  async buildReleasePayment(params: Record<string, unknown>): Promise<{ tx?: unknown; summary: TxSummary; unsigned?: WorkAuctionBuildResult }> {
    return this.buildWorkAuctionAction('release_payment', params, {
      action: 'Release Payment',
      description: 'UNSIGNED ReleasePayment (escrow must be Verified)',
      costs: { ada: '~2 ADA' },
    });
  }

  // ===========================================================================
  // HELPER METHODS
  // ===========================================================================

  private generateId(prefix: string): string {
    return generateId(prefix);
  }

  private hashString(str: string): string {
    // SHA-256 (hex). Previously a 32-bit non-cryptographic hash.
    return sha256Hex(str);
  }

  private addressToKeyHash(address: string): string {
    // Payment credential (28-byte key hash) of a Shelley address, hex encoded.
    // Replaces a bech32 substring slice that returned non-hex text.
    const details = getAddressDetails(address);
    const cred = details.paymentCredential;
    if (!cred || cred.type !== 'Key') {
      throw new Error('Expected a Shelley address with a payment key credential');
    }
    return cred.hash;
  }

  private async generateTreasuryAddress(_collectiveId: string): Promise<string> {
    // Placeholder removed: the old code returned the string `treasury_<id>`, which
    // was then passed to fromHex (always threw). A collective needs a real
    // treasury script address/hash; none is deployed, so fail loudly.
    throw new Error(
      'create_collective is not available: no real treasury script is wired yet (was a placeholder string).'
    );
  }

  private async getRefScriptUtxo(
    scriptName: keyof UltraLifeConfig['referenceScripts'],
    expectedScriptHash?: string
  ): Promise<UTxO> {
    const ref = this.config.referenceScripts[scriptName];
    if (!this.lucid) throw new Error('Builder not initialized');
    if (!ref || !ref.txHash || ref.txHash === 'TODO') {
      throw new Error(
        `Reference script "${String(scriptName)}" is not deployed (placeholder out-ref). ` +
          `Set REF_SCRIPT_${String(scriptName).toUpperCase()}=<txhash>#<index> or provide deployment.json.`
      );
    }

    const utxos = await this.lucid.utxosByOutRef([{
      txHash: ref.txHash,
      outputIndex: ref.outputIndex,
    }]);
    
    if (utxos.length === 0) {
      throw new Error(`Reference script not found: ${scriptName}`);
    }

    // Lucid-Evolution's Koios utxosByOutRef (via /tx_info) drops reference-script
    // bytes; recover them from /utxo_info so readFrom registers the V3 script.
    const [withRef] = await withReferenceScripts([utxos[0]]);
    if (expectedScriptHash) {
      if (!withRef.scriptRef) {
        throw new Error(`Reference UTxO for ${String(scriptName)} carries no script`);
      }
      const got = validatorToScriptHash(withRef.scriptRef);
      if (got !== expectedScriptHash) {
        throw new Error(
          `Reference script ${String(scriptName)} hashes to ${got}, expected ${expectedScriptHash} (config/deploy mismatch)`
        );
      }
    }
    return withRef;
  }

  private async findPnftUtxo(pnftId: string): Promise<UTxO | null> {
    if (!this.lucid) throw new Error('Builder not initialized');
    
    const assetId = this.config.contracts.pnft_policy + pnftId;
    const utxos = await this.lucid.utxosAtWithUnit(
      this.config.contracts.pnft_spend,
      assetId
    );
    
    return utxos.length > 0 ? utxos[0] : null;
  }

  private async findCollectiveUtxo(collectiveId: string): Promise<UTxO | null> {
    if (!this.lucid) throw new Error('Builder not initialized');
    
    const utxos = await this.lucid.utxosAt(this.config.contracts.collective);
    
    for (const utxo of utxos) {
      if (utxo.datum) {
        // Check if this is the right collective
        // Simplified - would decode and check in production
        return utxo;
      }
    }
    
    return null;
  }

  // Encoding helpers
  private encodeCategoryRef(cat: CategoryRef): any {
    if (cat.type === 'Registry') {
      return new Constr(0, [hexBytes(cat.code!, 'cat.code')]);
    }
    return new Constr(1, [hexBytes(cat.description_hash!, 'cat.description_hash')]);
  }

  private encodeWhatOffered(what: WhatOffered): any {
    const typeIndex = { Thing: 0, Work: 1, Access: 2, Knowledge: 3, Care: 4 };
    return new Constr(typeIndex[what.type], [what]);
  }

  private encodeLocationScope(loc: LocationScope): any {
    const typeIndex = { Specific: 0, Bioregional: 1, Mobile: 2, Remote: 3, Anywhere: 4 };
    if (loc.type === 'Remote' || loc.type === 'Anywhere') {
      return new Constr(typeIndex[loc.type], []);
    }
    return new Constr(typeIndex[loc.type], [loc]);
  }

  private encodeTimeScope(time: TimeScope): any {
    const typeIndex = { Now: 0, Scheduled: 1, Recurring: 2, OnDemand: 3 };
    if (time.type === 'Now' || time.type === 'OnDemand') {
      return new Constr(typeIndex[time.type], []);
    }
    return new Constr(typeIndex[time.type], [time]);
  }

  private encodeTerms(terms: Terms): any {
    const typeIndex = { Priced: 0, Range: 1, Auction: 2, Trade: 3, Gift: 4, CommunityService: 5 };
    if (terms.type === 'CommunityService') {
      return new Constr(5, []);
    }
    return new Constr(typeIndex[terms.type], [terms]);
  }

  private encodeVerificationMethod(method: VerificationMethod): any {
    const typeIndex = { 
      SelfReported: 0, 
      CounterpartyConfirm: 1, 
      CommunityAttestation: 2, 
      DesignatedVerifier: 3, 
      Automatic: 4 
    };
    return new Constr(typeIndex[method.type], [method]);
  }
}

// =============================================================================
// TYPES
// =============================================================================

export type { UnsignedTx, UnsignedBuildResult } from './unsigned-tx.js';

export interface TxSummary {
  action: string;
  description: string;
  pnftId?: string;
  offeringId?: string;
  agreementId?: string;
  collectiveId?: string;
  recordId?: string;
  treasuryAddress?: string;
  from?: string;
  to?: string;
  amount?: bigint;
  newMember?: string;
  costs: {
    ada?: string;
    tokens?: bigint;
  };
  receives?: {
    pnft?: string;
    tokens?: bigint;
  };
}

export type { WorkAuctionBuildResult, WorkAuctionAction } from './work-auction.js';
export { buildWorkAuction, loadWorkAuctionDatums } from './work-auction.js';

export default UltraLifeTxBuilder;

/**
 * Seed-derived pNFT asset name (hex), mirroring validators/pnft.ak
 * pnft_id_from_seed: "pn" (0x706e) || tx_id[0..28] || u16be(output_index).
 */
/**
 * MintBasic redeemer for pnft.ak (current source):
 *   MintBasic { owner: VerificationKeyHash, seed: OutputReference }
 *   = Constr 0 [ owner, Constr 0 [ seed_tx_id, seed_index ] ]
 * The deployed preprod policy 7c9f5578… (older source) expects Constr 0 [ owner ].
 */
export function mintBasicRedeemer(ownerVkh: string, seedTxHash: string, seedIndex: number): string {
  return Data.to(new Constr(0, [
    hexBytes(ownerVkh, 'owner', 28),
    new Constr(0, [hexBytes(seedTxHash, 'seed.transaction_id', 32), BigInt(seedIndex)]),
  ]));
}

/**
 * Basic PnftDatum (lib/ultralife/types.ak, 11 fields): pnft_id, owner,
 * level = Basic, bioregion / dna_hash / guardian / ward_since = None,
 * created_at, upgraded_at / consumer_impact / nutrition_profile = None.
 * MintBasic checks pnft_id, owner, level, bioregion and dna_hash.
 */
export function basicPnftDatum(pnftId: string, ownerVkh: string, createdAt: bigint): string {
  const none = new Constr(1, []);
  return Data.to(new Constr(0, [
    hexBytes(pnftId, 'pnft_id', 32),
    hexBytes(ownerVkh, 'owner', 28),
    new Constr(0, []), // level = Basic
    none,              // bioregion
    none,              // dna_hash (Basic: no DNA)
    none,              // guardian
    none,              // ward_since
    createdAt,
    none,              // upgraded_at
    none,              // consumer_impact
    none,              // nutrition_profile
  ]));
}

export function pnftIdFromSeed(txHash: string, outputIndex: number): string {
  if (!/^[0-9a-fA-F]{64}$/.test(txHash)) throw new Error('seed txHash must be 32 bytes hex');
  if (!Number.isInteger(outputIndex) || outputIndex < 0 || outputIndex > 0xffff) {
    throw new Error('seed outputIndex must fit in 2 bytes');
  }
  return '706e' + txHash.slice(0, 56).toLowerCase() + outputIndex.toString(16).padStart(4, '0');
}
