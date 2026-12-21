import { LOADING_CONFIG } from "../constants/loading.js";

// Opens an IndexedDB database with blocked/versionchange protection and a bounded timeout so blocked browser locks never hang startup.
export const openIndexedDatabase = (name: string, version: number, upgrade?: (database: IDBDatabase) => void): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    let settled = false;
    const finish = (action: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      action();
    };
    const timeoutId = setTimeout(() => {
      finish(() => reject(new Error(`IndexedDB open timed out: ${name}`)));
    }, LOADING_CONFIG.IDB_OPEN_TIMEOUT_MS);

    try {
      const request = indexedDB.open(name, version);
      request.onupgradeneeded = () => upgrade?.(request.result);
      request.onblocked = () => {
        finish(() => reject(new Error(`IndexedDB open blocked: ${name}`)));
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          try {
            db.close();
          } catch {}
        };
        finish(() => resolve(db));
      };
      request.onerror = () => {
        finish(() => reject(request.error ?? new Error(`IndexedDB open failed: ${name}`)));
      };
    } catch (error) {
      finish(() => reject(error));
    }
  });
