import { ERPDatabaseSnapshot } from '../types/erp';

const DB_NAME = 'irfan_islamic_erp_db';
const DB_VERSION = 1;
const STORE_NAME = 'snapshots';
const PRIMARY_KEY = 'current_state_v1';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available in this browser environment.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open IndexedDB.'));
  });
}

export async function loadERPSnapshot(): Promise<ERPDatabaseSnapshot | null> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(PRIMARY_KEY);

    req.onsuccess = () => {
      resolve((req.result as ERPDatabaseSnapshot) || null);
    };
    req.onerror = () => reject(req.error || new Error('Failed to read from IndexedDB.'));
  });
}

export async function saveERPSnapshot(snapshot: ERPDatabaseSnapshot): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(snapshot, PRIMARY_KEY);

    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error || new Error('Failed to write snapshot to IndexedDB.'));
  });
}

export async function clearERPSnapshot(): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.delete(PRIMARY_KEY);

    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error || new Error('Failed to clear IndexedDB snapshot.'));
  });
}

export function validateBackupSnapshot(data: unknown): { valid: boolean; error?: string; snapshot?: ERPDatabaseSnapshot } {
  if (!data || typeof data !== 'object') {
    return { valid: false, error: 'Backup file is not a valid JSON object.' };
  }
  const candidate = data as Record<string, unknown>;
  const requiredArrays = [
    'customers',
    'products',
    'agreements',
    'payments',
    'cashBook',
    'supportThreads',
    'reminders',
    'staff',
    'auditLogs',
  ];
  for (const key of requiredArrays) {
    if (!Array.isArray(candidate[key])) {
      return { valid: false, error: `Missing or invalid "${key}" collection in backup file.` };
    }
  }
  if (!candidate.settings || typeof candidate.settings !== 'object') {
    return { valid: false, error: 'Missing "settings" configuration in backup file.' };
  }
  return { valid: true, snapshot: candidate as unknown as ERPDatabaseSnapshot };
}
