import { NextRequest, NextResponse } from 'next/server';

const KOIOS_BASE = (process.env.NEXT_PUBLIC_KOIOS_URL || 'https://preprod.koios.rest').replace(/\/+$/, '');
// Blockfrost is an optional fallback only: CHAIN_PROVIDER=blockfrost. Blockfrost preprod closes 2026-12-30.
const USE_BLOCKFROST_FALLBACK = (process.env.CHAIN_PROVIDER || 'koios').trim().toLowerCase() === 'blockfrost';
const BLOCKFROST_KEY = process.env.BLOCKFROST_PREPROD_API_KEY || '';
// Optional Koios bearer token (registered free tier = higher limits). Env only.
const KOIOS_TOKEN = process.env.KOIOS_API_TOKEN || '';
const koiosHeaders = (extra: Record<string, string> = {}): Record<string, string> =>
  KOIOS_TOKEN ? { ...extra, Authorization: `Bearer ${KOIOS_TOKEN}` } : extra;
const KNOWN_PREPROD_POLICY = '7c9f5578c7d5815c89af5d4f4635b2aa390e3ed06facdb3ecf9971fc';

function utf8ToHex(value: string): string {
  return Array.from(new TextEncoder().encode(value))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

export async function GET(req: NextRequest) {
  const raw = (req.nextUrl.searchParams.get('q') || '').trim();
  if (!raw) {
    return NextResponse.json({ error: 'Missing query parameter q' }, { status: 400 });
  }

  const q = raw.startsWith('did:ultralife:') ? raw.slice('did:ultralife:'.length).trim() : raw;

  try {
    if (/^[0-9a-fA-F]{64}$/.test(q)) {
      const txHash = q.toLowerCase();
      const koiosRes = await fetch(`${KOIOS_BASE}/api/v1/tx_info`, {
        method: 'POST',
        headers: koiosHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ _tx_hashes: [txHash], _assets: true, _metadata: true }),
        next: { revalidate: 30 }
      });
      if (koiosRes.ok) {
        const data: unknown = await koiosRes.json();
        if (Array.isArray(data) && data.length > 0) {
          return NextResponse.json({ source: 'koios', kind: 'tx', record: data[0] });
        }
      }
      if (USE_BLOCKFROST_FALLBACK && BLOCKFROST_KEY) {
        const bfRes = await fetch(`https://cardano-preprod.blockfrost.io/api/v0/txs/${txHash}`, {
          headers: { project_id: BLOCKFROST_KEY }
        });
        if (bfRes.ok) {
          return NextResponse.json({ source: 'blockfrost', kind: 'tx', record: await bfRes.json() });
        }
      }
    }

    if (/^[0-9a-fA-F]{56}$/.test(q)) {
      const policyRes = await fetch(
        `${KOIOS_BASE}/api/v1/policy_asset_list?_asset_policy=${q.toLowerCase()}`,
        { headers: koiosHeaders(), next: { revalidate: 60 } }
      );
      if (policyRes.ok) {
        return NextResponse.json({ source: 'koios', kind: 'policy', record: await policyRes.json() });
      }
    }

    // CIP-14 fingerprint (asset1...)
    if (/^asset1[0-9a-z]{38}$/i.test(q)) {
      const policyRes = await fetch(
        `${KOIOS_BASE}/api/v1/policy_asset_info?_asset_policy=${KNOWN_PREPROD_POLICY}`,
        { headers: koiosHeaders(), next: { revalidate: 60 } }
      );
      if (policyRes.ok) {
        const assets: unknown = await policyRes.json();
        const fingerprint = q.toLowerCase();
        const match = Array.isArray(assets)
          ? assets.find(
              (asset): asset is { fingerprint?: string } =>
                Boolean(asset) &&
                typeof asset === 'object' &&
                'fingerprint' in asset &&
                (asset as { fingerprint?: string }).fingerprint === fingerprint
            )
          : null;
        if (match) {
          return NextResponse.json({ source: 'koios', kind: 'asset', record: match });
        }
      }
    }

    // pNFT id (pnft_...) including did:ultralife:pnft_... after prefix strip
    if (/^pnft_[a-zA-Z0-9_]+$/.test(q)) {
      const assetNameHex = utf8ToHex(q);
      const assetRes = await fetch(`${KOIOS_BASE}/api/v1/asset_info`, {
        method: 'POST',
        headers: koiosHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ _asset_list: [[KNOWN_PREPROD_POLICY, assetNameHex]] }),
        next: { revalidate: 60 }
      });
      if (assetRes.ok) {
        const data: unknown = await assetRes.json();
        if (Array.isArray(data) && data.length > 0) {
          return NextResponse.json({ source: 'koios', kind: 'pnft', record: data[0] });
        }
      }
    }

    return NextResponse.json({ source: 'none', record: null }, { status: 404 });
  } catch {
    return NextResponse.json({ source: 'error', record: null }, { status: 502 });
  }
}
