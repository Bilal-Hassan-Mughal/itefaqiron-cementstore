import { normalizeSaleId, salePutPayloadFingerprint } from './sale-put-fingerprint.js';

export class SalePutIdempotencyError extends Error {
  constructor(message, status = 409) {
    super(message);
    this.name = 'SalePutIdempotencyError';
    this.status = status;
  }
}

const LOCK_PREFIX = 'sale_put_idem_';

export function createSalePutIdempotencyApi(prisma) {
  async function findCompletedIdempotentSalePut(clientOperationId) {
    const opId = String(clientOperationId || '').trim();
    if (!opId) return null;

    const row = await prisma.salePutIdempotency.findUnique({
      where: { client_operation_id: opId },
    });
    if (!row?.response_snapshot) return null;
    return row;
  }

  async function findLegacyIdempotentSalePutResponse(clientOperationId) {
    const opId = String(clientOperationId || '').trim();
    if (!opId) return null;
    const row = await prisma.activityLog.findFirst({
      where: {
        action: 'SALE_PUT_CLIENT_OP',
        module: 'sales',
        entity_id: opId,
      },
      orderBy: { created_at: 'desc' },
    });
    const snapshot = row?.details;
    if (!snapshot || typeof snapshot !== 'object' || snapshot.sale_id == null) return null;
    return snapshot;
  }

  async function releaseSalePutIdempotencyLock(lockName) {
    if (!lockName) return;
    try {
      await prisma.$queryRaw`SELECT RELEASE_LOCK(${lockName})`;
    } catch (e) {
      console.warn('RELEASE_LOCK failed:', e.message);
    }
  }

  async function resolveIdempotentSalePutOrAcquireLock(clientOperationId, saleId, body) {
    const opId = String(clientOperationId || '').trim();
    const expectedSaleId = normalizeSaleId(saleId);
    if (!opId) return { mode: 'proceed', lockName: null };
    if (expectedSaleId == null) {
      return { mode: 'reject', error: 'Invalid sale ID for idempotent update.', status: 400 };
    }

    const fingerprint = salePutPayloadFingerprint(body);

    const row = await findCompletedIdempotentSalePut(opId);
    if (row) {
      if (normalizeSaleId(row.sale_id) !== expectedSaleId) {
        return {
          mode: 'reject',
          error: 'client_operation_id is already tied to a different sale.',
          status: 409,
        };
      }
      if (row.payload_fingerprint !== fingerprint) {
        return {
          mode: 'reject',
          error: 'client_operation_id was already used with a different payload.',
          status: 409,
        };
      }
      return { mode: 'cached', body: row.response_snapshot };
    }

    const legacy = await findLegacyIdempotentSalePutResponse(opId);
    if (legacy) {
      if (normalizeSaleId(legacy.sale_id) !== expectedSaleId) {
        return { mode: 'reject', error: 'client_operation_id is already tied to a different sale.', status: 409 };
      }
      return { mode: 'cached', body: legacy };
    }

    const lockName = `${LOCK_PREFIX}${opId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 50)}`;
    const lockRows = await prisma.$queryRaw`SELECT GET_LOCK(${lockName}, 30) AS acquired`;
    const acquiredVal = lockRows?.[0]?.acquired;
    const acquired = acquiredVal === 1n || acquiredVal === 1 || acquiredVal === BigInt(1);
    if (!acquired) {
      const retry = await findCompletedIdempotentSalePut(opId);
      if (retry?.response_snapshot) {
        if (retry.payload_fingerprint !== fingerprint) {
          return { mode: 'reject', error: 'client_operation_id was already used with a different payload.', status: 409 };
        }
        return { mode: 'cached', body: retry.response_snapshot };
      }
      return { mode: 'reject', error: 'Could not acquire idempotency lock; retry shortly.', status: 503 };
    }

    const afterLock = await findCompletedIdempotentSalePut(opId);
    if (afterLock?.response_snapshot) {
      await releaseSalePutIdempotencyLock(lockName);
      if (afterLock.payload_fingerprint !== fingerprint) {
        return { mode: 'reject', error: 'client_operation_id was already used with a different payload.', status: 409 };
      }
      return { mode: 'cached', body: afterLock.response_snapshot };
    }

    return { mode: 'proceed', lockName, fingerprint };
  }

  async function claimSalePutIdempotencyInTransaction(tx, {
    clientOperationId,
    saleId,
    fingerprint,
    branchId,
  }) {
    const opId = String(clientOperationId || '').trim();
    if (!opId) return null;

    const existing = await tx.salePutIdempotency.findUnique({
      where: { client_operation_id: opId },
    });

    if (existing?.response_snapshot) {
      if (existing.payload_fingerprint !== fingerprint) {
        throw new SalePutIdempotencyError('client_operation_id was already used with a different payload.', 409);
      }
      if (normalizeSaleId(existing.sale_id) !== normalizeSaleId(saleId)) {
        throw new SalePutIdempotencyError('client_operation_id is already tied to a different sale.', 409);
      }
      return { cached: true, body: existing.response_snapshot };
    }

    if (existing && !existing.response_snapshot) {
      throw new SalePutIdempotencyError('Sale update already in progress for this operation.', 503);
    }

    try {
      await tx.salePutIdempotency.create({
        data: {
          client_operation_id: opId,
          sale_id: normalizeSaleId(saleId),
          payload_fingerprint: fingerprint,
          response_snapshot: null,
          branch_id: branchId ?? null,
        },
      });
    } catch (e) {
      if (e?.code === 'P2002') {
        const again = await tx.salePutIdempotency.findUnique({ where: { client_operation_id: opId } });
        if (again?.response_snapshot) {
          if (again.payload_fingerprint !== fingerprint) {
            throw new SalePutIdempotencyError('client_operation_id was already used with a different payload.', 409);
          }
          return { cached: true, body: again.response_snapshot };
        }
        throw new SalePutIdempotencyError('Sale update already in progress for this operation.', 503);
      }
      throw e;
    }

    return null;
  }

  async function completeSalePutIdempotencyInTransaction(tx, clientOperationId, responseSnapshot) {
    const opId = String(clientOperationId || '').trim();
    if (!opId) return;

    await tx.salePutIdempotency.update({
      where: { client_operation_id: opId },
      data: {
        response_snapshot: responseSnapshot,
        completed_at: new Date(),
      },
    });
  }

  return {
    SalePutIdempotencyError,
    findCompletedIdempotentSalePut,
    findLegacyIdempotentSalePutResponse,
    releaseSalePutIdempotencyLock,
    resolveIdempotentSalePutOrAcquireLock,
    claimSalePutIdempotencyInTransaction,
    completeSalePutIdempotencyInTransaction,
  };
}