import type {
  AntibodyInventoryItem,
  CalibrationProfile,
  FluorophoreRecord,
  MicroscopeProfile,
  SpectraLabProject,
} from '@/types';

const DB_NAME = 'spectralab_local_db';
const DB_VERSION = 1;

export type StoreName =
  | 'projects'
  | 'microscopeProfiles'
  | 'customFluorophores'
  | 'antibodyInventory'
  | 'calibrations';

const ALL_STORES: StoreName[] = [
  'projects',
  'microscopeProfiles',
  'customFluorophores',
  'antibodyInventory',
  'calibrations',
];

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const store of ALL_STORES) {
          if (!db.objectStoreNames.contains(store)) {
            db.createObjectStore(store, { keyPath: 'id' });
          }
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function lsKey(store: StoreName): string {
  return `spectralab_fallback_${store}`;
}

export async function idbGetAll<T>(store: StoreName): Promise<T[]> {
  const db = await openDb();
  if (!db) {
    try {
      const raw = localStorage.getItem(lsKey(store));
      return raw ? (JSON.parse(raw) as T[]) : [];
    } catch {
      return [];
    }
  }
  return new Promise((resolve) => {
    const tx = db.transaction(store, 'readonly');
    const req = tx.objectStore(store).getAll();
    req.onsuccess = () => resolve((req.result as T[]) || []);
    req.onerror = () => resolve([]);
  });
}

export async function idbPut<T extends { id: string }>(store: StoreName, item: T): Promise<void> {
  const db = await openDb();
  if (!db) {
    const existing = await idbGetAll<T>(store);
    const next = [...existing.filter((x) => x.id !== item.id), item];
    try {
      localStorage.setItem(lsKey(store), JSON.stringify(next));
    } catch {
      // ignore storage quota errors in fallback mode
    }
    return;
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function idbDelete(store: StoreName, id: string): Promise<void> {
  const db = await openDb();
  if (!db) {
    const existing = await idbGetAll<{ id: string }>(store);
    try {
      localStorage.setItem(lsKey(store), JSON.stringify(existing.filter((x) => x.id !== id)));
    } catch {
      // ignore
    }
    return;
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export interface FullWorkspaceSnapshot {
  schemaVersion: string;
  exportedAt: string;
  project: SpectraLabProject;
  microscopeProfile: MicroscopeProfile;
  customFluorophores: FluorophoreRecord[];
  antibodyInventory: AntibodyInventoryItem[];
  calibrations: CalibrationProfile[];
}

export function serializeProjectSnapshot(snapshot: FullWorkspaceSnapshot): string {
  return JSON.stringify(snapshot, null, 2);
}

export function parseProjectSnapshot(rawJson: string): FullWorkspaceSnapshot {
  const parsed = JSON.parse(rawJson) as Partial<FullWorkspaceSnapshot>;
  if (!parsed || !parsed.project || !parsed.microscopeProfile) {
    throw new Error('Invalid SpectraLab project JSON: missing project or microscopeProfile.');
  }
  return {
    schemaVersion: parsed.schemaVersion || '0.1.0',
    exportedAt: parsed.exportedAt || new Date().toISOString(),
    project: parsed.project,
    microscopeProfile: parsed.microscopeProfile,
    customFluorophores: Array.isArray(parsed.customFluorophores) ? parsed.customFluorophores : [],
    antibodyInventory: Array.isArray(parsed.antibodyInventory) ? parsed.antibodyInventory : [],
    calibrations: Array.isArray(parsed.calibrations) ? parsed.calibrations : [],
  };
}
