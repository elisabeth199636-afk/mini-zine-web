# Changelog

All notable changes to **Mini Zine (`mini-zine-web`)** are documented in this file.

## Unreleased

- The public PC entry forwards phones to Mobile Web. The desktop override URL and Settings link support manual switching without a redirect loop. The repositories and browser storage remain independent.

## [0.4.1] - 2026-12-29

### Added
- **Template Color Palette & Active Thumbnail Sync (`TemplatesBar.tsx`, `PaperPanel.tsx`)**:
  - Added a pinned, always-visible **「模板配色」** section directly below the independently scrollable template thumbnails grid in the left **模板** panel (10 preset swatches, custom color picker, current mode/hex pill, and quick reset to template default), staying unobstructed on `1280×720` MacBook viewports without scrolling.
  - Dynamically adapted the currently active template's thumbnail by reusing `renderPageThumbnailDataUrl` with bounded in-memory caching so it reflects the page's real-time solid color or paper material without generating per-color static template assets or mutating template IDs/structures.
  - Changing template color updates only `page.background` (with Undo/Redo support and burst-merged color-picker history), leaving photos, fine-crop transforms, stickers, and text completely untouched while keeping existing custom-background preservation on template switches.
- **Refactored Paper (`纸张`) Module (`PaperPanel.tsx`, `PageEditorPage.tsx`, `App.tsx`)**:
  - Renamed the left primary tab from **背景** to **纸张** (`模板 / 照片 / 贴纸 / 文字 / 纸张 / 滤镜`) and updated the locked bottom row in Layers to **页面纸张（锁定底层）** with an explicit type badge (`纯色` / `材质` / `底纹`).
  - Separated Paper controls into **纯色** (sharing `SolidColorPalette` and the exact same underlying `page.background` attribute with **模板配色** for 100% real-time sync) and **材质** (6 whole-page Cover-fit paper textures + 3 procedural patterns, explicitly distinguished from foreground full-screen stickers), plus an active Paper status card and inline confirmation feedback on **将当前纸张应用到整本 N 页**.
  - Added explicit mutual-exclusion cues and non-silent switch feedback banners with one-click Undo (**恢复材质** / **恢复纯色**) whenever switching between solid color and paper material/pattern in either **模板配色** or **纸张**.
- **5-Step Lightweight Contextual Guidance (`TemplatesBar.tsx`, `PageEditorPage.tsx`)**:
  - Selecting a template now keeps focus on the **模板** panel so users can optionally adjust template color right away while offering a prominent, non-blocking **下一步：拍照 / 导入照片** shortcut (alongside canvas empty-slot direct add and Photo-tab decoration/paper shortcuts).

### Fixed
- **Stale Autosave Overwrite Race (`PageEditorPage.tsx`)**: Guarded `persistPageDraft` with a monotonic `pageRevisionRef` so an in-flight IndexedDB autosave callback can never overwrite newer user edits (such as rapid template/color switches right around the 450ms debounce window).
- **Template Background Customization Detection (`templates.ts`)**: Extended `isUserCustomizedBackground` to explicitly compare `textureUrl` against `defaultTextureUrl`.
- **PRD Documentation Alignment (`PRD.md`, `README.md`)**: Corrected the outdated V0.4.0 summary phrasing regarding full-screen overlay click-through to match the actual pattern-level hit detection behavior (clicking visible dots/stars selects the overlay; clicking transparent gaps selects the photo; locking enables full click-through).

### Verified
- `npm run build` (`tsc -b && vite build`) and `GITHUB_PAGES=true npm run build`: **0 errors**.
- Chrome E2E & Regression suite (0 console errors/warnings):
  - `1280×720` & `1440×745` MacBook layouts (`docScrollH === viewportH`, template list scrolls independently while「模板配色」stays 100% visible below without scrolling).
  - Live canvas & active template thumbnail sync across presets, custom hex (`#10B981`), and paper textures (`bg_tex_04` `橄榄绿折痕纸`), leaving non-active template thumbnails unchanged.
  - Real-time state sync between **模板配色** and **纸张 · 纯色**, explicit mutual-exclusion notices, non-silent switch banner with 1-click **恢复材质** / **恢复纯色**, Undo/Redo, apply-to-all pages, and 100% preservation of photos, 1.5× crop scale, stickers, and text layers.
  - Preview modal & 2× high-res PNG export (`2400×1800`) exact pixel parity (`#10B981` `[16, 185, 129, 255]` and `bg_tex_04` olive paper texture) and full IndexedDB persistence across reload.
  - Multi-aspect verification (`4:3`, `1:1`, `3:4`), V0.4.0 sticker search/favorites/photo-only overlay regression, and V0.1.0 legacy zine (`schemaVersion: 1`) lossless compatibility across color & paper switches.

---

## [0.4.0] - 2026-12-29

### Added
- **Full-Screen Overlay Coverage Scope (`overlayMask.ts`, `ZineCanvas.tsx`, `pageRenderer.ts`, `StickerLibraryPanel.tsx`, `PageEditorPage.tsx`)**:
  - Added optional `StickerLayer.overlayCoverage?: "page" | "photos"` (historical layers default to `"page"` with zero schema migration).
  - Added **整页覆盖** / **仅覆盖照片** controls in the left fullscreen trial & active-overlay area, the canvas floating preview/object bar, and the right Object Properties panel (plus a `仅照片` badge in the Layers list).
  - Implemented unified clockwise Photo Frame union clipping (`appendPhotoSlotsUnionClipPath` + `getVisualRenderOrder`) shared identically across Konva canvas editing, page/overview thumbnails, single/spread flip preview, and 2× PNG/JPG/ZIP export — supporting arbitrary slot position, size, rotation, and rounded corners, keeping patterns continuous across multiple filled photos with zero double-darkening on overlapping slots, zero bleed onto empty placeholders or background, and fixed pattern alignment while panning/zooming/rotating internal photo composition.
  - Pattern-level hit detection (`drawFullscreenPatternHitToContext` in `fullscreenPattern.ts` + clipped Konva `hitFunc`): when unlocked, clicking visible dot/star elements inside filled photos selects and edits the overlay while clicking transparent gaps between dots passes directly through to select, pan, or fine-crop photos underneath (clipped regions outside photos never intercept clicks; locking enables 100% click-through). Pages with zero filled photos preserve the coverage setting and show「添加照片后生效」; stacked overlays support independent coverage settings; photo replacement, template switching, page duplication, and Undo/Redo all preserve and recalculate coverage cleanly.
- **Sticker Library Search, Recent Used & Favorites (`StickerLibraryPanel.tsx`, `stickerPreferences.ts`, `assetsCatalog.ts`, `PageEditorPage.tsx`)**:
  - Upgraded the Sticker Library drawer into a pinned-header, independently scrollable layout (`普通贴纸 / 全屏贴纸` → `搜索贴纸` → `全部 / 最近使用 / 收藏` → scrollable 2-column grid) preserving lazy-loaded 160px WebP thumbnails with zero full-res PNG preloading.
  - Added real-time local keyword search scoped to the active primary category (matching Chinese/English names, tags, aliases, multi-token AND queries, case-insensitive English, one-click clear, and empty state) combinable with Recent Used and Favorites without interrupting active sticker drafts.
  - Added global browser-persistent `StickerPreferences` (`mini_zine_sticker_preferences_v1`, shared across all zines without login or canvas Undo pollution): **Recent Used** tracks the latest 30 deduplicated formal uses (normal confirm, drag-drop to canvas, fullscreen confirm/replace/stack; excludes temporary trials, cancels, layer duplicates, and opening historical zines); **Favorites** adds an isolated heart button on each card (hover outline, permanent solid red heart when favorited, click never triggers sticker trial/add, ordered by most recently favorited first, unfavoriting keeps placed canvas stickers intact).
- **Enriched 65-Sticker Search Metadata (`stickersIndex.json`, `public/assets/stickers/manifest.json`)**:
  - Added accurate `nameEn`, `tags`, and `aliases` fields across all 65 stickers while preserving all existing IDs, paths, dimensions, thumbnails, and SHA-256 digests verbatim.

### Verified
- `npm run build` (`tsc -b && vite build`) and `GITHUB_PAGES=true npm run build`: **0 errors**.
- Chrome E2E & Regression suite (0 console errors/warnings):
  - Multi-slot 4-grid masking (filled slots masked continuously, empty slots & yellow background 0 bleed), 0-photo「添加照片后生效」hint, click-through photo selection & Fine Crop Mode under photo-only overlay, photo zoom composition invariance, template switch mask recalculation, page duplication & stacked independent coverages, and bit-for-bit identical pixel verification on overlapping 15°-rotated rounded-rect slots at 2× (`2400×1800`) export confirming zero double-darkening.
  - Chinese/English/case-insensitive/alias/multi-token search, category isolation, draft preservation during search/filter, 30-item Recent Used cap & strict formal-use-only tracking, isolated Heart favorite clicks & cross-zine/reload persistence, and 0 preloaded full-res PNGs in the library list.
  - V0.3.0 corner-outside rotation (`Shift` 15° snap + 1-step Undo), floating toolbar flip/lock, locked `Delete` & search-input `Backspace` protection, V0.1.0 legacy IndexedDB zine compatibility & multi-overlay preservation, and `1280×720` MacBook layout without outer viewport overflow.

---

## [0.3.0] - 2026-12-26

### Added
- **Direct Corner-Outside Rotation (`ZineCanvas.tsx`)**: Added zoom-invariant outer rotation hit zones around all 4 corners of editable objects (custom curved rotate cursor, window-level pointer tracking, `Shift` 15° angle snapping, live angle HUD pill, single Undo/Redo commit per rotation). Removed the distant top rotation stem while preserving right-inspector numeric/slider/quick-angle controls, fixed Photo Frames, and Fine Crop Mode.
- **Floating Quick Object Toolbar (`ZineCanvas.tsx`)**: Added a viewport-clamped Apple Glass floating toolbar near selected objects featuring **Delete** (P0) and **Duplicate, Horizontal Flip (`flipX`), Layer Up/Down, Lock/Unlock** (P1). Auto-flips/clamps to avoid clipping or covering corner handles, hides during drag/scale/rotate, and never appears in exported images.
- **Horizontal Flip Export Consistency (`pageRenderer.ts`, `ZineCanvas.tsx`)**: Added optional `StickerLayer.flipX` rendered identically across Konva canvas editing (via zero-flip-quirk Group wrapper), page thumbnails, preview, and 2× high-res PNG/JPG/ZIP export.
- **Normal Sticker Draft / Trial Mechanism (`PageEditorPage.tsx`, `StickerLibraryPanel.tsx`)**: Clicking any normal sticker now opens an ephemeral draft preview; clicking another normal sticker replaces the draft in place (preserving center & visual area while keeping exact natural aspect ratio) without polluting layers, Undo history, IndexedDB, or exports. Drafts support drag, scale, rotate, flip, explicit **确认添加** (`Enter`) / **取消** (`Esc`/`Delete`), direct **drag-from-library-to-canvas** formal placement, race-condition-safe image loading, and an unconfirmed-draft guard modal before page/template switch, exit, preview, or export.
- **Full-Screen Sticker Preview & Replace (`PageEditorPage.tsx`, `StickerLibraryPanel.tsx`)**: Clicking a full-screen sticker previews live and replaces only the user's replaceable primary full-screen overlay (`fullscreenRole: "primary"`) in place while preserving z-order; added **无** option to remove the primary overlay and explicit **新增叠加** (`fullscreenRole: "extra"`) support. Template-instantiated overlays (`origin: "template"` / V0.1.0 legacy) and historical multi-overlay pages are strictly preserved without merging or deletion.
- **Unified 6-Tab Left Creation Panel & Templates Migration (`PageEditorPage.tsx`, `TemplatesBar.tsx`)**: Consolidated editor creation tools into 6 clear icon + Chinese-label primary tabs in order (**模板、照片、贴纸、文字、背景、滤镜**); migrated the single-page Templates gallery from below the canvas into the left「模板」tab, expanding vertical center canvas space (e.g., 4:3 auto-fit zoom increased from `27%` to `53%` at `1440×900`) while keeping manual zoom stable across tab switches.
- **Lightweight Contextual Creation Guidance**: Added non-blocking 4-state creation cues (blank new pages default to 模板; first photo-slot template application smoothly guides to 照片; filled photos show ignorable 「添加贴纸 / 装饰页面」 shortcuts without interrupting photo replacement or cropping).

### Fixed
- **Locked Layer & Text Input Keyboard Delete Safety**: Prevented `Delete` / `Backspace` from deleting locked layers or template objects and ensured text inputs/textareas never trigger layer deletion.
- **Synchronous `pageRef` Updates**: Synchronized `pageRef.current` immediately inside `applyPageChange`, `handleUndo`, and `handleRedo` so confirming a sticker draft right before navigating/exporting flushes the confirmed layer without race conditions.

### Verified
- `npm run build` (`tsc -b && vite build`) and `GITHUB_PAGES=true npm run build`: **0 errors**.
- Chrome E2E verification: 10 consecutive normal sticker clicks → 1 draft / 0 formal layers; drag-to-canvas small button placement + Shift 15° corner rotation + 1-step Undo; floating toolbar flip/lock/locked-Delete protection; text input Backspace safety; full-screen preview/replace/stack/「无」; V0.1.0 legacy IndexedDB zine compatibility with template & 2 historical user full-screen layers intact; 2× PNG export (`2400×1800 px`) & reload persistence; **0 console errors/warnings**.

---

## [0.2.0] - 2026-12-11 ~ 2026-12-26

### Added (2026-12-26 · Sticker Library Update)
- **Sticker Library Expansion (+28 New Stickers, 65 Total)**: Imported 28 transparent RGBA PNG stickers (8 hand-drawn illustrations, 5 denim/woven fabric stamps, 5 vintage objects/toys, 10 decorative buttons) with lossless original quality, verified zero duplicates via SHA-256 & visual audit, and preserved all 37 existing stickers and legacy IDs/paths.
- **Unified Sticker Index & Naming (`stickersIndex.json` / `manifest.json`)**: Consolidated all 65 stickers into a single typed JSON index with exact natural pixel dimensions, unified `stk_<slug>.png` naming for new assets, and `sha256` content digests for future deduplication.
- **Two-Tier Primary Sticker Categories**: Simplified sticker library tabs to two top-level categories only — **普通贴纸 (62)** (standalone movable/scalable/rotatable elements) and **全屏贴纸 (3)** (full-page decorative overlays) — removing nested/fragmented theme tabs.
- **Thumbnail & On-Demand Loading Optimization (`StickerLibraryPanel.tsx`)**: Generated 55 transparent `160px` WebP thumbnails (`public/assets/stickers/thumbs/*.webp`), reducing total PNG sticker list payload from `7,259.9 KB` (`7.09 MB`) to `375.9 KB` (**94.8% reduction**; new 28 stickers reduced by **96.3%**, `5,604.8 KB` → `207.2 KB`). Paired with `IntersectionObserver` (`rootMargin: 160px`) + `loading="lazy"` + `decoding="async"` so off-screen thumbnails and full-resolution original PNGs load strictly on demand while canvas editing and 2× high-res export continue using original full-resolution assets.
- **Lock & Editability Distinction**: Enforced default lock + click-through for template-instantiated/legacy full-screen decorative stickers (`origin !== "user"`), while keeping all user-added stickers (both normal and full-screen) immediately unlocked and editable with one-click Lock/Unlock toggles in Inspector and Layers panel.
- **Aspect-Ratio Safe Placement**: Preserved exact natural pixel aspect ratio for all stickers when added to the canvas and capped initial placement size for small raster items (e.g., buttons) to avoid excessive upscaling.

### Added (2026-12-18 · Background Textures & Templates Grid)
- **6 Whole-Page Paper Background Textures (`bg_tex_01`–`bg_tex_06`)**: Added 6 high-res (`2048×2048`) whole-page paper textures (`粗纹棉纸`, `浅米再生纸`, `原色牛皮纸`, `橄榄绿折痕纸`, `轻褶牛皮纸`, `柔光羊皮纸`) rendered with proportional Cover-fit crop (no tiling, no stretching) across Konva canvas and 2× export, with apply-to-all pages support.
- **Background Panel & Templates Tray Polish**: Deduplicated solid background swatches into a unified 5×2 color grid + inline color picker; upgraded `TemplatesBar` below the canvas to a collapsible Apple Studio multi-column vertically scrollable grid with `ResizeObserver`-driven auto-fit zoom.

### Added (2026-12-11 · Core V0.2.0)
- **Template Layer Click-Through & Photo Frame Separation**:
  - Full-screen decorative pattern overlays (`deco_polka_vivid`, `deco_dots_stars_*`) now default to locked (`listening={false}`), staying visually above photos while passing clicks, drags, wheel zoom, and double-clicks directly through to the photo frame underneath.
  - Template photo frames default to locked layout (`X / Y / W / H / Rotation` protected); dragging or scrolling on a filled photo edits internal composition (`offsetX / offsetY / scale / rotation`) with rotation-aware Cover-fit clamping (`photoTransformMath.ts`) to prevent white gaps.
  - **Fine Crop Mode (`精细裁切`)**: Double-click any filled photo (or click `精细裁切`) to dim decorative overlays without altering z-order, reveal the translucent unclipped photo overflow and rule-of-thirds composition grid, and apply/cancel/reset cleanly as a single Undo/Redo step.
  - Added per-layer Lock/Unlock toggles in the Layers panel and Inspector so full-screen decorative overlays and frames remain inspectable and unlockable on demand.
- **Freeform Zine & Single-Page Templates System**: Decoupled aspect ratio (`4:3`, `1:1`, `3:4`), single-page templates, and actual page count.
- **Single-Page Template Library (`TemplatesBar`)**: Split existing 3 aspect-ratio template sets into 8 reusable single-page templates per aspect ratio plus a `空白页` option, rendered with real Canvas2D preview thumbnails below the center canvas.
- **Template Switch Content Protection**: Switching templates preserves user photos, LUT filters, user-added/modified stickers and text, and custom backgrounds; prompts with cancel/keep-in-pool confirmation when target template has fewer photo slots; supports full Undo/Redo (`Cmd/Ctrl + Z`).
- **Pages Management Bar (`PagesBar`)**: Full-width bottom page strip with page thumbnails, page numbers, `+ 新增页面`, independent page duplication (new page & layer IDs with safe shared image assets), confirmed deletion (enforcing >= 1 page), and drag-and-drop reordering synced across overview, preview, export, and IndexedDB.
- **Blank Page Direct Creation**: New zines create 1 blank page and open directly in Page Editor; blank pages accept direct photo import, camera capture, stickers, text, and background customization without requiring a template first.
- **Flexible Preview Modes**: Added `双页展开` / `单页浏览` toggle in `ZinePreviewModal` supporting 1-page, odd-page, and even-page zines without hardcoded cover/back roles or auto-generated extra pages.
- **Project Documentation**: Added formal `PRD.md` (V0.2.0) and `CHANGELOG.md`.

### Changed
- **Create Zine Flow**: Simplified `CreateZineModal` to aspect ratio and zine name only (removed theme/background swatches, template set, and fixed 8-page assumptions).
- **Data Schema (`SCHEMA_VERSION = 2`)**: Added `PageTemplate`, `BaseLayer.origin` (`"template" | "user"`), `BaseLayer.modifiedByUser`, `BackgroundConfig.customizedByUser`, and `ZinePage.templateId`; preserved backwards compatibility with V0.1.0 zines (`schemaVersion: 1`).
- **Zine Overview & Export**: Adapted `MyZinesPage`, `ZineOverviewPage` (added `+ 新增空白页` card), and `ExportModal` to dynamic page counts and actual page order.

### Fixed
- Prevented top-bar Undo/Redo controls and canvas info bar from wrapping or overlapping on narrower desktop viewports.
- Enabled single-shot camera capture to create a centered photo frame automatically when invoked on a blank page with 0 photo slots.

---

## [0.1.x] - 2026-12-05 ~ 2026-12-10

- Redesigned editor UI to Apple Studio White light mode (`84a59ad`).
- Added unclipped canvas rotation handle with 45°/90° angle snapping and right-inspector rotation slider (`b89418e`).
- Added photo deletion from project photo pool & IndexedDB (`71230e8`).
- Added MasterGo 5 background color swatches with apply-to-all pages (`5e9aa95`).
- Configured GitHub Pages subpath asset resolution and auto-deploy workflow (`72f5806`).
- Expanded stickers catalog to 37 items with official PNG stamps/labels and pixel shapes (`814ef08`, `a826161`).
- Added direct empty photo slot chooser modal and top-bar quick camera button (`c223b34`).

## [0.1.0] - 2026-12-05

- Initial PC Web MVP release (`f4f2cba`): 3 aspect ratios (`4:3`, `1:1`, `3:4`), fixed 8-page templates, Konva canvas editor, WebGL 3D LUT filters (6 CC0 LUTs), adaptive full-screen pattern stickers, camera modal, flipbook preview, 2× high-res PNG/JPG/ZIP export, and IndexedDB local persistence.
