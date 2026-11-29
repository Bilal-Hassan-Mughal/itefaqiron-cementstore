import crypto from 'crypto';

function normalizeSaleId(val) {
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function sortDetails(details) {
  return [...(details || [])]
    .map((d) => ({
      sale_detail_id: d.sale_detail_id != null ? Number(d.sale_detail_id) : null,
      pro_id: Number(d.pro_id),
      qnty: parseFloat(d.qnty || 0),
      unit_rate: parseFloat(d.unit_rate || 0),
      store_id: d.store_id != null ? Number(d.store_id) : null,
    }))
    .sort((a, b) => (a.sale_detail_id || 0) - (b.sale_detail_id || 0) || a.pro_id - b.pro_id);
}

function sortTransport(details) {
  return [...(details || [])]
    .map((t) => ({
      account_id: Number(t.account_id),
      amount: parseFloat(t.amount || 0),
    }))
    .sort((a, b) => a.account_id - b.account_id);
}

/** Stable SHA-256 fingerprint for PUT body (logical operation identity). */
export function salePutPayloadFingerprint(body) {
  const canonical = {
    id: normalizeSaleId(body.id),
    cus_id: Number(body.cus_id),
    store_id: body.store_id != null ? Number(body.store_id) : null,
    total_amount: parseFloat(body.total_amount || 0),
    discount: parseFloat(body.discount || 0),
    payment: parseFloat(body.payment || 0),
    payment_type: String(body.payment_type || ''),
    cash_payment: parseFloat(body.cash_payment || 0),
    bank_payment: parseFloat(body.bank_payment || 0),
    debit_account_id: body.debit_account_id != null ? Number(body.debit_account_id) : null,
    labour_charges: parseFloat(body.labour_charges || 0),
    shipping_amount: parseFloat(body.shipping_amount || 0),
    bill_type: String(body.bill_type || 'BILL'),
    sale_details: sortDetails(body.sale_details),
    transport_details: sortTransport(body.transport_details),
  };
  return crypto.createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
}

export { normalizeSaleId };