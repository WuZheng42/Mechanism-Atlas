# Mechanism-Atlas
A bilingual 3D atlas for teaching mechanical principles, featuring interactive demonstrations, cutaway views, and downloadable models of general and tracked mechanisms

机械原理交互图鉴包含通用机械、履带专题和机械基础篇三个系列。网站首页与机构目录提供中英文切换、搜索和分类；目录卡片会直接打开对应的 3D 实验页。

## 本地浏览

使用 [`website/.node-version`](website/.node-version) 指定的 Node.js 版本：

```bash
cd website
npm ci
npm run dev
```

运行 `npm run build` 后，可双击 `website/dist/index.html` 离线浏览。请保留完整的 `dist/` 目录。

## 更新机构

在同级机构目录（`mechanisms-*` 为通用机械，`capsules-tracked` / `tracked-*` 为履带专题，`fundamentals-*` / `fundamentals_*` 为机械基础篇）中新增或更新 `meta.json`、`index.html`、`model.glb` 和 `model.step`。网站构建时会自动生成目录；如需更新缩略图或运行浏览器验证，请参考[网站说明](website/README.md)。

## Cloudflare Pages

连接此 GitHub 仓库，选择生产分支 `main`、根目录 `website`、构建命令 `npm run build`、输出目录 `dist`。构建仅在发布副本中打包超出单文件限制的 STEP；它不会修改原始机构文件。
