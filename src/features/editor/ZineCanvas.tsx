import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Group,
  Image as KonvaImage,
  Layer as KonvaLayer,
  Rect,
  Stage,
  Text as KonvaText,
  Transformer,
} from "react-konva";
import type Konva from "konva";
import { ASPECT_SPECS } from "../../types/zine";
import type {
  AspectRatio,
  BackgroundConfig,
  DecorLayer,
  PhotoSlotLayer,
  StickerLayer,
  TextLayer,
  ZineLayer,
  ZinePage,
} from "../../types/zine";
import {
  computeCoverFitScale,
  drawBackgroundToContext,
} from "../export/pageRenderer";
import {
  getCachedStaticAssetImage,
  getFilteredPhotoCanvas,
} from "../zine/photoAssets";
import {
  drawFullscreenPatternToContext,
  isFullscreenPatternSticker,
} from "../zine/fullscreenPattern";

interface ZineCanvasProps {
  page: ZinePage;
  aspectRatio: AspectRatio;
  zoom: number;
  selectedLayerId: string | null;
  photoEditMode: "frame" | "crop";
  onSelectLayer: (layerId: string | null) => void;
  onUpdateLayer: (layerId: string, patch: Partial<ZineLayer>, commitHistory?: boolean) => void;
  onEmptySlotClick: (slotId: string) => void;
}

const BackgroundCanvasNode: React.FC<{
  bg: BackgroundConfig;
  width: number;
  height: number;
}> = ({ bg, width, height }) => {
  const canvas = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = width;
    c.height = height;
    const ctx = c.getContext("2d")!;
    drawBackgroundToContext(ctx, bg, width, height);
    return c;
  }, [bg.type, bg.color, bg.patternId, width, height]);

  return <KonvaImage image={canvas} x={0} y={0} width={width} height={height} listening={false} />;
};

const FullscreenPatternNode: React.FC<{
  stickerId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  onClick: () => void;
  onDragEnd: (e: Konva.KonvaEventObject<DragEvent>) => void;
  onTransformEnd: (e: Konva.KonvaEventObject<Event>) => void;
  nodeRef: (node: Konva.Image | null) => void;
}> = ({
  stickerId,
  x,
  y,
  width,
  height,
  rotation,
  opacity,
  onClick,
  onDragEnd,
  onTransformEnd,
  nodeRef,
}) => {
  const canvas = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(width));
    c.height = Math.max(1, Math.round(height));
    const ctx = c.getContext("2d")!;
    drawFullscreenPatternToContext(ctx, stickerId, c.width, c.height);
    return c;
  }, [stickerId, width, height]);

  return (
    <KonvaImage
      ref={nodeRef}
      image={canvas}
      x={x + width / 2}
      y={y + height / 2}
      offsetX={width / 2}
      offsetY={height / 2}
      width={width}
      height={height}
      rotation={rotation}
      opacity={opacity}
      draggable
      onClick={onClick}
      onTap={onClick}
      onDragEnd={onDragEnd}
      onTransformEnd={onTransformEnd}
    />
  );
};

const StaticUrlImageNode: React.FC<{
  url: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  onClick: () => void;
  onDragEnd: (e: Konva.KonvaEventObject<DragEvent>) => void;
  onTransformEnd: (e: Konva.KonvaEventObject<Event>) => void;
  nodeRef: (node: Konva.Image | null) => void;
}> = ({
  url,
  x,
  y,
  width,
  height,
  rotation,
  opacity,
  onClick,
  onDragEnd,
  onTransformEnd,
  nodeRef,
}) => {
  const [img, setImg] = useState<HTMLImageElement | null>(null);

  useEffect(() => {
    let active = true;
    getCachedStaticAssetImage(url)
      .then((loaded) => {
        if (active) setImg(loaded);
      })
      .catch(() => {
        if (active) setImg(null);
      });
    return () => {
      active = false;
    };
  }, [url]);

  return (
    <KonvaImage
      ref={nodeRef}
      image={img ?? undefined}
      x={x + width / 2}
      y={y + height / 2}
      offsetX={width / 2}
      offsetY={height / 2}
      width={width}
      height={height}
      rotation={rotation}
      opacity={opacity}
      draggable
      onClick={onClick}
      onTap={onClick}
      onDragEnd={onDragEnd}
      onTransformEnd={onTransformEnd}
    />
  );
};

const PhotoSlotNode: React.FC<{
  layer: PhotoSlotLayer;
  isSelected: boolean;
  photoEditMode: "frame" | "crop";
  onSelect: () => void;
  onEmptyClick: () => void;
  onUpdateLayer: (patch: Partial<PhotoSlotLayer>, commitHistory?: boolean) => void;
  nodeRef: (node: Konva.Group | null) => void;
}> = ({
  layer,
  isSelected,
  photoEditMode,
  onSelect,
  onEmptyClick,
  onUpdateLayer,
  nodeRef,
}) => {
  const [filteredCanvas, setFilteredCanvas] = useState<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let active = true;
    if (!layer.assetId) {
      setFilteredCanvas(null);
      return;
    }
    getFilteredPhotoCanvas(layer.assetId, layer.filterId || "original", 1200)
      .then((c) => {
        if (active) setFilteredCanvas(c);
      })
      .catch(() => {
        if (active) setFilteredCanvas(null);
      });
    return () => {
      active = false;
    };
  }, [layer.assetId, layer.filterId]);

  const tf = layer.photoTransform ?? { offsetX: 0, offsetY: 0, scale: 1, rotation: 0 };
  const cropModeActive = isSelected && photoEditMode === "crop" && Boolean(layer.assetId);

  let drawW = layer.width;
  let drawH = layer.height;
  if (filteredCanvas) {
    const baseScale = computeCoverFitScale(
      filteredCanvas.width,
      filteredCanvas.height,
      layer.width,
      layer.height
    );
    drawW = filteredCanvas.width * baseScale;
    drawH = filteredCanvas.height * baseScale;
  }

  return (
    <Group
      ref={nodeRef}
      x={layer.x + layer.width / 2}
      y={layer.y + layer.height / 2}
      offsetX={layer.width / 2}
      offsetY={layer.height / 2}
      width={layer.width}
      height={layer.height}
      rotation={layer.rotation}
      opacity={layer.opacity}
      draggable={!cropModeActive}
      clipFunc={(ctx) => {
        const r = Math.max(0, Math.min(layer.cornerRadius ?? 0, layer.width / 2, layer.height / 2));
        ctx.beginPath();
        ctx.moveTo(r, 0);
        ctx.lineTo(layer.width - r, 0);
        ctx.quadraticCurveTo(layer.width, 0, layer.width, r);
        ctx.lineTo(layer.width, layer.height - r);
        ctx.quadraticCurveTo(layer.width, layer.height, layer.width - r, layer.height);
        ctx.lineTo(r, layer.height);
        ctx.quadraticCurveTo(0, layer.height, 0, layer.height - r);
        ctx.lineTo(0, r);
        ctx.quadraticCurveTo(0, 0, r, 0);
        ctx.closePath();
      }}
      onClick={(e) => {
        e.cancelBubble = true;
        onSelect();
        if (!layer.assetId) {
          onEmptyClick();
        }
      }}
      onDragEnd={(e) => {
        if (cropModeActive) return;
        const node = e.target;
        onUpdateLayer(
          {
            x: Math.round(node.x() - layer.width / 2),
            y: Math.round(node.y() - layer.height / 2),
          },
          true
        );
      }}
      onTransformEnd={(e) => {
        const node = e.target;
        const sx = node.scaleX();
        const sy = node.scaleY();
        node.scaleX(1);
        node.scaleY(1);
        const nextW = Math.max(40, Math.round(layer.width * sx));
        const nextH = Math.max(40, Math.round(layer.height * sy));
        onUpdateLayer(
          {
            width: nextW,
            height: nextH,
            x: Math.round(node.x() - nextW / 2),
            y: Math.round(node.y() - nextH / 2),
            rotation: Math.round(node.rotation() * 10) / 10,
          },
          true
        );
      }}
    >
      {!layer.assetId ? (
        <>
          <Rect
            x={0}
            y={0}
            width={layer.width}
            height={layer.height}
            fill="#E5E7EB"
            stroke="#64748B"
            strokeWidth={2}
            dash={[12, 8]}
            cornerRadius={layer.cornerRadius ?? 0}
          />
          <KonvaText
            x={0}
            y={layer.height / 2 - 18}
            width={layer.width}
            text={`+ ${layer.placeholderLabel || "点击添加照片"}`}
            fontSize={28}
            fontStyle="bold"
            fill="#475569"
            align="center"
          />
        </>
      ) : (
        <>
          <Rect x={0} y={0} width={layer.width} height={layer.height} fill="#111318" />
          {filteredCanvas && (
            <KonvaImage
              image={filteredCanvas}
              x={layer.width / 2 + tf.offsetX}
              y={layer.height / 2 + tf.offsetY}
              offsetX={drawW / 2}
              offsetY={drawH / 2}
              width={drawW}
              height={drawH}
              scaleX={tf.scale}
              scaleY={tf.scale}
              rotation={tf.rotation}
              draggable={cropModeActive}
              onDragEnd={(e) => {
                e.cancelBubble = true;
                const imgNode = e.target;
                onUpdateLayer(
                  {
                    photoTransform: {
                      ...tf,
                      offsetX: Math.round(imgNode.x() - layer.width / 2),
                      offsetY: Math.round(imgNode.y() - layer.height / 2),
                    },
                  },
                  true
                );
              }}
            />
          )}
        </>
      )}
    </Group>
  );
};

export const ZineCanvas: React.FC<ZineCanvasProps> = ({
  page,
  aspectRatio,
  zoom,
  selectedLayerId,
  photoEditMode,
  onSelectLayer,
  onUpdateLayer,
  onEmptySlotClick,
}) => {
  const spec = ASPECT_SPECS[aspectRatio];
  const nodeMapRef = useRef<Map<string, Konva.Node>>(new Map());
  const trRef = useRef<Konva.Transformer | null>(null);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);

  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [textDraft, setTextDraft] = useState<string>("");

  const sortedLayers = useMemo(
    () => [...page.layers].sort((a, b) => a.zIndex - b.zIndex),
    [page.layers]
  );

  const selectedLayer = useMemo(
    () => page.layers.find((l) => l.id === selectedLayerId) ?? null,
    [page.layers, selectedLayerId]
  );

  useEffect(() => {
    const tr = trRef.current;
    if (!tr) return;
    if (!selectedLayerId || editingTextId === selectedLayerId) {
      tr.nodes([]);
      tr.getLayer()?.batchDraw();
      return;
    }
    const node = nodeMapRef.current.get(selectedLayerId);
    if (node) {
      tr.nodes([node]);
      tr.getLayer()?.batchDraw();
    } else {
      tr.nodes([]);
    }
  }, [selectedLayerId, sortedLayers, editingTextId]);

  const editingTextLayer = useMemo(
    () =>
      editingTextId
        ? (page.layers.find((l) => l.id === editingTextId && l.type === "text") as
            | TextLayer
            | undefined)
        : undefined,
    [editingTextId, page.layers]
  );

  const commitTextEdit = () => {
    if (!editingTextLayer) return;
    onUpdateLayer(editingTextLayer.id, { content: textDraft }, true);
    setEditingTextId(null);
  };

  const keepRatio =
    (selectedLayer?.type === "sticker" &&
      !isFullscreenPatternSticker(selectedLayer.stickerId)) ||
    (selectedLayer?.type === "decor" && selectedLayer.shape === "svg");

  const STAGE_PAD = 42;
  const artW = spec.logicalWidth * zoom;
  const artH = spec.logicalHeight * zoom;

  return (
    <div
      ref={stageContainerRef}
      style={{
        position: "relative",
        width: artW + STAGE_PAD * 2,
        height: artH + STAGE_PAD * 2,
        flexShrink: 0,
      }}
    >
      {/* Visual shadow behind the Zine artboard */}
      <div
        style={{
          position: "absolute",
          left: STAGE_PAD,
          top: STAGE_PAD,
          width: artW,
          height: artH,
          boxShadow: "0 20px 60px rgba(0, 0, 0, 0.65)",
          borderRadius: 2,
          pointerEvents: "none",
          background: "#fff",
        }}
      />

      <Stage
        width={artW + STAGE_PAD * 2}
        height={artH + STAGE_PAD * 2}
        x={STAGE_PAD}
        y={STAGE_PAD}
        scaleX={zoom}
        scaleY={zoom}
        onMouseDown={(e) => {
          if (e.target === e.target.getStage()) {
            if (editingTextLayer) commitTextEdit();
            onSelectLayer(null);
          }
        }}
      >
        {/* Background Layer (locked bottom) */}
        <KonvaLayer
          listening={false}
          clipX={0}
          clipY={0}
          clipWidth={spec.logicalWidth}
          clipHeight={spec.logicalHeight}
        >
          <BackgroundCanvasNode
            bg={page.background}
            width={spec.logicalWidth}
            height={spec.logicalHeight}
          />
        </KonvaLayer>

        {/* Editable Objects Layer */}
        <KonvaLayer
          clipX={0}
          clipY={0}
          clipWidth={spec.logicalWidth}
          clipHeight={spec.logicalHeight}
        >
          {sortedLayers.map((layer) => {
            if (layer.type === "decor") {
              const dec = layer as DecorLayer;
              if (dec.shape === "svg" && dec.assetUrl) {
                return (
                  <StaticUrlImageNode
                    key={dec.id}
                    url={dec.assetUrl}
                    x={dec.x}
                    y={dec.y}
                    width={dec.width}
                    height={dec.height}
                    rotation={dec.rotation}
                    opacity={dec.opacity}
                    nodeRef={(n) => {
                      if (n) nodeMapRef.current.set(dec.id, n);
                      else nodeMapRef.current.delete(dec.id);
                    }}
                    onClick={() => onSelectLayer(dec.id)}
                    onDragEnd={(e) => {
                      onUpdateLayer(
                        dec.id,
                        {
                          x: Math.round(e.target.x() - dec.width / 2),
                          y: Math.round(e.target.y() - dec.height / 2),
                        },
                        true
                      );
                    }}
                    onTransformEnd={(e) => {
                      const n = e.target;
                      const sx = n.scaleX();
                      const sy = n.scaleY();
                      n.scaleX(1);
                      n.scaleY(1);
                      const nw = Math.max(20, Math.round(dec.width * sx));
                      const nh = Math.max(20, Math.round(dec.height * sy));
                      onUpdateLayer(
                        dec.id,
                        {
                          width: nw,
                          height: nh,
                          x: Math.round(n.x() - nw / 2),
                          y: Math.round(n.y() - nh / 2),
                          rotation: Math.round(n.rotation() * 10) / 10,
                        },
                        true
                      );
                    }}
                  />
                );
              }
              return (
                <Rect
                  key={dec.id}
                  ref={(n) => {
                    if (n) nodeMapRef.current.set(dec.id, n);
                    else nodeMapRef.current.delete(dec.id);
                  }}
                  x={dec.x + dec.width / 2}
                  y={dec.y + dec.height / 2}
                  offsetX={dec.width / 2}
                  offsetY={dec.height / 2}
                  width={dec.width}
                  height={dec.height}
                  rotation={dec.rotation}
                  opacity={dec.opacity}
                  fill={dec.fill}
                  stroke={dec.stroke}
                  strokeWidth={dec.strokeWidth}
                  cornerRadius={dec.cornerRadius ?? 0}
                  draggable
                  onClick={() => onSelectLayer(dec.id)}
                  onDragEnd={(e) => {
                    onUpdateLayer(
                      dec.id,
                      {
                        x: Math.round(e.target.x() - dec.width / 2),
                        y: Math.round(e.target.y() - dec.height / 2),
                      },
                      true
                    );
                  }}
                  onTransformEnd={(e) => {
                    const n = e.target;
                    const sx = n.scaleX();
                    const sy = n.scaleY();
                    n.scaleX(1);
                    n.scaleY(1);
                    const nw = Math.max(20, Math.round(dec.width * sx));
                    const nh = Math.max(20, Math.round(dec.height * sy));
                    onUpdateLayer(
                      dec.id,
                      {
                        width: nw,
                        height: nh,
                        x: Math.round(n.x() - nw / 2),
                        y: Math.round(n.y() - nh / 2),
                        rotation: Math.round(n.rotation() * 10) / 10,
                      },
                      true
                    );
                  }}
                />
              );
            }

            if (layer.type === "photoSlot") {
              const slot = layer as PhotoSlotLayer;
              return (
                <PhotoSlotNode
                  key={slot.id}
                  layer={slot}
                  isSelected={selectedLayerId === slot.id}
                  photoEditMode={photoEditMode}
                  nodeRef={(n) => {
                    if (n) nodeMapRef.current.set(slot.id, n);
                    else nodeMapRef.current.delete(slot.id);
                  }}
                  onSelect={() => onSelectLayer(slot.id)}
                  onEmptyClick={() => onEmptySlotClick(slot.id)}
                  onUpdateLayer={(patch, commit) => onUpdateLayer(slot.id, patch, commit)}
                />
              );
            }

            if (layer.type === "sticker") {
              const stk = layer as StickerLayer;
              const isFullscreen = isFullscreenPatternSticker(stk.stickerId);
              const commonProps = {
                x: stk.x,
                y: stk.y,
                width: stk.width,
                height: stk.height,
                rotation: stk.rotation,
                opacity: stk.opacity,
                nodeRef: (n: Konva.Image | null) => {
                  if (n) nodeMapRef.current.set(stk.id, n);
                  else nodeMapRef.current.delete(stk.id);
                },
                onClick: () => onSelectLayer(stk.id),
                onDragEnd: (e: Konva.KonvaEventObject<DragEvent>) => {
                  onUpdateLayer(
                    stk.id,
                    {
                      x: Math.round(e.target.x() - stk.width / 2),
                      y: Math.round(e.target.y() - stk.height / 2),
                    },
                    true
                  );
                },
                onTransformEnd: (e: Konva.KonvaEventObject<Event>) => {
                  const n = e.target;
                  const sx = n.scaleX();
                  const sy = n.scaleY();
                  n.scaleX(1);
                  n.scaleY(1);
                  const nw = Math.max(24, Math.round(stk.width * sx));
                  const nh = Math.max(24, Math.round(stk.height * sy));
                  onUpdateLayer(
                    stk.id,
                    {
                      width: nw,
                      height: nh,
                      x: Math.round(n.x() - nw / 2),
                      y: Math.round(n.y() - nh / 2),
                      rotation: Math.round(n.rotation() * 10) / 10,
                    },
                    true
                  );
                },
              };
              if (isFullscreen) {
                return <FullscreenPatternNode key={stk.id} stickerId={stk.stickerId} {...commonProps} />;
              }
              return <StaticUrlImageNode key={stk.id} url={stk.assetUrl} {...commonProps} />;
            }

            if (layer.type === "text") {
              const txt = layer as TextLayer;
              const fontStyle =
                txt.fontWeight === "900"
                  ? "900"
                  : txt.fontWeight === "bold"
                    ? "bold"
                    : "normal";
              return (
                <KonvaText
                  key={txt.id}
                  ref={(n) => {
                    if (n) nodeMapRef.current.set(txt.id, n);
                    else nodeMapRef.current.delete(txt.id);
                  }}
                  visible={editingTextId !== txt.id}
                  x={txt.x + txt.width / 2}
                  y={txt.y + txt.height / 2}
                  offsetX={txt.width / 2}
                  offsetY={txt.height / 2}
                  width={txt.width}
                  height={txt.height}
                  text={txt.content}
                  fontFamily={txt.fontFamily}
                  fontSize={txt.fontSize}
                  fontStyle={fontStyle}
                  fill={txt.color}
                  align={txt.align}
                  lineHeight={txt.lineHeight ?? 1.2}
                  rotation={txt.rotation}
                  opacity={txt.opacity}
                  draggable
                  onClick={() => onSelectLayer(txt.id)}
                  onDblClick={() => {
                    onSelectLayer(txt.id);
                    setEditingTextId(txt.id);
                    setTextDraft(txt.content);
                  }}
                  onDragEnd={(e) => {
                    onUpdateLayer(
                      txt.id,
                      {
                        x: Math.round(e.target.x() - txt.width / 2),
                        y: Math.round(e.target.y() - txt.height / 2),
                      },
                      true
                    );
                  }}
                  onTransformEnd={(e) => {
                    const n = e.target;
                    const sx = n.scaleX();
                    const sy = n.scaleY();
                    n.scaleX(1);
                    n.scaleY(1);
                    const avgScale = (sx + sy) / 2;
                    const nw = Math.max(60, Math.round(txt.width * sx));
                    const nh = Math.max(30, Math.round(txt.height * sy));
                    onUpdateLayer(
                      txt.id,
                      {
                        width: nw,
                        height: nh,
                        fontSize: Math.max(12, Math.round(txt.fontSize * avgScale)),
                        x: Math.round(n.x() - nw / 2),
                        y: Math.round(n.y() - nh / 2),
                        rotation: Math.round(n.rotation() * 10) / 10,
                      },
                      true
                    );
                  }}
                />
              );
            }
            return null;
          })}
        </KonvaLayer>

        {/* UI Transformer Overlay (never clipped and never part of export) */}
        <KonvaLayer>
          <Transformer
            ref={trRef}
            keepRatio={Boolean(keepRatio)}
            rotateEnabled
            rotateAnchorOffset={26}
            rotationSnaps={[0, 45, 90, 135, 180, -45, -90, -135]}
            rotationSnapTolerance={4}
            borderStroke="#279EFF"
            borderStrokeWidth={1.5}
            anchorStroke="#279EFF"
            anchorFill="#FFFFFF"
            anchorSize={10}
            anchorCornerRadius={5}
            boundBoxFunc={(oldBox, newBox) => {
              if (newBox.width < 24 || newBox.height < 24) return oldBox;
              return newBox;
            }}
          />
        </KonvaLayer>
      </Stage>

      {/* Inline Text Editing Overlay */}
      {editingTextLayer && (
        <textarea
          autoFocus
          value={textDraft}
          onChange={(e) => setTextDraft(e.target.value)}
          onBlur={commitTextEdit}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setEditingTextId(null);
            } else if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              commitTextEdit();
            }
            e.stopPropagation();
          }}
          style={{
            position: "absolute",
            left: STAGE_PAD + editingTextLayer.x * zoom,
            top: STAGE_PAD + editingTextLayer.y * zoom,
            width: Math.max(120, editingTextLayer.width * zoom),
            height: Math.max(50, editingTextLayer.height * zoom),
            transform: `rotate(${editingTextLayer.rotation}deg)`,
            transformOrigin: "center center",
            fontFamily: editingTextLayer.fontFamily,
            fontSize: editingTextLayer.fontSize * zoom,
            fontWeight: editingTextLayer.fontWeight === "900" ? 900 : editingTextLayer.fontWeight,
            color: editingTextLayer.color,
            textAlign: editingTextLayer.align,
            lineHeight: editingTextLayer.lineHeight ?? 1.2,
            background: "rgba(15, 23, 42, 0.35)",
            border: "1.5px dashed #279EFF",
            borderRadius: 4,
            padding: 2,
            resize: "none",
            outline: "none",
            overflow: "hidden",
          }}
        />
      )}
    </div>
  );
};
