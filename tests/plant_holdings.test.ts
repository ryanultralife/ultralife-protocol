/**
 * UP-10: Design/Machine close credits Holdings R&D, never a Mechanical Battery bucket.
 * issueGrant itself must not move that value.
 *
 * Run with: npx tsx --test tests/plant_holdings.test.ts
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PLANTS,
  closeGrant,
  emptyPlant,
  issueGrant,
  postSpine,
} from '../node/src/protocol/plant.ts';

function ticket(account: 'design' | 'machine' | 'hours' | 'civil' | 'remediation' | 'rent') {
  return {
    plant: 'collective_intec',
    bioregion: 'intec-site',
    tranche: 'T0' as const,
    account,
    units: 2,
    price: 100,
    capAdaExitBps: 0,
    seedLockUltra: 0,
    feeSkimBps: 0,
    milestoneCommit: 'ms_1',
    refundSlot: 10_000,
    senior: false,
  };
}

function plantWithRecord() {
  const rec = postSpine(emptyPlant(), 100, {
    schema: 'Task',
    collective: 'collective_intec',
    bioregion: 'intec-site',
    subject: 'job-1',
    payload: 'hash-only',
  });
  if (!rec.ok) throw new Error(rec.error);
  return rec;
}

describe('holdings R&D bucket (UP-10)', () => {
  it('does not list a Mechanical Battery plant or bucket', () => {
    assert.equal('prime' in PLANTS, false);
    assert.doesNotMatch(JSON.stringify(PLANTS), /mechanical-battery|bucket_mb_prime/i);
  });

  it('issueGrant does not credit the Holdings R&D bucket', () => {
    const issued = issueGrant(emptyPlant(), 100, ticket('design'));
    assert.equal(issued.ok, true);
    if (!issued.ok) return;
    assert.equal(issued.plant.holdingsRdBucketUltra, 0);
    assert.equal('primeBucketUltra' in issued.plant, false);
  });

  for (const account of ['design', 'machine'] as const) {
    it(`${account} close credits Holdings R&D once`, () => {
      const rec = plantWithRecord();
      const issued = issueGrant(rec.plant, 100, { ...ticket(account), id: 'tix_d' });
      assert.equal(issued.ok, true);
      if (!issued.ok) return;
      const closed = closeGrant(issued.plant, 200, issued.id, rec.id);
      assert.equal(closed.ok, true);
      if (!closed.ok) return;
      assert.equal(closed.refunded, false);
      assert.equal(closed.plant.holdingsRdBucketUltra, 1);
    });
  }

  for (const account of ['hours', 'civil', 'remediation', 'rent'] as const) {
    it(`${account} close does not credit the Holdings R&D bucket`, () => {
      const rec = plantWithRecord();
      const issued = issueGrant(rec.plant, 100, { ...ticket(account), id: 'tix_o' });
      assert.equal(issued.ok, true);
      if (!issued.ok) return;
      const closed = closeGrant(issued.plant, 200, issued.id, rec.id);
      assert.equal(closed.ok, true);
      if (!closed.ok) return;
      assert.equal(closed.plant.holdingsRdBucketUltra, 0);
    });
  }
});
