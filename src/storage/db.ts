import type { AssetRecord, Zine, ZinePage } from "../types/zine";
import { SCHEMA_VERSION } from "../types/zine";

const DB_NAME = "mini_zine_db";
const DB_VERSION = 1;

const STORE_ZINES = "zines";
const STORE_PAGES = "pages";
const STORE_ASSETS = "assets";

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_ZINES)) {
        const zines = db.createObjectStore(STORE_ZINES, { keyPath: "id" });
        zines.createIndex("updatedAt", "updatedAt", { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_PAGES)) {
        const pages = db.createObjectStore(STORE_PAGES, { keyPath: "id" });
        pages.createIndex("zineId", "zineId", { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_ASSETS)) {
        const assets = db.createObjectStore(STORE_ASSETS, { keyPath: "id" });
        assets.createIndex("zineId", "zineId", { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error("无法打开本地 IndexedDB 数据库"));
    };
  });
  return dbPromise;
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("本地存储事务写入失败"));
    tx.onabort = () => reject(tx.error ?? new Error("本地存储事务被中止"));
  });
}

function reqPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB 操作失败"));
  });
}

export async function listZines(): Promise<Zine[]> {
  const db = await openDb();
  const tx = db.transaction(STORE_ZINES, "readonly");
  const all = await reqPromise(tx.objectStore(STORE_ZINES).getAll());
  return (all as Zine[])
    .filter((z) => z.schemaVersion <= SCHEMA_VERSION + 10)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getZine(zineId: string): Promise<Zine | undefined> {
  const db = await openDb();
  const tx = db.transaction(STORE_ZINES, "readonly");
  const res = await reqPromise(tx.objectStore(STORE_ZINES).get(zineId));
  return res as Zine | undefined;
}

export async function getZinePages(zineId: string): Promise<ZinePage[]> {
  const db = await openDb();
  const tx = db.transaction(STORE_PAGES, "readonly");
  const idx = tx.objectStore(STORE_PAGES).index("zineId");
  const pages = (await reqPromise(idx.getAll(zineId))) as ZinePage[];
  return pages.sort((a, b) => a.index - b.index);
}

export async function createZineInDb(zine: Zine, pages: ZinePage[]): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([STORE_ZINES, STORE_PAGES], "readwrite");
  tx.objectStore(STORE_ZINES).put(zine);
  const pageStore = tx.objectStore(STORE_PAGES);
  for (const page of pages) {
    pageStore.put(page);
  }
  await txDone(tx);
}

export async function saveZineMeta(zine: Zine): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_ZINES, "readwrite");
  tx.objectStore(STORE_ZINES).put(zine);
  await txDone(tx);
}

export async function savePageAndTouchZine(
  page: ZinePage,
  zineId: string,
  updatedAt = Date.now()
): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([STORE_PAGES, STORE_ZINES], "readwrite");
  tx.objectStore(STORE_PAGES).put(page);
  const zineStore = tx.objectStore(STORE_ZINES);
  const existing = (await reqPromise(zineStore.get(zineId))) as Zine | undefined;
  if (existing) {
    zineStore.put({ ...existing, updatedAt });
  }
  await txDone(tx);
}

export async function saveMultiplePagesAndZine(
  pages: ZinePage[],
  zine: Zine
): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([STORE_PAGES, STORE_ZINES], "readwrite");
  const pageStore = tx.objectStore(STORE_PAGES);
  for (const p of pages) {
    pageStore.put(p);
  }
  tx.objectStore(STORE_ZINES).put(zine);
  await txDone(tx);
}

export async function deleteZineFromDb(zineId: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([STORE_ZINES, STORE_PAGES, STORE_ASSETS], "readwrite");
  tx.objectStore(STORE_ZINES).delete(zineId);

  const pageStore = tx.objectStore(STORE_PAGES);
  const pageKeys = await reqPromise(pageStore.index("zineId").getAllKeys(zineId));
  for (const k of pageKeys) pageStore.delete(k);

  const assetStore = tx.objectStore(STORE_ASSETS);
  const assetKeys = await reqPromise(assetStore.index("zineId").getAllKeys(zineId));
  for (const k of assetKeys) assetStore.delete(k);

  await txDone(tx);
}

export async function saveAsset(asset: AssetRecord): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_ASSETS, "readwrite");
  tx.objectStore(STORE_ASSETS).put(asset);
  await txDone(tx);
}

export async function deleteAssetFromDb(assetId: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_ASSETS, "readwrite");
  tx.objectStore(STORE_ASSETS).delete(assetId);
  await txDone(tx);
}

export async function getAsset(assetId: string): Promise<AssetRecord | undefined> {
  const db = await openDb();
  const tx = db.transaction(STORE_ASSETS, "readonly");
  const res = await reqPromise(tx.objectStore(STORE_ASSETS).get(assetId));
  return res as AssetRecord | undefined;
}

export async function getZineAssets(zineId: string): Promise<AssetRecord[]> {
  const db = await openDb();
  const tx = db.transaction(STORE_ASSETS, "readonly");
  const res = await reqPromise(tx.objectStore(STORE_ASSETS).index("zineId").getAll(zineId));
  return res as AssetRecord[];
}

export async function estimateStorageUsage(): Promise<{
  usageBytes: number;
  quotaBytes: number;
  persisted: boolean;
}> {
  let usageBytes = 0;
  let quotaBytes = 0;
  let persisted = false;
  try {
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      usageBytes = est.usage ?? 0;
      quotaBytes = est.quota ?? 0;
    }
    if (navigator.storage?.persisted) {
      persisted = await navigator.storage.persisted();
    }
  } catch {
    // Ignore storage estimate errors in restricted contexts
  }
  return { usageBytes, quotaBytes, persisted };
}
