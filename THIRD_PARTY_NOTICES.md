# 第三方代码与素材许可声明

## Lorely-Wiki

本项目以下部分参考并移植自 [Lorely-Wiki](https://github.com/Null-K/Lorely-Wiki)（MIT License）：

- `src/lib/mc-text.ts`：Minecraft 文本颜色/样式解析（§/& 颜色码、RGB 码、MiniMessage 标签与渐变），改写自 `src/minecraft-text.js`。
- `src/lib/mc-skin.ts`：纯 Canvas 2D 软件光栅化 Minecraft 皮肤 3D 模型渲染，改写自 `src/skin-model.js`。
- `src/components/mc/SkinViewer.vue`、`src/components/mc/McCraftingView.vue`、`src/components/mc/McItemTooltip.vue`、`src/components/mc/McServerCard.vue`：交互与布局思路参考 Lorely 的 `skin-viewer.js`、`crafting.mjs`、`item-tooltip.js`、`server.mjs` / `server-status.js`（前端改为 Vue 实现，服务器查询改由 Worker 代理缓存）。
- `public/mc-sprites/*.png`：Minecraft 物品材质缩略图，来自 Lorely-Wiki 仓库 `public/sprites/`。
- `public/mc-skins/*.png`：示例皮肤贴图，来自 Lorely-Wiki 仓库 `public/skins/`。
- `src/data/mc-items.json`：部分物品的数值、稀有度与配方整理自 Lorely-Wiki 的 `content/` 示例词条。

Lorely-Wiki 原始许可证：

```
MIT License

Copyright (c) 2026 PuddingKC

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
