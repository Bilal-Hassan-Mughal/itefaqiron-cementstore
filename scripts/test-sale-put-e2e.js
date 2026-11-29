/**
 * E2E: PUT /api/sales idempotency on test DB (requires dev server on API_BASE).
 * Run: node scripts/test-sale-put-e2e.js
 * Env: API_BASE, BRANCH_ID, TEST_SALE_ID (optional)
 */
import 'dotenv/config';
import crypto from 'crypto';
import { PrismaClient } from '@prisma/client';
import { salePutPayloadFingerprint } from '../src/lib/sale-put-fingerprint.js';

const prisma = new PrismaClient();
const API_BASE = process.env.API_BASE || 'http://127.0.0.1:3000';
const BRANCH_ID = process.env.BRANCH_ID || '1';
const TEST_SALE_ID = parseInt(process.env.TEST_SALE_ID || '9571', 10);

const results = [];

function pass(name, detail = '') {
  results.push({ name, ok: true, detail });
  console.log(`PASS ${name}${detail ? ` — ${detail}` : ''}`);
}

function fail(name, err) {
  results.push({ name, ok: false, detail: err?.message || String(err) });
  console.error(`FAIL ${name}:`, err?.message || err);
}

async function apiPut(body) {
  const res = await fetch(`${API_BASE}/api/sales`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'x-branch-id': BRANCH_ID,
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json };
}

function buildPutBody(sale, clientOpId, reference) {
  return {
    id: sale.sale_id,
    cus_id: sale.cus_id,
    store_id: sale.store_id,
    total_amount: Number(sale.total_amount),
    discount: Number(sale.discount || 0),
    payment: Number(sale.payment),
    payment_type: sale.payment_type,
    cash_payment: Number(sale.cash_payment || 0),
    bank_payment: Number(sale.bank_payment || 0),
    bank_title: sale.bank_title,
    advance_payment: Number(sale.advance_payment || 0),
    debit_account_id: sale.debit_account_id,
    credit_account_id: sale.credit_account_id,
    loader_id: sale.loader_id,
    shipping_amount: Number(sale.shipping_amount || 0),
    labour_charges: Number(sale.labour_charges || 0),
    bill_type: sale.bill_type,
    reference,
    updated_by: sale.updated_by,
    created_at: sale.created_at,
    client_operation_id: clientOpId,
    sale_details: sale.sale_details.map((d) => ({
      sale_detail_id: d.sale_detail_id,
      pro_id: d.pro_id,
      store_id: d.store_id,
      qnty: Number(d.qnty),
      unit: d.unit || 'PCS',
      unit_rate: Number(d.unit_rate),
      total_amount: Number(d.total_amount),
    })),
    transport_details: [],
  };
}

async function countSnapshot(saleId) {
  const sid = String(saleId);
  const [sales, details, ledger, idem] = await Promise.all([
    prisma.sale.count({ where: { sale_id: saleId } }),
    prisma.saleDetail.count({ where: { sale_id: saleId } }),
    prisma.ledger.count({ where: { bill_no: sid } }),
    prisma.salePutIdempotency.count(),
  ]);
  return { sales, details, ledger, idemRowsTotal: idem };
}

async function main() {
  try {
    const ping = await fetch(`${API_BASE}/api/sales?id=${TEST_SALE_ID}`, {
      headers: { 'x-branch-id': BRANCH_ID },
    });
    if (!ping.ok) {
      throw new Error(`API not reachable at ${API_BASE} (HTTP ${ping.status})`);
    }
    pass('apiReachable', API_BASE);
  } catch (e) {
    fail('apiReachable', e);
    await prisma.$disconnect();
    process.exit(1);
  }

  const sale = await prisma.sale.findUnique({
    where: { sale_id: TEST_SALE_ID },
    include: { sale_details: true },
  });
  if (!sale?.sale_details?.length) {
    fail('loadFixtureSale', new Error(`Sale #${TEST_SALE_ID} not found or has no lines`));
    await prisma.$disconnect();
    process.exit(1);
  }
  pass('loadFixtureSale', `#${sale.sale_id} ${sale.bill_type}`);

  const clientOpId = `e2e-${crypto.randomUUID()}`;
  const marker = `[E2E-IDEM ${Date.now()}]`;
  const body = buildPutBody(sale, clientOpId, marker);

  const before = await countSnapshot(sale.sale_id);
  const fp = salePutPayloadFingerprint(body);

  const r1 = await apiPut(body);
  if (r1.status !== 200) {
    fail('firstPut', new Error(`HTTP ${r1.status}: ${JSON.stringify(r1.json)?.slice(0, 300)}`));
  } else {
    pass('firstPut', `sale_id=${r1.json?.sale_id}`);
  }

  const afterFirst = await countSnapshot(sale.sale_id);
  if (afterFirst.sales !== 1) {
    fail('singleSaleRow', new Error(`expected 1 sale row, got ${afterFirst.sales}`));
  } else {
    pass('singleSaleRow');
  }

  const idemRow = await prisma.salePutIdempotency.findUnique({
    where: { client_operation_id: clientOpId },
  });
  if (!idemRow?.response_snapshot || idemRow.payload_fingerprint !== fp) {
    fail('idempotencyRowAfterFirst', new Error('missing completed idempotency row'));
  } else {
    pass('idempotencyRowAfterFirst');
  }

  const r2 = await apiPut(body);
  if (r2.status !== 200) {
    fail('secondPutSameOp', new Error(`HTTP ${r2.status}`));
  } else if (Number(r2.json?.sale_id) !== sale.sale_id) {
    fail('secondPutSameOp', new Error('sale_id mismatch on retry'));
  } else {
    pass('secondPutSameOp', 'cached response');
  }

  const afterSecond = await countSnapshot(sale.sale_id);
  if (afterSecond.ledger !== afterFirst.ledger) {
    fail('ledgerStableOnRetry', new Error(`ledger ${afterFirst.ledger} -> ${afterSecond.ledger}`));
  } else {
    pass('ledgerStableOnRetry', String(afterSecond.ledger));
  }
  if (afterSecond.details !== afterFirst.details) {
    fail('detailsStableOnRetry', new Error(`${afterFirst.details} -> ${afterSecond.details}`));
  } else {
    pass('detailsStableOnRetry');
  }

  const idemCount = await prisma.salePutIdempotency.count({
    where: { client_operation_id: clientOpId },
  });
  if (idemCount !== 1) {
    fail('singleIdempotencyRow', new Error(`count=${idemCount}`));
  } else {
    pass('singleIdempotencyRow');
  }

  const badBody = { ...body, total_amount: Number(body.total_amount) + 1 };
  const r409 = await apiPut(badBody);
  if (r409.status !== 409) {
    fail('payloadMismatch409', new Error(`HTTP ${r409.status}`));
  } else {
    pass('payloadMismatch409');
  }

  const otherOp = `e2e-other-${crypto.randomUUID()}`;
  const body3 = { ...body, client_operation_id: otherOp, reference: marker + '-other' };
  const r3 = await apiPut(body3);
  if (r3.status === 200 && Number(r3.json?.sale_id) === sale.sale_id) {
    pass('independentOperationId');
    await prisma.salePutIdempotency.deleteMany({
      where: { client_operation_id: otherOp },
    });
  } else {
    fail('independentOperationId', new Error(`HTTP ${r3.status}`));
  }

  const concurrentOp = `e2e-conc-${crypto.randomUUID()}`;
  const concBody = buildPutBody(sale, concurrentOp, marker + '-conc');
  const [c1, c2] = await Promise.all([apiPut(concBody), apiPut(concBody)]);
  const okStatuses = [c1.status, c2.status].every((s) => s === 200);
  const sameSale =
    Number(c1.json?.sale_id) === sale.sale_id && Number(c2.json?.sale_id) === sale.sale_id;
  const concIdem = await prisma.salePutIdempotency.count({
    where: { client_operation_id: concurrentOp },
  });
  if (!okStatuses || !sameSale || concIdem !== 1) {
    fail('concurrentSameOpId', new Error(`status=${c1.status}/${c2.status} idem=${concIdem}`));
  } else {
    pass('concurrentSameOpId');
  }

  const afterConc = await countSnapshot(sale.sale_id);
  if (afterConc.ledger > afterSecond.ledger + 3) {
    fail('noLedgerExplosion', new Error(`ledger grew too much: ${afterSecond.ledger} -> ${afterConc.ledger}`));
  } else {
    pass('noLedgerExplosion', `ledger=${afterConc.ledger} (before e2e ${before.ledger})`);
  }

  console.log('\n--- E2E Summary ---');
  const failed = results.filter((r) => !r.ok);
  console.log(`Passed: ${results.filter((r) => r.ok).length}/${results.length}`);
  await prisma.$disconnect();
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});