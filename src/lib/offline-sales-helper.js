// Offline POS Sales Helper & Auto-Sync Engine
const STORAGE_KEY = 'OFFLINE_POS_SALES_QUEUE';
const SALE_CACHE_KEY = 'OFFLINE_SALE_DETAIL_CACHE';
const EDIT_SESSION_KEY = 'OFFLINE_SALE_EDIT_SESSION';
const SYNC_MUTEX_KEY = 'OFFLINE_SALES_SYNC_IN_FLIGHT';
const SYNC_MUTEX_TTL_MS = 120000;

function safeParse(json, fallback) {
  try {
    return json ? JSON.parse(json) : fallback;
  } catch {
    return fallback;
  }
}

function writeQueue(queue) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(queue));
}

function generateOfflineId() {
  return `OFFLINE-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
}

function generateClientOperationId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `cop-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

/**
 * @returns {Array}
 */
export function getOfflineSalesQueue() {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const queue = raw ? JSON.parse(raw) : [];
    return Array.isArray(queue) ? queue : [];
  } catch (e) {
    console.error('Error reading offline sales queue:', e);
    return [];
  }
}

function persistQueue(queue) {
  writeQueue(queue);
}

function upsertQueueItem(queue, item) {
  const idx = queue.findIndex((q) => q.offlineId === item.offlineId);
  if (idx >= 0) queue[idx] = item;
  else queue.push(item);
  return queue;
}

/**
 * Remove pending PUT operations for the same sale (one pending edit per sale).
 */
function dedupePendingEdits(queue, saleId) {
  if (saleId == null) return queue;
  const sid = Number(saleId);
  return queue.filter(
    (q) => !(q.operation === 'PUT' && Number(q.saleId) === sid && q.status !== 'synced')
  );
}

/**
 * Queue an offline sale create (POST) or update (PUT).
 */
export function saveOfflineSaleOperation({
  operation = 'POST',
  payload,
  saleId = null,
  clientOperationId = null,
}) {
  if (typeof window === 'undefined') return null;
  try {
    let queue = getOfflineSalesQueue();
    const offlineId = generateOfflineId();
    const op = operation === 'PUT' ? 'PUT' : 'POST';
    const copId = clientOperationId || generateClientOperationId();

    if (op === 'PUT') {
      if (saleId == null || !payload?.id) {
        console.error('Offline PUT requires saleId and payload.id');
        return null;
      }
      queue = dedupePendingEdits(queue, saleId);
    }

    const offlineItem = {
      offlineId,
      clientOperationId: copId,
      operation: op,
      saleId: op === 'PUT' ? Number(saleId) : null,
      status: 'pending',
      lastError: null,
      attempts: 0,
      timestamp: new Date().toISOString(),
      payload: {
        ...payload,
        client_operation_id: copId,
      },
    };

    queue.push(offlineItem);
    persistQueue(queue);
    console.log('📦 Sale queued offline:', offlineItem);
    return offlineItem;
  } catch (e) {
    console.error('Error saving sale offline:', e);
    return null;
  }
}

/** @deprecated Use saveOfflineSaleOperation — kept for backward compatibility (POST only). */
export function saveOfflineSale(payload) {
  const item = saveOfflineSaleOperation({ operation: 'POST', payload });
  return item?.offlineId ?? null;
}

export function updateOfflineQueueItem(offlineId, patch) {
  if (typeof window === 'undefined') return;
  const queue = getOfflineSalesQueue();
  const idx = queue.findIndex((q) => q.offlineId === offlineId);
  if (idx < 0) return;
  queue[idx] = { ...queue[idx], ...patch };
  persistQueue(queue);
}

export function removeOfflineSale(offlineId) {
  if (typeof window === 'undefined') return;
  try {
    const queue = getOfflineSalesQueue();
    const updated = queue.filter((item) => item.offlineId !== offlineId);
    persistQueue(updated);
  } catch (e) {
    console.error('Error removing offline sale:', e);
  }
}

export function countPendingOfflineSales() {
  return getOfflineSalesQueue().filter((q) => q.status !== 'synced').length;
}

/** Cache full sale payload for offline edit (only when loaded online). */
export function cacheSaleDetailForOffline(sale) {
  if (typeof window === 'undefined' || !sale?.sale_id) return;
  try {
    const map = safeParse(localStorage.getItem(SALE_CACHE_KEY), {});
    map[String(sale.sale_id)] = {
      cachedAt: new Date().toISOString(),
      sale,
    };
    localStorage.setItem(SALE_CACHE_KEY, JSON.stringify(map));
  } catch (e) {
    console.error('Error caching sale for offline:', e);
  }
}

export function getCachedSaleDetail(saleId) {
  if (typeof window === 'undefined' || saleId == null) return null;
  try {
    const map = safeParse(localStorage.getItem(SALE_CACHE_KEY), {});
    return map[String(saleId)]?.sale ?? null;
  } catch {
    return null;
  }
}

export function saveOfflineEditSession(session) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(EDIT_SESSION_KEY, JSON.stringify({ ...session, savedAt: new Date().toISOString() }));
  } catch (e) {
    console.error('Error saving offline edit session:', e);
  }
}

export function getOfflineEditSession() {
  if (typeof window === 'undefined') return null;
  return safeParse(localStorage.getItem(EDIT_SESSION_KEY), null);
}

export function clearOfflineEditSession() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(EDIT_SESSION_KEY);
}

function readSyncMutex() {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(SYNC_MUTEX_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    const ts = parseInt(raw, 10);
    return Number.isFinite(ts) ? { ts } : null;
  }
}

function isSyncMutexHeld() {
  const m = readSyncMutex();
  if (!m?.ts) return false;
  if (Date.now() - m.ts > SYNC_MUTEX_TTL_MS) {
    localStorage.removeItem(SYNC_MUTEX_KEY);
    return false;
  }
  return true;
}

function acquireSyncMutex() {
  if (typeof window === 'undefined') return false;
  if (isSyncMutexHeld()) return false;
  localStorage.setItem(SYNC_MUTEX_KEY, JSON.stringify({ ts: Date.now() }));
  return true;
}

function releaseSyncMutex() {
  if (typeof window === 'undefined') return;
  const m = readSyncMutex();
  if (!m) return;
  localStorage.removeItem(SYNC_MUTEX_KEY);
}

/**
 * Sync pending offline sales. PUT = edit only; never POST when operation is PUT.
 */
export async function syncOfflineSalesQueue(onItemSynced) {
  if (typeof window === 'undefined') {
    return { syncedCount: 0, failedCount: 0, remainingCount: 0, skipped: false };
  }

  if (!acquireSyncMutex()) {
    return {
      syncedCount: 0,
      failedCount: 0,
      remainingCount: countPendingOfflineSales(),
      skipped: true,
      reason: 'sync_in_progress',
    };
  }

  let syncedCount = 0;
  let failedCount = 0;

  try {
    const queue = getOfflineSalesQueue().filter((q) => q.status !== 'synced');
    if (!queue.length) {
      return { syncedCount: 0, failedCount: 0, remainingCount: 0, skipped: false };
    }

    console.log(`🔄 Syncing ${queue.length} offline sale operation(s)...`);

    for (const item of queue) {
      const live = getOfflineSalesQueue().find((q) => q.offlineId === item.offlineId);
      if (!live || live.status === 'synced') continue;
      if (live.status === 'syncing' && (live.attempts || 0) > (item.attempts || 0)) {
        continue;
      }

      const method = item.operation === 'PUT' ? 'PUT' : 'POST';
      updateOfflineQueueItem(item.offlineId, { status: 'syncing', attempts: (item.attempts || 0) + 1 });

      if (method === 'PUT') {
        const targetId = item.saleId ?? item.payload?.id;
        if (!targetId) {
          updateOfflineQueueItem(item.offlineId, {
            status: 'failed',
            lastError: 'Missing sale ID for offline edit — not converted to new sale.',
          });
          failedCount++;
          continue;
        }
      }

      try {
        const response = await fetch('/api/sales', {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(item.payload),
        });

        if (response.ok) {
          const result = await response.json();
          const resultSaleId = result.sale_id ?? result.id;

          if (method === 'PUT') {
            const expectedId = Number(item.saleId ?? item.payload?.id);
            if (Number(resultSaleId) !== expectedId) {
              updateOfflineQueueItem(item.offlineId, {
                status: 'failed',
                lastError: `Server returned sale #${resultSaleId} but expected #${expectedId}. Queue item kept.`,
              });
              failedCount++;
              continue;
            }
          }

          removeOfflineSale(item.offlineId);
          syncedCount++;
          if (onItemSynced) onItemSynced(result, item);
          continue;
        }

        const errBody = await response.json().catch(() => ({}));
        const errMsg = errBody.error || errBody.message || `HTTP ${response.status}`;

        if (response.status >= 400 && response.status < 500) {
          updateOfflineQueueItem(item.offlineId, { status: 'failed', lastError: errMsg });
          failedCount++;
          continue;
        }

        updateOfflineQueueItem(item.offlineId, { status: 'pending', lastError: errMsg });
        failedCount++;
        break;
      } catch (err) {
        console.warn(`Failed to sync offline item ${item.offlineId}:`, err);
        updateOfflineQueueItem(item.offlineId, {
          status: 'pending',
          lastError: err.message || 'Network error',
        });
        failedCount++;
        break;
      }
    }

    return {
      syncedCount,
      failedCount,
      remainingCount: countPendingOfflineSales(),
      skipped: false,
    };
  } finally {
    releaseSyncMutex();
  }
}