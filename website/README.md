# 机械原理交互图鉴 · Mechanism Atlas

这是静态主站，包含**首页**与**机构目录**的简体中文和英文版本。目录按实际 `meta.json` 生成，搜索匹配中英文名称、分类和关键词。切换语言保留目录的搜索和筛选；实验直接打开原有 HTML，不另做详情页。

## 本地开发

从本目录运行（Node.js 版本见 `.node-version`）：

```bash
npm ci
npm run dev
```

打开终端给出的本地地址。中文为 `/` 和 `/catalog/`，英文为 `/en/` 和 `/en/catalog/`。

## 构建与发布

```bash
npm run build
npm run preview
```

构建后也可以直接双击 `dist/index.html` 离线预览。请保留整个 `dist/` 目录，图片、目录和实验页都使用相对路径；不需要启动本地服务器。正式发布前仍建议用 `npm run preview` 验证线上访问方式。

把生成的 `dist/` 部署到 Cloudflare Pages。直接上传时选 `dist/`；若在包含机构源文件的仓库中使用自动构建，可配置：

| 设置 | 值 |
| --- | --- |
| 项目根目录 | `website` |
| 构建命令 | `npm run build` |
| 输出目录 | `dist` |

构建默认从 `website/` 的父目录扫描机构文件。把网站代码放在其他位置时，可用 `CAPSULES_ROOT` 指定机构源目录；源文件也须在部署构建环境中可用。构建不会修改源 HTML、GLB 或 STEP。网站发布副本中，超出 Cloudflare Pages 25 MiB 单文件上限的 STEP 会打包成 ZIP，下载链接指向压缩包。

发布后的 3D 实验页在窄屏默认收起参数、实时读数和原理抽屉。用「展开信息」查看参数与读数，原理仍用独立按钮打开。此改动只在手机尺寸生效，不影响桌面或 `?embed=1`。

## 更新缩略图与验收

- 新增机构后运行 `npm run thumbnails`，从真实实验页离线生成缺失的 WebP 缩略图。只想重拍一项，可运行 `npm run thumbnails -- --force planetary-gear-reducer`。需要安装 Chrome，可通过 `CHROME_PATH` 指定可执行文件。
- 构建并启动本地预览后，可另开终端运行 `npm run verify`。脚本检查实验资源、筛选、中英切换、桌面和手机布局以及 `file://` 离线浏览。若预览地址不是默认的 `http://127.0.0.1:4321/`，用 `SITE_URL` 指定。
- 构建后可运行 `npm run verify:mobile`，单独检查不同实验页在手机尺寸下的信息折叠、原理抽屉及中英切换。
