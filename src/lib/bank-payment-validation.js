/**
 * Shared bank payment rules: bank amount > 0 requires an explicit bank customer account.
 */

export function parsePositiveBankAmount(value) {
  const n = parseFloat(value ?? 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function resolveExplicitBankAccountId(body = {}) {
  const raw = body.bank_account_id ?? body.debit_account_id ?? null;
  if (raw === null || raw === undefined || raw === '') return null;
  const parsed = parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function isBankCustomer(customer) {
  if (!customer) return false;
  const cat = (customer.customer_category?.cus_cat_title || '').toLowerCase();
  const typ = (customer.customer_type?.cus_type_title || '').toLowerCase();
  return cat.includes('bank') || typ.includes('bank');
}

/**
 * @param {import('@prisma/client').PrismaClient | object} prismaClient
 * @returns {Promise<number|null>} validated bank cus_id
 */
export async function assertExplicitBankAccountForPayment(prismaClient, bankAmount, bankAccountId) {
  const amt = parsePositiveBankAmount(bankAmount);
  if (amt <= 0) return null;

  if (!bankAccountId) {
    const err = new Error('Select a bank account for the bank payment.');
    err.status = 400;
    throw err;
  }

  const customer = await prismaClient.customer.findUnique({
    where: { cus_id: bankAccountId },
    include: {
      customer_category: { select: { cus_cat_title: true } },
      customer_type: { select: { cus_type_title: true } },
    },
  });

  if (!customer) {
    const err = new Error('Selected bank account was not found. Reselect the bank.');
    err.status = 400;
    throw err;
  }

  if (!isBankCustomer(customer)) {
    const err = new Error('Selected account is not a bank account. Choose a bank from the list.');
    err.status = 400;
    throw err;
  }

  return bankAccountId;
}