import React, { useState } from "react";
import {
  BookOpen,
  Clock,
  MoreHorizontal,
  Pencil,
  Plus,
  Settings,
  Trash2,
} from "lucide-react";
import { ASPECT_SPECS } from "../types/zine";
import type { Zine, ZinePage } from "../types/zine";
import { Modal } from "../components/Modal";

interface MyZinesPageProps {
  zines: Zine[];
  zinePagesMap: Record<string, ZinePage[]>;
  loading: boolean;
  onOpenCreate: () => void;
  onOpenZine: (zineId: string) => void;
  onRenameZine: (zineId: string, newName: string) => Promise<void>;
  onDeleteZine: (zineId: string) => Promise<void>;
  onOpenSettings: () => void;
}

function formatDateTime(ts: number): string {
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${mm}-${dd} ${hh}:${mi}`;
}

export const MyZinesPage: React.FC<MyZinesPageProps> = ({
  zines,
  zinePagesMap,
  loading,
  onOpenCreate,
  onOpenZine,
  onRenameZine,
  onDeleteZine,
  onOpenSettings,
}) => {
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [renameTarget, setRenameTarget] = useState<Zine | null>(null);
  const [renameInput, setRenameInput] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<Zine | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  const handleConfirmRename = async () => {
    if (!renameTarget || !renameInput.trim() || busyAction) return;
    setBusyAction(true);
    try {
      await onRenameZine(renameTarget.id, renameInput.trim());
      setRenameTarget(null);
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || busyAction) return;
    setBusyAction(true);
    try {
      await onDeleteZine(deleteTarget.id);
      setDeleteTarget(null);
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        background: "var(--bg-app)",
      }}
      onClick={() => {
        if (menuOpenId) setMenuOpenId(null);
      }}
    >
      {/* Top header */}
      <header
        style={{
          height: 60,
          padding: "0 28px",
          borderBottom: "1px solid var(--border-subtle)",
          background: "var(--bg-panel)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexShrink: 0,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div
            style={{
              width: 32,
              height: 32,
              borderRadius: 8,
              background: "var(--accent)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#fff",
              fontWeight: 900,
              fontSize: 15,
              letterSpacing: -0.5,
            }}
          >
            MZ
          </div>
          <div>
            <div style={{ fontSize: 15, fontWeight: 700, letterSpacing: 0.2 }}>
              Mini Zine
            </div>
            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
              独立影像小杂志工作台 · PC Web MVP
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <button type="button" className="btn btn-ghost" onClick={onOpenSettings}>
            <Settings size={15} /> 设置与说明
          </button>
          <button type="button" className="btn btn-primary" onClick={onOpenCreate}>
            <Plus size={16} /> 新建画册
          </button>
        </div>
      </header>

      {/* Main content */}
      <main style={{ flex: 1, overflowY: "auto", padding: "28px 32px" }}>
        <div style={{ maxWidth: 1280, margin: "0 auto" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 20,
            }}
          >
            <div>
              <h1 style={{ margin: 0, fontSize: 20, fontWeight: 600 }}>我的画册</h1>
              <p style={{ margin: "4px 0 0", fontSize: 12, color: "var(--text-secondary)" }}>
                按最近编辑时间排序 · 所有工程保存在本地浏览器中
              </p>
            </div>
            {zines.length > 0 && (
              <span className="badge">{zines.length} 本画册</span>
            )}
          </div>

          {loading ? (
            <div
              style={{
                padding: 80,
                textAlign: "center",
                color: "var(--text-secondary)",
                fontSize: 14,
              }}
            >
              正在加载本地画册工程...
            </div>
          ) : zines.length === 0 ? (
            <div
              style={{
                marginTop: 32,
                padding: "72px 24px",
                borderRadius: "var(--radius-lg)",
                border: "1px dashed var(--border-strong)",
                background: "var(--bg-panel)",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                textAlign: "center",
                gap: 14,
              }}
            >
              <div
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 16,
                  background: "var(--accent-soft)",
                  color: "var(--accent)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <BookOpen size={26} />
              </div>
              <div>
                <div style={{ fontSize: 16, fontWeight: 600 }}>还没有创作任何画册</div>
                <div
                  style={{
                    fontSize: 13,
                    color: "var(--text-secondary)",
                    marginTop: 6,
                    maxWidth: 440,
                    lineHeight: 1.6,
                  }}
                >
                  选择 4:3、1:1 或 3:4 画幅创建一本 8 页独立小杂志，可用电脑摄像头拍照或导入照片，随时保存并分多次完成。
                </div>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                style={{ marginTop: 6, height: 38, padding: "0 18px" }}
                onClick={onOpenCreate}
              >
                <Plus size={16} /> 创建第一本画册
              </button>
            </div>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(248px, 1fr))",
                gap: 18,
              }}
            >
              {zines.map((zine) => {
                const pages = zinePagesMap[zine.id] ?? [];
                const cover = pages[0];
                const editedCount = pages.filter((p) => p.status === "edited").length;
                const totalCount = zine.pageIds.length || pages.length || 8;
                const spec = ASPECT_SPECS[zine.aspectRatio];

                return (
                  <div
                    key={zine.id}
                    style={{
                      background: "var(--bg-panel)",
                      border: "1px solid var(--border-subtle)",
                      borderRadius: "var(--radius-md)",
                      overflow: "visible",
                      position: "relative",
                      display: "flex",
                      flexDirection: "column",
                      transition: "border-color 0.15s ease, transform 0.15s ease",
                    }}
                  >
                    {/* Cover preview clickable */}
                    <div
                      onClick={() => onOpenZine(zine.id)}
                      style={{
                        height: 220,
                        background: "#0d0f12",
                        borderBottom: "1px solid var(--border-subtle)",
                        borderRadius: "var(--radius-md) var(--radius-md) 0 0",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        padding: 14,
                        cursor: "pointer",
                        overflow: "hidden",
                      }}
                    >
                      {cover?.thumbnailDataUrl ? (
                        <img
                          src={cover.thumbnailDataUrl}
                          alt={zine.name}
                          style={{
                            maxWidth: "100%",
                            maxHeight: "100%",
                            objectFit: "contain",
                            borderRadius: 4,
                            boxShadow: "0 8px 24px rgba(0,0,0,0.45)",
                          }}
                        />
                      ) : (
                        <div
                          style={{
                            aspectRatio: zine.aspectRatio.replace(":", " / "),
                            height: zine.aspectRatio === "4:3" ? 130 : 176,
                            background: cover?.background.color || "#279EFF",
                            borderRadius: 4,
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            justifyContent: "center",
                            padding: 12,
                            color: "rgba(255,255,255,0.85)",
                            fontSize: 12,
                            fontWeight: 600,
                            boxShadow: "0 8px 24px rgba(0,0,0,0.45)",
                          }}
                        >
                          <span>{spec.shortLabel}</span>
                          <span style={{ fontSize: 11, opacity: 0.75, marginTop: 4 }}>
                            点击打开画册
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Metadata */}
                    <div style={{ padding: "12px 14px", display: "flex", flexDirection: "column", gap: 8 }}>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                        <div
                          onClick={() => onOpenZine(zine.id)}
                          style={{
                            fontSize: 14,
                            fontWeight: 600,
                            cursor: "pointer",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                            flex: 1,
                          }}
                          title={zine.name}
                        >
                          {zine.name}
                        </div>

                        <div style={{ position: "relative" }}>
                          <button
                            type="button"
                            className="btn btn-ghost btn-icon-sm"
                            aria-label="更多操作"
                            onClick={(e) => {
                              e.stopPropagation();
                              setMenuOpenId(menuOpenId === zine.id ? null : zine.id);
                            }}
                          >
                            <MoreHorizontal size={16} />
                          </button>

                          {menuOpenId === zine.id && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              style={{
                                position: "absolute",
                                right: 0,
                                top: "100%",
                                marginTop: 4,
                                width: 136,
                                background: "var(--bg-elevated)",
                                border: "1px solid var(--border-strong)",
                                borderRadius: "var(--radius-sm)",
                                boxShadow: "0 12px 28px rgba(0,0,0,0.5)",
                                padding: 4,
                                zIndex: 50,
                                display: "flex",
                                flexDirection: "column",
                                gap: 2,
                              }}
                            >
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                style={{ justifyContent: "flex-start" }}
                                onClick={() => {
                                  setMenuOpenId(null);
                                  setRenameTarget(zine);
                                  setRenameInput(zine.name);
                                }}
                              >
                                <Pencil size={13} /> 重命名
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                style={{ justifyContent: "flex-start", color: "#fca5a5" }}
                                onClick={() => {
                                  setMenuOpenId(null);
                                  setDeleteTarget(zine);
                                }}
                              >
                                <Trash2 size={13} /> 删除画册
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          fontSize: 11,
                          color: "var(--text-secondary)",
                        }}
                      >
                        <span className="badge">{spec.shortLabel}</span>
                        <span>
                          已制作 {editedCount} / {totalCount} 页
                        </span>
                      </div>

                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 5,
                          fontSize: 11,
                          color: "var(--text-muted)",
                        }}
                      >
                        <Clock size={11} />
                        <span>最近编辑 {formatDateTime(zine.updatedAt)}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>

      {/* Rename Modal */}
      <Modal
        open={!!renameTarget}
        onClose={() => !busyAction && setRenameTarget(null)}
        title="重命名画册"
        maxWidth={420}
        footer={
          <>
            <button
              type="button"
              className="btn"
              onClick={() => setRenameTarget(null)}
              disabled={busyAction}
            >
              取消
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleConfirmRename}
              disabled={busyAction || !renameInput.trim()}
            >
              保存名称
            </button>
          </>
        }
      >
        <input
          className="input"
          value={renameInput}
          onChange={(e) => setRenameInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleConfirmRename();
          }}
          autoFocus
          maxLength={60}
        />
      </Modal>

      {/* Delete Confirm Modal */}
      <Modal
        open={!!deleteTarget}
        onClose={() => !busyAction && setDeleteTarget(null)}
        title="确认删除画册"
        maxWidth={440}
        footer={
          <>
            <button
              type="button"
              className="btn"
              onClick={() => setDeleteTarget(null)}
              disabled={busyAction}
            >
              保留画册
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={handleConfirmDelete}
              disabled={busyAction}
            >
              {busyAction ? "正在删除..." : "确认永久删除"}
            </button>
          </>
        }
      >
        <div style={{ fontSize: 13, lineHeight: 1.65, color: "var(--text-secondary)" }}>
          确定删除画册{" "}
          <strong style={{ color: "var(--text-primary)" }}>
            「{deleteTarget?.name}」
          </strong>{" "}
          吗？
          <br />
          删除后，浏览器本地保存的工程排版及关联照片将被移除且
          <strong style={{ color: "#fca5a5" }}>不可恢复</strong>
          （已导出下载到电脑的图片不受影响）。
        </div>
      </Modal>
    </div>
  );
};
