/**
 * UP-9 / #30: MCP build_* handlers use a per-call builder with an explicit
 * payer and a placeholder guard; the retired composed mint is no longer
 * advertised; /build refuses it with 503; composable reference scripts fail
 * loudly. Offline (MemoryProvider, synthetic UTxOs). Nothing is signed.
 */
import http from 'http';
import type { AddressInfo } from 'net';
import express from 'express';
import { describe, it, expect, beforeAll } from '@jest/globals';
import {
  CML,
  PROTOCOL_PARAMETERS_DEFAULT,
  credentialToAddress,
  type ProtocolParameters,
  type UTxO,
} from '@lucid-evolution/lucid';
import { UltraLifeMcpServer } from '../mcp/index.js';
import { TOOLS } from '../mcp/tools.js';
import { registerBuildRoute } from '../web/build.js';
import { ComposableTxBuilder } from '../builder/composable.js';
import { MemoryProvider } from '../chain/memory-provider.js';
import { TESTNET_CONFIG } from '../config.js';
import { applyPreprodRehearsal } from '../deploy/applied-scripts.js';
import type { UltraLifeConfig } from '../types/index.js';

const params = PROTOCOL_PARAMETERS_DEFAULT as unknown as ProtocolParameters;
const fresh = (): UltraLifeConfig => JSON.parse(JSON.stringify(TESTNET_CONFIG)) as UltraLifeConfig;
const addr = (b: string) => credentialToAddress('Preprod', { type: 'Key', hash: b.repeat(28) });

type Handle = (name: string, args: Record<string, unknown>) => Promise<Record<string, unknown>>;
const handle = (s: UltraLifeMcpServer): Handle =>
  (s as unknown as { handleTool: Handle }).handleTool.bind(s);

describe('placeholder guard and payer requirement', () => {
  it('BLOCKED with every missing key before anything is built (default config)', async () => {
    const s = new UltraLifeMcpServer(fresh());
    const r = await handle(s)('build_create_offering', { offerer_pnft: 'ab', what_type: 'Service', description: 'x', payer_address: addr('0a') });
    expect(r.status).toBe('BLOCKED');
    expect(r.missing).toEqual(['contracts.marketplace', 'referenceScripts.marketplace']);
  });

  it('BLOCKED when no payer address is given, even if the contracts are configured', async () => {
    const c = fresh();
    c.contracts.spending_bucket = addr('0c');
    c.contracts.token_policy = 'cd'.repeat(28);
    c.referenceScripts.spending_bucket = { txHash: 'ef'.repeat(32), outputIndex: 0 };
    const s = new UltraLifeMcpServer(c);
    const r = await handle(s)('build_fund_bucket', { pnft_id: 'ab', bucket_id: 'cd', amount: 1 });
    expect(r.status).toBe('BLOCKED');
    expect(String(r.reason)).toMatch(/payer_address \(addr_test1…\) is required/);
  });

  it('work-auction tools also require a payer', async () => {
    const s = new UltraLifeMcpServer(fresh());
    const r = await handle(s)('accept_bid', { bid_id: 'x' });
    expect(r.status).toBe('BLOCKED');
  });
});

describe('build_mint_pnft uses one builder per call (no shared wallet selection)', () => {
  let server: UltraLifeMcpServer;
  const A = addr('0a');
  const B = addr('0d');

  beforeAll(async () => {
    const applied = applyPreprodRehearsal();
    const ref: UTxO = { txHash: 'e2'.repeat(32), outputIndex: 0, address: addr('0b'), assets: { lovelace: 50_000_000n }, scriptRef: applied.pnft_policy.script };
    const utxos: UTxO[] = [
      { txHash: 'a1'.repeat(32), outputIndex: 0, address: A, assets: { lovelace: 20_000_000n } },
      { txHash: 'b1'.repeat(32), outputIndex: 0, address: B, assets: { lovelace: 20_000_000n } },
      ref,
    ];
    const c = fresh();
    c.contracts.pnft_policy = applied.pnft_policy.hash;
    c.referenceScripts.pnft_mint = { txHash: ref.txHash, outputIndex: 0 };
    server = new UltraLifeMcpServer(c);
    await (server as unknown as { builder: { initialize(p: ProtocolParameters, pr: MemoryProvider): Promise<void> } })
      .builder.initialize(params, new MemoryProvider(params, utxos));
  });

  it('concurrent mints for two users each spend and require only their own wallet', async () => {
    const [ra, rb] = await Promise.all([
      handle(server)('build_mint_pnft', { user_address: A }),
      handle(server)('build_mint_pnft', { user_address: B }),
    ]);
    for (const [r, owner, seedTx] of [[ra, '0a'.repeat(28), 'a1'.repeat(32)], [rb, '0d'.repeat(28), 'b1'.repeat(32)]] as const) {
      const cbor = (r.transaction as { unsigned_cbor: string }).unsigned_cbor;
      const body = CML.Transaction.from_cbor_hex(cbor).body();
      const signers = body.required_signers()!;
      expect(Array.from({ length: signers.len() }, (_, i) => signers.get(i).to_hex())).toEqual([owner]);
      const ins = body.inputs();
      const spent = Array.from({ length: ins.len() }, (_, i) => ins.get(i).transaction_id().to_hex());
      expect(new Set(spent)).toEqual(new Set([seedTx]));
    }
  }, 60_000);
});

describe('retired composed mint_pnft is not advertised', () => {
  it('build_composed_transaction enum no longer lists mint_pnft', () => {
    const tool = TOOLS.find((t) => t.name === 'build_composed_transaction')!;
    const json = JSON.stringify(tool.inputSchema);
    expect(json).not.toContain('"mint_pnft"');
  });

  it('get_composition_bundles onboarding no longer lists mint_pnft', async () => {
    const s = new UltraLifeMcpServer(fresh());
    const r = (await handle(s)('get_composition_bundles', {})) as Record<string, unknown>;
    expect(JSON.stringify(r)).not.toContain('"mint_pnft"');
  });
});

describe('POST /build refuses the retired composed mint with 503', () => {
  it('onboarding bundle -> 503', async () => {
    const app = express();
    app.use(express.json());
    registerBuildRoute(app);
    const srv = http.createServer(app).listen(0);
    try {
      const { port } = srv.address() as AddressInfo;
      const res = await fetch(`http://127.0.0.1:${port}/build`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ bundle: 'onboarding', params: { userAddress: addr('0a'), pnftId: 'ab', bucketName: 'b' } }),
      });
      expect(res.status).toBe(503);
      expect(((await res.json()) as { error: string }).error).toMatch(/retired composed mint_pnft/);
    } finally {
      srv.close();
    }
  });
});

describe('composable reference scripts fail loudly', () => {
  it('an undeployed reference script throws (build() no longer swallows it)', async () => {
    const c = fresh();
    c.contracts.marketplace = addr('0c');
    const b = new ComposableTxBuilder(c, {} as never);
    await b.initialize(params);
    const internal = b as unknown as { getRefScriptUtxo(n: string): Promise<unknown> };
    await expect(internal.getRefScriptUtxo('marketplace')).rejects.toThrow(/Reference script "marketplace" is not deployed/);
  });
});
