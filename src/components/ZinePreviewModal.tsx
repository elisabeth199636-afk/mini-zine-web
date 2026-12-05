import React, { useEffect, useState } from "react";
import { X, ChevronLeft, ChevronRight, Download, Edit3 } from "lucide-react";
import type { Zine, ZinePage } from "../types/zine";
import { ASPECT_SPECS } from "../types/zine";
import { renderPageToCanvas } from "../features/export/pageRenderer";

interface ZinePreviewModalProps {
  zine: Zine;
  pages: ZinePage[];
  initialPageIndex?: number;
  onClose: () => void;
  onEditPage?: (pageId: string) => void;
  onOpenExport: () => void;
}

interface SpreadStep {
  title: string;
  pageIndices: number[];
}

export const ZinePreviewModal: React.FC<ZinePreviewModalProps> = ({
  zine,
  pages,
  initialPageIndex = 0,
  onClose,
  onEditPage,
  onOpenExport,
}) => {
  // Build spreads: Cover (0), Inner spreads ([1,2], [3,4], [5,6]), Back (7)
  const spreads: SpreadStep[] = [];
  if (pages.length > 0) {
    spreads.push({ title: "P1 · 封面", pageIndices: [0] });
    for (let i = 1; i < pages.length - 1; i += 2) {
      if (i + 1 < pages.length - 1) {
        spreads.push({
          title: `P${i + 1} - P${i + 2} · 内页展开`,
          pageIndices: [i, i + 1],
        });
      } else {
        spreads.push({ title: `P${i + 1} · 内页`, pageIndices: [i] });
      }
    }
    if (pages.length > 1) {
      spreads.push({
        title: `P${pages.length} · 封底`,
        pageIndices: [pages.length - 1],
      });
    }
  }

  const startStep = Math.max(
    0,
    spreads.findIndex((s) => s.pageIndices.includes(initialPageIndex))
  );
  const [stepIdx, setStepIdx] = useState(startStep);
  const [renderedUrls, setRenderedUrls] = useState<Record<string, string>>({});
  const [rendering, setRendering] = useState(false);

  const currentSpread = spreads[stepIdx] ?? { title: "", pageIndices: [] };
  const spec = ASPECT_SPECS[zine.aspectRatio];

  // On-demand render current spread + adjacent spreads for smooth flipping without loading all pages at once
  useEffect(() => {
    let cancelled = false;
    const indicesToRender = new Set<number>();
    for (const offset of [0, 1, -1]) {
      const s = spreads[stepIdx + offset];
      if (s) s.pageIndices.forEach((pi) => indicesToRender.add(pi));
    }

    const loadPages = async () => {
      const needed = Array.from(indicesToRender).filter((pi) => {
        const p = pages[pi];
        return p && !renderedUrls[p.id];
      });
      if (needed.length === 0) return;

      setRendering(true);
      for (const pi of needed) {
        if (cancelled) break;
        const p = pages[pi];
        if (!p) continue;
        try {
          const canvas = await renderPageToCanvas(p, zine.aspectRatio, {
            pixelRatio: 0.75,
            showEmptyPlaceholder: false,
            maxPhotoDim: 1100,
          });
          const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
          if (!cancelled) {
            setRenderedUrls((prev) => ({ ...prev, [p.id]: dataUrl }));
          }
        } catch {
          // Ignore transient render failure
        }
      }
      if (!cancelled) setRendering(false);
    };

    loadPages();
    return () => {
      cancelled = true;
    };
  }, [stepIdx, pages, zine.aspectRatio]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") {
        setStepIdx((i) => Math.max(0, i - 1));
      } else if (e.key === "ArrowRight") {
        setStepIdx((i) => Math.min(spreads.length - 1, i + 1));
      } else if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [spreads.length, onClose]);

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1100,
        background: "#080a0d",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Top bar */}
      <div
        style={{
          height: 56,
          padding: "0 20px",
          borderBottom: "1px solid var(--border-subtle)",
          background: "var(--bg-panel)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <button className="btn btn-secondary btn-sm" onClick={onClose}>
            <X size={15} /> 退出预览
          </button>
          <span style={{ fontWeight: 600, fontSize: 15 }}>{zine.name}</span>
          <span className="badge-pill accent">{spec.shortLabel}</span>
          <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
            {currentSpread.title}
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {onEditPage && currentSpread.pageIndices.length > 0 && (
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => {
                const targetPage = pages[currentSpread.pageIndices[0]];
                if (targetPage) onEditPage(targetPage.id);
              }}
            >
              <Edit3 size={14} /> 返回编辑当前页
            </button>
          )}
          <button className="btn btn-primary btn-sm" onClick={onOpenExport}>
            <Download size={14} /> 导出画册
          </button>
        </div>
      </div>

      {/* Spread stage */}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 20,
          padding: "24px 32px",
          position: "relative",
        }}
      >
        <button
          className="icon-btn"
          style={{
            width: 44,
            height: 44,
            borderRadius: "50%",
            background: "var(--bg-elevated)",
            border: "1px solid var(--border-subtle)",
          }}
          disabled={stepIdx <= 0}
          onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
          title="上一页 (←)"
        >
          <ChevronLeft size={22} />
        </button>

        <div
          style={{
            flex: 1,
            height: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: currentSpread.pageIndices.length > 1 ? 4 : 0,
            overflow: "hidden",
          }}
        >
          {currentSpread.pageIndices.map((pi, idx) => {
            const page = pages[pi];
            if (!page) return null;
            const imgSrc = renderedUrls[page.id] || page.thumbnailDataUrl;
            const isSpread = currentSpread.pageIndices.length > 1;
            return (
              <div
                key={page.id}
                onClick={() => {
                  if (isSpread && idx === 0 && stepIdx > 0) setStepIdx(stepIdx - 1);
                  else if (stepIdx < spreads.length - 1) setStepIdx(stepIdx + 1);
                }}
                style={{
                  height: "min(74vh, 660px)",
                  maxWidth: isSpread ? "46%" : "82%",
                  aspectRatio: `${spec.logicalWidth} / ${spec.logicalHeight}`,
                  background: page.background.color || "#fff",
                  borderRadius: isSpread
                    ? idx === 0
                      ? "4px 0 0 4px"
                      : "0 4px 4px 0"
                    : 4,
                  boxShadow: isSpread
                    ? idx === 0
                      ? "-12px 18px 40px rgba(0,0,0,0.55), inset -12px 0 24px rgba(0,0,0,0.14)"
                      : "12px 18px 40px rgba(0,0,0,0.55), inset 12px 0 24px rgba(0,0,0,0.14)"
                    : "0 20px 55px rgba(0,0,0,0.65)",
                  overflow: "hidden",
                  cursor: "pointer",
                  position: "relative",
                  transition: "transform 0.2s ease",
                }}
                title="点击翻页"
              >
                {imgSrc ? (
                  <img
                    src={imgSrc}
                    alt={page.label}
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "contain",
                      display: "block",
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: "100%",
                      height: "100%",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "var(--text-muted)",
                      fontSize: 13,
                    }}
                  >
                    正在渲染 {page.label}...
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <button
          className="icon-btn"
          style={{
            width: 44,
            height: 44,
            borderRadius: "50%",
            background: "var(--bg-elevated)",
            border: "1px solid var(--border-subtle)",
          }}
          disabled={stepIdx >= spreads.length - 1}
          onClick={() => setStepIdx((i) => Math.min(spreads.length - 1, i + 1))}
          title="下一页 (→)"
        >
          <ChevronRight size={22} />
        </button>
      </div>

      {/* Bottom pagination */}
      <div
        style={{
          height: 50,
          borderTop: "1px solid var(--border-subtle)",
          background: "var(--bg-panel)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 10,
          fontSize: 12,
          color: "var(--text-secondary)",
        }}
      >
        {spreads.map((s, idx) => (
          <button
            key={s.title}
            onClick={() => setStepIdx(idx)}
            className={idx === stepIdx ? "btn btn-primary btn-sm" : "btn btn-ghost btn-sm"}
          >
            {idx === 0 ? "封面" : idx === spreads.length - 1 ? "封底" : `${s.pageIndices.map((p) => `P${p + 1}`).join("-")}`}
          </button>
        ))}
        <span style={{ marginLeft: 8, color: "var(--text-muted)" }}>
          支持键盘 ← / → 翻页{rendering ? " · 渲染中..." : ""}
        </span>
      </div>
    </div>
  );
};
