# Mini Zine · PC Web MVP (v0.1.0)

独立小杂志（Zine）创意影像网页工具 — PC Web MVP 第一阶段实现。

## 启动方式

```bash
npm install
npm run dev
```

生产构建验证：

```bash
npm run build
```

## 目录结构

- `src/components/`：弹窗、相机工作台、翻页预览、导出、设置说明等公共 UI 组件
- `src/pages/`：我的画册（My Zines）、画册总览（Zine Overview）、单页编辑器（Page Editor）
- `src/features/editor/`：基于 Konva.js 的画布编辑组件
- `src/features/filters/`：WebGL 3D LUT（`.cube`）解析与 GPU 渲染引擎
- `src/features/zine/`：模板实例化、素材清单、照片读取与缓存管理
- `src/features/export/`：统一 Canvas 高清重渲染与单页/多页 ZIP 导出
- `src/storage/`：IndexedDB 本地工程与原图 Blob 持久化
- `public/assets/`：真实提取的贴纸（37 个）、CC0 LUT 滤镜（6 款）及三种画幅模板 JSON 配置
- `docs/references/`：用户提供的 3 张宠物 Zine 成品样板参考
