/** The small database of the browser (IndexedDB) where this app keeps things on the device. */
import type { Waiting } from './queue';

const NAME = 'haps-extraction';
/** Copies of what the screens need, by person. Taken away when signing out. */
const COPIES = 'copies';
/** Entries that are not sent yet, by person and window. Never taken away before they are sent. */
const WAITING = 'waiting';

let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(COPIES);
      request.result.createObjectStore(WAITING);
    };
    request.onsuccess = () => {
      // A newer version of the app in another window may need to change it.
      request.result.onversionchange = () => {
        request.result.close();
        opening = null;
      };
      resolve(request.result);
    };
    request.onerror = () => reject(request.error ?? new Error('Nothing can be kept on this device.'));
  }).catch((e: unknown) => {
    opening = null;
    throw e;
  });
  return opening;
}

async function run<T>(store: string, mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const request = work(tx.objectStore(store));
    // Done only when it is really written, not when it was asked for.
    tx.oncomplete = () => resolve(request ? request.result : undefined);
    tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('Nothing can be kept on this device.'));
  });
}

const of = (start: string) => IDBKeyRange.bound(start, `${start}\uffff`);

export const readCopy = <T>(person: string, name: string) => run<T>(COPIES, 'readonly', (s) => s.get(`${person}/${name}`) as IDBRequest<T>);
export const writeCopy = (person: string, name: string, value: unknown) => run(COPIES, 'readwrite', (s) => void s.put(value, `${person}/${name}`));

/** Takes the copies away: of everyone, or of everyone else. */
export async function clearCopies(except?: string): Promise<void> {
  const keys = (await run(COPIES, 'readonly', (s) => s.getAllKeys())) ?? [];
  await run(COPIES, 'readwrite', (s) => {
    for (const key of keys) if (!except || !String(key).startsWith(`${except}/`)) s.delete(key);
  });
}

/** Everything a person has waiting on this device, by the window that wrote it. */
export async function readWaiting(person: string): Promise<{ window: string; waiting: Waiting }[]> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const found: { window: string; waiting: Waiting }[] = [];
    const request = db.transaction(WAITING, 'readonly').objectStore(WAITING).openCursor(of(`${person}/`));
    request.onsuccess = () => {
      const at = request.result;
      if (!at) return resolve(found);
      found.push({ window: String(at.key).split('/')[1]!, waiting: at.value as Waiting });
      at.continue();
    };
    request.onerror = () => reject(request.error ?? new Error('Nothing can be read from this device.'));
  });
}

/** Writes and removes entries of one window, all or none. */
export const writeWaiting = (person: string, window: string, put: Waiting[], remove: string[]) =>
  run(WAITING, 'readwrite', (s) => {
    for (const w of put) s.put(w, `${person}/${window}/${w.key}`);
    for (const key of remove) s.delete(`${person}/${window}/${key}`);
  });
