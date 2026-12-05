import React, { useMemo, useState } from "react";
import { X, Download, AlertTriangle, CheckCircle2, FileArchive } from "lucide-react";
import { ASPECT_SPECS } from "../types/zine";
import type { Zine, ZinePage } from "../types/zine";
import { exportZinePages } from "../features/export/pageRenderer";

type ExportScope = "current" | "selected" | "edited" | "all";

interface ExportModalProps {
  zine: Zine;
  pages: ZinePage[];
  currentPageId?: string;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  zine,
  pages,
  currentPageId,
  onClose,
}) => {
  const defaultScope: ExportScope = currentPageId ? "current" : "all";
  const [scope, setScope] = useState<ExportScope>(defaultScope);
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    currentPageId ? [currentPageId] : pages.map((p) => p.id)
  );
  const [format, setFormat] = useState<"png" | "jpg">("png");
  const [packZip, setPackZip] = useState<boolean>(true);
  const [exporting, setExporting] = useState<boolean>(false);
  const [progress, setProgress] = useState<{ current: number; total: number; label: string } | null>(
    null
  );
  const [doneMsg, setDoneMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const spec = ASPECT_SPECS[zine.aspectRatio];
  const editedPages = useMemo(() => pages.filter((p) => p.status === "edited"), [pages]);

  const targetPages = useMemo(() => {
    if (scope === "current" && currentPageId) {
      return pages.filter((p) => p.id === currentPageId);
    }
    if (scope === "selected") {
      return pages.filter((p) => selectedIds.includes(p.id));
    }
    if (scope === "edited") {
      return editedPages;
    }
    return pages;
  }, [scope, currentPageId, pages, selectedIds, editedPages]);

  const blankCountInTarget = targetPages.filter((p) => p.status === "blank").length;

  const toggleSelectPage = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleExport = async () => {
    if (targetPages.length === 0 || exporting) return;
    setExporting(true);
    setDoneMsg(null);
    setErrorMsg(null);
    try {
      const res = await exportZinePages({
        zine,
        pages: targetPages,
        format,
        packZip: targetPages.length > 1 ? packZip : false,
        onProgress: (current, total, label) => setProgress({ current, total, label }),
      });
      setDoneMsg(
        res.mode === "zip"
          ? `已生成包含 ${res.exportedCount} 页高清图片的 ZIP 压缩包并发起下载（保存位置由浏览器下载设置决定）。`
          : `已生成 ${res.exportedCount} 页高清 ${format.toUpperCase()} 图片并发起下载（保存位置由浏览器下载设置决定）。`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "导出失败，请重试");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={() => !exporting && onClose()}>
      <div
        className="modal-card"
        style={{ width: 640 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2 className="modal-title">导出高清成品</h2>
            <p style={{ margin: "4px 0 0", fontSize: 12, color: "var(--text-secondary)" }}>
              使用原始高清照片及当前排版重新渲染（{spec.exportWidth}×{spec.exportHeight} px），不影响本地工程
            </p>
          </div>
          <button className="icon-btn" onClick={onClose} disabled={exporting} title="关闭">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {/* Scope */}
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" }}>
              导出范围
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {currentPageId && (
                <button
                  type="button"
                  className={scope === "current" ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm"}
                  onClick={() => setScope("current")}
                >
                  当前页面
                </button>
              )}
              <button
                type="button"
                className={scope === "selected" ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm"}
                onClick={() => setScope("selected")}
              >
                选定页面 ({selectedIds.length})
              </button>
              <button
                type="button"
                className={scope === "edited" ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm"}
                onClick={() => setScope("edited")}
              >
                已制作页面 ({editedPages.length})
              </button>
              <button
                type="button"
                className={scope === "all" ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm"}
                onClick={() => setScope("all")}
              >
                整本画册 ({pages.length}页)
              </button>
            </div>
          </div>

          {/* Page checkboxes when scope === 'selected' */}
          {scope === "selected" && (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(4, 1fr)",
                gap: 8,
                padding: 10,
                background: "var(--bg-elevated)",
                borderRadius: "var(--radius-md)",
              }}
            >
              {pages.map((p) => {
                const checked = selectedIds.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => toggleSelectPage(p.id)}
                    style={{
                      padding: "8px 10px",
                      borderRadius: "var(--radius-sm)",
                      background: checked ? "var(--accent-soft)" : "var(--bg-panel)",
                      border: `1px solid ${checked ? "var(--accent)" : "var(--border-subtle)"}`,
                      fontSize: 12,
                      textAlign: "left",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <span>
                      P{p.index + 1} {p.label}
                    </span>
                    <span
                      style={{
                        fontSize: 10,
                        color: p.status === "edited" ? "#4ade80" : "var(--text-muted)",
                      }}
                    >
                      {p.status === "edited" ? "已编辑" : "空白"}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Blank page warning */}
          {blankCountInTarget > 0 && (
            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: 8,
                padding: "9px 12px",
                borderRadius: "var(--radius-sm)",
                background: "rgba(245, 158, 11, 0.1)",
                border: "1px solid rgba(245, 158, 11, 0.28)",
                color: "#fcd34d",
                fontSize: 12,
                lineHeight: 1.5,
              }}
            >
              <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>
                当前选中范围包含 <strong>{blankCountInTarget}</strong> 个未制作空白模板页（导出时将隐藏编辑提示并保留原始模板样式）。如需仅导出已制作页面，可切换上方范围。
              </span>
            </div>
          )}

          {/* Format + ZIP */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" }}>
                图片格式
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  type="button"
                  className={format === "png" ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm"}
                  onClick={() => setFormat("png")}
                >
                  PNG（无损高清）
                </button>
                <button
                  type="button"
                  className={format === "jpg" ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm"}
                  onClick={() => setFormat("jpg")}
                >
                  JPG（体积更小）
                </button>
              </div>
            </div>

            {targetPages.length > 1 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" }}>
                  多页下载方式
                </div>
                <button
                  type="button"
                  className={packZip ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm"}
                  onClick={() => setPackZip((v) => !v)}
                  style={{ justifyContent: "flex-start" }}
                >
                  <FileArchive size={14} />
                  {packZip ? "打包为 ZIP 下载（推荐）" : "逐张分别下载"}
                </button>
              </div>
            )}
          </div>

          {exporting && progress && (
            <div
              style={{
                padding: 12,
                borderRadius: "var(--radius-sm)",
                background: "var(--bg-elevated)",
                fontSize: 13,
              }}
            >
              正在渲染导出第 {progress.current} / {progress.total} 页（{progress.label}）...
            </div>
          )}

          {doneMsg && (
            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: 8,
                padding: "10px 12px",
                borderRadius: "var(--radius-sm)",
                background: "rgba(34, 197, 94, 0.12)",
                border: "1px solid rgba(34, 197, 94, 0.3)",
                color: "#86efac",
                fontSize: 12,
                lineHeight: 1.5,
              }}
            >
              <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{doneMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div
              style={{
                padding: "10px 12px",
                borderRadius: "var(--radius-sm)",
                background: "var(--danger-soft)",
                border: "1px solid rgba(239, 68, 68, 0.3)",
                color: "#fca5a5",
                fontSize: 12,
              }}
            >
              {errorMsg}
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onClose}
            disabled={exporting}
          >
            关闭
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={targetPages.length === 0 || exporting}
            onClick={handleExport}
          >
            <Download size={15} />
            {exporting ? "生成中..." : `导出 (${targetPages.length} 页)`}
          </button>
        </div>
      </div>
    </div>
  );
};
