import { DEFAULT_INVENTORY_STARTER, DEFAULT_SETTINGS, LedgerData } from '../types';

const LOCAL_DATA_KEY = 'legder_local_data_v1';
const STORAGE_MODE_KEY = 'legder_storage_mode';

export type StorageMode = 'none' | 'local' | 'sheets';

export function getSavedStorageMode(): StorageMode {
  try {
    const val = localStorage.getItem(STORAGE_MODE_KEY);
    if (val === 'local' || val === 'sheets') return val;
    return 'none';
  } catch {
    return 'none';
  }
}

export function setSavedStorageMode(mode: StorageMode) {
  try {
    localStorage.setItem(STORAGE_MODE_KEY, mode);
  } catch {
    // ignore storage quota errors
  }
}

export function createStarterLocalData(): LedgerData {
  return {
    entries: [],
    inventory: DEFAULT_INVENTORY_STARTER.map((i) => ({ ...i })),
    customers: [],
    settings: { ...DEFAULT_SETTINGS },
    auditLog: [
      {
        timestamp: new Date().toISOString(),
        userEmail: 'Local Device',
        action: 'INIT_LOCAL',
        recordId: 'DEVICE',
        summary: 'Started offline phone storage (no hosting needed)',
      },
    ],
  };
}

export function loadLocalLedgerData(): LedgerData {
  try {
    const raw = localStorage.getItem(LOCAL_DATA_KEY);
    if (!raw) {
      const starter = createStarterLocalData();
      saveLocalLedgerData(starter);
      return starter;
    }
    const parsed = JSON.parse(raw) as Partial<LedgerData>;
    return {
      entries: Array.isArray(parsed.entries) ? parsed.entries : [],
      inventory:
        Array.isArray(parsed.inventory) && parsed.inventory.length > 0
          ? parsed.inventory
          : DEFAULT_INVENTORY_STARTER.map((i) => ({ ...i })),
      customers: Array.isArray(parsed.customers) ? parsed.customers : [],
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
      auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog : [],
    };
  } catch {
    return createStarterLocalData();
  }
}

export function saveLocalLedgerData(data: LedgerData): void {
  try {
    localStorage.setItem(LOCAL_DATA_KEY, JSON.stringify(data));
  } catch {
    // ignore quota issues
  }
}
