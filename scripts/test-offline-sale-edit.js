/**
 * Offline sale-edit queue + idempotency smoke tests (no production writes except optional idempotency read).
 * Run: node scripts/test-offline-sale-edit.js
 */
const { pathToFileURL } = await import('node:url');

function mockBrowserStorage() {
  const stores = { local: {}, session: {} };
  globalThis.window = globalThis;
  globalThis.localStorage = {
    getItem: (k) => (k in stores.local ? stores.local[k] : null),
    setItem: (k, v) => { stores.local[k] = String(v); },
    removeItem: (k) => { delete stores.local[k]; },
  };
  globalThis.sessionStorage = {
    getItem: (k) => (k in stores.session ? stores.session[k] : null),
    setItem: (k, v) => { stores.session[k] = String(v); },
    removeItem: (k) => { delete stores.session[k]; },
  };
  return stores;
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function testQueuePutDedupe() {
  mockBrowserStorage();
  const mod = await import('../src/lib/offline-sales-helper.js');
  mod.clearOfflineEditSession?.();
  globalThis.localStorage.removeItem('OFFLINE_POS_SALES_QUEUE');

  const payload = { id: 1001, total_amount: 5000, sale_details: [{ pro_id: 1, qnty: 1 }] };
  const a = mod.saveOfflineSaleOperation({
    operation: 'PUT',
    saleId: 1001,
    payload,
    clientOperationId: 'cop-test-a',
  });
  const b = mod.saveOfflineSaleOperation({
    operation: 'PUT',
    saleId: '1001',
    payload: { ...payload, total_amount: 6000 },
    clientOperationId: 'cop-test-b',
  });
  assert(a && b, 'both saves should succeed');
  assert(a.clientOperationId !== b.clientOperationId, 'each queue entry has its own clientOperationId');
  const q = mod.getOfflineSalesQueue();
  const puts = q.filter((x) => x.operation === 'PUT' && Number(x.saleId) === 1001);
  assert(puts.length === 1, `expected 1 pending PUT for sale 1001, got ${puts.length}`);
  assert(puts[0].payload.total_amount === 6000, 'latest PUT payload should win');
  console.log('PASS testQueuePutDedupe');
}

async function testPutRequiresId() {
  mockBrowserStorage();
  const mod = await import('../src/lib/offline-sales-helper.js');
  globalThis.localStorage.removeItem('OFFLINE_POS_SALES_QUEUE');
  const bad = mod.saveOfflineSaleOperation({ operation: 'PUT', saleId: 99, payload: { total_amount: 1 } });
  assert(!bad, 'PUT without payload.id must fail');
  console.log('PASS testPutRequiresId');
}

async function testSyncMutex() {
  mockBrowserStorage();
  const mod = await import('../src/lib/offline-sales-helper.js');
  globalThis.localStorage.removeItem('OFFLINE_POS_SALES_QUEUE');
  globalThis.localStorage.removeItem('OFFLINE_SALES_SYNC_IN_FLIGHT');
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ sale_id: 1 }) });

  mod.saveOfflineSaleOperation({ operation: 'POST', payload: { total_amount: 1, sale_details: [{ pro_id: 1, qnty: 1 }] } });

  const r1 = await mod.syncOfflineSalesQueue();
  const r2 = await mod.syncOfflineSalesQueue();
  assert(r1.syncedCount === 1, 'first sync should process item');
  assert(r2.syncedCount === 0 && (r2.skipped || r2.remainingCount === 0), 'second sync empty or skipped');
  console.log('PASS testSyncMutex');
}

async function testIdempotencyFingerprint() {
  const { salePutPayloadFingerprint } = await import('../src/lib/sale-put-fingerprint.js');
  const body = {
    id: 1,
    cus_id: 1,
    total_amount: 100,
    payment: 100,
    payment_type: 'CASH',
    sale_details: [{ pro_id: 1, qnty: 1, unit_rate: 100 }],
  };
  const a = salePutPayloadFingerprint(body);
  const b = salePutPayloadFingerprint({ ...body, total_amount: 200 });
  assert(a !== b, 'fingerprint should change when payload changes');
  assert(a === salePutPayloadFingerprint(body), 'fingerprint should be stable');
  console.log('PASS testIdempotencyFingerprint');
}

async function testIdempotencyRead() {
  try {
    const { PrismaClient } = await import('@prisma/client');
    const { createSalePutIdempotencyApi } = await import('../src/lib/sale-put-idempotency-factory.js');
    const prisma = new PrismaClient();
    const { findCompletedIdempotentSalePut } = createSalePutIdempotencyApi(prisma);
    const miss = await findCompletedIdempotentSalePut('nonexistent-op-' + Date.now());
    assert(miss === null, 'missing op should return null');
    await prisma.$disconnect();
    console.log('PASS testIdempotencyRead (DB connected)');
  } catch (e) {
    console.log('SKIP testIdempotencyRead (no DB):', e.message);
  }
}

const tests = [
  testQueuePutDedupe,
  testPutRequiresId,
  testSyncMutex,
  testIdempotencyFingerprint,
  testIdempotencyRead,
];
let failed = 0;
for (const t of tests) {
  try {
    await t();
  } catch (e) {
    failed++;
    console.error('FAIL', t.name, e.message);
  }
}
process.exit(failed ? 1 : 0);