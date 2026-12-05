import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Camera,
  Upload,
  Sparkles,
  Sticker,
  Palette,
  Type,
  Undo2,
  Redo2,
  Save,
  BookOpen,
  Download,
  Copy,
  Trash2,
  ArrowUp,
  ArrowDown,
  Maximize2,
  Crop,
  Move,
  RotateCcw,
  Layers,
  Image as ImageIcon,
  Lock,
  ZoomIn,
  ZoomOut,
  Check,
} from "lucide-react";
import { ASPECT_SPECS } from "../types/zine";
import type {
  AssetRecord,
  PhotoSlotLayer,
  StickerLayer,
  StickerMeta,
  TextLayer,
  Zine,
  ZineLayer,
  ZinePage,
} from "../types/zine";
import {
  BACKGROUND_COLORS,
  BACKGROUND_PRESETS,
  FILTERS_CATALOG,
  FONT_OPTIONS,
  MASTERGO_BG_SWATCHES,
  STICKERS_CATALOG,
  STICKER_CATEGORIES,
} from "../features/zine/assetsCatalog";
import { generateId, isSupportedImageFile, resolvePublicAssetUrl } from "../features/zine/photoAssets";
import { renderPageThumbnailDataUrl } from "../features/export/pageRenderer";
import { savePageAndTouchZine } from "../storage/db";
import { ZineCanvas } from "../features/editor/ZineCanvas";
import { Modal } from "../components/Modal";

type LeftToolTab = "photo" | "filter" | "sticker" | "background" | "text";

interface PageEditorPageProps {
  zine: Zine;
  pages: ZinePage[];
  activePageId: string;
  assets: AssetRecord[];
  onSwitchPage: (pageId: string) => void;
  onPageUpdated: (page: ZinePage, zineUpdatedAt?: number) => void;
  onApplyBackgroundToAllPages?: (color: string) => Promise<void>;
  onDeleteAsset?: (assetId: string) => Promise<void>;
  onImportFiles: (files: File[]) => Promise<AssetRecord[]>;
  onOpenCameraForSlot: (pageId: string, slotId?: string) => void;
  onOpenPreview: (pageIndex: number) => void;
  onOpenExport: (pageId: string) => void;
  onSaveAndExit: () => void;
  notify: (type: "info" | "success" | "warning" | "error", text: string) => void;
}

export const PageEditorPage: React.FC<PageEditorPageProps> = ({
  zine,
  pages,
  activePageId,
  assets,
  onSwitchPage,
  onPageUpdated,
  onApplyBackgroundToAllPages,
  onDeleteAsset,
  onImportFiles,
  onOpenCameraForSlot,
  onOpenPreview,
  onOpenExport,
  onSaveAndExit,
  notify,
}) => {
  const activePage = useMemo(
    () => pages.find((p) => p.id === activePageId) ?? pages[0],
    [pages, activePageId]
  );

  const spec = ASPECT_SPECS[zine.aspectRatio];
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);

  const [toolTab, setToolTab] = useState<LeftToolTab>("photo");
  const [stickerCat, setStickerCat] = useState<string>("all");
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [photoEditMode, setPhotoEditMode] = useState<"frame" | "crop">("frame");
  const [zoom, setZoom] = useState<number>(0.55);
  const [autoFit, setAutoFit] = useState<boolean>(true);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");
  const [explicitSaving, setExplicitSaving] = useState<boolean>(false);
  const [emptySlotPromptId, setEmptySlotPromptId] = useState<string | null>(null);

  // Per-session Undo/Redo history for the currently open page
  const [past, setPast] = useState<ZinePage[]>([]);
  const [future, setFuture] = useState<ZinePage[]>([]);
  const pastRef = useRef<ZinePage[]>([]);
  const futureRef = useRef<ZinePage[]>([]);
  const pageRef = useRef<ZinePage>(activePage);
  pageRef.current = activePage;

  const autosaveTimerRef = useRef<number | null>(null);
  const dirtyRef = useRef<boolean>(false);

  // Reset history & selection when switching page
  useEffect(() => {
    pastRef.current = [];
    futureRef.current = [];
    setPast([]);
    setFuture([]);
    setSelectedLayerId(null);
    setPhotoEditMode("frame");
    dirtyRef.current = false;
  }, [activePageId]);

  // Fit canvas to viewport automatically
  const recomputeFitZoom = useCallback(() => {
    const el = canvasHostRef.current;
    if (!el) return;
    const padW = 120;
    const padH = 120;
    const availW = Math.max(240, el.clientWidth - padW);
    const availH = Math.max(240, el.clientHeight - padH);
    const fit = Math.min(availW / spec.logicalWidth, availH / spec.logicalHeight, 1.0);
    setZoom(Math.max(0.2, Math.round(fit * 100) / 100));
  }, [spec.logicalWidth, spec.logicalHeight]);

  useEffect(() => {
    if (!autoFit) return;
    recomputeFitZoom();
    const onResize = () => recomputeFitZoom();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [autoFit, recomputeFitZoom]);

  const persistPageDraft = useCallback(
    async (pageToSave: ZinePage, updateThumb = false): Promise<boolean> => {
      setSaveState("saving");
      try {
        const now = Date.now();
        let finalPage: ZinePage = {
          ...pageToSave,
          status: "edited",
          updatedAt: now,
        };
        if (updateThumb) {
          const thumb = await renderPageThumbnailDataUrl(finalPage, zine.aspectRatio);
          finalPage = { ...finalPage, thumbnailDataUrl: thumb };
        }
        await savePageAndTouchZine(finalPage, zine.id, now);
        onPageUpdated(finalPage, now);
        dirtyRef.current = false;
        setSaveState("saved");
        return true;
      } catch (err) {
        setSaveState("error");
        notify("error", err instanceof Error ? err.message : "自动保存失败，请检查存储空间");
        return false;
      }
    },
    [zine.id, zine.aspectRatio, onPageUpdated, notify]
  );

  const scheduleAutosave = useCallback(
    (nextPage: ZinePage) => {
      dirtyRef.current = true;
      setSaveState("saving");
      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current);
      }
      autosaveTimerRef.current = window.setTimeout(() => {
        autosaveTimerRef.current = null;
        persistPageDraft(nextPage, false);
      }, 450);
    },
    [persistPageDraft]
  );

  useEffect(() => {
    return () => {
      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current);
      }
    };
  }, []);

  const applyPageChange = useCallback(
    (updater: (cur: ZinePage) => ZinePage, commitHistory = true) => {
      const current = pageRef.current;
      const next = {
        ...updater(current),
        status: "edited" as const,
        updatedAt: Date.now(),
      };
      if (commitHistory) {
        const nextPast = [...pastRef.current.slice(-39), structuredClone(current)];
        pastRef.current = nextPast;
        futureRef.current = [];
        setPast(nextPast);
        setFuture([]);
      }
      onPageUpdated(next);
      scheduleAutosave(next);
    },
    [onPageUpdated, scheduleAutosave]
  );

  const handleUndo = useCallback(() => {
    const curPast = pastRef.current;
    if (curPast.length === 0) return;
    const prev = curPast[curPast.length - 1];
    const nextPast = curPast.slice(0, -1);
    const nextFuture = [structuredClone(pageRef.current), ...futureRef.current];
    pastRef.current = nextPast;
    futureRef.current = nextFuture;
    setPast(nextPast);
    setFuture(nextFuture);
    onPageUpdated(prev);
    scheduleAutosave(prev);
  }, [onPageUpdated, scheduleAutosave]);

  const handleRedo = useCallback(() => {
    const curFuture = futureRef.current;
    if (curFuture.length === 0) return;
    const next = curFuture[0];
    const nextFuture = curFuture.slice(1);
    const nextPast = [...pastRef.current, structuredClone(pageRef.current)];
    pastRef.current = nextPast;
    futureRef.current = nextFuture;
    setFuture(nextFuture);
    setPast(nextPast);
    onPageUpdated(next);
    scheduleAutosave(next);
  }, [onPageUpdated, scheduleAutosave]);

  const selectedLayer = useMemo(
    () => activePage.layers.find((l) => l.id === selectedLayerId) ?? null,
    [activePage.layers, selectedLayerId]
  );

  const handleUpdateLayer = useCallback(
    (layerId: string, patch: Partial<ZineLayer>, commitHistory = true) => {
      applyPageChange(
        (cur) => ({
          ...cur,
          layers: cur.layers.map((l) =>
            l.id === layerId ? ({ ...l, ...patch } as ZineLayer) : l
          ),
        }),
        commitHistory
      );
    },
    [applyPageChange]
  );

  const handleDeleteSelected = useCallback(() => {
    if (!selectedLayerId) return;
    const target = pageRef.current.layers.find((l) => l.id === selectedLayerId);
    if (!target) return;
    if (target.type === "photoSlot" && target.assetId) {
      // Deleting on a filled photoSlot first clears photo, or if already empty removes slot
      applyPageChange((cur) => ({
        ...cur,
        layers: cur.layers.map((l) =>
          l.id === target.id && l.type === "photoSlot"
            ? { ...l, assetId: undefined, filterId: "original", photoTransform: undefined }
            : l
        ),
      }));
      return;
    }
    applyPageChange((cur) => ({
      ...cur,
      layers: cur.layers.filter((l) => l.id !== selectedLayerId),
    }));
    setSelectedLayerId(null);
  }, [selectedLayerId, applyPageChange]);

  // Keyboard shortcuts (safe when typing in inputs/textareas)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      const isEditingInput =
        el &&
        (el.tagName === "INPUT" ||
          el.tagName === "TEXTAREA" ||
          el.tagName === "SELECT" ||
          el.isContentEditable);

      if (isEditingInput) return;

      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        if (selectedLayerId) {
          e.preventDefault();
          handleDeleteSelected();
        }
        return;
      }
      if (e.key === "Escape") {
        setSelectedLayerId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleUndo, handleRedo, handleDeleteSelected, selectedLayerId]);

  const flushBeforeNavigate = async (nextAction: () => void) => {
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    setExplicitSaving(true);
    try {
      if (dirtyRef.current || activePage.status === "edited") {
        await persistPageDraft(pageRef.current, true);
      }
      nextAction();
    } finally {
      setExplicitSaving(false);
    }
  };

  // Resolve target photo slot for inserting/replacing/filtering photos
  const targetPhotoSlot = useMemo<PhotoSlotLayer | null>(() => {
    if (selectedLayer?.type === "photoSlot") return selectedLayer;
    const slots = activePage.layers
      .filter((l): l is PhotoSlotLayer => l.type === "photoSlot")
      .sort((a, b) => a.slotIndex - b.slotIndex);
    return slots.find((s) => !s.assetId) ?? slots[0] ?? null;
  }, [selectedLayer, activePage.layers]);

  const assignAssetToSlot = (assetId: string, filterId = "original", explicitSlotId?: string) => {
    const slot = explicitSlotId
      ? (activePage.layers.find((l) => l.id === explicitSlotId) as PhotoSlotLayer | undefined)
      : targetPhotoSlot;

    if (slot) {
      applyPageChange((cur) => ({
        ...cur,
        layers: cur.layers.map((l) =>
          l.id === slot.id && l.type === "photoSlot"
            ? {
                ...l,
                assetId,
                filterId,
                filterIntensity: 1.0,
                photoTransform: { offsetX: 0, offsetY: 0, scale: 1, rotation: 0 },
              }
            : l
        ),
      }));
      setSelectedLayerId(slot.id);
      return;
    }

    // If page has no photo slot at all, create a new PhotoSlot centered
    const newId = generateId("lyr");
    const maxZ = activePage.layers.reduce((m, l) => Math.max(m, l.zIndex), 10);
    const w = Math.round(spec.logicalWidth * 0.6);
    const h = Math.round(spec.logicalHeight * 0.6);
    const newSlot: PhotoSlotLayer = {
      id: newId,
      type: "photoSlot",
      name: "新增照片",
      slotIndex: activePage.layers.filter((l) => l.type === "photoSlot").length,
      x: Math.round((spec.logicalWidth - w) / 2),
      y: Math.round((spec.logicalHeight - h) / 2),
      width: w,
      height: h,
      rotation: 0,
      opacity: 1,
      zIndex: maxZ + 1,
      assetId,
      filterId,
      filterIntensity: 1.0,
      photoTransform: { offsetX: 0, offsetY: 0, scale: 1, rotation: 0 },
    };
    applyPageChange((cur) => ({
      ...cur,
      layers: [...cur.layers, newSlot],
    }));
    setSelectedLayerId(newId);
  };

  const handleImportFilesHere = async (files: FileList | File[]) => {
    const arr = Array.from(files);
    const valid = arr.filter(isSupportedImageFile);
    if (valid.length === 0) {
      notify("warning", "仅支持 JPG / JPEG / PNG / WebP 格式照片");
      return;
    }
    const saved = await onImportFiles(valid);
    if (saved[0]) {
      assignAssetToSlot(saved[0].id, "original");
      if (saved.length > 1) {
        notify("info", `已插入第 1 张，其余 ${saved.length - 1} 张已存入本页照片池中`);
      }
    }
  };

  const handleAddSticker = (meta: StickerMeta) => {
    const maxZ = activePage.layers.reduce((m, l) => Math.max(m, l.zIndex), 20);
    const isFullscreenDeco = meta.category === "deco";
    const targetMax = Math.min(spec.logicalWidth, spec.logicalHeight) * 0.24;
    const scale = targetMax / Math.max(meta.width, meta.height);
    const w = isFullscreenDeco ? spec.logicalWidth : Math.max(48, Math.round(meta.width * scale));
    const h = isFullscreenDeco ? spec.logicalHeight : Math.max(48, Math.round(meta.height * scale));
    const newId = generateId("lyr");
    const newSticker: StickerLayer = {
      id: newId,
      type: "sticker",
      name: meta.name,
      stickerId: meta.id,
      assetUrl: meta.file,
      format: meta.format,
      x: isFullscreenDeco ? 0 : Math.round((spec.logicalWidth - w) / 2),
      y: isFullscreenDeco ? 0 : Math.round((spec.logicalHeight - h) / 2),
      width: w,
      height: h,
      rotation: 0,
      opacity: isFullscreenDeco ? 0.92 : 1,
      zIndex: maxZ + 1,
    };
    applyPageChange((cur) => ({
      ...cur,
      layers: [...cur.layers, newSticker],
    }));
    setSelectedLayerId(newId);
  };

  const handleAddText = (preset?: {
    content: string;
    fontSize: number;
    fontWeight: "normal" | "bold" | "900";
    fontFamily: string;
  }) => {
    const maxZ = activePage.layers.reduce((m, l) => Math.max(m, l.zIndex), 30);
    const newId = generateId("lyr");
    const w = Math.round(spec.logicalWidth * 0.55);
    const h = 110;
    const newText: TextLayer = {
      id: newId,
      type: "text",
      name: "文字",
      content: preset?.content ?? "双击编辑文字",
      fontFamily: preset?.fontFamily ?? FONT_OPTIONS[0].family,
      fontSize: preset?.fontSize ?? 42,
      color: activePage.background.color === "#14161A" ? "#FFFFFF" : "#111827",
      align: "center",
      fontWeight: preset?.fontWeight ?? "bold",
      lineHeight: 1.25,
      x: Math.round((spec.logicalWidth - w) / 2),
      y: Math.round((spec.logicalHeight - h) / 2),
      width: w,
      height: h,
      rotation: 0,
      opacity: 1,
      zIndex: maxZ + 1,
    };
    applyPageChange((cur) => ({
      ...cur,
      layers: [...cur.layers, newText],
    }));
    setSelectedLayerId(newId);
  };

  const handleDuplicateSelected = () => {
    if (!selectedLayer || selectedLayer.type === "photoSlot") return;
    const maxZ = activePage.layers.reduce((m, l) => Math.max(m, l.zIndex), 20);
    const copy: ZineLayer = {
      ...(structuredClone(selectedLayer) as ZineLayer),
      id: generateId("lyr"),
      name: `${selectedLayer.name} 副本`,
      x: selectedLayer.x + 24,
      y: selectedLayer.y + 24,
      zIndex: maxZ + 1,
    };
    applyPageChange((cur) => ({
      ...cur,
      layers: [...cur.layers, copy],
    }));
    setSelectedLayerId(copy.id);
  };

  const moveLayerOrder = (layerId: string, direction: "up" | "down") => {
    const sorted = [...activePage.layers].sort((a, b) => a.zIndex - b.zIndex);
    const idx = sorted.findIndex((l) => l.id === layerId);
    if (idx < 0) return;
    const targetIdx = direction === "up" ? idx + 1 : idx - 1;
    if (targetIdx < 0 || targetIdx >= sorted.length) return;
    const swapped = [...sorted];
    const [item] = swapped.splice(idx, 1);
    swapped.splice(targetIdx, 0, item);
    const reindexed = swapped.map((l, i) => ({ ...l, zIndex: (i + 1) * 10 }));
    applyPageChange((cur) => ({ ...cur, layers: reindexed }));
  };

  const filteredStickers = useMemo(() => {
    if (stickerCat === "all") return STICKERS_CATALOG;
    return STICKERS_CATALOG.filter((s) => s.category === stickerCat);
  }, [stickerCat]);

  const sortedLayersTopFirst = useMemo(
    () => [...activePage.layers].sort((a, b) => b.zIndex - a.zIndex),
    [activePage.layers]
  );

  const zineAssets = useMemo(() => {
    const ids = new Set(zine.photoPool.map((p) => p.assetId));
    return assets.filter((a) => ids.has(a.id) || a.zineId === zine.id);
  }, [assets, zine.photoPool, zine.id]);

  return (
    <div style={{ height: "100%", display: "flex", flexDirection: "column", background: "var(--bg-app)" }}>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        style={{ display: "none" }}
        onChange={(e) => {
          if (e.target.files) handleImportFilesHere(e.target.files);
          e.target.value = "";
        }}
      />

      {/* Top Bar */}
      <header
        style={{
          height: 52,
          padding: "0 16px",
          background: "var(--bg-panel)",
          borderBottom: "1px solid var(--border-subtle)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          flexShrink: 0,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <button
            className="btn btn-secondary btn-sm"
            disabled={explicitSaving}
            onClick={() => flushBeforeNavigate(onSaveAndExit)}
          >
            <ArrowLeft size={14} /> 返回总览
          </button>
          <span style={{ fontWeight: 600, fontSize: 14 }}>{zine.name}</span>
          <span className="badge badge-accent">
            P{activePage.index + 1} · {activePage.label}
          </span>
        </div>

        {/* Undo / Redo + Save Status */}
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <button
            className="btn btn-ghost btn-icon-sm"
            disabled={past.length === 0}
            onClick={handleUndo}
            title="撤销 (Cmd/Ctrl + Z)"
          >
            <Undo2 size={15} />
          </button>
          <button
            className="btn btn-ghost btn-icon-sm"
            disabled={future.length === 0}
            onClick={handleRedo}
            title="重做 (Cmd/Ctrl + Shift + Z)"
          >
            <Redo2 size={15} />
          </button>

          <span style={{ width: 1, height: 16, background: "var(--border-subtle)", margin: "0 4px" }} />

          {saveState === "saved" && (
            <span className="badge badge-success">
              <Check size={11} /> 已保存
            </span>
          )}
          {saveState === "saving" && <span className="badge">保存中...</span>}
          {saveState === "error" && <span className="badge badge-warning">保存失败</span>}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => onOpenCameraForSlot(activePage.id, targetPhotoSlot?.id)}
            title="快速打开相机拍照"
          >
            <Camera size={14} /> 拍照
          </button>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => flushBeforeNavigate(() => onOpenPreview(activePage.index))}
          >
            <BookOpen size={14} /> 预览
          </button>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => flushBeforeNavigate(() => onOpenExport(activePage.id))}
          >
            <Download size={14} /> 导出本页
          </button>
          <button
            className="btn btn-primary btn-sm"
            disabled={explicitSaving}
            onClick={() => flushBeforeNavigate(onSaveAndExit)}
          >
            <Save size={14} /> {explicitSaving ? "保存中..." : "保存并返回"}
          </button>
        </div>
      </header>

      {/* Main 3-Column Editor */}
      <div style={{ flex: 1, minHeight: 0, display: "flex" }}>
        {/* Left Tool Rail + Panel */}
        <aside
          style={{
            width: 296,
            background: "var(--bg-panel)",
            borderRight: "1px solid var(--border-subtle)",
            display: "flex",
            flexShrink: 0,
            minHeight: 0,
          }}
        >
          {/* Icon rail */}
          <div
            style={{
              width: 56,
              borderRight: "1px solid var(--border-subtle)",
              padding: "10px 6px",
              display: "flex",
              flexDirection: "column",
              gap: 6,
            }}
          >
            {(
              [
                { id: "photo", label: "照片", icon: ImageIcon },
                { id: "filter", label: "滤镜", icon: Sparkles },
                { id: "sticker", label: "贴纸", icon: Sticker },
                { id: "background", label: "背景", icon: Palette },
                { id: "text", label: "文字", icon: Type },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = toolTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setToolTab(item.id)}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 4,
                    padding: "8px 4px",
                    borderRadius: "var(--radius-sm)",
                    border: "1px solid transparent",
                    background: active ? "var(--accent-soft)" : "transparent",
                    borderColor: active ? "rgba(39,158,255,0.35)" : "transparent",
                    color: active ? "#7cc4ff" : "var(--text-secondary)",
                    fontSize: 11,
                    fontWeight: active ? 600 : 400,
                  }}
                >
                  <Icon size={17} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Panel content */}
          <div style={{ flex: 1, minWidth: 0, overflowY: "auto", padding: 12 }}>
            {toolTab === "photo" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" }}>
                  拍摄与导入照片
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={() => onOpenCameraForSlot(activePage.id, targetPhotoSlot?.id)}
                  >
                    <Camera size={14} /> 相机拍照
                  </button>
                  <button
                    className="btn btn-sm"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload size={14} /> 导入照片
                  </button>
                </div>

                {targetPhotoSlot && (
                  <div
                    style={{
                      padding: 8,
                      borderRadius: "var(--radius-sm)",
                      background: "var(--bg-elevated)",
                      fontSize: 11,
                      color: "var(--text-secondary)",
                    }}
                  >
                    当前目标位：<strong>{targetPhotoSlot.name}</strong>
                    {targetPhotoSlot.assetId ? "（再次选图将替换）" : "（空白待填充）"}
                  </div>
                )}

                <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)", marginTop: 4 }}>
                  本工程照片池（点击填入）
                </div>
                {zineAssets.length === 0 ? (
                  <div style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.5 }}>
                    暂无已导入照片。可点击上方拍照或导入，也可直接拖拽照片到中间画布。
                  </div>
                ) : (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 6 }}>
                    {zineAssets.map((ast) => {
                      const inUse = pages.some((p) =>
                        p.layers.some((l) => l.type === "photoSlot" && l.assetId === ast.id)
                      );
                      return (
                        <div
                          key={ast.id}
                          style={{
                            position: "relative",
                            aspectRatio: "1",
                            borderRadius: 6,
                            overflow: "hidden",
                            border: inUse
                              ? "1.5px solid var(--accent)"
                              : "1px solid var(--border-subtle)",
                            background: "var(--bg-input)",
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => assignAssetToSlot(ast.id, "original")}
                            style={{
                              width: "100%",
                              height: "100%",
                              padding: 0,
                              border: "none",
                              background: "transparent",
                              display: "block",
                            }}
                            title="点击填入当前照片位"
                          >
                            <img
                              src={ast.thumbnailDataUrl}
                              alt="素材"
                              style={{ width: "100%", height: "100%", objectFit: "cover" }}
                            />
                          </button>

                          {onDeleteAsset && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (
                                  inUse &&
                                  !window.confirm(
                                    "这张照片正在画册页面中使用，删除后对应照片位将清空，确定删除吗？"
                                  )
                                ) {
                                  return;
                                }
                                onDeleteAsset(ast.id);
                              }}
                              style={{
                                position: "absolute",
                                top: 3,
                                right: 3,
                                width: 20,
                                height: 20,
                                borderRadius: "50%",
                                background: "rgba(15, 23, 42, 0.82)",
                                border: "1px solid rgba(255,255,255,0.22)",
                                color: "#fca5a5",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                padding: 0,
                              }}
                              title="删除此照片"
                            >
                              <Trash2 size={11} />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {toolTab === "filter" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" }}>
                  LUT 胶片滤镜（仅作用于选中照片）
                </div>

                {!targetPhotoSlot?.assetId ? (
                  <div style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.55 }}>
                    请先为照片位添加照片并选中，然后点击下方 LUT 滤镜即可实时应用。
                  </div>
                ) : (
                  <>
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      {FILTERS_CATALOG.map((flt) => {
                        const active = (targetPhotoSlot.filterId || "original") === flt.id;
                        return (
                          <button
                            key={flt.id}
                            type="button"
                            onClick={() =>
                              handleUpdateLayer(targetPhotoSlot.id, {
                                filterId: flt.id,
                                filterIntensity: 1.0,
                              })
                            }
                            style={{
                              textAlign: "left",
                              padding: "9px 10px",
                              borderRadius: "var(--radius-sm)",
                              background: active ? "var(--accent-soft)" : "var(--bg-elevated)",
                              border: `1px solid ${active ? "var(--accent)" : "var(--border-subtle)"}`,
                              display: "flex",
                              flexDirection: "column",
                              gap: 2,
                            }}
                          >
                            <div style={{ fontSize: 13, fontWeight: 600 }}>{flt.name}</div>
                            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                              {flt.description}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() =>
                        handleUpdateLayer(targetPhotoSlot.id, {
                          filterId: "original",
                          filterIntensity: 1.0,
                        })
                      }
                    >
                      <RotateCcw size={13} /> 恢复原图
                    </button>
                  </>
                )}
              </div>
            )}

            {toolTab === "sticker" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" }}>
                  贴纸素材库（点击添加，支持重复添加）
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                  {STICKER_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      className={`btn btn-sm ${stickerCat === cat.id ? "btn-primary" : ""}`}
                      onClick={() => setStickerCat(cat.id)}
                      style={{ height: 24, padding: "0 8px", fontSize: 11 }}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
                  {filteredStickers.map((stk) => (
                    <button
                      key={stk.id}
                      type="button"
                      onClick={() => handleAddSticker(stk)}
                      style={{
                        minWidth: 0,
                        width: "100%",
                        overflow: "hidden",
                        padding: 8,
                        borderRadius: "var(--radius-sm)",
                        background: "var(--bg-elevated)",
                        border: "1px solid var(--border-subtle)",
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        gap: 6,
                      }}
                      title={`点击添加：${stk.name}`}
                    >
                      <div
                        className="checkerboard-bg"
                        style={{
                          width: "100%",
                          height: 68,
                          borderRadius: 4,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          padding: 6,
                        }}
                      >
                        <img
                          src={resolvePublicAssetUrl(stk.thumbnail)}
                          alt={stk.name}
                          loading="lazy"
                          style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
                        />
                      </div>
                      <span
                        style={{
                          fontSize: 11,
                          color: "var(--text-secondary)",
                          width: "100%",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                          textAlign: "center",
                        }}
                      >
                        {stk.name}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {toolTab === "background" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" }}>
                  排版背景色（MasterGo 5色）
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {MASTERGO_BG_SWATCHES.map((sw) => {
                    const active =
                      activePage.background.type === "solid" &&
                      activePage.background.color.toUpperCase() === sw.color.toUpperCase();
                    return (
                      <button
                        key={sw.id}
                        type="button"
                        onClick={() =>
                          applyPageChange((cur) => ({
                            ...cur,
                            background: {
                              ...cur.background,
                              type: "solid",
                              color: sw.color,
                              patternId: undefined,
                            },
                          }))
                        }
                        style={{
                          width: "100%",
                          padding: "8px 10px",
                          borderRadius: "var(--radius-sm)",
                          background: sw.color,
                          border: active
                            ? "2px solid #ffffff"
                            : "1px solid rgba(0,0,0,0.18)",
                          boxShadow: active ? "0 0 0 2px var(--accent)" : "none",
                          color: "#111827",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                        }}
                      >
                        <span style={{ fontSize: 12, fontWeight: 700 }}>{sw.label}</span>
                        <span style={{ fontSize: 11, fontFamily: "monospace", opacity: 0.85 }}>
                          {sw.color}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {onApplyBackgroundToAllPages && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onApplyBackgroundToAllPages(activePage.background.color)}
                  >
                    将当前底色应用到整本 {pages.length} 页
                  </button>
                )}

                <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)", marginTop: 2 }}>
                  更多纯色背景
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 8 }}>
                  {BACKGROUND_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() =>
                        applyPageChange((cur) => ({
                          ...cur,
                          background: {
                            ...cur.background,
                            type: "solid",
                            color: hex,
                            patternId: undefined,
                          },
                        }))
                      }
                      style={{
                        height: 30,
                        borderRadius: 6,
                        background: hex,
                        border:
                          activePage.background.color === hex &&
                          activePage.background.type === "solid"
                            ? "2px solid var(--accent)"
                            : "1px solid var(--border-strong)",
                      }}
                      title={hex}
                    />
                  ))}
                </div>

                <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 12 }}>
                  <span>自定义颜色</span>
                  <input
                    type="color"
                    value={activePage.background.color || "#FFFFFF"}
                    onChange={(e) =>
                      applyPageChange((cur) => ({
                        ...cur,
                        background: {
                          ...cur.background,
                          type: "solid",
                          color: e.target.value,
                          patternId: undefined,
                        },
                      }))
                    }
                    style={{ width: 42, height: 26, border: "none", background: "none" }}
                  />
                </label>

                <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)", marginTop: 4 }}>
                  纸张与网点装饰底纹
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 8 }}>
                  {BACKGROUND_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        applyPageChange((cur) => ({
                          ...cur,
                          background: {
                            ...cur.background,
                            type: preset.type,
                            color: preset.color,
                            patternId: preset.patternId,
                          },
                        }))
                      }
                      style={{
                        padding: 6,
                        borderRadius: "var(--radius-sm)",
                        background: "var(--bg-elevated)",
                        border: "1px solid var(--border-subtle)",
                        display: "flex",
                        flexDirection: "column",
                        gap: 5,
                        alignItems: "center",
                      }}
                    >
                      <div
                        style={{
                          width: "100%",
                          height: 44,
                          borderRadius: 4,
                          background: preset.previewCss,
                          backgroundSize: "14px 14px",
                          border: "1px solid rgba(255,255,255,0.1)",
                        }}
                      />
                      <span style={{ fontSize: 11 }}>{preset.name}</span>
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() =>
                    applyPageChange((cur) => ({
                      ...cur,
                      background: {
                        ...cur.background,
                        type: cur.background.defaultPatternId ? "paper" : "solid",
                        color: cur.background.defaultColor,
                        patternId: cur.background.defaultPatternId,
                      },
                    }))
                  }
                >
                  <RotateCcw size={13} /> 恢复模板默认背景
                </button>
              </div>
            )}

            {toolTab === "text" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" }}>
                  文字工具（画布内双击可直接修改）
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => handleAddText()}
                >
                  <Type size={14} /> 添加普通文字
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() =>
                    handleAddText({
                      content: "MY ZINE",
                      fontSize: 96,
                      fontWeight: "900",
                      fontFamily: FONT_OPTIONS[1].family,
                    })
                  }
                >
                  添加粗黑杂志大标题
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() =>
                    handleAddText({
                      content: "07:00 AM · NOTES",
                      fontSize: 28,
                      fontWeight: "bold",
                      fontFamily: FONT_OPTIONS[3].family,
                    })
                  }
                >
                  添加等宽时间戳注释
                </button>
              </div>
            )}
          </div>
        </aside>

        {/* Center Canvas Area */}
        <main
          style={{
            flex: 1,
            minWidth: 0,
            minHeight: 0,
            display: "flex",
            flexDirection: "column",
            background: "#090b0f",
          }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (e.dataTransfer.files?.length) handleImportFilesHere(e.dataTransfer.files);
          }}
        >
          {/* Floating canvas control bar */}
          <div
            style={{
              height: 40,
              padding: "0 16px",
              borderBottom: "1px solid var(--border-subtle)",
              background: "var(--bg-panel)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              fontSize: 12,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              {selectedLayer?.type === "photoSlot" && selectedLayer.assetId ? (
                <>
                  <button
                    className={`btn btn-sm ${photoEditMode === "frame" ? "btn-primary" : ""}`}
                    onClick={() => setPhotoEditMode("frame")}
                    style={{ height: 26 }}
                  >
                    <Move size={12} /> 移动/缩放框体
                  </button>
                  <button
                    className={`btn btn-sm ${photoEditMode === "crop" ? "btn-primary" : ""}`}
                    onClick={() => setPhotoEditMode("crop")}
                    style={{ height: 26 }}
                  >
                    <Crop size={12} /> 拖拽裁切照片内容
                  </button>
                  <button
                    className="btn btn-sm"
                    style={{ height: 26 }}
                    onClick={() =>
                      handleUpdateLayer(selectedLayer.id, {
                        photoTransform: { offsetX: 0, offsetY: 0, scale: 1, rotation: 0 },
                      })
                    }
                  >
                    适应容器
                  </button>
                </>
              ) : (
                <span style={{ color: "var(--text-muted)" }}>
                  画布逻辑尺寸 {spec.logicalWidth}×{spec.logicalHeight} · 支持拖拽导入照片、双击文字编辑
                </span>
              )}
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <button
                className="btn btn-ghost btn-icon-sm"
                onClick={() => {
                  setAutoFit(false);
                  setZoom((z) => Math.max(0.2, Math.round((z - 0.1) * 100) / 100));
                }}
                title="缩小画布"
              >
                <ZoomOut size={14} />
              </button>
              <span style={{ width: 46, textAlign: "center", color: "var(--text-secondary)" }}>
                {Math.round(zoom * 100)}%
              </span>
              <button
                className="btn btn-ghost btn-icon-sm"
                onClick={() => {
                  setAutoFit(false);
                  setZoom((z) => Math.min(2.0, Math.round((z + 0.1) * 100) / 100));
                }}
                title="放大画布"
              >
                <ZoomIn size={14} />
              </button>
              <button
                className={`btn btn-sm ${autoFit ? "btn-primary" : ""}`}
                style={{ height: 24, padding: "0 8px", fontSize: 11, marginLeft: 4 }}
                onClick={() => {
                  setAutoFit(true);
                  recomputeFitZoom();
                }}
              >
                <Maximize2 size={11} /> 适应窗口
              </button>
            </div>
          </div>

          {/* Stage Viewport */}
          <div
            ref={canvasHostRef}
            style={{
              flex: 1,
              minHeight: 0,
              overflow: "auto",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: 24,
            }}
          >
            <ZineCanvas
              page={activePage}
              aspectRatio={zine.aspectRatio}
              zoom={zoom}
              selectedLayerId={selectedLayerId}
              photoEditMode={photoEditMode}
              onSelectLayer={(id) => {
                setSelectedLayerId(id);
                if (!id) setPhotoEditMode("frame");
              }}
              onUpdateLayer={handleUpdateLayer}
              onEmptySlotClick={(slotId) => {
                setSelectedLayerId(slotId);
                setToolTab("photo");
                setEmptySlotPromptId(slotId);
              }}
            />
          </div>

          {/* Bottom compact page switcher */}
          <div
            style={{
              height: 44,
              padding: "0 12px",
              borderTop: "1px solid var(--border-subtle)",
              background: "var(--bg-panel)",
              display: "flex",
              alignItems: "center",
              overflowX: "auto",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 6, margin: "0 auto" }}>
              {pages.map((p) => {
                const active = p.id === activePage.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      if (!active) flushBeforeNavigate(() => onSwitchPage(p.id));
                    }}
                    className={`btn btn-sm ${active ? "btn-primary" : ""}`}
                    style={{ height: 28, fontSize: 11, flexShrink: 0 }}
                  >
                    P{p.index + 1} {p.label}
                  </button>
                );
              })}
            </div>
          </div>
        </main>

        {/* Right Inspector & Layers */}
        <aside
          style={{
            width: 292,
            background: "var(--bg-panel)",
            borderLeft: "1px solid var(--border-subtle)",
            display: "flex",
            flexDirection: "column",
            flexShrink: 0,
            minHeight: 0,
          }}
        >
          {/* Selected Object Properties */}
          <div
            style={{
              flex: 1,
              minHeight: 0,
              overflowY: "auto",
              padding: 14,
              borderBottom: "1px solid var(--border-subtle)",
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 10 }}>
              对象属性
            </div>

            {!selectedLayer ? (
              <div style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.6 }}>
                点击画布中的照片位、贴纸、文字或装饰元素，即可在此调整位置、尺寸、旋转、透明度与裁切参数。
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <strong style={{ fontSize: 13 }}>{selectedLayer.name}</strong>
                  <div style={{ display: "flex", gap: 4 }}>
                    {selectedLayer.type !== "photoSlot" && (
                      <button
                        className="btn btn-ghost btn-icon-sm"
                        onClick={handleDuplicateSelected}
                        title="复制对象"
                      >
                        <Copy size={14} />
                      </button>
                    )}
                    <button
                      className="btn btn-ghost btn-icon-sm"
                      onClick={handleDeleteSelected}
                      title="删除 (Delete)"
                    >
                      <Trash2 size={14} color="#fca5a5" />
                    </button>
                  </div>
                </div>

                {/* Coordinates & Size */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  {(
                    [
                      ["X", "x"],
                      ["Y", "y"],
                      ["宽", "width"],
                      ["高", "height"],
                    ] as const
                  ).map(([lbl, key]) => (
                    <label key={key} style={{ display: "flex", flexDirection: "column", gap: 3, fontSize: 11, color: "var(--text-muted)" }}>
                      <span>{lbl}</span>
                      <input
                        className="input"
                        type="number"
                        value={Math.round(selectedLayer[key])}
                        onChange={(e) =>
                          handleUpdateLayer(selectedLayer.id, {
                            [key]: Number(e.target.value) || 0,
                          })
                        }
                        style={{ height: 28 }}
                      />
                    </label>
                  ))}
                </div>

                {/* Rotation (slider + quick buttons) & Opacity */}
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                    padding: 10,
                    borderRadius: "var(--radius-sm)",
                    background: "var(--bg-elevated)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      fontSize: 11,
                      color: "var(--text-muted)",
                    }}
                  >
                    <span>旋转角度 ({Math.round(selectedLayer.rotation)}°)</span>
                    <input
                      className="input"
                      type="number"
                      value={Math.round(selectedLayer.rotation)}
                      onChange={(e) =>
                        handleUpdateLayer(selectedLayer.id, {
                          rotation: Number(e.target.value) || 0,
                        })
                      }
                      style={{ width: 64, height: 24, fontSize: 11, padding: "0 6px" }}
                    />
                  </div>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    step={1}
                    value={Math.max(-180, Math.min(180, Math.round(selectedLayer.rotation)))}
                    onChange={(e) =>
                      handleUpdateLayer(
                        selectedLayer.id,
                        { rotation: Number(e.target.value) },
                        false
                      )
                    }
                    style={{ width: "100%" }}
                  />
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 4 }}>
                    {[
                      { label: "-15°", next: selectedLayer.rotation - 15 },
                      { label: "归正 0°", next: 0 },
                      { label: "+15°", next: selectedLayer.rotation + 15 },
                      { label: "+90°", next: selectedLayer.rotation + 90 },
                    ].map((btn) => (
                      <button
                        key={btn.label}
                        type="button"
                        className="btn btn-sm"
                        style={{ height: 24, padding: 0, fontSize: 11 }}
                        onClick={() => {
                          const normalized = ((((btn.next + 180) % 360) + 360) % 360) - 180;
                          handleUpdateLayer(selectedLayer.id, { rotation: Math.round(normalized) });
                        }}
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                </div>

                <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 11, color: "var(--text-muted)" }}>
                  <span>透明度 ({Math.round(selectedLayer.opacity * 100)}%)</span>
                  <input
                    type="range"
                    min={0.05}
                    max={1}
                    step={0.05}
                    value={selectedLayer.opacity}
                    onChange={(e) =>
                      handleUpdateLayer(
                        selectedLayer.id,
                        { opacity: Number(e.target.value) },
                        false
                      )
                    }
                  />
                </label>

                {/* PhotoSlot specific crop/replace */}
                {selectedLayer.type === "photoSlot" && (
                  <div
                    style={{
                      padding: 10,
                      borderRadius: "var(--radius-sm)",
                      background: "var(--bg-elevated)",
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                    }}
                  >
                    <div style={{ fontSize: 12, fontWeight: 600 }}>照片编辑与裁切</div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                      <button
                        className="btn btn-sm"
                        onClick={() => onOpenCameraForSlot(activePage.id, selectedLayer.id)}
                      >
                        <Camera size={12} /> 拍照替换
                      </button>
                      <button
                        className="btn btn-sm"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <Upload size={12} /> {selectedLayer.assetId ? "替换照片" : "选择照片"}
                      </button>
                    </div>

                    {selectedLayer.assetId && (
                      <>
                        <label style={{ display: "flex", flexDirection: "column", gap: 3, fontSize: 11, color: "var(--text-muted)" }}>
                          <span>
                            画面缩放 ({((selectedLayer.photoTransform?.scale ?? 1) * 100).toFixed(0)}%)
                          </span>
                          <input
                            type="range"
                            min={0.5}
                            max={3}
                            step={0.05}
                            value={selectedLayer.photoTransform?.scale ?? 1}
                            onChange={(e) =>
                              handleUpdateLayer(
                                selectedLayer.id,
                                {
                                  photoTransform: {
                                    offsetX: selectedLayer.photoTransform?.offsetX ?? 0,
                                    offsetY: selectedLayer.photoTransform?.offsetY ?? 0,
                                    rotation: selectedLayer.photoTransform?.rotation ?? 0,
                                    scale: Number(e.target.value),
                                  },
                                },
                                false
                              )
                            }
                          />
                        </label>

                        <label style={{ display: "flex", flexDirection: "column", gap: 3, fontSize: 11, color: "var(--text-muted)" }}>
                          <span>画面旋转 ({selectedLayer.photoTransform?.rotation ?? 0}°)</span>
                          <input
                            type="range"
                            min={-180}
                            max={180}
                            step={1}
                            value={selectedLayer.photoTransform?.rotation ?? 0}
                            onChange={(e) =>
                              handleUpdateLayer(
                                selectedLayer.id,
                                {
                                  photoTransform: {
                                    offsetX: selectedLayer.photoTransform?.offsetX ?? 0,
                                    offsetY: selectedLayer.photoTransform?.offsetY ?? 0,
                                    scale: selectedLayer.photoTransform?.scale ?? 1,
                                    rotation: Number(e.target.value),
                                  },
                                },
                                false
                              )
                            }
                          />
                        </label>

                        <button
                          className="btn btn-sm"
                          onClick={() =>
                            handleUpdateLayer(selectedLayer.id, {
                              photoTransform: { offsetX: 0, offsetY: 0, scale: 1, rotation: 0 },
                            })
                          }
                        >
                          适应照片容器
                        </button>
                      </>
                    )}
                  </div>
                )}

                {/* Text specific controls */}
                {selectedLayer.type === "text" && (
                  <div
                    style={{
                      padding: 10,
                      borderRadius: "var(--radius-sm)",
                      background: "var(--bg-elevated)",
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                    }}
                  >
                    <div style={{ fontSize: 12, fontWeight: 600 }}>文字样式</div>
                    <textarea
                      className="textarea"
                      rows={3}
                      value={selectedLayer.content}
                      onChange={(e) =>
                        handleUpdateLayer(selectedLayer.id, { content: e.target.value })
                      }
                    />
                    <select
                      className="select"
                      value={selectedLayer.fontFamily}
                      onChange={(e) =>
                        handleUpdateLayer(selectedLayer.id, { fontFamily: e.target.value })
                      }
                    >
                      {FONT_OPTIONS.map((f) => (
                        <option key={f.id} value={f.family}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                      <label style={{ fontSize: 11, color: "var(--text-muted)" }}>
                        字号
                        <input
                          className="input"
                          type="number"
                          min={12}
                          max={240}
                          value={selectedLayer.fontSize}
                          onChange={(e) =>
                            handleUpdateLayer(selectedLayer.id, {
                              fontSize: Math.max(12, Number(e.target.value) || 24),
                            })
                          }
                          style={{ height: 28, marginTop: 3 }}
                        />
                      </label>
                      <label style={{ fontSize: 11, color: "var(--text-muted)" }}>
                        颜色
                        <input
                          type="color"
                          value={selectedLayer.color}
                          onChange={(e) =>
                            handleUpdateLayer(selectedLayer.id, { color: e.target.value })
                          }
                          style={{ width: "100%", height: 28, marginTop: 3, border: "none", background: "none" }}
                        />
                      </label>
                    </div>
                    <div style={{ display: "flex", gap: 4 }}>
                      {(
                        [
                          ["left", "左对齐"],
                          ["center", "居中"],
                          ["right", "右对齐"],
                        ] as const
                      ).map(([al, lbl]) => (
                        <button
                          key={al}
                          type="button"
                          className={`btn btn-sm ${selectedLayer.align === al ? "btn-primary" : ""}`}
                          style={{ flex: 1, height: 26, fontSize: 11 }}
                          onClick={() => handleUpdateLayer(selectedLayer.id, { align: al })}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Layers Panel */}
          <div
            style={{
              height: 250,
              display: "flex",
              flexDirection: "column",
              minHeight: 0,
            }}
          >
            <div
              style={{
                padding: "10px 14px",
                borderBottom: "1px solid var(--border-subtle)",
                display: "flex",
                alignItems: "center",
                gap: 6,
                fontSize: 12,
                fontWeight: 600,
                color: "var(--text-secondary)",
              }}
            >
              <Layers size={14} /> 图层顺序（从上到下）
            </div>

            <div style={{ flex: 1, overflowY: "auto", padding: 8, display: "flex", flexDirection: "column", gap: 4 }}>
              {sortedLayersTopFirst.map((lyr, idx) => {
                const selected = lyr.id === selectedLayerId;
                return (
                  <div
                    key={lyr.id}
                    onClick={() => setSelectedLayerId(lyr.id)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 6,
                      padding: "6px 8px",
                      borderRadius: "var(--radius-sm)",
                      background: selected ? "var(--accent-soft)" : "var(--bg-elevated)",
                      border: `1px solid ${selected ? "var(--accent)" : "transparent"}`,
                      cursor: "pointer",
                      fontSize: 12,
                    }}
                  >
                    <span
                      style={{
                        flex: 1,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {lyr.type === "photoSlot" ? "📷 " : lyr.type === "sticker" ? "✨ " : lyr.type === "text" ? "𝐓 " : "◻ "}
                      {lyr.name}
                    </span>
                    <div style={{ display: "flex", gap: 2 }} onClick={(e) => e.stopPropagation()}>
                      <button
                        className="btn btn-ghost btn-icon-sm"
                        disabled={idx === 0}
                        onClick={() => moveLayerOrder(lyr.id, "up")}
                        title="上移一层"
                      >
                        <ArrowUp size={12} />
                      </button>
                      <button
                        className="btn btn-ghost btn-icon-sm"
                        disabled={idx === sortedLayersTopFirst.length - 1}
                        onClick={() => moveLayerOrder(lyr.id, "down")}
                        title="下移一层"
                      >
                        <ArrowDown size={12} />
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* Locked Background layer at bottom */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "6px 8px",
                  borderRadius: "var(--radius-sm)",
                  background: "var(--bg-input)",
                  color: "var(--text-muted)",
                  fontSize: 11,
                  marginTop: 2,
                }}
              >
                <span>🎨 页面背景（锁定底层）</span>
                <Lock size={11} />
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Quick photo chooser when clicking an empty photo slot directly on the canvas */}
      <Modal
        open={Boolean(emptySlotPromptId)}
        onClose={() => setEmptySlotPromptId(null)}
        title="添加照片到此容器"
        maxWidth={440}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <button
              type="button"
              className="btn btn-primary"
              style={{ height: 44 }}
              onClick={() => {
                const sid = emptySlotPromptId ?? undefined;
                setEmptySlotPromptId(null);
                onOpenCameraForSlot(activePage.id, sid);
              }}
            >
              <Camera size={16} /> 相机拍照
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ height: 44 }}
              onClick={() => {
                setEmptySlotPromptId(null);
                fileInputRef.current?.click();
              }}
            >
              <Upload size={16} /> 本地导入照片
            </button>
          </div>

          {zineAssets.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 4 }}>
              <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                或从本工程照片池快速选用：
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(4, 1fr)",
                  gap: 8,
                  maxHeight: 190,
                  overflowY: "auto",
                }}
              >
                {zineAssets.map((ast) => (
                  <button
                    key={ast.id}
                    type="button"
                    onClick={() => {
                      const sid = emptySlotPromptId ?? undefined;
                      setEmptySlotPromptId(null);
                      assignAssetToSlot(ast.id, "original", sid);
                    }}
                    style={{
                      aspectRatio: "1",
                      borderRadius: 6,
                      overflow: "hidden",
                      border: "1px solid var(--border-subtle)",
                      background: "var(--bg-input)",
                      padding: 0,
                    }}
                  >
                    <img
                      src={ast.thumbnailDataUrl}
                      alt="工程照片"
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
};
