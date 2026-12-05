export const SCHEMA_VERSION = 1;
export const TEMPLATE_VERSION = "0.1.0-mvp";

export type AspectRatio = "4:3" | "1:1" | "3:4";

export type PageRole = "cover" | "inner" | "back";

export type PageStatus = "blank" | "edited";

export type LayerType = "decor" | "photoSlot" | "sticker" | "text";

export interface PhotoTransform {
  /** Offset relative to slot center in logical canvas px */
  offsetX: number;
  offsetY: number;
  /** Scale multiplier on top of cover-fit base scale (1 = cover-fit) */
  scale: number;
  /** Rotation in degrees inside the slot */
  rotation: number;
}

export interface BackgroundConfig {
  type: "solid" | "pattern" | "paper";
  color: string;
  patternId?: string;
  defaultColor: string;
  defaultPatternId?: string;
}

export interface BaseLayer {
  id: string;
  type: LayerType;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  zIndex: number;
  locked?: boolean;
}

export interface DecorLayer extends BaseLayer {
  type: "decor";
  shape: "rect" | "circle" | "line" | "svg";
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  cornerRadius?: number;
  assetUrl?: string;
}

export interface PhotoSlotLayer extends BaseLayer {
  type: "photoSlot";
  slotIndex: number;
  cornerRadius?: number;
  placeholderLabel?: string;
  /** Asset ID stored in IndexedDB */
  assetId?: string;
  photoTransform?: PhotoTransform;
  /** Filter ID ('original' or LUT id) */
  filterId?: string;
  /** Reserved for future intensity slider (v0.1.0 fixes at 1.0) */
  filterIntensity?: number;
}

export interface StickerLayer extends BaseLayer {
  type: "sticker";
  stickerId: string;
  assetUrl: string;
  format: "png" | "svg";
}

export interface TextLayer extends BaseLayer {
  type: "text";
  content: string;
  fontFamily: string;
  fontSize: number;
  color: string;
  align: "left" | "center" | "right";
  fontWeight: "normal" | "bold" | "900";
  letterSpacing?: number;
  lineHeight?: number;
}

export type ZineLayer = DecorLayer | PhotoSlotLayer | StickerLayer | TextLayer;

export interface ZinePage {
  id: string;
  zineId: string;
  index: number;
  role: PageRole;
  label: string;
  background: BackgroundConfig;
  layers: ZineLayer[];
  status: PageStatus;
  thumbnailDataUrl?: string;
  updatedAt: number;
}

export interface PhotoPoolItem {
  assetId: string;
  addedAt: number;
  source: "import" | "camera";
  filterId?: string;
  name?: string;
}

export interface Zine {
  id: string;
  name: string;
  aspectRatio: AspectRatio;
  templateId: string;
  templateVersion: string;
  pageIds: string[];
  photoPool: PhotoPoolItem[];
  createdAt: number;
  updatedAt: number;
  schemaVersion: number;
}

export interface AssetRecord {
  id: string;
  zineId: string;
  type: "photo";
  blob: Blob;
  mimeType: string;
  width: number;
  height: number;
  thumbnailDataUrl: string;
  source: "import" | "camera";
  createdAt: number;
  license?: string;
}

export type StickerCategory = "all" | "pixel" | "neon" | "label" | "badge" | "deco";

export interface StickerMeta {
  id: string;
  name: string;
  category: Exclude<StickerCategory, "all">;
  file: string;
  thumbnail: string;
  format: "png" | "svg";
  width: number;
  height: number;
  version: string;
  license: string;
}

export interface FilterMeta {
  id: string;
  name: string;
  description: string;
  file?: string;
  gridSize?: number;
  inputColorSpace?: string;
  license: string;
}

export interface BackgroundPreset {
  id: string;
  name: string;
  type: "solid" | "pattern" | "paper";
  color: string;
  patternId?: string;
  previewCss: string;
}

export interface AspectDimensions {
  ratio: AspectRatio;
  label: string;
  shortLabel: string;
  logicalWidth: number;
  logicalHeight: number;
  exportWidth: number;
  exportHeight: number;
  description: string;
}

export const ASPECT_SPECS: Record<AspectRatio, AspectDimensions> = {
  "4:3": {
    ratio: "4:3",
    label: "横版 4:3",
    shortLabel: "4:3 横版",
    logicalWidth: 1200,
    logicalHeight: 900,
    exportWidth: 2400,
    exportHeight: 1800,
    description: "适合横向风景、桌面摊开与故事跨页感",
  },
  "1:1": {
    ratio: "1:1",
    label: "正方形 1:1",
    shortLabel: "1:1 方形",
    logicalWidth: 1200,
    logicalHeight: 1200,
    exportWidth: 2400,
    exportHeight: 2400,
    description: "经典独立画册比例，均衡留白与拼贴",
  },
  "3:4": {
    ratio: "3:4",
    label: "偏竖版 3:4",
    shortLabel: "3:4 竖版",
    logicalWidth: 900,
    logicalHeight: 1200,
    exportWidth: 1800,
    exportHeight: 2400,
    description: "杂志单页感，贴合宠物与日常人像样板",
  },
};

export interface TemplatePageSpec {
  role: PageRole;
  label: string;
  background: BackgroundConfig;
  layers: Omit<ZineLayer, "id">[];
}

export interface TemplateSpec {
  id: string;
  name: string;
  aspectRatio: AspectRatio;
  version: string;
  sourceNote: string;
  logicalWidth: number;
  logicalHeight: number;
  pages: TemplatePageSpec[];
}
