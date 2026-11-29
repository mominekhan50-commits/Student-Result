import { SEED_DATABASE } from '../data/seedData';
import { ResultDatabase } from '../types/result';

const DB_NAME = 'student_result_pro_idb';
const DB_VERSION = 1;
const STORE_NAME = 'app_state';
const RECORD_KEY = 'primary_db';
const PENDING_SYNC_KEY = 'student_result_pending_sync';
const LS_FALLBACK_KEY = 'student_result_pro_fallback_v1';

export function normalizeDatabase(raw: Partial<ResultDatabase> | null | undefined): ResultDatabase {
  if (!raw) return SEED_DATABASE;
  return {
    institution: {
      ...SEED_DATABASE.institution,
      ...(raw.institution || {}),
      smsSettings: {
        ...SEED_DATABASE.institution.smsSettings!,
        ...(raw.institution?.smsSettings || {}),
      },
    },
    platform: {
      ...SEED_DATABASE.platform,
      ...(raw.platform || {}),
      plans: Array.isArray(raw.platform?.plans) && raw.platform.plans.length > 0
        ? raw.platform.plans
        : SEED_DATABASE.platform.plans,
      paymentMethods:
        Array.isArray(raw.platform?.paymentMethods) && raw.platform.paymentMethods.length > 0
          ? raw.platform.paymentMethods
          : SEED_DATABASE.platform.paymentMethods,
      orders: Array.isArray(raw.platform?.orders)
        ? raw.platform.orders
        : SEED_DATABASE.platform.orders,
    },
    teachers: Array.isArray(raw.teachers) ? raw.teachers : SEED_DATABASE.teachers,
    classes:
      Array.isArray(raw.classes) && raw.classes.length > 0
        ? raw.classes
        : SEED_DATABASE.classes,
    exams:
      Array.isArray(raw.exams) && raw.exams.length > 0
        ? raw.exams
        : SEED_DATABASE.exams,
    students:
      Array.isArray(raw.students) && raw.students.length > 0
        ? raw.students
        : SEED_DATABASE.students,
    examMarks:
      Array.isArray(raw.examMarks)
        ? raw.examMarks
        : SEED_DATABASE.examMarks,
    smsLogs: Array.isArray(raw.smsLogs) ? raw.smsLogs : [],
    lastModified: raw.lastModified || new Date().toISOString(),
  };
}

function openIDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function readLocalDatabase(): Promise<ResultDatabase | null> {
  try {
    const db = await openIDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(RECORD_KEY);
      req.onsuccess = () => {
        const res = req.result as Partial<ResultDatabase> | undefined;
        resolve(res ? normalizeDatabase(res) : null);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(LS_FALLBACK_KEY);
      return raw ? normalizeDatabase(JSON.parse(raw) as Partial<ResultDatabase>) : null;
    } catch {
      return null;
    }
  }
}

export async function writeLocalDatabase(data: ResultDatabase): Promise<void> {
  try {
    localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(data));
  } catch {
    // ignore quota errors
  }
  try {
    const db = await openIDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(data, RECORD_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // fallback already written
  }
}

export function setPendingSyncFlag(pending: boolean): void {
  try {
    localStorage.setItem(PENDING_SYNC_KEY, pending ? '1' : '0');
  } catch {
    // ignore
  }
}

export function getPendingSyncFlag(): boolean {
  try {
    return localStorage.getItem(PENDING_SYNC_KEY) === '1';
  } catch {
    return false;
  }
}

export async function bootstrapDatabase(): Promise<{
  data: ResultDatabase;
  source: 'server' | 'offline' | 'seed';
  pendingSync: boolean;
}> {
  const local = await readLocalDatabase();
  const hasPending = getPendingSyncFlag();

  if (local && hasPending) {
    if (navigator.onLine) {
      const pushed = await pushToServer(local);
      if (pushed) {
        setPendingSyncFlag(false);
        return { data: local, source: 'server', pendingSync: false };
      }
    }
    return { data: local, source: 'offline', pendingSync: true };
  }

  if (navigator.onLine) {
    try {
      const res = await fetch('/api/store', { cache: 'no-store' });
      if (res.ok) {
        const remote = normalizeDatabase((await res.json()) as Partial<ResultDatabase>);
        await writeLocalDatabase(remote);
        return { data: remote, source: 'server', pendingSync: false };
      }
    } catch {
      // fall through
    }
  }

  if (local) {
    return { data: local, source: 'offline', pendingSync: hasPending };
  }

  await writeLocalDatabase(SEED_DATABASE);
  return { data: SEED_DATABASE, source: 'seed', pendingSync: false };
}

export async function pushToServer(data: ResultDatabase): Promise<boolean> {
  if (!navigator.onLine) return false;
  try {
    const res = await fetch('/api/store', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function saveDatabaseOfflineFirst(data: ResultDatabase): Promise<{
  syncedToServer: boolean;
}> {
  const updated: ResultDatabase = {
    ...data,
    lastModified: new Date().toISOString(),
  };
  await writeLocalDatabase(updated);
  const pushed = await pushToServer(updated);
  setPendingSyncFlag(!pushed);
  return { syncedToServer: pushed };
}
