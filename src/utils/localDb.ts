import type { OrderRecord, ProductItem, StoreStats, TopupRequest, UserProfile } from '../types';

const MEDIA_DB_NAME = 'tg_store_media_db';
const MEDIA_STORE_NAME = 'images';
const WALLET_STORE_NAME = 'wallet_db';
const APP_DB_STORE_NAME = 'app_db';
const MEDIA_DB_VERSION = 3;

export type MediaKey = 'wallpaper' | 'login_bg' | 'shop_logo';

function openMediaDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(MEDIA_DB_NAME, MEDIA_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(MEDIA_STORE_NAME)) {
          db.createObjectStore(MEDIA_STORE_NAME);
        }
        if (!db.objectStoreNames.contains(WALLET_STORE_NAME)) {
          db.createObjectStore(WALLET_STORE_NAME);
        }
        if (!db.objectStoreNames.contains(APP_DB_STORE_NAME)) {
          db.createObjectStore(APP_DB_STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveAppDbSnapshot(snapshot: unknown): Promise<boolean> {
  const db = await openMediaDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(APP_DB_STORE_NAME, 'readwrite');
      tx.objectStore(APP_DB_STORE_NAME).put(snapshot, 'full_state');
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function loadAppDbSnapshot<T>(): Promise<T | null> {
  const db = await openMediaDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(APP_DB_STORE_NAME, 'readonly');
      const req = tx.objectStore(APP_DB_STORE_NAME).get('full_state');
      req.onsuccess = () => {
        const val = req.result ? (req.result as T) : null;
        db.close();
        resolve(val);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function saveWalletDbSnapshot(snapshot: unknown): Promise<boolean> {
  const db = await openMediaDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(WALLET_STORE_NAME, 'readwrite');
      tx.objectStore(WALLET_STORE_NAME).put(snapshot, 'wallet_state');
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function loadWalletDbSnapshot<T>(): Promise<T | null> {
  const db = await openMediaDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(WALLET_STORE_NAME, 'readonly');
      const req = tx.objectStore(WALLET_STORE_NAME).get('wallet_state');
      req.onsuccess = () => {
        const val = req.result ? (req.result as T) : null;
        db.close();
        resolve(val);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

/**
 * Stores large image data URLs in IndexedDB so localStorage remains tiny and fast.
 */
export async function saveMediaImage(key: MediaKey, dataUrl: string): Promise<boolean> {
  const db = await openMediaDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite');
      const store = tx.objectStore(MEDIA_STORE_NAME);
      if (!dataUrl) {
        store.delete(key);
      } else {
        store.put(dataUrl, key);
      }
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function loadMediaImage(key: MediaKey): Promise<string | null> {
  const db = await openMediaDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(MEDIA_STORE_NAME, 'readonly');
      const req = tx.objectStore(MEDIA_STORE_NAME).get(key);
      req.onsuccess = () => {
        const val = typeof req.result === 'string' ? req.result : null;
        db.close();
        resolve(val);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export interface StoreBackupPayload {
  version: number;
  exportedAt: string;
  products: ProductItem[];
  orders: OrderRecord[];
  topupRequests: TopupRequest[];
  stats: StoreStats;
  userProfile: Partial<UserProfile>;
}

export function buildStoreBackup(input: {
  products: ProductItem[];
  orders: OrderRecord[];
  topupRequests: TopupRequest[];
  stats: StoreStats;
  userProfile: UserProfile;
}): StoreBackupPayload {
  // Exclude large base64 images from compact JSON backups
  const cleanProfile = { ...input.userProfile };
  if (cleanProfile.wallpaperImageUrl?.startsWith('data:')) {
    cleanProfile.wallpaperImageUrl = '';
  }
  if (cleanProfile.loginBgImageUrl?.startsWith('data:')) {
    cleanProfile.loginBgImageUrl = '';
  }
  if (cleanProfile.storeLogoImageUrl?.startsWith('data:')) {
    cleanProfile.storeLogoImageUrl = '';
  }
  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    products: input.products,
    orders: input.orders,
    topupRequests: input.topupRequests,
    stats: input.stats,
    userProfile: cleanProfile,
  };
}

export function parseStoreBackup(rawJson: string): StoreBackupPayload | null {
  try {
    const parsed = JSON.parse(rawJson) as Partial<StoreBackupPayload>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (!Array.isArray(parsed.products) || !Array.isArray(parsed.orders)) return null;
    if (!parsed.stats || typeof parsed.stats !== 'object') return null;
    return {
      version: typeof parsed.version === 'number' ? parsed.version : 1,
      exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
      products: parsed.products,
      orders: parsed.orders,
      topupRequests: Array.isArray(parsed.topupRequests) ? parsed.topupRequests : [],
      stats: parsed.stats as StoreStats,
      userProfile: (parsed.userProfile ?? {}) as StoreBackupPayload['userProfile'],
    };
  } catch {
    return null;
  }
}

export function stripDataUrlForStorage(url?: string): string {
  if (!url) return '';
  return url.startsWith('data:') ? '' : url;
}

/**
 * Compresses a user-selected image file to a fast, lightweight JPEG data URL.
 */
export function compressImageFile(file: File, maxSide = 1080, quality = 0.78): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('INVALID_IMAGE_TYPE'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('READ_FAILED'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('DECODE_FAILED'));
      img.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const cw = Math.max(1, Math.round(img.width * scale));
        const ch = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('CANVAS_UNAVAILABLE'));
          return;
        }
        ctx.drawImage(img, 0, 0, cw, ch);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      } else {
        reject(new Error('INVALID_DATA'));
      }
    };
    reader.readAsDataURL(file);
  });
}
