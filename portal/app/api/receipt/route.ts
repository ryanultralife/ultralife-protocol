import { NextRequest, NextResponse } from 'next/server';

const KOIOS_BASE = (process.env.NEXT_PUBLIC_KOIOS_URL || 'https://preprod.koios.rest').replace(/\/+$/, '');
const BLOCKFROST_KEY = process.env.BLOCKFROST_PREPROD_API_KEY || '';

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get('q') || '').trim();
  if (!q) {
    return NextResponse.json({ error: 'Missing query parameter q' }, { status: 400 });
  }

  try {
    if (/^[0-9a-fA-F]{64}$/.test(q)) {
      const txHash = q.toLowerCase();
      const koiosRes = await fetch(`${KOIOS_BASE}/api/v1/tx_info`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ _tx_hashes: [txHash], _assets: true, _metadata: true }),
        next: { revalidate: 30 }
      });
      if (koiosRes.ok) {
        const data = await koiosRes.json();
        if (Array.isArray(data) && data.length > 0) {
          return NextResponse.json({ source: 'koios', kind: 'tx', record: data[0] });
        }
      }
      if (BLOCKFROST_KEY) {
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
