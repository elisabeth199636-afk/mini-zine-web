import React, { useEffect, useState } from "react";
import { X, HardDrive, ShieldCheck, AlertTriangle, Info } from "lucide-react";
import { estimateStorageUsage } from "../storage/db";
import { BACKGROUND_TEXTURES, STICKERS_CATALOG } from "../features/zine/assetsCatalog";
import { MOBILE_SITE_URL } from "../versionNavigation";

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
              <div style={{ fontWeight: 600, fontSize: 14 }}>Mini Zine · PC Web</div>
              <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>
                自由画册与单页模板创意影像工作台（纯本地运行，无需注册登录）
              </div>
            </div>
            <span className="badge-pill accent">v0.4.1</span>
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
              <HardDrive size={16} color="var(--accent)" />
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
            <div className="alert-warning">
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
              <ShieldCheck size={16} color="var(--success-text)" />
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
              <Info size={16} color="var(--text-secondary)" />
              <span>素材授权与当前版本说明</span>
            </div>
            <div style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.65 }}>
              • <strong>贴纸素材（{STICKERS_CATALOG.length} 个）：</strong>分为「普通贴纸」（{STICKERS_CATALOG.filter((s) => s.category === "normal").length} 个，独立装饰元素）与「全屏贴纸」（{STICKERS_CATALOG.filter((s) => s.category === "fullscreen").length} 个，整页装饰覆盖），列表使用缩略图按需加载，编辑与导出使用原始高清素材。
              <br />
              • <strong>页面纸张与材质（{BACKGROUND_TEXTURES.length} 款）：</strong>左侧「纸张（Paper）」模块区分纯色底色（与「模板配色」实时同步）与整页真实纸张材质（等比 Cover 覆盖，不平铺不拉伸）及程序化网点/方格底纹。
              <br />
              • <strong>LUT 滤镜（6 款）：</strong>来自 DAEDAL Free LUT Packs（33-point .cube，Rec.709），授权协议为{" "}
              <strong>CC0 1.0 Universal (Public Domain Dedication)</strong>。
              <br />
              • <strong>依赖库：</strong>React、Konva.js（MIT）、JSZip（MIT / GPLv3）、Lucide Icons（ISC）。
              <br />
              • <strong>V0.4.1 当前边界：</strong>已支持自由增减页数、三种画幅独立单页模板库、模板面板内嵌「模板配色」与当前模板缩略图实时配色适配、左侧「纸张（Paper）」纯色/材质分区与互斥切换提示、全屏贴纸覆盖范围切换（整页覆盖 / 仅覆盖照片联合蒙版，图案级精准命中）、贴纸素材库中英文/标签实时搜索、跨画册全局最近使用与收藏、贴纸四角直接旋转、浮动快捷工具栏、普通贴纸临时试用与拖拽直加、全屏贴纸预览替换、上下文引导与照片精细裁切；暂不包含纸张材质与模板色块独立分层叠加、用户自定义贴纸上传、AI 抠图/搜索、PDF 导出与云端同步。
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <a className="btn btn-secondary" href={MOBILE_SITE_URL}>打开移动版</a>
          <button className="btn btn-primary" onClick={onClose}>
            我知道了
          </button>
        </div>
      </div>
    </div>
  );
};
