import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  Camera,
  Check,
  Download,
  Edit3,
  FolderPlus,
  ImagePlus,
  Pencil,
  Upload,
  AlertTriangle,
  ArrowUp,
  ArrowDown,
  Trash2,
} from "lucide-react";
import { ASPECT_SPECS } from "../types/zine";
import type {
  AssetRecord,
  PhotoSlotLayer,
  Zine,
  ZinePage,
} from "../types/zine";
import { renderPageThumbnailDataUrl } from "../features/export/pageRenderer";
import { isSupportedImageFile } from "../features/zine/photoAssets";
import { Modal } from "../components/Modal";

export interface BatchQueueItem {
  id: string;
  asset: AssetRecord;
  filterId?: string;
}

interface ZineOverviewPageProps {
  zine: Zine;
  pages: ZinePage[];
  assets: AssetRecord[];
  saveState: "saved" | "saving" | "error";
  onBackToLibrary: () => void;
  onRenameZine: (newName: string) => Promise<void>;
  onOpenEditor: (pageId: string, focusSlotId?: string) => void;
  onOpenCameraBatch: () => void;
  onOpenCameraForSlot: (pageId: string, slotId: string) => void;
  onImportFiles: (files: File[]) => Promise<AssetRecord[]>;
  onApplyBatchPhotos: (
    assignments: { pageId: string; slotId: string; assetId: string; filterId?: string }[]
  ) => Promise<void>;
  onOpenPreview: () => void;
  onOpenExport: () => void;
  onUpdatePageThumbnail: (pageId: string, thumbnailDataUrl: string) => Promise<void>;
  pendingBatchItems: BatchQueueItem[] | null;
  onClearPendingBatch: () => void;
  notify: (type: "info" | "success" | "warning" | "error", text: string) => void;
}

interface EmptySlotRef {
  pageId: string;
  pageLabel: string;
  pageIndex: number;
  slotId: string;
  slotName: string;
}

export const ZineOverviewPage: React.FC<ZineOverviewPageProps> = ({
  zine,
  pages,
  assets,
  saveState,
  onBackToLibrary,
  onRenameZine,
  onOpenEditor,
  onOpenCameraBatch,
  onOpenCameraForSlot,
  onImportFiles,
  onApplyBatchPhotos,
  onOpenPreview,
  onOpenExport,
  onUpdatePageThumbnail,
  pendingBatchItems,
  onClearPendingBatch,
  notify,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const slotFileInputRef = useRef<HTMLInputElement | null>(null);

  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(zine.name);
  const [dragActive, setDragActive] = useState(false);
  const [importing, setImporting] = useState(false);

  // Quick slot action modal when clicking "+ 填充照片" on a specific blank slot
  const [slotActionTarget, setSlotActionTarget] = useState<EmptySlotRef | null>(null);

  // Batch confirmation queue
  const [batchQueue, setBatchQueue] = useState<BatchQueueItem[]>([]);
  const [applyingBatch, setApplyingBatch] = useState(false);

  useEffect(() => {
    setNameDraft(zine.name);
  }, [zine.name]);

  // Sync incoming batch items (e.g., from Camera batch confirmation)
  useEffect(() => {
    if (pendingBatchItems && pendingBatchItems.length > 0) {
      setBatchQueue(pendingBatchItems);
    }
  }, [pendingBatchItems]);

  // Lazily generate initial thumbnails for blank template pages that don't have one yet
  useEffect(() => {
    let cancelled = false;
    const generateMissing = async () => {
      for (const page of pages) {
        if (cancelled) break;
        if (!page.thumbnailDataUrl) {
          try {
            const url = await renderPageThumbnailDataUrl(page, zine.aspectRatio);
            if (!cancelled) {
              await onUpdatePageThumbnail(page.id, url);
            }
          } catch {
            // Skip failed thumbnail generation
          }
        }
      }
    };
    generateMissing();
    return () => {
      cancelled = true;
    };
  }, [zine.id, zine.aspectRatio, pages.length]);

  const spec = ASPECT_SPECS[zine.aspectRatio];
  const editedCount = pages.filter((p) => p.status === "edited").length;

  const emptySlots = useMemo<EmptySlotRef[]>(() => {
    const list: EmptySlotRef[] = [];
    for (const page of pages) {
      const slots = page.layers
        .filter((l): l is PhotoSlotLayer => l.type === "photoSlot" && !l.assetId)
        .sort((a, b) => a.slotIndex - b.slotIndex);
      for (const s of slots) {
        list.push({
          pageId: page.id,
          pageLabel: page.label,
          pageIndex: page.index,
          slotId: s.id,
          slotName: s.name,
        });
      }
    }
    return list;
  }, [pages]);

  const assetMap = useMemo(() => {
    const map = new Map<string, AssetRecord>();
    for (const a of assets) map.set(a.id, a);
    return map;
  }, [assets]);

  const commitName = async () => {
    setEditingName(false);
    const trimmed = nameDraft.trim();
    if (!trimmed) {
      setNameDraft(zine.name);
      return;
    }
    if (trimmed !== zine.name) {
      await onRenameZine(trimmed);
    }
  };

  const handleFilesSelected = async (files: FileList | File[]) => {
    const arr = Array.from(files);
    if (arr.length === 0) return;
    const valid = arr.filter(isSupportedImageFile);
    const invalidCount = arr.length - valid.length;
    if (invalidCount > 0) {
      notify(
        "warning",
        `已忽略 ${invalidCount} 个不支持的文件（仅支持 JPG / JPEG / PNG / WebP）`
      );
    }
    if (valid.length === 0) return;

    setImporting(true);
    try {
      const savedAssets = await onImportFiles(valid);
      if (savedAssets.length > 0) {
        setBatchQueue(
          savedAssets.map((a) => ({ id: a.id, asset: a, filterId: "original" }))
        );
      }
    } finally {
      setImporting(false);
    }
  };

  const handleSlotFileSelected = async (files: FileList | null) => {
    if (!files || files.length === 0 || !slotActionTarget) return;
    const file = files[0];
    if (!isSupportedImageFile(file)) {
      notify("error", "不支持的图片格式，请选择 JPG / JPEG / PNG / WebP");
      return;
    }
    const saved = await onImportFiles([file]);
    if (saved[0]) {
      await onApplyBatchPhotos([
        {
          pageId: slotActionTarget.pageId,
          slotId: slotActionTarget.slotId,
          assetId: saved[0].id,
          filterId: "original",
        },
      ]);
      setSlotActionTarget(null);
      notify("success", `已填入 ${slotActionTarget.pageLabel}`);
    }
  };

  const handleConfirmBatch = async () => {
    if (applyingBatch || batchQueue.length === 0) return;
    setApplyingBatch(true);
    try {
      const countToFill = Math.min(batchQueue.length, emptySlots.length);
      const assignments = [];
      for (let i = 0; i < countToFill; i++) {
        assignments.push({
          pageId: emptySlots[i].pageId,
          slotId: emptySlots[i].slotId,
          assetId: batchQueue[i].asset.id,
          filterId: batchQueue[i].filterId ?? "original",
        });
      }
      if (assignments.length > 0) {
        await onApplyBatchPhotos(assignments);
      }
      const leftover = batchQueue.length - countToFill;
      if (leftover > 0) {
        notify(
          "warning",
          `已按顺序填入 ${countToFill} 个空白照片位，多余的 ${leftover} 张照片已保留在「工程待用照片池」中。`
        );
      } else {
        notify("success", `已按顺序将 ${countToFill} 张照片填入空白照片位。`);
      }
      setBatchQueue([]);
      onClearPendingBatch();
    } finally {
      setApplyingBatch(false);
    }
  };

  const moveQueueItem = (idx: number, delta: number) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= batchQueue.length) return;
    setBatchQueue((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  return (
    <div
      style={{
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: "var(--bg-app)",
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setDragActive(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragActive(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragActive(false);
        if (e.dataTransfer.files?.length) {
          handleFilesSelected(e.dataTransfer.files);
        }
      }}
    >
      {/* Hidden inputs */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        style={{ display: "none" }}
        onChange={(e) => {
          if (e.target.files) handleFilesSelected(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={slotFileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        style={{ display: "none" }}
        onChange={(e) => {
          handleSlotFileSelected(e.target.files);
          e.target.value = "";
        }}
      />

      {/* Top Bar */}
      <header
        style={{
          height: 58,
          padding: "0 20px",
          background: "var(--bg-panel)",
          borderBottom: "1px solid var(--border-subtle)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          flexShrink: 0,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
          <button className="btn btn-secondary btn-sm" onClick={onBackToLibrary}>
            <ArrowLeft size={14} /> 我的画册
          </button>

          {editingName ? (
            <input
              autoFocus
              className="input"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={commitName}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitName();
                if (e.key === "Escape") {
                  setNameDraft(zine.name);
                  setEditingName(false);
                }
              }}
              style={{ width: 220, height: 30, fontSize: 14, fontWeight: 600 }}
            />
          ) : (
            <button
              type="button"
              onClick={() => setEditingName(true)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                background: "transparent",
                border: "none",
                padding: "4px 6px",
                borderRadius: 6,
                fontSize: 15,
                fontWeight: 600,
              }}
              title="点击重命名画册工程"
            >
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {zine.name}
              </span>
              <Pencil size={13} color="var(--text-muted)" />
            </button>
          )}

          <span className="badge badge-accent">{spec.shortLabel}</span>

          {saveState === "saved" && (
            <span className="badge badge-success">
              <Check size={11} /> 已保存
            </span>
          )}
          {saveState === "saving" && <span className="badge">保存中...</span>}
          {saveState === "error" && (
            <span className="badge badge-warning">保存失败</span>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button className="btn btn-secondary btn-sm" onClick={onOpenCameraBatch}>
            <Camera size={14} /> 拍照取材
          </button>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
          >
            <Upload size={14} /> {importing ? "导入中..." : "批量导入照片"}
          </button>
          <button className="btn btn-secondary btn-sm" onClick={onOpenPreview}>
            <BookOpen size={14} /> 翻页预览
          </button>
          <button className="btn btn-primary btn-sm" onClick={onOpenExport}>
            <Download size={14} /> 导出
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          padding: "20px 28px 36px",
          position: "relative",
        }}
      >
        {dragActive && (
          <div
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 900,
              background: "rgba(39, 158, 255, 0.16)",
              border: "3px dashed #279EFF",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              pointerEvents: "none",
            }}
          >
            <div
              style={{
                padding: "18px 28px",
                borderRadius: "var(--radius-lg)",
                background: "var(--bg-panel)",
                border: "1px solid var(--accent)",
                fontSize: 16,
                fontWeight: 600,
              }}
            >
              松手即可导入照片并按顺序填入空白照片位
            </div>
          </div>
        )}

        {/* Progress + Quick tips */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            marginBottom: 18,
            padding: "12px 16px",
            borderRadius: "var(--radius-md)",
            background: "var(--bg-panel)",
            border: "1px solid var(--border-subtle)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div style={{ fontSize: 13 }}>
              制作进度：<strong>{editedCount}</strong> / {pages.length} 页
            </div>
            <div
              style={{
                width: 140,
                height: 6,
                borderRadius: 999,
                background: "var(--bg-elevated)",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  width: `${(editedCount / Math.max(1, pages.length)) * 100}%`,
                  height: "100%",
                  background: "var(--accent)",
                  transition: "width 0.25s ease",
                }}
              />
            </div>
            <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
              剩余空白照片位：{emptySlots.length} 个
            </span>
          </div>

          <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
            点击任意页面进入单页编辑器；支持拖拽多张照片到此处批量填充空白位，未制作页面可直接预览或导出。
          </div>
        </div>

        {/* 8-page Grid */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
            gap: 18,
          }}
        >
          {pages.map((page) => {
            const pageEmptySlots = page.layers.filter(
              (l): l is PhotoSlotLayer => l.type === "photoSlot" && !l.assetId
            );
            const totalSlots = page.layers.filter((l) => l.type === "photoSlot").length;
            const filledSlots = totalSlots - pageEmptySlots.length;

            return (
              <div
                key={page.id}
                style={{
                  background: "var(--bg-panel)",
                  border: "1px solid var(--border-subtle)",
                  borderRadius: "var(--radius-md)",
                  overflow: "hidden",
                  display: "flex",
                  flexDirection: "column",
                  transition: "border-color 0.15s ease, transform 0.15s ease",
                }}
              >
                {/* Thumbnail clickable area */}
                <div
                  onClick={() => onOpenEditor(page.id)}
                  style={{
                    padding: 12,
                    background: "var(--bg-input)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                    position: "relative",
                    minHeight: 220,
                  }}
                >
                  <div
                    style={{
                      width: "100%",
                      maxHeight: 230,
                      aspectRatio: `${spec.logicalWidth} / ${spec.logicalHeight}`,
                      background: page.background.color || "#fff",
                      borderRadius: 4,
                      overflow: "hidden",
                      boxShadow: "0 8px 20px rgba(0,0,0,0.45)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {page.thumbnailDataUrl ? (
                      <img
                        src={page.thumbnailDataUrl}
                        alt={page.label}
                        style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }}
                      />
                    ) : (
                      <span style={{ fontSize: 12, color: "#64748b" }}>正在渲染缩略图...</span>
                    )}
                  </div>

                  <span
                    className="badge"
                    style={{
                      position: "absolute",
                      top: 10,
                      left: 10,
                      background: "rgba(13, 15, 20, 0.85)",
                    }}
                  >
                    P{page.index + 1} · {page.label}
                  </span>

                  <span
                    className={`badge ${page.status === "edited" ? "badge-success" : ""}`}
                    style={{
                      position: "absolute",
                      top: 10,
                      right: 10,
                      background:
                        page.status === "edited"
                          ? "rgba(20, 83, 45, 0.85)"
                          : "rgba(13, 15, 20, 0.85)",
                    }}
                  >
                    {page.status === "edited" ? "已编辑" : "空白模板"}
                  </span>
                </div>

                {/* Card footer */}
                <div
                  style={{
                    padding: "10px 12px",
                    borderTop: "1px solid var(--border-subtle)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                  }}
                >
                  <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                    照片位 {filledSlots}/{totalSlots}
                  </span>

                  <div style={{ display: "flex", gap: 6 }}>
                    {pageEmptySlots.length > 0 && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() =>
                          setSlotActionTarget({
                            pageId: page.id,
                            pageLabel: page.label,
                            pageIndex: page.index,
                            slotId: pageEmptySlots[0].id,
                            slotName: pageEmptySlots[0].name,
                          })
                        }
                        title="直接为空白照片位添加照片"
                      >
                        <ImagePlus size={13} /> 填图
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => onOpenEditor(page.id)}
                    >
                      <Edit3 size={13} /> 编辑
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Project PhotoPool */}
        {zine.photoPool.length > 0 && (
          <section
            style={{
              marginTop: 26,
              padding: 16,
              background: "var(--bg-panel)",
              border: "1px solid var(--border-subtle)",
              borderRadius: "var(--radius-md)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 12,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <FolderPlus size={16} color="var(--accent)" />
                <strong style={{ fontSize: 14 }}>
                  当前工程照片素材池（{zine.photoPool.length} 张）
                </strong>
              </div>
              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                所有导入或拍摄的原图均持久保存在本地工程中，可在任意单页编辑器内随时调用
              </span>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              {zine.photoPool.map((item, idx) => {
                const ast = assetMap.get(item.assetId);
                if (!ast) return null;
                return (
                  <div
                    key={`${item.assetId}_${idx}`}
                    style={{
                      width: 78,
                      height: 78,
                      borderRadius: 8,
                      overflow: "hidden",
                      border: "1px solid var(--border-subtle)",
                      background: "var(--bg-input)",
                      position: "relative",
                    }}
                    title={ast.license || "本地照片"}
                  >
                    <img
                      src={ast.thumbnailDataUrl}
                      alt={`素材 ${idx + 1}`}
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                    <span
                      style={{
                        position: "absolute",
                        bottom: 3,
                        right: 3,
                        padding: "1px 5px",
                        borderRadius: 4,
                        background: "rgba(0,0,0,0.72)",
                        fontSize: 10,
                        color: "#e2e8f0",
                      }}
                    >
                      {item.source === "camera" ? "相机" : "导入"}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>

      {/* Quick single slot source chooser */}
      <Modal
        open={Boolean(slotActionTarget)}
        onClose={() => setSlotActionTarget(null)}
        title={
          slotActionTarget
            ? `填充空白照片位 · P${slotActionTarget.pageIndex + 1} ${slotActionTarget.pageLabel}`
            : ""
        }
        maxWidth={460}
      >
        {slotActionTarget && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>
              目标容器：<strong>{slotActionTarget.slotName}</strong>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  const target = slotActionTarget;
                  setSlotActionTarget(null);
                  onOpenCameraForSlot(target.pageId, target.slotId);
                }}
              >
                <Camera size={15} /> 打开相机拍照
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => slotFileInputRef.current?.click()}
              >
                <Upload size={15} /> 本地照片导入
              </button>
            </div>

            {zine.photoPool.length > 0 && (
              <div>
                <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 8 }}>
                  或直接从本工程照片池选择：
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, maxHeight: 170, overflowY: "auto" }}>
                  {zine.photoPool.map((item, idx) => {
                    const ast = assetMap.get(item.assetId);
                    if (!ast) return null;
                    return (
                      <button
                        key={`${item.assetId}_${idx}`}
                        type="button"
                        onClick={async () => {
                          await onApplyBatchPhotos([
                            {
                              pageId: slotActionTarget.pageId,
                              slotId: slotActionTarget.slotId,
                              assetId: item.assetId,
                              filterId: item.filterId ?? "original",
                            },
                          ]);
                          setSlotActionTarget(null);
                          notify("success", `已填充至 ${slotActionTarget.pageLabel}`);
                        }}
                        style={{
                          width: 64,
                          height: 64,
                          padding: 0,
                          borderRadius: 6,
                          overflow: "hidden",
                          border: "1px solid var(--border-subtle)",
                        }}
                      >
                        <img
                          src={ast.thumbnailDataUrl}
                          alt="池内照片"
                          style={{ width: "100%", height: "100%", objectFit: "cover" }}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Batch Photo Fill Confirmation Modal */}
      <Modal
        open={batchQueue.length > 0}
        onClose={() => {
          if (!applyingBatch) {
            setBatchQueue([]);
            onClearPendingBatch();
          }
        }}
        title={`批量填充空白照片位（共 ${batchQueue.length} 张）`}
        maxWidth={640}
        footer={
          <>
            <button
              type="button"
              className="btn"
              disabled={applyingBatch}
              onClick={() => {
                setBatchQueue([]);
                onClearPendingBatch();
              }}
            >
              仅保留在照片池
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={applyingBatch || emptySlots.length === 0}
              onClick={handleConfirmBatch}
            >
              {applyingBatch
                ? "正在填充..."
                : `确认按顺序填充 (${Math.min(batchQueue.length, emptySlots.length)} 个空位)`}
            </button>
          </>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.5 }}>
            已保存原始图片至本地工程。确认后将按以下顺序自动填入<strong>尚未填充的空白照片位</strong>（不会覆盖已有照片或已编辑内容）。
          </div>

          {batchQueue.length > emptySlots.length && (
            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: 8,
                padding: "9px 12px",
                borderRadius: "var(--radius-sm)",
                background: "rgba(245, 158, 11, 0.12)",
                border: "1px solid rgba(245, 158, 11, 0.3)",
                color: "#fcd34d",
                fontSize: 12,
                lineHeight: 1.5,
              }}
            >
              <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>
                当前剩余空白照片位为 <strong>{emptySlots.length}</strong> 个，超出空位的{" "}
                <strong>{batchQueue.length - emptySlots.length}</strong>{" "}
                张照片将保留在本工程「照片素材池」中，不会丢失。
              </span>
            </div>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 320, overflowY: "auto" }}>
            {batchQueue.map((item, idx) => {
              const target = emptySlots[idx];
              return (
                <div
                  key={item.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    padding: 8,
                    borderRadius: "var(--radius-sm)",
                    background: "var(--bg-elevated)",
                    border: "1px solid var(--border-subtle)",
                  }}
                >
                  <img
                    src={item.asset.thumbnailDataUrl}
                    alt={`待填充 ${idx + 1}`}
                    style={{ width: 48, height: 48, borderRadius: 6, objectFit: "cover" }}
                  />
                  <div style={{ flex: 1, fontSize: 12 }}>
                    <div style={{ fontWeight: 600 }}>第 {idx + 1} 张</div>
                    <div style={{ color: target ? "#7cc4ff" : "#fcd34d", marginTop: 2 }}>
                      {target
                        ? `将填入：P${target.pageIndex + 1} ${target.pageLabel} · ${target.slotName}`
                        : "超出当前空位，将保留在工程照片池中"}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 4 }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon-sm"
                      disabled={idx === 0}
                      onClick={() => moveQueueItem(idx, -1)}
                      title="上移"
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon-sm"
                      disabled={idx === batchQueue.length - 1}
                      onClick={() => moveQueueItem(idx, 1)}
                      title="下移"
                    >
                      <ArrowDown size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon-sm"
                      onClick={() =>
                        setBatchQueue((prev) => prev.filter((q) => q.id !== item.id))
                      }
                      title="从此队列移除"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </Modal>
    </div>
  );
};
