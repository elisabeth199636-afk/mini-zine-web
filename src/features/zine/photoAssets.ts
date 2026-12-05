import { getAsset, saveAsset } from "../../storage/db";
import type { AssetRecord } from "../../types/zine";
import { applyLutToImage } from "../filters/lutEngine";

const SUPPORTED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

const SUPPORTED_EXT_RE = /\.(jpe?g|png|webp)$/i;

export function isSupportedImageFile(file: File): boolean {
  if (file.type && SUPPORTED_MIME_TYPES.has(file.type.toLowerCase())) {
    return true;
  }
  return SUPPORTED_EXT_RE.test(file.name);
}

export function generateId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("图片解码失败，请确认文件未损坏且为 JPG/PNG/WebP 格式"));
    };
    img.src = url;
  });
}

export function resolvePublicAssetUrl(url: string): string {
  if (!url) return url;
  if (/^(https?:|data:|blob:)/i.test(url)) return url;
  const base = import.meta.env.BASE_URL || "/";
  if (base !== "/" && url.startsWith(base)) return url;
  const trimmed = url.startsWith("/") ? url.slice(1) : url;
  return `${base.endsWith("/") ? base : `${base}/`}${trimmed}`;
}

export function loadImageFromUrl(url: string): Promise<HTMLImageElement> {
  const resolved = resolvePublicAssetUrl(url);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`素材加载失败: ${resolved}`));
    img.src = resolved;
  });
}

function createThumbnailDataUrl(img: HTMLImageElement, maxSide = 220): string {
  const ratio = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * ratio));
  const h = Math.max(1, Math.round(img.naturalHeight * ratio));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL("image/jpeg", 0.78);
}

export async function ingestImageBlob(
  blob: Blob,
  zineId: string,
  source: "import" | "camera",
  name?: string
): Promise<AssetRecord> {
  const img = await loadImageFromBlob(blob);
  const thumbnailDataUrl = createThumbnailDataUrl(img, 240);
  const asset: AssetRecord = {
    id: generateId("ast"),
    zineId,
    type: "photo",
    blob,
    mimeType: blob.type || "image/jpeg",
    width: img.naturalWidth,
    height: img.naturalHeight,
    thumbnailDataUrl,
    source,
    createdAt: Date.now(),
    license: name ? `用户素材 (${name})` : "用户素材",
  };
  await saveAsset(asset);
  decodedImageCache.set(asset.id, img);
  return asset;
}

const decodedImageCache = new Map<string, HTMLImageElement>();
const filteredCanvasCache = new Map<string, HTMLCanvasElement>();
const staticAssetImageCache = new Map<string, Promise<HTMLImageElement>>();

export async function getDecodedAssetImage(assetId: string): Promise<HTMLImageElement | null> {
  const cached = decodedImageCache.get(assetId);
  if (cached) return cached;

  const record = await getAsset(assetId);
  if (!record) return null;

  const img = await loadImageFromBlob(record.blob);
  decodedImageCache.set(assetId, img);
  return img;
}

export async function getFilteredPhotoCanvas(
  assetId: string,
  filterId: string,
  maxDim?: number
): Promise<HTMLCanvasElement | null> {
  const key = `${assetId}:${filterId || "original"}:${maxDim ?? "full"}`;
  if (maxDim) {
    const cached = filteredCanvasCache.get(key);
    if (cached) return cached;
  }

  const img = await getDecodedAssetImage(assetId);
  if (!img) return null;

  const canvas = await applyLutToImage(img, filterId || "original", maxDim);
  if (maxDim) {
    // Keep cache bounded
    if (filteredCanvasCache.size > 48) {
      const firstKey = filteredCanvasCache.keys().next().value;
      if (firstKey) filteredCanvasCache.delete(firstKey);
    }
    filteredCanvasCache.set(key, canvas);
  }
  return canvas;
}

export function getCachedStaticAssetImage(url: string): Promise<HTMLImageElement> {
  const existing = staticAssetImageCache.get(url);
  if (existing) return existing;
  const p = loadImageFromUrl(url).catch((err) => {
    staticAssetImageCache.delete(url);
    throw err;
  });
  staticAssetImageCache.set(url, p);
  return p;
}

export function clearPhotoMemoryCacheForZine(assetIds: string[]) {
  const set = new Set(assetIds);
  for (const id of set) {
    decodedImageCache.delete(id);
  }
  for (const key of filteredCanvasCache.keys()) {
    const id = key.split(":")[0];
    if (set.has(id)) {
      filteredCanvasCache.delete(key);
    }
  }
}
