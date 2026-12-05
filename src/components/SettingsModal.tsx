import React, { useEffect, useState } from "react";
import { X, HardDrive, ShieldCheck, AlertTriangle, Info } from "lucide-react";
import { estimateStorageUsage } from "../storage/db";

interface SettingsModalProps {
  zineCount: number;
  onClose: () => void;
}

function formatBytes(bytes: number): string {
  if (!bytes) return "0 MB";
  const mb = bytes / (1024 * 1024);
  if (mb < 1) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${mb.toFixed(1)} MB`;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ zineCount, onClose }) => {
  const [storage, setStorage] = useState<{
    usageBytes: number;
    quotaBytes: number;
    persisted: boolean;
  } | null>(null);

  useEffect(() => {
    estimateStorageUsage().then(setStorage);
  }, []);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ width: 600 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">设置与本地存储说明</h2>
          <button className="icon-btn" onClick={onClose} title="关闭">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {/* Version */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "12px 14px",
              background: "var(--bg-elevated)",
              borderRadius: "var(--radius-md)",
            }}
          >
            <div>
              <div style={{ fontWeight: 600, fontSize: 14 }}>Mini Zine · PC Web MVP</div>
              <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>
                独立数字小杂志创意影像工作台（纯本地运行，无需注册登录）
              </div>
            </div>
            <span className="badge-pill accent">v0.1.0</span>
          </div>

          {/* Local Storage */}
          <div
            style={{
              padding: 14,
              background: "var(--bg-elevated)",
              borderRadius: "var(--radius-md)",
              display: "flex",
              flexDirection: "column",
              gap: 8,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600, fontSize: 13 }}>
              <HardDrive size={16} color="#60b8ff" />
              <span>本地工程存储（IndexedDB）</span>
            </div>
            <div style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.6 }}>
              当前浏览器共有 <strong>{zineCount}</strong> 本本地画册工程。
              {storage && (
                <>
                  {" "}
                  已占用空间约 <strong>{formatBytes(storage.usageBytes)}</strong>
                  {storage.quotaBytes > 0 ? ` / 配额 ${formatBytes(storage.quotaBytes)}` : ""}。
                </>
              )}
            </div>
            <div
              style={{
                display: "flex",
                gap: 8,
                padding: "9px 11px",
                borderRadius: "var(--radius-sm)",
                background: "rgba(245, 158, 11, 0.1)",
                border: "1px solid rgba(245, 158, 11, 0.25)",
                color: "#fcd34d",
                fontSize: 12,
                lineHeight: 1.55,
              }}
            >
              <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>
                重要提示：所有可编辑工程与原图均保存在当前浏览器的本地站点数据中。
                清除浏览器站点数据、使用无痕模式、更换浏览器或更换访问域名/端口，都可能导致本地工程无法访问。
                建议重要作品及时通过「导出」下载高清成品至电脑。
              </span>
            </div>
          </div>

          {/* Privacy */}
          <div
            style={{
              padding: 14,
              background: "var(--bg-elevated)",
              borderRadius: "var(--radius-md)",
              display: "flex",
              flexDirection: "column",
              gap: 6,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600, fontSize: 13 }}>
              <ShieldCheck size={16} color="#4ade80" />
              <span>隐私与本地处理说明</span>
            </div>
            <div style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.6 }}>
              • 相机仅在点击拍照工作台时申请浏览器摄像头权限，不申请麦克风权限，关闭相机即停止视频流。
              <br />
              • 照片导入、WebGL LUT 调色、拼贴排版与高清导出均在本地浏览器完成，不会上传至外部服务器。
            </div>
          </div>

          {/* Licenses & Known Issues */}
          <div
            style={{
              padding: 14,
              background: "var(--bg-elevated)",
              borderRadius: "var(--radius-md)",
              display: "flex",
              flexDirection: "column",
              gap: 6,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600, fontSize: 13 }}>
              <Info size={16} color="#94a3b8" />
              <span>素材授权与当前版本说明</span>
            </div>
            <div style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.65 }}>
              • <strong>贴纸素材（31 个）：</strong>提取自用户提供的 Illustrator 源文件（贴纸文件.ai），包含像素、霓虹线条、标签票据、数字徽章与点阵装饰。
              <br />
              • <strong>LUT 滤镜（6 款）：</strong>来自 DAEDAL Free LUT Packs（33-point .cube，Rec.709），授权协议为{" "}
              <strong>CC0 1.0 Universal (Public Domain Dedication)</strong>。
              <br />
              • <strong>依赖库：</strong>React、Konva.js（MIT）、JSZip（MIT / GPLv3）、Lucide Icons（ISC）。
              <br />
              • <strong>V0.1.0 已知边界：</strong>暂不包含 AI 静态主体抠图、PDF/MP4 导出、自由增减页数；MasterGo 设计链接因需登录验证，当前 4:3 / 1:1 模板及部分 3:4 内页采用参考样板生成的默认 JSON 版式，后续可直接替换配置文件。
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn btn-primary" onClick={onClose}>
            我知道了
          </button>
        </div>
      </div>
    </div>
  );
};
