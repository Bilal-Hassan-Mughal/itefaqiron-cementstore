import prisma from '@/lib/prisma';
import { salePutPayloadFingerprint } from './sale-put-fingerprint.js';
import { createSalePutIdempotencyApi, SalePutIdempotencyError } from './sale-put-idempotency-factory.js';

const {
  findCompletedIdempotentSalePut,
  findLegacyIdempotentSalePutResponse,
  releaseSalePutIdempotencyLock,
  resolveIdempotentSalePutOrAcquireLock,
  claimSalePutIdempotencyInTransaction,
  completeSalePutIdempotencyInTransaction,
} = createSalePutIdempotencyApi(prisma);

export {
  SalePutIdempotencyError,
  salePutPayloadFingerprint,
  findCompletedIdempotentSalePut,
  findLegacyIdempotentSalePutResponse,
  releaseSalePutIdempotencyLock,
  resolveIdempotentSalePutOrAcquireLock,
  claimSalePutIdempotencyInTransaction,
  completeSalePutIdempotencyInTransaction,
};