/**
 * Off-chain provenance helpers. Byte layouts mirror lib/ultralife/provenance.ak
 * and docs/PROVENANCE_ROLLUP_SPEC.md. Parity vectors: lib/ultralife/provenance_vectors.ak.
 *
 *   leaf_hash  = H(0x00 || len(domain_tag) || domain_tag || salt32 || claim_bytes)
 *   node_hash  = H(0x01 || left || right)
 *   merkle     = odd node promoted unchanged (never duplicated); [] -> 32 zero bytes
 *   stream_id  = blake2b_256("ULP/stream/v1" || serialiseData((pnft_id, domain_tag, seed)))
 *   pnft_id    = "pn" || seed.tx_id[0..28] || u16be(seed.output_index)
 *
 * No PII belongs in anything built here. Rehearsal leaves are synthetic.
 */
import { blake2b } from '@noble/hashes/blake2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { sha3_256 } from '@noble/hashes/sha3.js';
import { B, I, L, C, None, Some, OutRef, encode, toCborHex, hexToBytes, bytesToHex, utf8Hex } from './plutus-data.mjs';

export const EMPTY_ROOT = '00'.repeat(32);
export const STREAM_TAG_HEX = utf8Hex('ULP/stream/v1');

export const HashAlg = { Blake2b256: 0, Sha2_256: 1, Sha3_256: 2 };
export const Domain = { Lineage: 0, Land: 1, Work: 2, Material: 3, Custom: 4 };
const DOMAIN_BYTE = { 0: 1, 1: 2, 2: 3, 3: 4, 4: 255 };

const cat = (...hs) => hs.join('');
const b2b256 = (hex) => bytesToHex(blake2b(hexToBytes(hex), { dkLen: 32 }));
export const blake2b224 = (hex) => bytesToHex(blake2b(hexToBytes(hex), { dkLen: 28 }));

export function hashWith(alg, hex) {
  const b = hexToBytes(hex);
  if (alg === HashAlg.Blake2b256) return bytesToHex(blake2b(b, { dkLen: 32 }));
  if (alg === HashAlg.Sha2_256) return bytesToHex(sha256(b));
  if (alg === HashAlg.Sha3_256) return bytesToHex(sha3_256(b));
  throw new Error('reserved hash algorithm');
}

/** domain = { kind: Domain.X, tag?: hex } */
export function domainTag(domain) {
  const b = DOMAIN_BYTE[domain.kind].toString(16).padStart(2, '0');
  if (domain.kind === Domain.Custom) {
    const n = (domain.tag || '').length / 2;
    if (n < 1 || n > 32) throw new Error('Custom tag must be 1..32 bytes');
    return b + domain.tag;
  }
  return b;
}

export function leafHash(alg, domain, saltHex, claimHex) {
  if (saltHex.length !== 64) throw new Error('salt must be 32 bytes');
  const dtag = domainTag(domain);
  const len = (dtag.length / 2).toString(16).padStart(2, '0');
  return hashWith(alg, cat('00', len, dtag, saltHex, claimHex));
}

export const nodeHash = (alg, l, r) => hashWith(alg, cat('01', l, r));

export function merkleRoot(alg, leaves) {
  if (leaves.length === 0) return EMPTY_ROOT;
  let level = leaves.slice();
  while (level.length > 1) {
    const next = [];
    for (let i = 0; i < level.length; i += 2) {
      next.push(i + 1 < level.length ? nodeHash(alg, level[i], level[i + 1]) : level[i]);
    }
    level = next;
  }
  return level[0];
}

/** Proof steps leaf -> root: [{ sibling, siblingIsRight }]. Promoted levels add no step. */
export function buildProof(alg, leaves, index) {
  if (index < 0 || index >= leaves.length) throw new Error('index out of range');
  const path = [];
  let level = leaves.slice(); let i = index;
  while (level.length > 1) {
    const last = level.length - 1;
    if (!(i === last && level.length % 2 === 1)) {
      const right = i % 2 === 0;
      path.push({ sibling: level[right ? i + 1 : i - 1], siblingIsRight: right });
    }
    const next = [];
    for (let j = 0; j < level.length; j += 2) {
      next.push(j + 1 < level.length ? nodeHash(alg, level[j], level[j + 1]) : level[j]);
    }
    level = next; i = Math.floor(i / 2);
  }
  return path;
}

/** Same rules as verify_inclusion_proof in provenance.ak (path shape forced by index/count). */
export function verifyProof(alg, root, leafCount, leafIndex, leaf, path) {
  if (root.length !== 64 || leaf.length !== 64) return false;
  if (leafCount < 1 || leafIndex < 0 || leafIndex >= leafCount || path.length > 32) return false;
  let acc = leaf, index = leafIndex, count = leafCount, k = 0;
  while (count > 1) {
    if (index === count - 1 && count % 2 === 1) {
      index = Math.floor(index / 2); count = (count + 1) / 2; continue;
    }
    const step = path[k++];
    if (!step) return false;
    const expectRight = index % 2 === 0;
    if (step.siblingIsRight !== expectRight || step.sibling.length !== 64) return false;
    acc = expectRight ? nodeHash(alg, acc, step.sibling) : nodeHash(alg, step.sibling, acc);
    index = Math.floor(index / 2); count = Math.floor((count + 1) / 2);
  }
  return k === path.length && acc === root;
}

export function deriveStreamId(pnftIdHex, domain, seed) {
  const tuple = L([B(pnftIdHex), B(domainTag(domain)), OutRef(seed.txHash, seed.index)]);
  return b2b256(cat(STREAM_TAG_HEX, toCborHex(tuple)));
}

export function pnftIdFromSeed(seed) {
  if (seed.txHash.length !== 64) throw new Error('seed tx id must be 32 bytes');
  if (seed.index < 0 || seed.index > 65535) throw new Error('seed index must fit u16');
  return cat(utf8Hex('pn'), seed.txHash.slice(0, 56), seed.index.toString(16).padStart(4, '0'));
}

// ---------------- Plutus Data builders (constructor order from plutus.json) ----------------
export const hashAlgData = (alg) => C(alg);
export const domainData = (d) => (d.kind === Domain.Custom ? C(4, [B(d.tag)]) : C(d.kind));
export const authEd25519 = (vkh) => C(0, [B(vkh)]);
export const authScript = (h) => C(1, [B(h)]);
export const leafEd25519 = (pkHash28) => C(0, [B(pkHash28)]);
export const leafSlhDsa = (paramSet, pkHash32) => C(1, [I(paramSet), B(pkHash32)]);
export const opt = (x) => (x == null ? None : Some(x));

/** PnftDatum for a Basic mint: no bioregion, no DNA, no guardian. */
export function pnftBasicDatum({ pnftId, ownerVkh, createdAt }) {
  return C(0, [
    B(pnftId), B(ownerVkh), C(0) /* Basic */, None, None, None, None,
    I(createdAt), None, None, None,
  ]);
}

export const pnftMintBasicRedeemer = ({ ownerVkh, seed }) => C(0, [B(ownerVkh), OutRef(seed.txHash, seed.index)]);

/** AnchorDatum, field order per plutus.json. */
export function anchorDatum(d) {
  return C(0, [
    I(d.version ?? 1), B(d.streamId), B(d.pnftId), d.owner, opt(d.delegate), d.leafSigner,
    domainData(d.domain), hashAlgData(d.hashAlg), I(d.envelopeSchema), B(d.root), I(d.leafCount),
    I(d.seq), B(d.prevRoot), opt(d.prevAnchor ? OutRef(d.prevAnchor.txHash, d.prevAnchor.index) : null),
    opt(d.storageHint ? B(d.storageHint) : null), I(d.anchoredAt),
  ]);
}

export const openStreamRedeemer = ({ pnftId, domain, seed }) =>
  C(0, [B(pnftId), domainData(domain), OutRef(seed.txHash, seed.index)]);
export const burnStreamRedeemer = () => C(1);
export const anchorRedeemer = ({ root, leafCount, hashAlg, envelopeSchema, storageHint }) =>
  C(0, [B(root), I(leafCount), hashAlgData(hashAlg), I(envelopeSchema), opt(storageHint ? B(storageHint) : null)]);
export const rotateAuthRedeemer = ({ newOwner, newDelegate, newLeafSigner }) => C(1, [newOwner, opt(newDelegate), newLeafSigner]);
export const closeStreamRedeemer = () => C(3);

export { encode, toCborHex };
