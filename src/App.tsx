import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createZineInDb,
  deleteAssetFromDb,
  deleteZineFromDb,
  getZineAssets,
  getZinePages,
  listZines,
  saveMultiplePagesAndZine,
  savePageAndTouchZine,
  saveZineMeta,
} from "./storage/db";
import type { AspectRatio, AssetRecord, PhotoSlotLayer, Zine, ZinePage } from "./types/zine";
import {
  getNextDefaultZineName,
  instantiateZineFromTemplate,
} from "./features/zine/templates";
import {
  clearPhotoMemoryCacheForZine,
  ingestImageBlob,
  isSupportedImageFile,
} from "./features/zine/photoAssets";
import { renderPageThumbnailDataUrl } from "./features/export/pageRenderer";
import { MyZinesPage } from "./pages/MyZinesPage";
import { ZineOverviewPage } from "./pages/ZineOverviewPage";
import type { BatchQueueItem } from "./pages/ZineOverviewPage";
import { PageEditorPage } from "./pages/PageEditorPage";
import { CreateZineModal } from "./components/CreateZineModal";
import { SettingsModal } from "./components/SettingsModal";
import { CameraModal } from "./components/CameraModal";
import type { CapturedPhotoItem } from "./components/CameraModal";
import { ZinePreviewModal } from "./components/ZinePreviewModal";
import { ExportModal } from "./components/ExportModal";
import { ToastStack } from "./components/Toast";
import type { ToastMessage } from "./components/Toast";

type ViewMode = "library" | "overview" | "editor";

interface CameraSession {
  mode: "batch" | "single";
  targetPageId?: string;
  targetSlotId?: string;
  fromView: ViewMode;
}

export const App: React.FC = () => {
  const [view, setView] = useState<ViewMode>("library");
  const [loading, setLoading] = useState<boolean>(true);
  const [zines, setZines] = useState<Zine[]>([]);
  const [zinePagesMap, setZinePagesMap] = useState<Record<string, ZinePage[]>>({});
  const [activeZineId, setActiveZineId] = useState<string | null>(null);
  const [activePageId, setActivePageId] = useState<string | null>(null);
  const [activeAssets, setActiveAssets] = useState<AssetRecord[]>([]);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");

  // Modals & Overlays
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [cameraSession, setCameraSession] = useState<CameraSession | null>(null);
  const [previewState, setPreviewState] = useState<{ open: boolean; pageIndex: number }>({
    open: false,
    pageIndex: 0,
  });
  const [exportState, setExportState] = useState<{ open: boolean; pageId?: string }>({
    open: false,
  });
  const [pendingBatchItems, setPendingBatchItems] = useState<BatchQueueItem[] | null>(null);

  // Hidden fallback import input when camera fails & user clicks "改用本地照片导入"
  const fallbackImportRef = useRef<HTMLInputElement | null>(null);

  // Toast stack
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const notify = useCallback(
    (type: ToastMessage["type"], text: string) => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  // Load all Zines on initial boot
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const list = await listZines();
        const pagesMap: Record<string, ZinePage[]> = {};
        for (const z of list) {
          pagesMap[z.id] = await getZinePages(z.id);
        }
        if (alive) {
          setZines(list);
          setZinePagesMap(pagesMap);
        }
      } catch (err) {
        if (alive) {
          notify("error", err instanceof Error ? err.message : "读取本地画册工程失败");
        }
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [notify]);

  const activeZine = useMemo(
    () => zines.find((z) => z.id === activeZineId) ?? null,
    [zines, activeZineId]
  );

  const activePages = useMemo(
    () => (activeZine ? zinePagesMap[activeZine.id] ?? [] : []),
    [activeZine, zinePagesMap]
  );

  const openZineOverview = async (zineId: string) => {
    setActiveZineId(zineId);
    setActivePageId(null);
    setPendingBatchItems(null);
    setView("overview");
    try {
      const asts = await getZineAssets(zineId);
      setActiveAssets(asts);
    } catch {
      setActiveAssets([]);
    }
  };

  const handleCreateZine = async (params: {
    aspectRatio: AspectRatio;
    name: string;
    defaultBgColor?: string;
  }) => {
    const { zine, pages } = await instantiateZineFromTemplate(params);
    await createZineInDb(zine, pages);
    setZines((prev) => [zine, ...prev]);
    setZinePagesMap((prev) => ({ ...prev, [zine.id]: pages }));
    setActiveAssets([]);
    setActiveZineId(zine.id);
    setActivePageId(null);
    setShowCreateModal(false);
    setView("overview");
    notify("success", `已创建「${zine.name}」`);
  };

  const handleDeleteAssetFromZine = useCallback(
    async (assetId: string) => {
      if (!activeZine) return;
      const now = Date.now();
      const currentPages = zinePagesMap[activeZine.id] ?? [];
      const changedPages: ZinePage[] = [];
      const updatedPages = currentPages.map((p) => {
        const hasAsset = p.layers.some(
          (l) => l.type === "photoSlot" && l.assetId === assetId
        );
        if (!hasAsset) return p;
        const nextPage: ZinePage = {
          ...p,
          updatedAt: now,
          layers: p.layers.map((l) =>
            l.type === "photoSlot" && l.assetId === assetId
              ? {
                  ...l,
                  assetId: undefined,
                  filterId: "original",
                  photoTransform: undefined,
                }
              : l
          ),
        };
        changedPages.push(nextPage);
        return nextPage;
      });

      for (const cp of changedPages) {
        try {
          cp.thumbnailDataUrl = await renderPageThumbnailDataUrl(
            cp,
            activeZine.aspectRatio
          );
        } catch {
          // Non-fatal
        }
      }

      const updatedZine: Zine = {
        ...activeZine,
        photoPool: activeZine.photoPool.filter((p) => p.assetId !== assetId),
        updatedAt: now,
      };

      await saveMultiplePagesAndZine(changedPages, updatedZine);
      await deleteAssetFromDb(assetId);
      clearPhotoMemoryCacheForZine([assetId]);

      setActiveAssets((prev) => prev.filter((a) => a.id !== assetId));
      setZinePagesMap((prev) => ({ ...prev, [activeZine.id]: updatedPages }));
      setZines((prev) =>
        prev
          .map((z) => (z.id === updatedZine.id ? updatedZine : z))
          .sort((a, b) => b.updatedAt - a.updatedAt)
      );
      notify("info", "已删除照片并释放本地存储");
    },
    [activeZine, zinePagesMap, notify]
  );

  const handleApplyBackgroundToAllPages = useCallback(
    async (color: string) => {
      if (!activeZine) return;
      const currentPages = zinePagesMap[activeZine.id] ?? [];
      if (currentPages.length === 0) return;
      const now = Date.now();
      const updatedPages: ZinePage[] = [];
      for (const p of currentPages) {
        const nextPage: ZinePage = {
          ...p,
          background: {
            ...p.background,
            type: "solid",
            color,
            patternId: undefined,
          },
          updatedAt: now,
        };
        try {
          nextPage.thumbnailDataUrl = await renderPageThumbnailDataUrl(
            nextPage,
            activeZine.aspectRatio
          );
        } catch {
          // Non-fatal
        }
        updatedPages.push(nextPage);
      }
      const updatedZine: Zine = { ...activeZine, updatedAt: now };
      await saveMultiplePagesAndZine(updatedPages, updatedZine);
      setZinePagesMap((prev) => ({ ...prev, [activeZine.id]: updatedPages }));
      setZines((prev) =>
        prev
          .map((z) => (z.id === updatedZine.id ? updatedZine : z))
          .sort((a, b) => b.updatedAt - a.updatedAt)
      );
      notify("success", `已将底色 ${color} 应用至整本 ${updatedPages.length} 页`);
    },
    [activeZine, zinePagesMap, notify]
  );

  const handleRenameZine = async (zineId: string, newName: string) => {
    const target = zines.find((z) => z.id === zineId);
    if (!target) return;
    const updated: Zine = { ...target, name: newName, updatedAt: Date.now() };
    await saveZineMeta(updated);
    setZines((prev) =>
      prev.map((z) => (z.id === zineId ? updated : z)).sort((a, b) => b.updatedAt - a.updatedAt)
    );
  };

  const handleDeleteZine = async (zineId: string) => {
    const asts = await getZineAssets(zineId).catch(() => []);
    clearPhotoMemoryCacheForZine(asts.map((a) => a.id));
    await deleteZineFromDb(zineId);
    setZines((prev) => prev.filter((z) => z.id !== zineId));
    setZinePagesMap((prev) => {
      const next = { ...prev };
      delete next[zineId];
      return next;
    });
    if (activeZineId === zineId) {
      setActiveZineId(null);
      setActivePageId(null);
      setActiveAssets([]);
      setView("library");
    }
    notify("info", "已删除本地画册工程");
  };

  const handleImportFilesForActiveZine = async (files: File[]): Promise<AssetRecord[]> => {
    if (!activeZine) return [];
    const results: AssetRecord[] = [];
    for (const file of files) {
      if (!isSupportedImageFile(file)) continue;
      try {
        const asset = await ingestImageBlob(file, activeZine.id, "import", file.name);
        results.push(asset);
      } catch (err) {
        notify("error", `${file.name} 导入失败：${err instanceof Error ? err.message : "解码失败"}`);
      }
    }
    if (results.length > 0) {
      const now = Date.now();
      const updatedZine: Zine = {
        ...activeZine,
        photoPool: [
          ...activeZine.photoPool,
          ...results.map((r, i) => ({
            assetId: r.id,
            addedAt: now,
            source: "import" as const,
            name: files[i]?.name,
          })),
        ],
        updatedAt: now,
      };
      await saveZineMeta(updatedZine);
      setZines((prev) => prev.map((z) => (z.id === updatedZine.id ? updatedZine : z)));
      setActiveAssets((prev) => [...prev, ...results]);
    }
    return results;
  };

  const handleApplyBatchPhotos = async (
    assignments: { pageId: string; slotId: string; assetId: string; filterId?: string }[]
  ) => {
    if (!activeZine || assignments.length === 0) return;
    setSaveState("saving");
    try {
      const now = Date.now();
      const curPages = zinePagesMap[activeZine.id] ?? [];
      const touchedIds = new Set<string>();

      const updatedPages = curPages.map((p) => {
        const pageAssignments = assignments.filter((a) => a.pageId === p.id);
        if (pageAssignments.length === 0) return p;
        touchedIds.add(p.id);
        return {
          ...p,
          status: "edited" as const,
          updatedAt: now,
          layers: p.layers.map((l) => {
            const match = pageAssignments.find((a) => a.slotId === l.id);
            if (!match || l.type !== "photoSlot") return l;
            return {
              ...l,
              assetId: match.assetId,
              filterId: match.filterId || "original",
              filterIntensity: 1.0,
              photoTransform: { offsetX: 0, offsetY: 0, scale: 1, rotation: 0 },
            };
          }),
        };
      });

      for (let i = 0; i < updatedPages.length; i++) {
        if (touchedIds.has(updatedPages[i].id)) {
          updatedPages[i] = {
            ...updatedPages[i],
            thumbnailDataUrl: await renderPageThumbnailDataUrl(
              updatedPages[i],
              activeZine.aspectRatio
            ),
          };
        }
      }

      const updatedZine: Zine = { ...activeZine, updatedAt: now };
      const changedPages = updatedPages.filter((p) => touchedIds.has(p.id));
      await saveMultiplePagesAndZine(changedPages, updatedZine);

      setZines((prev) =>
        prev
          .map((z) => (z.id === updatedZine.id ? updatedZine : z))
          .sort((a, b) => b.updatedAt - a.updatedAt)
      );
      setZinePagesMap((prev) => ({ ...prev, [activeZine.id]: updatedPages }));
      setSaveState("saved");
    } catch (err) {
      setSaveState("error");
      throw err;
    }
  };

  const handleUpdatePageThumbnail = async (pageId: string, thumbnailDataUrl: string) => {
    if (!activeZine) return;
    const curPages = zinePagesMap[activeZine.id] ?? [];
    const target = curPages.find((p) => p.id === pageId);
    if (!target) return;
    const nextPage = { ...target, thumbnailDataUrl };
    await savePageAndTouchZine(nextPage, activeZine.id, activeZine.updatedAt);
    setZinePagesMap((prev) => ({
      ...prev,
      [activeZine.id]: (prev[activeZine.id] ?? []).map((p) =>
        p.id === pageId ? nextPage : p
      ),
    }));
  };

  const handleEditorPageUpdated = useCallback(
    (nextPage: ZinePage, zineUpdatedAt?: number) => {
      setZinePagesMap((prev) => ({
        ...prev,
        [nextPage.zineId]: (prev[nextPage.zineId] ?? []).map((p) =>
          p.id === nextPage.id ? nextPage : p
        ),
      }));
      if (zineUpdatedAt) {
        setZines((prev) =>
          prev
            .map((z) => (z.id === nextPage.zineId ? { ...z, updatedAt: zineUpdatedAt } : z))
            .sort((a, b) => b.updatedAt - a.updatedAt)
        );
      }
    },
    []
  );

  const handleCameraConfirm = async (items: CapturedPhotoItem[]) => {
    if (!activeZine || !cameraSession) return;
    const session = cameraSession;
    setCameraSession(null);

    const savedAssets: { asset: AssetRecord; filterId: string }[] = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const ast = await ingestImageBlob(
        it.originalBlob,
        activeZine.id,
        "camera",
        `相机拍摄 ${i + 1}`
      );
      savedAssets.push({ asset: ast, filterId: it.filterId });
    }

    const now = Date.now();
    const updatedZine: Zine = {
      ...activeZine,
      photoPool: [
        ...activeZine.photoPool,
        ...savedAssets.map((s, idx) => ({
          assetId: s.asset.id,
          addedAt: now,
          source: "camera" as const,
          filterId: s.filterId,
          name: `相机拍摄 ${idx + 1}`,
        })),
      ],
      updatedAt: now,
    };
    await saveZineMeta(updatedZine);
    setZines((prev) => prev.map((z) => (z.id === updatedZine.id ? updatedZine : z)));
    setActiveAssets((prev) => [...prev, ...savedAssets.map((s) => s.asset)]);

    if (session.mode === "single" && session.targetPageId && savedAssets[0]) {
      const first = savedAssets[0];
      const pageList = zinePagesMap[activeZine.id] ?? [];
      const targetPage = pageList.find((p) => p.id === session.targetPageId);
      if (targetPage) {
        const slot =
          (session.targetSlotId
            ? targetPage.layers.find((l) => l.id === session.targetSlotId)
            : undefined) ??
          targetPage.layers.find((l) => l.type === "photoSlot" && !(l as PhotoSlotLayer).assetId) ??
          targetPage.layers.find((l) => l.type === "photoSlot");

        if (slot && slot.type === "photoSlot") {
          const nextPage: ZinePage = {
            ...targetPage,
            status: "edited",
            updatedAt: now,
            layers: targetPage.layers.map((l) =>
              l.id === slot.id && l.type === "photoSlot"
                ? {
                    ...l,
                    assetId: first.asset.id,
                    filterId: first.filterId || "original",
                    filterIntensity: 1.0,
                    photoTransform: { offsetX: 0, offsetY: 0, scale: 1, rotation: 0 },
                  }
                : l
            ),
          };
          nextPage.thumbnailDataUrl = await renderPageThumbnailDataUrl(
            nextPage,
            activeZine.aspectRatio
          );
          await savePageAndTouchZine(nextPage, activeZine.id, now);
          handleEditorPageUpdated(nextPage, now);
          notify("success", "已将拍摄照片插入画布");
          return;
        }
      }
    }

    // Batch mode from Overview -> feed into ZineOverviewPage batch queue
    setPendingBatchItems(
      savedAssets.map((s) => ({
        id: s.asset.id,
        asset: s.asset,
        filterId: s.filterId,
      }))
    );
  };

  return (
    <div style={{ width: "100%", height: "100%", overflow: "hidden" }}>
      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />

      {/* Fallback import input when switching from Camera */}
      <input
        ref={fallbackImportRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        style={{ display: "none" }}
        onChange={async (e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (!files.length || !activeZine) return;
          const saved = await handleImportFilesForActiveZine(files);
          if (saved.length > 0 && view === "overview") {
            setPendingBatchItems(saved.map((a) => ({ id: a.id, asset: a })));
          }
        }}
      />

      {view === "library" && (
        <MyZinesPage
          zines={zines}
          zinePagesMap={zinePagesMap}
          loading={loading}
          onOpenCreate={() => setShowCreateModal(true)}
          onOpenZine={openZineOverview}
          onRenameZine={handleRenameZine}
          onDeleteZine={handleDeleteZine}
          onOpenSettings={() => setShowSettingsModal(true)}
        />
      )}

      {view === "overview" && activeZine && (
        <ZineOverviewPage
          zine={activeZine}
          pages={activePages}
          assets={activeAssets}
          saveState={saveState}
          onBackToLibrary={() => {
            setView("library");
            setActiveZineId(null);
            setActivePageId(null);
            setActiveAssets([]);
          }}
          onRenameZine={(newName) => handleRenameZine(activeZine.id, newName)}
          onOpenEditor={(pageId) => {
            setActivePageId(pageId);
            setView("editor");
          }}
          onOpenCameraBatch={() =>
            setCameraSession({ mode: "batch", fromView: "overview" })
          }
          onOpenCameraForSlot={(pageId, slotId) =>
            setCameraSession({
              mode: "single",
              targetPageId: pageId,
              targetSlotId: slotId,
              fromView: "overview",
            })
          }
          onImportFiles={handleImportFilesForActiveZine}
          onApplyBatchPhotos={handleApplyBatchPhotos}
          onOpenPreview={() => setPreviewState({ open: true, pageIndex: 0 })}
          onOpenExport={() => setExportState({ open: true })}
          onUpdatePageThumbnail={handleUpdatePageThumbnail}
          pendingBatchItems={pendingBatchItems}
          onClearPendingBatch={() => setPendingBatchItems(null)}
          notify={notify}
        />
      )}

      {view === "editor" && activeZine && activePageId && (
        <PageEditorPage
          zine={activeZine}
          pages={activePages}
          activePageId={activePageId}
          assets={activeAssets}
          onSwitchPage={(pid) => setActivePageId(pid)}
          onPageUpdated={handleEditorPageUpdated}
          onApplyBackgroundToAllPages={handleApplyBackgroundToAllPages}
          onDeleteAsset={handleDeleteAssetFromZine}
          onImportFiles={handleImportFilesForActiveZine}
          onOpenCameraForSlot={(pageId, slotId) =>
            setCameraSession({
              mode: "single",
              targetPageId: pageId,
              targetSlotId: slotId,
              fromView: "editor",
            })
          }
          onOpenPreview={(pageIndex) => setPreviewState({ open: true, pageIndex })}
          onOpenExport={(pageId) => setExportState({ open: true, pageId })}
          onSaveAndExit={() => setView("overview")}
          notify={notify}
        />
      )}

      {showCreateModal && (
        <CreateZineModal
          defaultName={getNextDefaultZineName(zines)}
          onClose={() => setShowCreateModal(false)}
          onCreate={handleCreateZine}
        />
      )}

      {showSettingsModal && (
        <SettingsModal
          zineCount={zines.length}
          onClose={() => setShowSettingsModal(false)}
        />
      )}

      {cameraSession && activeZine && (
        <CameraModal
          aspectRatio={activeZine.aspectRatio}
          mode={cameraSession.mode}
          onClose={() => setCameraSession(null)}
          onConfirm={handleCameraConfirm}
          onSwitchToImport={() => {
            setCameraSession(null);
            fallbackImportRef.current?.click();
          }}
        />
      )}

      {previewState.open && activeZine && (
        <ZinePreviewModal
          zine={activeZine}
          pages={activePages}
          initialPageIndex={previewState.pageIndex}
          onClose={() => setPreviewState({ open: false, pageIndex: 0 })}
          onEditPage={(pid) => {
            setPreviewState({ open: false, pageIndex: 0 });
            setActivePageId(pid);
            setView("editor");
          }}
          onOpenExport={() => setExportState({ open: true })}
        />
      )}

      {exportState.open && activeZine && (
        <ExportModal
          zine={activeZine}
          pages={activePages}
          currentPageId={exportState.pageId}
          onClose={() => setExportState({ open: false })}
        />
      )}
    </div>
  );
};

export default App;
