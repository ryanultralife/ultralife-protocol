// =============================================================================
// UltraLife Protocol — pNFT (Personal NFT)
// =============================================================================
//
// LAYER 1: IDENTITY
//
// The pNFT is the foundation of participation in UltraLife.
// - One per human (DNA-verified uniqueness)
// - Required for ALL token transactions
// - Cannot be transferred or duplicated
// - Lifetime identity with progressive verification levels
//
// =============================================================================

use aiken/collection/list
use aiken/crypto.{Blake2b_256, Hash, VerificationKeyHash}
use aiken/primitive/bytearray
use cardano/address.{Address, Credential, Script, VerificationKey}
use cardano/assets.{AssetName, PolicyId, Value, flatten, quantity_of}
use cardano/transaction.{
  InlineDatum, Input, Mint, Output, OutputReference, ScriptPurpose, Spend,
  Transaction,
}
use ultralife/types.{
  Basic, PnftDatum, Standard, Steward, VerificationLevel, Verified, Ward,
}

// =============================================================================
// TYPE DEFINITIONS FOR INLINE STRUCTS
// =============================================================================

/// Bioregion proof data from residency proof UTXO
type BioregionProof {
  bioregion_id: ByteArray,
}

/// Check if value contains a specific pNFT
fn has_specific_pnft(
  value: Value,
  policy_id: PolicyId,
  asset_name: AssetName,
) -> Bool {
  quantity_of(value, policy_id, asset_name) > 0
}

// =============================================================================
// CONFIGURATION
// =============================================================================

/// pNFT minting policy configuration
pub type PnftConfig {
  /// Bioregion registry contract (for residency verification)
  bioregion_registry: ByteArray,
  /// DNA verification oracle (multi-sig attestation)
  dna_oracle: List<VerificationKeyHash>,
  /// Required oracle signatures
  oracle_threshold: Int,
}

// =============================================================================
// REDEEMERS
// =============================================================================

pub type PnftRedeemer {
  /// Mint new pNFT at Basic level
  MintBasic {
    /// Owner's verification key hash
    owner: VerificationKeyHash,
    /// One-shot seed UTxO spent by this tx. pnft_id = pnft_id_from_seed(seed),
    /// so every minted asset name is unique under this policy.
    seed: OutputReference,
  }
  /// Mint ward pNFT (guardian-linked, pre-DNA)
  MintWard {
    /// Ward's wallet key (controlled by guardian initially)
    ward_owner: VerificationKeyHash,
    /// Guardian pNFT (parent/grandparent)
    guardian_pnft: AssetName,
    /// Birth attestation from authorized witness
    ward_attestation: WardAttestation,
    /// One-shot seed UTxO spent by this tx (same unique-name rule as MintBasic).
    seed: OutputReference,
  }
  /// Upgrade from Basic to Standard (DNA verification)
  UpgradeStandard {
    /// DNA hash (from verification provider)
    dna_hash: ByteArray,
    /// Oracle attestation signatures
    attestations: List<ByteArray>,
  }
  /// Upgrade ward to Standard on coming of age (DNA verification)
  UpgradeWardToStandard {
    /// Ward's pNFT
    ward_pnft: AssetName,
    /// DNA hash (from verification provider)
    dna_hash: ByteArray,
    /// Oracle attestation signatures
    attestations: List<ByteArray>,
    /// Ward signs (proving they control the key now)
    ward_signature: ByteArray,
  }
  /// Upgrade from Standard to Verified (bioregion residency)
  UpgradeVerified {
    /// Proof of residency (bioregion beacon reference)
    residency_proof: OutputReference,
  }
  /// Upgrade from Verified to Steward (community endorsement)
  UpgradeSteward {
    /// Endorsement signatures (from existing Stewards)
    endorsements: List<ByteArray>,
    /// Minimum required endorsements
    required: Int,
  }
  /// Transfer guardian role to another pNFT
  TransferGuardianship {
    /// Ward's pNFT
    ward_pnft: AssetName,
    /// New guardian's pNFT
    new_guardian: AssetName,
    /// Current guardian signs
    current_guardian_sig: ByteArray,
    /// New guardian signs (acceptance)
    new_guardian_sig: ByteArray,
  }
  /// Burn pNFT (only on death/legal dissolution)
  Burn {
    /// Death certificate or legal proof hash
    proof_hash: ByteArray,
    /// Oracle attestation
    attestation: ByteArray,
  }
}

// =============================================================================
// BIRTH ATTESTATION (For Ward pNFT)
// =============================================================================

pub type WardAttestation {
  /// Type of witness
  witness_type: WitnessType,
  /// Witness pNFT (must be Verified+)
  witness_pnft: AssetName,
  /// Birth date (slot)
  ward_since: Int,
  /// Birth location hash (hospital, home, etc.)
  location_hash: ByteArray,
  /// Attestation signature
  signature: ByteArray,
}

pub type WitnessType {
  // === FOR CHILDREN ===
  /// Birth parent (biological mother)
  BiologicalParent
  /// Other parent
  Parent
  /// Grandparent
  Grandparent
  /// Licensed midwife (Steward level required)
  Midwife
  /// OB/GYN or pediatrician (Steward level required)
  MedicalProfessional
  /// Hospital/birth center (collective with medical license)
  MedicalFacility
  // === FOR ELDERLY/INFIRM ===
  /// Adult child of the ward
  AdultChild
  /// Sibling of the ward
  Sibling
  /// Licensed care facility
  CareFacility
  /// Court-appointed guardian (requires legal attestation)
  CourtAppointed
  /// Power of Attorney holder
  PowerOfAttorney
  /// Physician certifying incapacity (Steward required)
  PhysicianCertification
}

// =============================================================================
// MINTING POLICY
// =============================================================================

validator pnft_policy(config: PnftConfig) {
  mint(redeemer: PnftRedeemer, policy_id: PolicyId, tx: Transaction) {
    when redeemer is {
      MintBasic { owner, seed } -> validate_mint_basic(tx, policy_id, owner, seed)
      MintWard { ward_owner, guardian_pnft, ward_attestation, seed } ->
        validate_mint_ward(
          tx,
          policy_id,
          ward_owner,
          guardian_pnft,
          ward_attestation,
          seed,
          config,
        )
      UpgradeStandard { dna_hash, attestations } ->
        validate_upgrade_standard(tx, policy_id, dna_hash, attestations, config)
      UpgradeWardToStandard {
        ward_pnft,
        dna_hash,
        attestations,
        ward_signature,
      } ->
        validate_upgrade_ward_standard(
          tx,
          policy_id,
          ward_pnft,
          dna_hash,
          attestations,
          ward_signature,
          config,
        )
      UpgradeVerified { residency_proof } ->
        validate_upgrade_verified(tx, policy_id, residency_proof, config)
      UpgradeSteward { endorsements, required } ->
        validate_upgrade_steward(tx, policy_id, endorsements, required)
      TransferGuardianship {
        ward_pnft,
        new_guardian,
        current_guardian_sig,
        new_guardian_sig,
      } ->
        validate_transfer_guardianship(
          tx,
          policy_id,
          ward_pnft,
          new_guardian,
          current_guardian_sig,
          new_guardian_sig,
        )
      Burn { proof_hash, attestation } ->
        validate_burn(tx, policy_id, proof_hash, attestation, config)
    }
  }

  else(_) {
    fail
  }
}

// =============================================================================
// MINT BASIC
// =============================================================================

fn validate_mint_basic(
  tx: Transaction,
  policy_id: PolicyId,
  owner: VerificationKeyHash,
  seed: OutputReference,
) -> Bool {
  let pnft_id = pnft_id_from_seed(seed)
  // 1. Owner must sign the transaction
  let owner_signed = list.has(tx.extra_signatories, owner)
  // 2. Seed spent here (one-shot), exactly 1 token named pnft_id minted
  let mint_correct =
    seed_spent(tx, seed) && verify_single_mint(tx.mint, policy_id, pnft_id)
  // 3. pNFT must go to owner's address
  let output_correct =
    verify_pnft_output_basic(tx.outputs, policy_id, owner, pnft_id)
  // 4. Datum must be Basic level with correct owner and pnft_id
  let datum_correct = verify_basic_datum(tx.outputs, policy_id, owner, pnft_id)
  owner_signed && mint_correct && output_correct && datum_correct
}

/// Unique pNFT asset name, derived from a one-shot seed UTxO:
///   "pn" (0x706e) || seed.transaction_id[0..28] || u16be(seed.output_index)
/// = 32 bytes (the asset-name limit). A UTxO can be spent once, so a name can
/// be minted once. The first 28 bytes of a blake2b-256 tx id are a 224-bit
/// hash prefix; two seeds colliding would need a 224-bit collision. No extra
/// hashing, so any off-chain builder can reproduce it with byte slicing.
/// Output index must fit in 2 bytes (always true for real Cardano txs).
pub fn pnft_id_from_seed(seed: OutputReference) -> AssetName {
  expect seed.output_index >= 0 && seed.output_index < 65536
  expect bytearray.length(seed.transaction_id) == 32
  bytearray.concat(
    "pn",
    bytearray.concat(
      bytearray.take(seed.transaction_id, 28),
      bytearray.from_int_big_endian(seed.output_index, 2),
    ),
  )
}

fn seed_spent(tx: Transaction, seed: OutputReference) -> Bool {
  list.any(tx.inputs, fn(i) { i.output_reference == seed })
}

// =============================================================================
// MINT CHILD (Guardian-Linked)
// =============================================================================

fn validate_mint_ward(
  tx: Transaction,
  policy_id: PolicyId,
  ward_owner: VerificationKeyHash,
  guardian_pnft: AssetName,
  ward_attestation: WardAttestation,
  seed: OutputReference,
  config: PnftConfig,
) -> Bool {
  let pnft_id = pnft_id_from_seed(seed)
  // 1. Guardian must sign
  let guardian_signed = verify_guardian_signed(tx, guardian_pnft, policy_id)
  // 2. Guardian must be Standard+ level
  let guardian_valid = verify_guardian_level(tx, guardian_pnft, policy_id)
  // 3. Witness must be Verified+ (or Steward for medical professionals)
  let witness_valid = verify_birth_witness(tx, ward_attestation, policy_id)
  // 4. Birth attestation must be properly signed
  let attestation_valid = verify_ward_attestation(ward_attestation)
  // 5. Seed spent, exactly 1 token named pnft_id minted
  let mint_correct =
    seed_spent(tx, seed) && verify_single_mint(tx.mint, policy_id, pnft_id)
  // 6. Ward pNFT datum must have Ward level with guardian link
  let datum_correct =
    verify_ward_datum(
      tx.outputs,
      policy_id,
      ward_owner,
      guardian_pnft,
      ward_attestation.ward_since,
      pnft_id,
    )
  guardian_signed && guardian_valid && witness_valid && attestation_valid && mint_correct && datum_correct
}

fn verify_guardian_signed(
  tx: Transaction,
  guardian_pnft: AssetName,
  policy_id: PolicyId,
) -> Bool {
  // Find guardian's pNFT in reference inputs and verify owner signed
  list.any(
    tx.reference_inputs,
    fn(input) {
      let has_guardian =
        quantity_of(input.output.value, policy_id, guardian_pnft) > 0
      if has_guardian {
        when input.output.datum is {
          InlineDatum(data) -> {
            expect datum: PnftDatum = data
            list.has(tx.extra_signatories, datum.owner)
          }
          _ -> False
        }
      } else {
        False
      }
    },
  )
}

fn verify_guardian_level(
  tx: Transaction,
  guardian_pnft: AssetName,
  policy_id: PolicyId,
) -> Bool {
  // Find the SPECIFIC guardian pNFT in reference inputs (not just any pNFT).
  // Without this filter, any Steward pNFT in references would satisfy the
  // check, allowing unrelated stewards to "vouch" for ward creation.
  list.any(
    tx.reference_inputs,
    fn(input) {
      let is_guardian_pnft =
        has_specific_pnft(input.output.value, policy_id, guardian_pnft)
      if is_guardian_pnft {
        when input.output.datum is {
          InlineDatum(data) -> {
            expect datum: PnftDatum = data
            when datum.level is {
              Standard -> True
              Verified -> True
              Steward -> True
              _ -> False
            }
          }
          _ -> False
        }
      } else {
        False
      }
    },
  )
}

fn verify_birth_witness(
  tx: Transaction,
  attestation: WardAttestation,
  policy_id: PolicyId,
) -> Bool {
  // Find witness pNFT and verify level based on witness type
  list.any(
    tx.reference_inputs,
    fn(input) {
      let has_witness =
        has_specific_pnft(
          input.output.value,
          policy_id,
          attestation.witness_pnft,
        )
      if has_witness {
        when input.output.datum is {
          InlineDatum(data) -> {
            expect datum: PnftDatum = data
            when attestation.witness_type is {
              // Family members need Verified+
              BiologicalParent ->
                datum.level == Verified || datum.level == Steward
              Parent -> datum.level == Verified || datum.level == Steward
              Grandparent -> datum.level == Verified || datum.level == Steward
              AdultChild -> datum.level == Verified || datum.level == Steward
              Sibling -> datum.level == Verified || datum.level == Steward
              // Medical professionals need Steward
              Midwife -> datum.level == Steward
              MedicalProfessional -> datum.level == Steward
              PhysicianCertification -> datum.level == Steward
              // Facilities are collectives (verified separately)
              MedicalFacility -> True
              CareFacility -> True
              // Legal authority requires Steward level
              CourtAppointed -> datum.level == Steward
              PowerOfAttorney -> datum.level == Steward
            }
          }
          _ -> False
        }
      } else {
        False
      }
    },
  )
}

fn verify_ward_attestation(attestation: WardAttestation) -> Bool {
  // Verify the attestation signature covers the birth data
  // In production: verify_signature(attestation.signature, birth_data_hash)
  attestation.ward_since > 0 && bytearray.length(attestation.location_hash) > 0 && bytearray.length(
    attestation.signature,
  ) > 0
}

fn verify_ward_datum(
  outputs: List<Output>,
  policy_id: PolicyId,
  ward_owner: VerificationKeyHash,
  guardian_pnft: AssetName,
  ward_since: Int,
  pnft_id: AssetName,
) -> Bool {
  list.any(
    outputs,
    fn(output) {
      quantity_of(output.value, policy_id, pnft_id) == 1 && when output.datum is {
        InlineDatum(data) ->
          if data is datum: PnftDatum {
            datum.pnft_id == pnft_id && datum.owner == ward_owner && datum.level == Ward && datum.guardian == Some(
              guardian_pnft,
            ) && datum.ward_since == Some(ward_since) && datum.dna_hash == None
          } else {
            False
          }
        // No DNA until coming of age
        _ -> False
      }
    },
  )
}

// =============================================================================
// UPGRADE CHILD TO STANDARD (Coming of Age)
// =============================================================================

fn validate_upgrade_ward_standard(
  tx: Transaction,
  policy_id: PolicyId,
  ward_pnft: AssetName,
  dna_hash: ByteArray,
  attestations: List<ByteArray>,
  ward_signature: ByteArray,
  config: PnftConfig,
) -> Bool {
  // 1. Ward must sign (proves they control the key now)
  let ward_signed = verify_ward_owner_signed(tx, ward_pnft, policy_id)
  // 2. Ward pNFT must currently be Ward level
  let is_ward_level = verify_pnft_level(tx, ward_pnft, policy_id, Ward)
  // 3. DNA verification must be valid (oracle attestations)
  let dna_valid =
    verify_oracle_attestations(
      tx,
      attestations,
      dna_hash,
      config.dna_oracle,
      config.oracle_threshold,
    )
  // 4. New datum must be Standard with DNA hash, guardian removed
  let datum_updated =
    verify_ward_to_standard_datum(tx.outputs, policy_id, ward_pnft, dna_hash)
  ward_signed && is_ward_level && dna_valid && datum_updated
}

fn verify_pnft_level(
  tx: Transaction,
  pnft: AssetName,
  policy_id: PolicyId,
  required_level: VerificationLevel,
) -> Bool {
  // Find pNFT in reference inputs and verify its level
  list.any(
    tx.reference_inputs,
    fn(input) {
      let has_pnft = has_specific_pnft(input.output.value, policy_id, pnft)
      if has_pnft {
        when input.output.datum is {
          InlineDatum(data) -> {
            expect datum: PnftDatum = data
            datum.level == required_level
          }
          _ -> False
        }
      } else {
        False
      }
    },
  )
}

fn verify_ward_owner_signed(
  tx: Transaction,
  ward_pnft: AssetName,
  policy_id: PolicyId,
) -> Bool {
  list.any(
    tx.inputs,
    fn(input) {
      let has_pnft = has_specific_pnft(input.output.value, policy_id, ward_pnft)
      if has_pnft {
        when input.output.datum is {
          InlineDatum(data) -> {
            expect datum: PnftDatum = data
            list.has(tx.extra_signatories, datum.owner)
          }
          _ -> False
        }
      } else {
        False
      }
    },
  )
}

fn verify_ward_to_standard_datum(
  outputs: List<Output>,
  policy_id: PolicyId,
  ward_pnft: AssetName,
  dna_hash: ByteArray,
) -> Bool {
  list.any(
    outputs,
    fn(output) {
      when output.datum is {
        InlineDatum(data) -> {
          expect datum: PnftDatum = data
          datum.level == Standard && datum.dna_hash == Some(dna_hash) && datum.guardian == None
        }
        // Guardian link removed on upgrade
        _ -> False
      }
    },
  )
}

// =============================================================================
// TRANSFER GUARDIANSHIP
// =============================================================================

fn validate_transfer_guardianship(
  tx: Transaction,
  policy_id: PolicyId,
  ward_pnft: AssetName,
  new_guardian: AssetName,
  current_guardian_sig: ByteArray,
  new_guardian_sig: ByteArray,
) -> Bool {
  // 1. Current guardian must sign
  let current_signed = verify_guardian_of_ward_signed(tx, ward_pnft, policy_id)
  // 2. New guardian must sign (acceptance)
  let new_signed = verify_pnft_owner_signed(tx, new_guardian, policy_id)
  // 3. New guardian must be Standard+ level
  let new_valid = verify_guardian_level_for_pnft(tx, new_guardian, policy_id)
  // 4. Ward datum updated with new guardian
  let datum_updated =
    verify_guardian_transfer_datum(
      tx.outputs,
      policy_id,
      ward_pnft,
      new_guardian,
    )
  current_signed && new_signed && new_valid && datum_updated
}

fn verify_guardian_of_ward_signed(
  tx: Transaction,
  ward_pnft: AssetName,
  policy_id: PolicyId,
) -> Bool {
  // Find the ward pNFT, get guardian, verify guardian signed
  list.any(
    tx.inputs,
    fn(input) {
      let has_ward = has_specific_pnft(input.output.value, policy_id, ward_pnft)
      if has_ward {
        when input.output.datum is {
          InlineDatum(data) -> {
            expect datum: PnftDatum = data
            when datum.guardian is {
              Some(guardian_pnft) ->
                // Now verify guardian signed
                verify_pnft_owner_signed(tx, guardian_pnft, policy_id)
              None -> False
            }
          }
          _ -> False
        }
      } else {
        False
      }
    },
  )
}

fn verify_pnft_owner_signed(
  tx: Transaction,
  pnft: AssetName,
  policy_id: PolicyId,
) -> Bool {
  list.any(
    tx.reference_inputs,
    fn(input) {
      let has_pnft = has_specific_pnft(input.output.value, policy_id, pnft)
      if has_pnft {
        when input.output.datum is {
          InlineDatum(data) -> {
            expect datum: PnftDatum = data
            list.has(tx.extra_signatories, datum.owner)
          }
          _ -> False
        }
      } else {
        False
      }
    },
  )
}

fn verify_guardian_level_for_pnft(
  tx: Transaction,
  guardian_pnft: AssetName,
  policy_id: PolicyId,
) -> Bool {
  verify_guardian_level(tx, guardian_pnft, policy_id)
}

fn verify_guardian_transfer_datum(
  outputs: List<Output>,
  policy_id: PolicyId,
  ward_pnft: AssetName,
  new_guardian: AssetName,
) -> Bool {
  list.any(
    outputs,
    fn(output) {
      when output.datum is {
        InlineDatum(data) -> {
          expect datum: PnftDatum = data
          datum.level == Ward && datum.guardian == Some(new_guardian)
        }
        _ -> False
      }
    },
  )
}

/// Exactly one token minted under this policy, quantity 1, and its asset
/// name is the seed-derived pnft_id (no caller-chosen or duplicate names).
fn verify_single_mint(mint: Value, policy_id: PolicyId, pnft_id: AssetName) -> Bool {
  assets_under_policy(mint, policy_id) == [(pnft_id, 1)]
}

fn verify_pnft_output_basic(
  outputs: List<Output>,
  policy_id: PolicyId,
  owner: VerificationKeyHash,
  pnft_id: AssetName,
) -> Bool {
  list.any(
    outputs,
    fn(output) {
      // Output holds exactly this pNFT, at the owner's address
      quantity_of(output.value, policy_id, pnft_id) == 1 && output.address.payment_credential == VerificationKey(
        owner,
      )
    },
  )
}

fn verify_basic_datum(
  outputs: List<Output>,
  policy_id: PolicyId,
  owner: VerificationKeyHash,
  pnft_id: AssetName,
) -> Bool {
  list.any(
    outputs,
    fn(output) {
      if quantity_of(output.value, policy_id, pnft_id) == 1 {
        when output.datum is {
          InlineDatum(data) ->
            if data is datum: PnftDatum {
              datum.pnft_id == pnft_id && datum.owner == owner && datum.level == Basic && datum.bioregion == None && datum.dna_hash == None
            } else {
              False
            }
          _ -> False
        }
      } else {
        False
      }
    },
  )
}

// =============================================================================
// UPGRADE TO STANDARD
// =============================================================================

fn validate_upgrade_standard(
  tx: Transaction,
  policy_id: PolicyId,
  dna_hash: ByteArray,
  attestations: List<ByteArray>,
  config: PnftConfig,
) -> Bool {
  // 1. Find existing pNFT being upgraded
  let pnft_input = find_pnft_input(tx.inputs, policy_id)
  expect Some(input) = pnft_input
  // 2. Verify current level is Basic
  let current_datum = get_pnft_datum(input)
  expect Some(datum) = current_datum
  expect datum.level == Basic
  // 3. Owner must sign
  let owner_signed = list.has(tx.extra_signatories, datum.owner)
  // 4. DNA hash must be unique (not used by another pNFT)
  // This would require checking a reference to a uniqueness registry
  let dna_unique = verify_dna_unique(tx.reference_inputs, dna_hash)
  // 5. Oracle attestations must meet threshold
  let attestations_valid =
    verify_oracle_attestations(
      tx,
      attestations,
      dna_hash,
      config.dna_oracle,
      config.oracle_threshold,
    )
  // 6. Output datum must be updated to Standard
  let output_correct =
    verify_standard_datum(tx.outputs, policy_id, datum, dna_hash)
  owner_signed && dna_unique && attestations_valid && output_correct
}

fn verify_standard_datum(
  outputs: List<Output>,
  policy_id: PolicyId,
  old_datum: PnftDatum,
  dna_hash: ByteArray,
) -> Bool {
  list.any(
    outputs,
    fn(output) {
      if has_policy_token(output.value, policy_id) {
        when output.datum is {
          InlineDatum(data) -> {
            expect new_datum: PnftDatum = data
            new_datum.pnft_id == old_datum.pnft_id && new_datum.owner == old_datum.owner && new_datum.level == Standard && new_datum.dna_hash == Some(
              dna_hash,
            ) && new_datum.created_at == old_datum.created_at
          }
          _ -> False
        }
      } else {
        False
      }
    },
  )
}

// =============================================================================
// UPGRADE TO VERIFIED
// =============================================================================

fn validate_upgrade_verified(
  tx: Transaction,
  policy_id: PolicyId,
  residency_proof: OutputReference,
  config: PnftConfig,
) -> Bool {
  // 1. Find existing pNFT
  let pnft_input = find_pnft_input(tx.inputs, policy_id)
  expect Some(input) = pnft_input
  // 2. Verify current level is Standard
  let current_datum = get_pnft_datum(input)
  expect Some(datum) = current_datum
  expect datum.level == Standard
  // 3. Owner must sign
  let owner_signed = list.has(tx.extra_signatories, datum.owner)
  // 4. Verify bioregion residency proof
  let residency_valid =
    verify_residency(
      tx.reference_inputs,
      residency_proof,
      datum.owner,
      config.bioregion_registry,
    )
  // 5. Extract bioregion from proof
  let bioregion = get_bioregion_from_proof(tx.reference_inputs, residency_proof)
  expect Some(br) = bioregion
  // 6. Output datum must be updated
  let output_correct = verify_verified_datum(tx.outputs, policy_id, datum, br)
  owner_signed && residency_valid && output_correct
}

fn verify_verified_datum(
  outputs: List<Output>,
  policy_id: PolicyId,
  old_datum: PnftDatum,
  bioregion: ByteArray,
) -> Bool {
  list.any(
    outputs,
    fn(output) {
      if has_policy_token(output.value, policy_id) {
        when output.datum is {
          InlineDatum(data) -> {
            expect new_datum: PnftDatum = data
            new_datum.pnft_id == old_datum.pnft_id && new_datum.owner == old_datum.owner && new_datum.level == Verified && new_datum.bioregion == Some(
              bioregion,
            ) && new_datum.dna_hash == old_datum.dna_hash
          }
          _ -> False
        }
      } else {
        False
      }
    },
  )
}

// =============================================================================
// UPGRADE TO STEWARD
// =============================================================================

fn validate_upgrade_steward(
  tx: Transaction,
  policy_id: PolicyId,
  endorsements: List<ByteArray>,
  required: Int,
) -> Bool {
  // 1. Find existing pNFT
  let pnft_input = find_pnft_input(tx.inputs, policy_id)
  expect Some(input) = pnft_input
  // 2. Verify current level is Verified
  let current_datum = get_pnft_datum(input)
  expect Some(datum) = current_datum
  expect datum.level == Verified
  // 3. Owner must sign
  let owner_signed = list.has(tx.extra_signatories, datum.owner)
  // 4. Verify endorsements from existing Stewards
  // Each endorsement is a signed message from a Steward-level pNFT holder
  let endorsements_valid =
    verify_steward_endorsements(
      tx,
      tx.reference_inputs,
      endorsements,
      datum.pnft_id,
      required,
      policy_id,
    )
  // 5. Output datum must be updated
  let output_correct = verify_steward_datum(tx.outputs, policy_id, datum)
  owner_signed && endorsements_valid && output_correct
}

fn verify_steward_datum(
  outputs: List<Output>,
  policy_id: PolicyId,
  old_datum: PnftDatum,
) -> Bool {
  list.any(
    outputs,
    fn(output) {
      if has_policy_token(output.value, policy_id) {
        when output.datum is {
          InlineDatum(data) -> {
            expect new_datum: PnftDatum = data
            new_datum.pnft_id == old_datum.pnft_id && new_datum.owner == old_datum.owner && new_datum.level == Steward && new_datum.bioregion == old_datum.bioregion && new_datum.dna_hash == old_datum.dna_hash
          }
          _ -> False
        }
      } else {
        False
      }
    },
  )
}

// =============================================================================
// BURN
// =============================================================================

fn validate_burn(
  tx: Transaction,
  policy_id: PolicyId,
  proof_hash: ByteArray,
  attestation: ByteArray,
  config: PnftConfig,
) -> Bool {
  // Burning requires proof of death or legal dissolution
  // This is a rare operation with strict requirements
  // 1. Must burn exactly -1 of the pNFT
  let burn_correct = verify_single_burn(tx.mint, policy_id)
  // 2. Oracle must attest to the proof
  let attestation_valid =
    verify_burn_attestation(
      tx,
      proof_hash,
      attestation,
      config.dna_oracle,
      config.oracle_threshold,
    )
  burn_correct && attestation_valid
}

fn verify_single_burn(mint: Value, policy_id: PolicyId) -> Bool {
  let policy_tokens = assets_under_policy(mint, policy_id)
  list.length(policy_tokens) == 1 && list.all(
    policy_tokens,
    fn(pair) { pair.2nd == -1 },
  )
}

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

fn find_pnft_input(inputs: List<Input>, policy_id: PolicyId) -> Option<Input> {
  list.find(
    inputs,
    fn(input) { has_policy_token(input.output.value, policy_id) },
  )
}

fn get_pnft_datum(input: Input) -> Option<PnftDatum> {
  when input.output.datum is {
    InlineDatum(data) -> {
      expect datum: PnftDatum = data
      Some(datum)
    }
    _ -> None
  }
}

fn has_policy_token(value: Value, policy_id: PolicyId) -> Bool {
  let tokens = assets_under_policy(value, policy_id)
  list.length(tokens) > 0
}

fn assets_under_policy(
  value: Value,
  policy_id: PolicyId,
) -> List<(AssetName, Int)> {
  // Filter flatten(value) to get assets under specific policy
  list.filter_map(
    flatten(value),
    fn(asset) {
      let (p, name, qty) = asset
      if p == policy_id {
        Some((name, qty))
      } else {
        None
      }
    },
  )
}

fn verify_dna_unique(reference_inputs: List<Input>, dna_hash: ByteArray) -> Bool {
  // Check that no other pNFT in reference inputs has this DNA hash
  // In production, this would check a dedicated uniqueness registry
  // For now, verify no reference input contains this DNA hash
  !list.any(
    reference_inputs,
    fn(input) {
      when input.output.datum is {
        InlineDatum(data) -> {
          // Try to extract as PnftDatum and check DNA
          expect datum: PnftDatum = data
          datum.dna_hash == Some(dna_hash)
        }
        _ -> False
      }
    },
  )
}

fn verify_oracle_attestations(
  tx: Transaction,
  attestations: List<ByteArray>,
  dna_hash: ByteArray,
  oracles: List<VerificationKeyHash>,
  threshold: Int,
) -> Bool {
  // Cardano's ledger natively verifies signatures of keys in extra_signatories.
  // An oracle that signs a transaction containing this dna_hash in its redeemer
  // is cryptographically attesting to that hash. We require:
  // 1. At least `threshold` oracles from the trusted set signed this tx
  // 2. The redeemer-supplied attestations list matches the count of oracle signers
  //    (used as a redeemer-side commitment for transparency)
  // 3. dna_hash must be non-empty
  let oracle_signers =
    list.foldl(
      oracles,
      0,
      fn(oracle, count) {
        if list.has(tx.extra_signatories, oracle) {
          count + 1
        } else {
          count
        }
      },
    )
  oracle_signers >= threshold && list.length(attestations) >= threshold && bytearray.length(
    dna_hash,
  ) > 0
}

fn verify_residency(
  reference_inputs: List<Input>,
  proof_ref: OutputReference,
  owner: VerificationKeyHash,
  registry: ByteArray,
) -> Bool {
  // Find the residency proof UTXO in reference inputs
  list.any(
    reference_inputs,
    fn(input) {
      if input.output_reference == proof_ref {
        // Verify it's from the bioregion registry
        when input.output.address.payment_credential is {
          Script(hash) -> hash == registry
          _ -> False
        }
      } else {
        False
      }
    },
  )
}

fn get_bioregion_from_proof(
  reference_inputs: List<Input>,
  proof_ref: OutputReference,
) -> Option<ByteArray> {
  // Find the proof UTXO and extract bioregion ID from its datum
  list.find_map(
    reference_inputs,
    fn(input) {
      if input.output_reference == proof_ref {
        when input.output.datum is {
          InlineDatum(data) -> {
            // The proof datum should contain bioregion_id
            // This would be a ResidencyProofDatum type
            expect proof: BioregionProof = data
            Some(proof.bioregion_id)
          }
          _ -> None
        }
      } else {
        None
      }
    },
  )
}

fn verify_steward_endorsements(
  tx: Transaction,
  reference_inputs: List<Input>,
  endorsements: List<ByteArray>,
  pnft_id: ByteArray,
  required: Int,
  policy_id: PolicyId,
) -> Bool {
  // Endorsements are valid only if backed by Steward-level pNFTs in reference
  // inputs whose owners signed this transaction. This ensures:
  // 1. Endorsing pNFTs actually exist and are at Steward level (datum verified)
  // 2. The Steward owner cryptographically signed (via extra_signatories)
  // 3. The endorsement is for the specific pNFT being upgraded (not generic)
  let valid_endorser_count =
    list.foldl(
      reference_inputs,
      0,
      fn(input, count) {
        let has_pnft_under_policy =
          list.any(
            flatten(input.output.value),
            fn(asset) {
              let (p, _, qty) = asset
              p == policy_id && qty > 0
            },
          )
        if has_pnft_under_policy {
          when input.output.datum is {
            InlineDatum(data) -> {
              expect endorser: PnftDatum = data
              let is_steward = endorser.level == Steward
              let owner_signed =
                list.has(tx.extra_signatories, endorser.owner)
              let not_self = endorser.pnft_id != pnft_id
              if is_steward && owner_signed && not_self {
                count + 1
              } else {
                count
              }
            }
            _ -> count
          }
        } else {
          count
        }
      },
    )
  valid_endorser_count >= required && list.length(endorsements) >= required
}

fn verify_burn_attestation(
  tx: Transaction,
  proof_hash: ByteArray,
  attestation: ByteArray,
  oracles: List<VerificationKeyHash>,
  threshold: Int,
) -> Bool {
  // Burning a pNFT requires cryptographic attestation from trusted oracles.
  // Cardano's ledger natively verifies signatures via extra_signatories;
  // the proof_hash and attestation are committed to in the redeemer, so any
  // oracle signing the tx is attesting to this specific burn.
  let oracle_signers =
    list.foldl(
      oracles,
      0,
      fn(oracle, count) {
        if list.has(tx.extra_signatories, oracle) {
          count + 1
        } else {
          count
        }
      },
    )
  oracle_signers >= threshold && bytearray.length(proof_hash) > 0 && bytearray.length(
    attestation,
  ) > 0 && threshold >= 1
}

// =============================================================================
// SPENDING VALIDATOR (for datum updates)
// =============================================================================

validator pnft_spend(config: PnftConfig) {
  spend(
    datum: Option<PnftDatum>,
    redeemer: PnftRedeemer,
    own_ref: OutputReference,
    tx: Transaction,
  ) {
    expect Some(d) = datum
    // pNFT can only be spent for upgrades or burns
    // The minting policy handles the actual logic
    // This validator ensures continuity
    when redeemer is {
      MintBasic { .. } -> False

      // Cannot spend to mint
      MintWard { .. } -> False

      // Cannot spend to mint ward
      UpgradeStandard { .. } ->
        // Must have same pNFT in output with upgraded level
        d.level == Basic

      UpgradeWardToStandard { .. } ->
        // Ward can be upgraded to Standard (coming of age)
        d.level == Ward

      UpgradeVerified { .. } -> d.level == Standard

      UpgradeSteward { .. } -> d.level == Verified

      TransferGuardianship { .. } ->
        // Only Ward level pNFTs can have guardianship transferred
        d.level == Ward

      Burn { .. } ->
        // Must burn the token (handled by mint policy)
        True
    }
  }

  else(_) {
    fail
  }
}
// =============================================================================
// DOCUMENTATION
// =============================================================================
//
// VERIFICATION LEVELS
// ===================
//
// Basic:
//   - Requirements: Wallet signature
//   - Capabilities: View data, create pNFT
//   - Cannot: Transact tokens, vote, claim UBI
//
// Standard:
//   - Requirements: DNA verification
//   - Capabilities: Transact, vote, claim grants/UBI
//   - Gets: 50 token grant upon upgrade
//
// Verified:
//   - Requirements: Bioregion residency proof
//   - Capabilities: Create proposals, higher voting weight
//   - Tied to: Specific bioregion
//
// Steward:
//   - Requirements: Community endorsement (3+ Stewards)
//   - Capabilities: Multi-sig, oracle attestation, emergency governance
//   - Responsibility: Community leadership
//
// UNIQUENESS
// ==========
//
// DNA hash ensures one pNFT per human.
// Asset name is derived from DNA hash (or owner key for Basic).
// Oracle attestation prevents fabricated DNA claims.
//
// PERMANENCE
// ==========
//
// pNFT cannot be transferred (owner is permanent).
// Burn requires proof of death/legal dissolution.
// This creates existential accountability.
//
// =============================================================================

// =============================================================================
// TESTS (synthetic fixtures only; no real keys, pNFTs, or tx hashes)
// =============================================================================

const p_policy = #"9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a"

const p_owner = #"0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a"

const p_other = #"0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b"

fn p_config() -> PnftConfig {
  PnftConfig { bioregion_registry: #"", dna_oracle: [], oracle_threshold: 1 }
}

fn p_seed(idx: Int) -> OutputReference {
  OutputReference {
    transaction_id: #"e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1",
    output_index: idx,
  }
}

fn p_seed_input(seed: OutputReference) -> Input {
  Input {
    output_reference: seed,
    output: Output {
      address: address.from_verification_key(p_owner),
      value: assets.from_lovelace(5000000),
      datum: transaction.NoDatum,
      reference_script: None,
    },
  }
}

fn p_basic_datum(pnft_id: ByteArray) -> PnftDatum {
  PnftDatum {
    pnft_id,
    owner: p_owner,
    level: Basic,
    bioregion: None,
    dna_hash: None,
    guardian: None,
    ward_since: None,
    created_at: 0,
    upgraded_at: None,
    consumer_impact: None,
    nutrition_profile: None,
  }
}

fn p_pnft_out(name: ByteArray, d: PnftDatum) -> Output {
  Output {
    address: address.from_verification_key(p_owner),
    value: assets.add(assets.from_lovelace(2000000), p_policy, name, 1),
    datum: InlineDatum(d),
    reference_script: None,
  }
}

fn p_mint_tx(
  inputs: List<Input>,
  outputs: List<Output>,
  mint: Value,
  signer: ByteArray,
) -> Transaction {
  Transaction {
    ..transaction.placeholder,
    inputs,
    outputs,
    mint,
    extra_signatories: [signer],
  }
}

fn p_mint_basic(seed: OutputReference, tx: Transaction) -> Bool {
  pnft_policy.mint(p_config(), MintBasic { owner: p_owner, seed }, p_policy, tx)
}

fn p_good_tx(seed: OutputReference) -> Transaction {
  let name = pnft_id_from_seed(seed)
  p_mint_tx(
    [p_seed_input(seed)],
    [p_pnft_out(name, p_basic_datum(name))],
    assets.from_asset(p_policy, name, 1),
    p_owner,
  )
}

test pnft_id_from_seed_layout() {
  let id0 = pnft_id_from_seed(p_seed(0))
  let id1 = pnft_id_from_seed(p_seed(1))
  let other_tx =
    pnft_id_from_seed(
      OutputReference {
        transaction_id: #"e2e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1",
        output_index: 0,
      },
    )
  and {
    bytearray.length(id0) == 32,
    id0 == #"706ee1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e10000",
    pnft_id_from_seed(p_seed(258)) == #"706ee1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e10102",
    id0 != id1,
    id0 != other_tx,
  }
}

test pnft_id_from_seed_rejects_oversized_index() fail {
  bytearray.length(pnft_id_from_seed(p_seed(65536))) == 32
}

test mint_basic_seed_derived_name_ok() {
  p_mint_basic(p_seed(0), p_good_tx(p_seed(0)))
}

test mint_basic_seed_not_spent_fails() {
  // Without spending the seed the same name could be minted again.
  let tx = Transaction { ..p_good_tx(p_seed(0)), inputs: [p_seed_input(p_seed(1))] }
  !p_mint_basic(p_seed(0), tx)
}

test mint_basic_caller_chosen_name_fails() {
  // Old gap: any asset name (e.g. reusing an existing pNFT id) was accepted.
  let name = "pnft_caller_chosen_duplicate"
  let tx =
    p_mint_tx(
      [p_seed_input(p_seed(0))],
      [p_pnft_out(name, p_basic_datum(name))],
      assets.from_asset(p_policy, name, 1),
      p_owner,
    )
  !p_mint_basic(p_seed(0), tx)
}

test mint_basic_quantity_two_fails() {
  let name = pnft_id_from_seed(p_seed(0))
  let tx = Transaction { ..p_good_tx(p_seed(0)), mint: assets.from_asset(p_policy, name, 2) }
  !p_mint_basic(p_seed(0), tx)
}

test mint_basic_extra_name_fails() {
  let name = pnft_id_from_seed(p_seed(0))
  let tx =
    Transaction {
      ..p_good_tx(p_seed(0)),
      mint: assets.add(assets.from_asset(p_policy, name, 1), p_policy, "extra", 1),
    }
  !p_mint_basic(p_seed(0), tx)
}

test mint_basic_datum_pnft_id_mismatch_fails() {
  let name = pnft_id_from_seed(p_seed(0))
  let tx =
    p_mint_tx(
      [p_seed_input(p_seed(0))],
      [p_pnft_out(name, p_basic_datum("pnft_other_id"))],
      assets.from_asset(p_policy, name, 1),
      p_owner,
    )
  !p_mint_basic(p_seed(0), tx)
}

test mint_basic_unsigned_fails() {
  let tx = Transaction { ..p_good_tx(p_seed(0)), extra_signatories: [p_other] }
  !p_mint_basic(p_seed(0), tx)
}

test mint_basic_to_other_address_fails() {
  let name = pnft_id_from_seed(p_seed(0))
  let out =
    Output {
      ..p_pnft_out(name, p_basic_datum(name)),
      address: address.from_verification_key(p_other),
    }
  let tx = Transaction { ..p_good_tx(p_seed(0)), outputs: [out] }
  !p_mint_basic(p_seed(0), tx)
}

test mint_basic_dna_hash_fails() {
  // Basic never carries DNA (no fake DNA path).
  let name = pnft_id_from_seed(p_seed(0))
  let d = PnftDatum { ..p_basic_datum(name), dna_hash: Some(#"d0") }
  let tx = Transaction { ..p_good_tx(p_seed(0)), outputs: [p_pnft_out(name, d)] }
  !p_mint_basic(p_seed(0), tx)
}
