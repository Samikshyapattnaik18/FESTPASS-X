import type {
  OfflineCachedPass,
  OfflinePendingScan,
  OfflineSyncItemResult,
  ScanVerificationResult,
  Workshop,
} from '../types';

const DB_NAME = 'festpass_x_offline_v1';
const DB_VERSION = 1;

const STORE_PASSES = 'cachedPasses';
const STORE_WORKSHOPS = 'cachedWorkshops';
const STORE_SCANS = 'pendingScans';
const STORE_META = 'meta';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not supported in this browser environment.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PASSES)) {
        db.createObjectStore(STORE_PASSES, { keyPath: 'passToken' });
      }
      if (!db.objectStoreNames.contains(STORE_WORKSHOPS)) {
        db.createObjectStore(STORE_WORKSHOPS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_SCANS)) {
        db.createObjectStore(STORE_SCANS, { keyPath: 'scanId' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB.'));
  });
}

function generateOfflineScanId(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return `OFF-${Date.now().toString(36).toUpperCase()}-${hex}`;
}

export interface OfflineCacheStats {
  cachedPassCount: number;
  cachedWorkshopCount: number;
  pendingCount: number;
  syncedCount: number;
  conflictCount: number;
  lastCacheSyncAt: string | null;
}

export async function saveOfflineCache(
  passes: OfflineCachedPass[],
  workshops: Workshop[],
  generatedAt: string
): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_PASSES, STORE_WORKSHOPS, STORE_META], 'readwrite');
    const passStore = tx.objectStore(STORE_PASSES);
    const workshopStore = tx.objectStore(STORE_WORKSHOPS);
    const metaStore = tx.objectStore(STORE_META);

    passStore.clear();
    for (const p of passes) {
      passStore.put(p);
    }

    workshopStore.clear();
    for (const w of workshops) {
      workshopStore.put(w);
    }

    metaStore.put({ key: 'lastCacheSyncAt', value: generatedAt });

    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Failed to write offline cache.'));
    };
  });
}

export async function getCachedWorkshops(): Promise<Workshop[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_WORKSHOPS], 'readonly');
    const req = tx.objectStore(STORE_WORKSHOPS).getAll();
    req.onsuccess = () => {
      db.close();
      resolve((req.result as Workshop[]) || []);
    };
    req.onerror = () => {
      db.close();
      reject(req.error);
    };
  });
}

export async function getCachedPasses(): Promise<OfflineCachedPass[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_PASSES], 'readonly');
    const req = tx.objectStore(STORE_PASSES).getAll();
    req.onsuccess = () => {
      db.close();
      resolve((req.result as OfflineCachedPass[]) || []);
    };
    req.onerror = () => {
      db.close();
      reject(req.error);
    };
  });
}

export async function listOfflineScans(): Promise<OfflinePendingScan[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_SCANS], 'readonly');
    const req = tx.objectStore(STORE_SCANS).getAll();
    req.onsuccess = () => {
      db.close();
      const rows = (req.result as OfflinePendingScan[]) || [];
      rows.sort((a, b) => new Date(b.scannedAt).getTime() - new Date(a.scannedAt).getTime());
      resolve(rows);
    };
    req.onerror = () => {
      db.close();
      reject(req.error);
    };
  });
}

export async function getOfflineCacheStats(): Promise<OfflineCacheStats> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(
      [STORE_PASSES, STORE_WORKSHOPS, STORE_SCANS, STORE_META],
      'readonly'
    );
    const passCountReq = tx.objectStore(STORE_PASSES).count();
    const workshopCountReq = tx.objectStore(STORE_WORKSHOPS).count();
    const scansReq = tx.objectStore(STORE_SCANS).getAll();
    const metaReq = tx.objectStore(STORE_META).get('lastCacheSyncAt');

    tx.oncomplete = () => {
      const scans = (scansReq.result as OfflinePendingScan[]) || [];
      const pendingCount = scans.filter((s) => s.syncState === 'pending').length;
      const syncedCount = scans.filter((s) => s.syncState === 'synced').length;
      const conflictCount = scans.filter((s) => s.syncState === 'conflict').length;
      const metaVal = metaReq.result as { key: string; value: string } | undefined;
      db.close();
      resolve({
        cachedPassCount: passCountReq.result,
        cachedWorkshopCount: workshopCountReq.result,
        pendingCount,
        syncedCount,
        conflictCount,
        lastCacheSyncAt: metaVal?.value ?? null,
      });
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function verifyAndQueueOfflineScan(input: {
  passToken: string;
  workshopId: string;
  workshopTitle: string;
  gateId: string;
}): Promise<ScanVerificationResult> {
  const cleanToken = input.passToken.trim().toUpperCase();
  const gateId = input.gateId.trim().toUpperCase();
  const scannedAt = new Date().toISOString();
  const scanId = generateOfflineScanId();

  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_PASSES, STORE_SCANS], 'readwrite');
    const passStore = tx.objectStore(STORE_PASSES);
    const scanStore = tx.objectStore(STORE_SCANS);

    const passReq = passStore.get(cleanToken);
    const allScansReq = scanStore.getAll();

    let result: ScanVerificationResult | null = null;

    passReq.onsuccess = () => {
      allScansReq.onsuccess = () => {
        const cachedPass = passReq.result as OfflineCachedPass | undefined;
        const existingScans = (allScansReq.result as OfflinePendingScan[]) || [];

        if (!cachedPass) {
          result = {
            accepted: false,
            outcome: 'invalid',
            message:
              'Pass not found in local IndexedDB cache. Refresh offline cache while online or verify pass token.',
            gateId,
            timestamp: scannedAt,
            mode: 'offline',
            scanId,
            workshopTitle: input.workshopTitle,
          };
          return;
        }

        if (!cachedPass.workshopIds.includes(input.workshopId)) {
          result = {
            accepted: false,
            outcome: 'wrong_workshop',
            message: `${cachedPass.studentName} is not registered for ${input.workshopTitle} (offline cache).`,
            gateId,
            timestamp: scannedAt,
            mode: 'offline',
            scanId,
            studentName: cachedPass.studentName,
            rollNumber: cachedPass.rollNumber,
            college: cachedPass.college,
            workshopTitle: input.workshopTitle,
          };
          return;
        }

        // Check if already checked in on server when cache was downloaded
        if (cachedPass.checkedInWorkshopIds.includes(input.workshopId)) {
          result = {
            accepted: false,
            outcome: 'duplicate',
            message: `Local duplicate blocked: ${cachedPass.studentName} already checked in prior to offline snapshot.`,
            gateId,
            timestamp: scannedAt,
            mode: 'offline',
            scanId,
            studentName: cachedPass.studentName,
            rollNumber: cachedPass.rollNumber,
            college: cachedPass.college,
            workshopTitle: input.workshopTitle,
          };
          return;
        }

        // Check if already queued locally in IndexedDB pendingScans
        const localDuplicate = existingScans.find(
          (s) =>
            s.passToken === cleanToken &&
            s.workshopId === input.workshopId &&
            s.syncState !== 'conflict'
        );

        if (localDuplicate) {
          result = {
            accepted: false,
            outcome: 'duplicate',
            message: `Local duplicate prevented: ${cachedPass.studentName} already scanned offline at ${localDuplicate.gateId} (Scan ID ${localDuplicate.scanId}).`,
            gateId,
            timestamp: scannedAt,
            mode: 'offline',
            scanId,
            studentName: cachedPass.studentName,
            rollNumber: cachedPass.rollNumber,
            college: cachedPass.college,
            workshopTitle: input.workshopTitle,
            alreadyCheckedInAt: localDuplicate.scannedAt,
          };
          return;
        }

        const pendingScan: OfflinePendingScan = {
          scanId,
          passToken: cleanToken,
          workshopId: input.workshopId,
          workshopTitle: input.workshopTitle,
          gateId,
          scannedAt,
          studentName: cachedPass.studentName,
          rollNumber: cachedPass.rollNumber,
          localVerdict: 'pending_valid',
          syncState: 'pending',
        };

        scanStore.put(pendingScan);

        result = {
          accepted: true,
          outcome: 'valid',
          message:
            'Queued offline in IndexedDB (Pending Online Verification). Will reconcile with server when connectivity returns.',
          gateId,
          timestamp: scannedAt,
          mode: 'offline',
          scanId,
          studentName: cachedPass.studentName,
          rollNumber: cachedPass.rollNumber,
          college: cachedPass.college,
          workshopTitle: input.workshopTitle,
        };
      };
    };

    tx.oncomplete = () => {
      db.close();
      if (result) {
        resolve(result);
      } else {
        reject(new Error('Offline verification did not produce a result.'));
      }
    };

    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('IndexedDB transaction failed.'));
    };
  });
}

export async function applyOfflineSyncResults(results: OfflineSyncItemResult[]): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_SCANS, STORE_PASSES], 'readwrite');
    const scanStore = tx.objectStore(STORE_SCANS);
    const passStore = tx.objectStore(STORE_PASSES);

    for (const item of results) {
      const scanReq = scanStore.get(item.scanId);
      scanReq.onsuccess = () => {
        const existing = scanReq.result as OfflinePendingScan | undefined;
        if (!existing) return;
        const updated: OfflinePendingScan = {
          ...existing,
          syncState: item.accepted ? 'synced' : 'conflict',
          syncMessage: item.message,
          syncedAt: item.resolvedAt,
        };
        scanStore.put(updated);
      };

      if (item.accepted) {
        const passReq = passStore.get(item.passToken);
        passReq.onsuccess = () => {
          const pass = passReq.result as OfflineCachedPass | undefined;
          if (!pass) return;
          if (!pass.checkedInWorkshopIds.includes(item.workshopId)) {
            passStore.put({
              ...pass,
              checkedInWorkshopIds: [...pass.checkedInWorkshopIds, item.workshopId],
            });
          }
        };
      }
    }

    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function clearResolvedOfflineScans(): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_SCANS], 'readwrite');
    const scanStore = tx.objectStore(STORE_SCANS);
    const allReq = scanStore.getAll();
    allReq.onsuccess = () => {
      const rows = (allReq.result as OfflinePendingScan[]) || [];
      for (const row of rows) {
        if (row.syncState !== 'pending') {
          scanStore.delete(row.scanId);
        }
      }
    };
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}
