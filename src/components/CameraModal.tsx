import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  X,
  FlipHorizontal,
  Timer,
  Trash2,
  RotateCcw,
  Check,
  Upload,
  AlertCircle,
} from "lucide-react";
import { ASPECT_SPECS } from "../types/zine";
import type { AspectRatio } from "../types/zine";
import { FILTERS_CATALOG } from "../features/zine/assetsCatalog";
import { createLiveCameraLutRenderer, applyLutToImage } from "../features/filters/lutEngine";

export interface CapturedPhotoItem {
  id: string;
  originalBlob: Blob;
  filterId: string;
  previewDataUrl: string;
}

interface CameraModalProps {
  aspectRatio: AspectRatio;
  /** Optional custom target slot ratio when triggered from a specific photo slot */
  slotAspectRatio?: number;
  mode: "single" | "batch";
  onClose: () => void;
  onConfirm: (items: CapturedPhotoItem[]) => Promise<void>;
  onSwitchToImport: () => void;
}

export const CameraModal: React.FC<CameraModalProps> = ({
  aspectRatio,
  slotAspectRatio,
  mode,
  onClose,
  onConfirm,
  onSwitchToImport,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rendererRef = useRef<ReturnType<typeof createLiveCameraLutRenderer> | null>(null);
  const rafRef = useRef<number | null>(null);
  const countdownTimerRef = useRef<number | null>(null);

  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [mirror, setMirror] = useState<boolean>(true);
  const [timerEnabled, setTimerEnabled] = useState<boolean>(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [selectedFilterId, setSelectedFilterId] = useState<string>("original");
  const [captured, setCaptured] = useState<CapturedPhotoItem[]>([]);
  const [confirming, setConfirming] = useState<boolean>(false);
  const [liveLutNotice, setLiveLutNotice] = useState<string | null>(null);

  const mirrorRef = useRef(mirror);
  mirrorRef.current = mirror;
  const filterRef = useRef(selectedFilterId);
  filterRef.current = selectedFilterId;

  const stopCameraResources = () => {
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (rendererRef.current) {
      rendererRef.current.dispose();
      rendererRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  const startCamera = async () => {
    stopCameraResources();
    setStatus("loading");
    setErrorMsg("");

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setStatus("error");
      setErrorMsg("当前浏览器环境不支持摄像头调用（请使用 localhost 或 HTTPS 访问）。");
      return;
    }

    try {
      // Request video ONLY, never microphone
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30, max: 30 },
          facingMode: "user",
        },
        audio: false,
      });

      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      await video.play();

      if (canvasRef.current) {
        const renderer = createLiveCameraLutRenderer(canvasRef.current);
        rendererRef.current = renderer;
        if (!renderer.isWebGlSupported()) {
          setLiveLutNotice("当前设备不支持实时 GPU 滤镜，已降级为拍后自动应用滤镜。");
        }
      }

      setStatus("ready");

      let lastFrameTime = 0;
      const loop = async (ts: number) => {
        if (!streamRef.current || !videoRef.current || !rendererRef.current) return;
        // Cap preview render loop around ~30fps
        if (ts - lastFrameTime >= 32) {
          lastFrameTime = ts;
          try {
            await rendererRef.current.renderFrame(
              videoRef.current,
              filterRef.current,
              mirrorRef.current
            );
          } catch {
            // Keep preview loop alive on transient frame errors
          }
        }
        rafRef.current = requestAnimationFrame(loop);
      };
      rafRef.current = requestAnimationFrame(loop);
    } catch (err) {
      stopCameraResources();
      setStatus("error");
      const name = err instanceof DOMException ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setErrorMsg("浏览器摄像头权限被拒绝。请在地址栏权限设置中允许摄像头，或改用本地照片导入。");
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        setErrorMsg("未检测到可用摄像头设备。您可以连接摄像头后重试，或改用本地照片导入。");
      } else if (name === "NotReadableError" || name === "TrackStartError") {
        setErrorMsg("摄像头正被其他应用占用。请关闭占用软件后重试，或改用本地照片导入。");
      } else {
        setErrorMsg(err instanceof Error ? err.message : "启动摄像头失败，请改用本地照片导入。");
      }
    }
  };

  useEffect(() => {
    startCamera();
    return () => {
      stopCameraResources();
    };
  }, []);

  const captureSingleFrame = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    // 1. Capture original un-filtered frame (respecting mirror setting so orientation matches preview)
    const rawCanvas = document.createElement("canvas");
    rawCanvas.width = video.videoWidth;
    rawCanvas.height = video.videoHeight;
    const rawCtx = rawCanvas.getContext("2d")!;
    rawCtx.save();
    if (mirrorRef.current) {
      rawCtx.translate(rawCanvas.width, 0);
      rawCtx.scale(-1, 1);
    }
    rawCtx.drawImage(video, 0, 0, rawCanvas.width, rawCanvas.height);
    rawCtx.restore();

    const originalBlob = await new Promise<Blob>((resolve, reject) => {
      rawCanvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("拍照编码失败"))),
        "image/jpeg",
        0.94
      );
    });

    // 2. Generate thumbnail preview with selected LUT applied
    const curFilter = filterRef.current;
    const previewCanvas = await applyLutToImage(rawCanvas, curFilter, 360);
    const previewDataUrl = previewCanvas.toDataURL("image/jpeg", 0.85);

    const item: CapturedPhotoItem = {
      id: `cap_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      originalBlob,
      filterId: curFilter,
      previewDataUrl,
    };

    setCaptured((prev) => (mode === "single" ? [item] : [...prev, item]));
  };

  const handleShutterClick = () => {
    if (status !== "ready") return;
    if (countdown !== null) {
      // Cancel ongoing countdown
      if (countdownTimerRef.current !== null) {
        window.clearInterval(countdownTimerRef.current);
        countdownTimerRef.current = null;
      }
      setCountdown(null);
      return;
    }

    if (!timerEnabled) {
      captureSingleFrame();
      return;
    }

    let sec = 3;
    setCountdown(sec);
    countdownTimerRef.current = window.setInterval(() => {
      sec -= 1;
      if (sec <= 0) {
        if (countdownTimerRef.current !== null) {
          window.clearInterval(countdownTimerRef.current);
          countdownTimerRef.current = null;
        }
        setCountdown(null);
        captureSingleFrame();
      } else {
        setCountdown(sec);
      }
    }, 1000);
  };

  const handleClose = () => {
    if (captured.length > 0 && !confirming) {
      if (!window.confirm(`还有 ${captured.length} 张已拍摄照片未确认使用，确定放弃并返回吗？`)) {
        return;
      }
    }
    stopCameraResources();
    onClose();
  };

  const handleConfirmUse = async () => {
    if (captured.length === 0 || confirming) return;
    setConfirming(true);
    try {
      stopCameraResources();
      await onConfirm(captured);
    } finally {
      setConfirming(false);
    }
  };

  const spec = ASPECT_SPECS[aspectRatio];
  const targetRatio = slotAspectRatio ?? spec.logicalWidth / spec.logicalHeight;

  return (
    <div className="modal-backdrop" style={{ zIndex: 1200 }}>
      <div
        className="modal-card"
        style={{ width: "min(1100px, 94vw)", height: "min(780px, 92vh)" }}
      >
        {/* Top bar */}
        <div className="modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Camera size={18} color="#279EFF" />
            <h2 className="modal-title">相机工作台</h2>
            <span className="badge-pill accent">{spec.shortLabel} 取景框</span>
            {status === "ready" && <span className="badge-pill success">720P 实时取景中</span>}
          </div>
          <button className="icon-btn" onClick={handleClose} title="关闭相机">
            <X size={18} />
          </button>
        </div>

        {/* Main viewport */}
        <div
          style={{
            flex: 1,
            minHeight: 0,
            display: "flex",
            flexDirection: "column",
            background: "#090b0e",
          }}
        >
          {/* Hidden source video */}
          <video ref={videoRef} playsInline muted style={{ display: "none" }} />

          <div
            style={{
              flex: 1,
              minHeight: 0,
              position: "relative",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: 16,
              overflow: "hidden",
            }}
          >
            {status === "loading" && (
              <div style={{ textAlign: "center", color: "var(--text-secondary)" }}>
                <div style={{ fontSize: 15, marginBottom: 6 }}>正在申请摄像头权限...</div>
                <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                  仅请求画面权限，不会开启麦克风
                </div>
              </div>
            )}

            {status === "error" && (
              <div
                style={{
                  maxWidth: 440,
                  padding: 24,
                  background: "var(--bg-panel)",
                  border: "1px solid var(--border-subtle)",
                  borderRadius: "var(--radius-lg)",
                  textAlign: "center",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 12,
                }}
              >
                <AlertCircle size={36} color="#f87171" />
                <div style={{ fontWeight: 600, fontSize: 15 }}>无法启动摄像头</div>
                <div style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.55 }}>
                  {errorMsg}
                </div>
                <div style={{ display: "flex", gap: 10, marginTop: 6 }}>
                  <button className="btn btn-secondary" onClick={startCamera}>
                    <RotateCcw size={14} /> 重试摄像头
                  </button>
                  <button
                    className="btn btn-primary"
                    onClick={() => {
                      stopCameraResources();
                      onSwitchToImport();
                    }}
                  >
                    <Upload size={14} /> 改用本地照片导入
                  </button>
                </div>
              </div>
            )}

            <div
              style={{
                position: "relative",
                display: status === "ready" ? "flex" : "none",
                alignItems: "center",
                justifyContent: "center",
                maxWidth: "100%",
                maxHeight: "100%",
              }}
            >
              <canvas
                ref={canvasRef}
                style={{
                  maxWidth: "100%",
                  maxHeight: "420px",
                  borderRadius: 10,
                  background: "#000",
                  display: "block",
                }}
              />

              {/* Framing guide overlay */}
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  pointerEvents: "none",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <div
                  style={{
                    height: "88%",
                    aspectRatio: `${targetRatio}`,
                    maxWidth: "92%",
                    border: "2px dashed rgba(255, 255, 255, 0.72)",
                    boxShadow: "0 0 0 9999px rgba(0, 0, 0, 0.28)",
                    borderRadius: 4,
                  }}
                />
              </div>

              {countdown !== null && (
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    pointerEvents: "none",
                  }}
                >
                  <div
                    style={{
                      width: 96,
                      height: 96,
                      borderRadius: "50%",
                      background: "rgba(0,0,0,0.65)",
                      border: "3px solid #279EFF",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 44,
                      fontWeight: 800,
                      color: "#fff",
                    }}
                  >
                    {countdown}
                  </div>
                </div>
              )}
            </div>

            {liveLutNotice && status === "ready" && (
              <div
                style={{
                  position: "absolute",
                  top: 12,
                  left: "50%",
                  transform: "translateX(-50%)",
                  padding: "4px 12px",
                  borderRadius: 999,
                  background: "rgba(245, 158, 11, 0.2)",
                  border: "1px solid rgba(245, 158, 11, 0.45)",
                  color: "#fcd34d",
                  fontSize: 12,
                }}
              >
                {liveLutNotice}
              </div>
            )}
          </div>

          {/* Filter strip */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "10px 20px",
              borderTop: "1px solid var(--border-subtle)",
              background: "var(--bg-panel)",
              overflowX: "auto",
            }}
          >
            <span style={{ fontSize: 12, color: "var(--text-muted)", marginRight: 4, flexShrink: 0 }}>
              LUT 滤镜
            </span>
            {FILTERS_CATALOG.map((flt) => {
              const active = selectedFilterId === flt.id;
              return (
                <button
                  key={flt.id}
                  type="button"
                  onClick={() => setSelectedFilterId(flt.id)}
                  className={active ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm"}
                  title={flt.description}
                >
                  {flt.name}
                </button>
              );
            })}
          </div>

          {/* Shutter + Captured queue */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 16,
              padding: "12px 20px",
              borderTop: "1px solid var(--border-subtle)",
              background: "var(--bg-elevated)",
            }}
          >
            {/* Left toggles */}
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <button
                type="button"
                className={mirror ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm"}
                onClick={() => setMirror((v) => !v)}
              >
                <FlipHorizontal size={14} /> 镜像{mirror ? "开" : "关"}
              </button>
              <button
                type="button"
                className={timerEnabled ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm"}
                onClick={() => setTimerEnabled((v) => !v)}
              >
                <Timer size={14} /> 3秒倒计时{timerEnabled ? "开" : "关"}
              </button>
            </div>

            {/* Center shutter */}
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <button
                type="button"
                onClick={handleShutterClick}
                disabled={status !== "ready"}
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: "50%",
                  background: countdown !== null ? "#ef4444" : "#ffffff",
                  border: "4px solid #279EFF",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: countdown !== null ? "#fff" : "#090b0e",
                  fontWeight: 700,
                  fontSize: 12,
                  boxShadow: "0 4px 16px rgba(39, 158, 255, 0.35)",
                }}
                title={countdown !== null ? "点击取消倒计时" : "拍照"}
              >
                {countdown !== null ? "取消" : <Camera size={22} />}
              </button>
            </div>

            {/* Captured queue + confirm */}
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, maxWidth: 320, overflowX: "auto" }}>
                {captured.map((item, idx) => (
                  <div
                    key={item.id}
                    style={{
                      position: "relative",
                      width: 48,
                      height: 48,
                      borderRadius: 6,
                      overflow: "hidden",
                      border: "1px solid var(--border-strong)",
                      flexShrink: 0,
                    }}
                  >
                    <img
                      src={item.previewDataUrl}
                      alt={`拍摄 ${idx + 1}`}
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setCaptured((prev) => prev.filter((p) => p.id !== item.id))
                      }
                      style={{
                        position: "absolute",
                        top: 2,
                        right: 2,
                        width: 16,
                        height: 16,
                        borderRadius: "50%",
                        background: "rgba(0,0,0,0.72)",
                        color: "#fff",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                      title="删除此照片"
                    >
                      <Trash2 size={10} />
                    </button>
                  </div>
                ))}
              </div>

              {mode === "single" && captured.length > 0 && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setCaptured([])}
                >
                  <RotateCcw size={13} /> 重拍
                </button>
              )}

              <button
                type="button"
                className="btn btn-primary"
                disabled={captured.length === 0 || confirming}
                onClick={handleConfirmUse}
              >
                <Check size={15} />
                {confirming
                  ? "写入中..."
                  : mode === "single"
                    ? "使用照片"
                    : `确认使用 (${captured.length})`}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
