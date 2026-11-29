/**
 * Database tests for sale_put_idempotency (isolated writes rolled back where possible).
 * Run: node scripts/test-sale-put-idempotency-db.js
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import crypto from 'crypto';
import { salePutPayloadFingerprint } from '../src/lib/sale-put-fingerprint.js';
import { createSalePutIdempotencyApi } from '../src/lib/sale-put-idempotency-factory.js';

const prisma = new PrismaClient();
const {
  claimSalePutIdempotencyInTransaction,
  completeSalePutIdempotencyInTransaction,
  resolveIdempotentSalePutOrAcquireLock,
  findCompletedIdempotentSalePut,
} = createSalePutIdempotencyApi(prisma);
const results = [];

function pass(name, detail = '') {
  results.push({ name, ok: true, detail });
  console.log(`PASS ${name}${detail ? ` — ${detail}` : ''}`);
}

function fail(name, err) {
  results.push({ name, ok: false, detail: err?.message || String(err) });
  console.error(`FAIL ${name}:`, err?.message || err);
}

function sampleBody(overrides = {}) {
  return {
    id: 1,
    cus_id: 1,
    total_amount: 100,
    discount: 0,
    payment: 100,
    payment_type: 'CASH',
    cash_payment: 100,
    bank_payment: 0,
    labour_charges: 0,
    shipping_amount: 0,
    bill_type: 'BILL',
    sale_details: [{ pro_id: 1, qnty: 2, unit_rate: 50 }],
    transport_details: [],
    ...overrides,
  };
}

async function testFingerprintStable() {
  const a = sampleBody();
  const b = { ...a, sale_details: [...a.sale_details] };
  const fa = salePutPayloadFingerprint(a);
  const fb = salePutPayloadFingerprint(b);
  if (fa !== fb) throw new Error('fingerprints differ for identical logical payloads');
  pass('fingerprintStable');
}

async function testFingerprintDiffersOnPayloadChange() {
  const fa = salePutPayloadFingerprint(sampleBody());
  const fb = salePutPayloadFingerprint(sampleBody({ total_amount: 101 }));
  if (fa === fb) throw new Error('fingerprints should differ when total_amount changes');
  pass('fingerprintPayloadChange');
}

async function testTableAndUniqueConstraint() {
  const opId = `test-op-${crypto.randomUUID().replace(/-/g, '').slice(0, 24)}`;
  const fp = salePutPayloadFingerprint(sampleBody());
  await prisma.salePutIdempotency.create({
    data: {
      client_operation_id: opId,
      sale_id: 1,
      payload_fingerprint: fp,
      response_snapshot: { sale_id: 1, ok: true },
      completed_at: new Date(),
    },
  });
  let dupBlocked = false;
  try {
    await prisma.salePutIdempotency.create({
      data: {
        client_operation_id: opId,
        sale_id: 1,
        payload_fingerprint: fp,
      },
    });
  } catch (e) {
    if (e?.code === 'P2002') dupBlocked = true;
    else throw e;
  }
  if (!dupBlocked) throw new Error('expected P2002 on duplicate client_operation_id');
  await prisma.salePutIdempotency.delete({ where: { client_operation_id: opId } });
  pass('uniqueConstraintClientOperationId');
}

async function testAtomicClaimAndComplete() {
  const opId = `test-atomic-${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
  const body = sampleBody({ id: 999001 });
  const fp = salePutPayloadFingerprint(body);
  const snap = { sale_id: 999001, total_amount: 100, customer: { cus_id: 1 } };

  await prisma.$transaction(async (tx) => {
    const early = await claimSalePutIdempotencyInTransaction(tx, {
      clientOperationId: opId,
      saleId: 999001,
      fingerprint: fp,
      branchId: 1,
    });
    if (early?.cached) throw new Error('fresh op should not be cached');
    await completeSalePutIdempotencyInTransaction(tx, opId, snap);
  });

  const row = await findCompletedIdempotentSalePut(opId);
  if (!row?.response_snapshot?.sale_id) throw new Error('completed row missing snapshot');
  await prisma.$transaction(async (tx) => {
    const again = await claimSalePutIdempotencyInTransaction(tx, {
      clientOperationId: opId,
      saleId: 999001,
      fingerprint: fp,
      branchId: 1,
    });
    if (!again?.cached || again.body.sale_id !== 999001) {
      throw new Error('retry should return cached snapshot inside txn');
    }
  });
  await prisma.salePutIdempotency.delete({ where: { client_operation_id: opId } });
  pass('atomicClaimCompleteAndCachedRetry');
}

async function testResolveCachedAndFingerprint409() {
  const opId = `test-resolve-${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
  const body = sampleBody({ id: 42 });
  const fp = salePutPayloadFingerprint(body);
  await prisma.salePutIdempotency.create({
    data: {
      client_operation_id: opId,
      sale_id: 42,
      payload_fingerprint: fp,
      response_snapshot: { sale_id: 42, total_amount: 100 },
      completed_at: new Date(),
    },
  });

  const cached = await resolveIdempotentSalePutOrAcquireLock(opId, 42, body);
  if (cached.mode !== 'cached') throw new Error('expected cached mode');

  const mismatch = await resolveIdempotentSalePutOrAcquireLock(opId, 42, sampleBody({ id: 42, total_amount: 999 }));
  if (mismatch.mode !== 'reject' || mismatch.status !== 409) {
    throw new Error('expected 409 on payload mismatch');
  }

  await prisma.salePutIdempotency.delete({ where: { client_operation_id: opId } });
  pass('resolveCachedAndFingerprint409');
}

async function testConcurrentUniqueInserts() {
  const opId = `test-conc-${crypto.randomUUID().replace(/-/g, '').slice(0, 22)}`;
  const fp = salePutPayloadFingerprint(sampleBody({ id: 77 }));
  const attempt = () =>
    prisma.salePutIdempotency.create({
      data: {
        client_operation_id: opId,
        sale_id: 77,
        payload_fingerprint: fp,
      },
    });

  const outcomes = await Promise.allSettled([attempt(), attempt()]);
  const successes = outcomes.filter((o) => o.status === 'fulfilled').length;
  const conflicts = outcomes.filter((o) => o.status === 'rejected' && o.reason?.code === 'P2002').length;
  if (successes !== 1 || conflicts !== 1) {
    throw new Error(`expected 1 success + 1 P2002, got success=${successes} p2002=${conflicts}`);
  }
  await prisma.salePutIdempotency.deleteMany({ where: { client_operation_id: opId } });
  pass('concurrentDuplicateInserts');
}

async function testActivityLogsNoDuplicatesForMigration() {
  const dupes = await prisma.$queryRaw`
    SELECT entity_id, COUNT(*) AS c FROM activity_logs
    WHERE action = 'SALE_PUT_CLIENT_OP' AND module = 'sales'
    GROUP BY entity_id HAVING c > 1
    LIMIT 5
  `;
  if (dupes?.length) {
    console.warn('WARN duplicate SALE_PUT_CLIENT_OP activity_logs rows exist (not deleted):', dupes);
  }
  pass('activityLogsDuplicateScan', `duplicate groups: ${dupes?.length || 0}`);
}

async function main() {
  const tests = [
    testFingerprintStable,
    testFingerprintDiffersOnPayloadChange,
    testTableAndUniqueConstraint,
    testAtomicClaimAndComplete,
    testResolveCachedAndFingerprint409,
    testConcurrentUniqueInserts,
    testActivityLogsNoDuplicatesForMigration,
  ];

  for (const t of tests) {
    try {
      await t();
    } catch (e) {
      fail(t.name, e);
    }
  }

  await prisma.$disconnect();
  const failed = results.filter((r) => !r.ok);
  console.log('\n--- Summary ---');
  console.log(`Passed: ${results.filter((r) => r.ok).length}/${results.length}`);
  if (failed.length) {
    failed.forEach((f) => console.error(`  ${f.name}: ${f.detail}`));
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});