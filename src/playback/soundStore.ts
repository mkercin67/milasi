// SPDX-License-Identifier: GPL-3.0-or-later
import { DEFAULT_SOUND_SOURCE, parseSoundSource, type SoundSource } from './soundSource';

/** The least of `localStorage` that is needed, so tests can pass a plain object. */
export interface SettingStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const SOUND_SOURCE_KEY = 'milasi.soundSource';

/** Reads the remembered sound source; a missing, unreadable or invalid value gives the standard sound. */
export function readSoundSource(storage: SettingStorage | undefined): SoundSource {
  try {
    const raw = storage?.getItem(SOUND_SOURCE_KEY);
    return raw ? parseSoundSource(JSON.parse(raw)) : DEFAULT_SOUND_SOURCE;
  } catch {
    return DEFAULT_SOUND_SOURCE;
  }
}

export function writeSoundSource(storage: SettingStorage | undefined, source: SoundSource): void {
  try {
    storage?.setItem(SOUND_SOURCE_KEY, JSON.stringify(source));
  } catch {
    /* storage may be full or forbidden: the choice then lasts until the page is closed */
  }
}

/** Above this size the user is warned before a SoundFont is loaded (D6 of the design note). */
export const LARGE_SOUND_FONT_BYTES = 100 * 1024 * 1024;

/** True when the bytes begin like a SoundFont 2/3 (`sfbk`) or a DLS (`DLS `) file. */
export function looksLikeSoundFont(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false;
  const text = (from: number): string => String.fromCharCode(bytes[from], bytes[from + 1], bytes[from + 2], bytes[from + 3]);
  return text(0) === 'RIFF' && (text(8) === 'sfbk' || text(8) === 'DLS ');
}

/** A SoundFont the user chose: its file name and its bytes. */
export interface StoredSoundFont {
  name: string;
  data: ArrayBuffer;
}

/** Where the user's own SoundFont is kept (in the browser only; it is never uploaded). */
export interface SoundFontStore {
  save(file: StoredSoundFont): Promise<void>;
  load(): Promise<StoredSoundFont | undefined>;
  remove(): Promise<void>;
}

const DB_NAME = 'milasi';
const STORE_NAME = 'soundfont';
const RECORD_KEY = 'custom';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB could not be opened'));
  });
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = action(db.transaction(STORE_NAME, mode).objectStore(STORE_NAME));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('IndexedDB failed'));
    });
  } finally {
    db.close();
  }
}

/** The store used by the app: one record in IndexedDB. */
export const indexedDbSoundFontStore: SoundFontStore = {
  async save(file) {
    await run('readwrite', (s) => s.put({ name: file.name, data: file.data }, RECORD_KEY));
  },
  async load() {
    const record = await run<{ name?: unknown; data?: unknown } | undefined>('readonly', (s) => s.get(RECORD_KEY));
    if (record && typeof record.name === 'string' && record.data instanceof ArrayBuffer) return { name: record.name, data: record.data };
    return undefined;
  },
  async remove() {
    await run('readwrite', (s) => s.delete(RECORD_KEY));
  },
};
