import React, { useState } from "react";
import { X, Check, Lock } from "lucide-react";
import { ASPECT_SPECS } from "../types/zine";
import type { AspectRatio } from "../types/zine";

interface CreateZineModalProps {
  defaultName: string;
  onClose: () => void;
  onCreate: (params: { aspectRatio: AspectRatio; name: string }) => Promise<void>;
}

const ASPECT_ORDER: AspectRatio[] = ["3:4", "1:1", "4:3"];

export const CreateZineModal: React.FC<CreateZineModalProps> = ({
  defaultName,
  onClose,
  onCreate,
}) => {
  const [selectedRatio, setSelectedRatio] = useState<AspectRatio>("3:4");
  const [name, setName] = useState(defaultName);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await onCreate({
        aspectRatio: selectedRatio,
        name: name.trim() || defaultName,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "创建画册失败，请重试");
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={() => !submitting && onClose()}>
      <div
        className="modal-card"
        style={{ width: 760 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2 className="modal-title">新建画册 · 选择画幅</h2>
            <p style={{ margin: "4px 0 0", fontSize: 12, color: "var(--text-secondary)" }}>
              自动加载对应 8 页默认版式（封面 + 6 内页 + 封底），创建后画幅比例不可更改
            </p>
          </div>
          <button className="icon-btn" onClick={onClose} disabled={submitting} title="关闭">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, 1fr)",
                gap: 14,
              }}
            >
              {ASPECT_ORDER.map((ratio) => {
                const spec = ASPECT_SPECS[ratio];
                const active = selectedRatio === ratio;
                const boxW = ratio === "4:3" ? 96 : ratio === "1:1" ? 80 : 66;
                const boxH = ratio === "4:3" ? 72 : ratio === "1:1" ? 80 : 88;
                return (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => setSelectedRatio(ratio)}
                    style={{
                      textAlign: "left",
                      padding: 16,
                      borderRadius: "var(--radius-md)",
                      background: active ? "var(--accent-soft)" : "var(--bg-elevated)",
                      border: `1.5px solid ${active ? "var(--accent)" : "var(--border-subtle)"}`,
                      display: "flex",
                      flexDirection: "column",
                      gap: 12,
                      position: "relative",
                      transition: "all 0.15s",
                    }}
                  >
                    {active && (
                      <span
                        style={{
                          position: "absolute",
                          top: 10,
                          right: 10,
                          width: 20,
                          height: 20,
                          borderRadius: "50%",
                          background: "var(--accent)",
                          color: "#fff",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Check size={13} />
                      </span>
                    )}

                    {/* Cover + Spread mini diagram */}
                    <div
                      style={{
                        height: 112,
                        borderRadius: 8,
                        background: "var(--bg-root)",
                        border: "1px solid var(--border-subtle)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 12,
                        padding: 10,
                      }}
                    >
                      {/* Single cover */}
                      <div
                        style={{
                          width: boxW * 0.65,
                          height: boxH * 0.65,
                          borderRadius: 3,
                          background: "#279EFF",
                          border: "2px solid #fff",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 9,
                          fontWeight: 700,
                          color: "#fff",
                        }}
                      >
                        封面
                      </div>
                      {/* Double spread */}
                      <div style={{ display: "flex", gap: 1 }}>
                        <div
                          style={{
                            width: boxW * 0.45,
                            height: boxH * 0.45,
                            background: "#fffeee",
                            borderRadius: "2px 0 0 2px",
                          }}
                        />
                        <div
                          style={{
                            width: boxW * 0.45,
                            height: boxH * 0.45,
                            background: "#e2e8f0",
                            borderRadius: "0 2px 2px 0",
                          }}
                        />
                      </div>
                    </div>

                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span style={{ fontWeight: 600, fontSize: 15 }}>{spec.label}</span>
                      </div>
                      <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 3 }}>
                        逻辑 {spec.logicalWidth}×{spec.logicalHeight} · 导出 {spec.exportWidth}×
                        {spec.exportHeight}
                      </div>
                      <div
                        style={{
                          fontSize: 12,
                          color: "var(--text-secondary)",
                          marginTop: 6,
                          lineHeight: 1.45,
                        }}
                      >
                        {spec.description}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <label style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                画册名称（工程名称与封面文字相互独立，之后可随时修改）
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例如：Untitled Zine 01"
                style={{ padding: "9px 12px", fontSize: 14 }}
                maxLength={60}
              />
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                fontSize: 12,
                color: "var(--text-secondary)",
                padding: "9px 12px",
                borderRadius: "var(--radius-sm)",
                background: "var(--bg-elevated)",
              }}
            >
              <Lock size={14} color="#60b8ff" />
              <span>
                画幅选定创建后将锁定为 <strong>{ASPECT_SPECS[selectedRatio].label}</strong>，内置 8 个默认模板页（支持仅制作部分页面）。
              </span>
            </div>

            {error && (
              <div style={{ color: "#f87171", fontSize: 13 }}>{error}</div>
            )}
          </div>

          <div className="modal-footer">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={submitting}
            >
              取消
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? "正在创建..." : "创建画册"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
