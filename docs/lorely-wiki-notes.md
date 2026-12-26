# Lorely-Wiki 学习笔记

> 来源：<https://github.com/Null-K/Lorely-Wiki>（抓取时间见提交记录，README / AGENTS.md / package.json / vite.config.js / scripts/build.mjs / src/config.js / src/render.js / src/server-status.js 及部分 content 示例）
>
> 它**不是**能把内容塞进本站的库或插件，而是一个独立的「Markdown 词条 → 静态 Wiki 站点」生成器；本站是 Vue SPA + Cloudflare Workers 的服务器站，两者定位不同。可借鉴的是它的内容组织方式与 Minecraft 专属渲染组件，若要采用需自行移植。

## 1. 定位

| 项 | Lorely-Wiki | 本站 mc-next |
| --- | --- | --- |
| 形态 | 静态站点生成器（SSG），构建后是纯 HTML + JSON + JS | Vue 3 SPA + Hono Worker + D1 + R2 |
| 内容来源 | `content/<分类>/<slug>.md`（Markdown + YAML front-matter） | D1 数据库（帖子/公告/用户）+ `src/lib/content.ts` 硬编码展示文案 |
| 运行时依赖 | 无框架（原生 JS + `markdown-it`），无后端 | Vue、Cloudflare Workers、D1、R2、Durable Object |
| 部署 | GitHub Pages（自带 Actions 工作流），或任意静态托管 | `wrangler deploy` 到 Cloudflare Workers |
| 适用场景 | 游戏 Wiki 文档站，作者写 Markdown、git push 即发布 | 带社区/登录/后端的完整服务器站 |

## 2. 技术栈与构建

- 依赖只有 4 个生产包：`markdown-it`、`yaml`、`vite`、`lucide`（图标）；`sharp` 仅作为 devDependency 用于打包/混淆图片。Node `^20.19.0 || >=22.12.0`。
- `vite.config.js` 只有一个自定义插件 `wiki-content`：
  - `transformIndexHtml`：注入 `data-theme` / `data-animations` / `--accent`、品牌标志，并 **preload** `wiki-data.json`；
  - 开发中间件：把 `wiki-data.json`、`wiki-search.json`、`wiki/<slug>/body.json` 等「虚拟 JSON」实时生成，监听 `content/*.md` 变化热重载。
- `npm run build`（`scripts/build.mjs`）分两段：
  1. `loadWiki()` 扫描 `content/`，解析 front-matter、双链、配方、掉落物；
  2. `vite build` 后，对每个路由把 `renderApp()` 的 HTML **预渲染**写进 `dist/<route>/index.html`（含 404.html、`.nojekyll`），同时输出 `wiki-data.json`（全站索引）、`wiki-search.json`（全文搜索索引）、`wiki/<slug>/body.json`（按需加载正文）。
- 效果：首屏是有内容的 HTML（非空壳），正文与搜索索引按需请求；纯静态可上 GitHub Pages / Cloudflare Pages。

## 3. 内容模型

- 分类由 `src/config.js` 的 `categories` 注册：`blocks`、`items`、`mobs`、`equipment`、`biomes`、`guides`。未注册的顶层目录不会被扫描。
- 文件即词条：`content/<分类 id>/<slug>.md`，URL 为 `/wiki/<slug>/`。
- YAML front-matter（全部可省略）：`title`、`summary`、`aliases`（别名，可用于双链和搜索）、`tags`、`sprite` / `image`、`rarity`、`stats`（速览键值表）、`recipe`（材料列表）、`drops`（掉落物）、`updated`、`featured`、`draft`、`lore`、`enchantments`。
- 全站唯一索引：文件名、标题、别名共用一个索引，**跨分类不允许重名**；配方材料必须用已发布词条的 **slug**。
- 链接写法：双链 `[[钻石]]`、`[[diamond|钻石]]`、`[[钻镐]]`，或相对文件链接 `[工作台](../blocks/crafting-table.md)`；解析成功后自动生成**反向链接**。
- 提示块沿用 GitHub 风格 `> [!TIP]`；正文原始 HTML 被禁用。

## 4. Minecraft 专属能力（`site.minecraft: true` 时启用）

| 能力 | 写法 / 实现 | 说明 |
| --- | --- | --- |
| 物品引用 | 行内 `:item[diamond]` / `:item[diamond\|钻石材料]` | 插入图标 + 词条链接 |
| 物品提示框 | 复用 `sprite` / `rarity` / `stats` / `lore` / `enchantments` | 悬停显示 Minecraft 风格 tooltip |
| 物品来源与用途 | 构建期根据 `recipe` / `crafting` / `trade` / `drops` 自动汇总 | 自动生成「来源」「用途」段落，无数据则隐藏 |
| 可视化合成表 | ` ```crafting ` 代码块：`grid` 九宫格（工作台）/ `ingredients` 无序；`type: furnace / brewing / smithing / stonecutting` 对应熔炉、酿造台、锻造台、切石机 | 材料与产物都会登记来源/用途 |
| 村民交易表 | ` ```trade ` 代码块：`profession`、`level`、`trades[].cost/result/maxUses` | 可按职业/等级/物品搜索 |
| 指令卡片 | ` ```command ` 代码块：`command`（必填，以 `/` 开头）、`description`、`permission`、`cooldown`、`args` | 一键复制 |
| 服务器卡片 | ` ```server ` 代码块：`id: demo` 引用 `src/config.js` 的 `servers`，或直接写 `address` / `edition` | 卡片进入视口时由**访客浏览器**请求 `api.mcstatus.io`，结果显示在线状态、玩家数「当前 / 上限」、版本、彩色 MOTD；30 秒缓存、可手动刷新；**构建期不发请求** |
| 彩色文本 / MOTD | 行内 `:mc[§6§l[向导]§r Fern]`，或 ` ```mc-text ` / `mc` / `minimessage` 代码块 | 支持 `§0`-`§f`、`§x` RGB、`&` 兼容、加粗/斜体/下划线/删除线，以及 MiniMessage 的命名色、`<gradient>`、`<transition>`、`<rainbow>`（静态渲染）；`§k` 保留原文不闪烁 |
| 权限组对比 | ` ```permissions ` 代码块：`groups[].name/price/highlight`、`permissions[].name/values/node` | 表格列 = 等级，值为 `true/false` 显示对勾/叉；有差异时出现「仅显示差异」开关；窄屏首列固定横向滚动。**纯静态数据，不连服务器、不处理支付** |
| 玩家皮肤 3D 预览 | ` ```skin ` 代码块：`src: skins/fern.png`，`model: auto` | 支持 64×64、旧版 64×32；拖动/方向键旋转、`Home` 复位、图层切换 |
| 团队卡片 | ` ```team ` 代码块：`members[].name/role/description/link/skin/avatar` | 填 `skin` 可点头像看 3D 皮肤 |

## 5. 交互与体验细节

- 侧栏导航：首页 / 最近更新 / 我的收藏 / **冒险清单** / 分类列表 / 关于文档。
- 冒险清单（`journeyTasks`）：一组带 `slug` 的生存任务，进度存 `localStorage`，首页展示前 4 项与 `已完成 / 总数`。
- 收藏功能：`localStorage` 保存，配合 `storageKeys` 做了旧键迁移（`mistfall:*` → `lorely:*`）。
- 搜索：`Ctrl+K` 触发，索引 `wiki-search.json`，支持词条、标签、正文搜索；未输入关键词时按 `featured` 排序。
- 外观：`theme: auto/light/dark`（首屏前内联脚本恢复，避免闪烁）、`animations: on/off/system`、`accent` 强调色、`backToTop`。
- 图片混淆：`site.protectImages: true` 时构建期把 `public/` 下内容图片打包/混淆（`scripts/pack-images.mjs`、`scripts/protect-images.mjs`），但 README 也说明公开仓库中的原图仍可下载。
- 无障碍：组件带 `aria-*`、键盘方向键操作、`prefers-reduced-motion` 相关处理。

## 6. 与本站（mc-next）的差异与可借鉴点

| 可借鉴点 | 说明 | 对 mc-next 的适配建议 |
| --- | --- | --- |
| Markdown 词条 + 预渲染 | 内容用 Markdown 写、构建时生成静态 HTML 与索引 JSON | 本站已有 `docs/` 与 `public/docs`；若要加 Wiki 版块，可考虑用 D1 存词条并用同样 JSON 结构输出 |
| 物品/配方强关联 | `recipe`/`crafting`/`drops` 自动汇总来源与用途 | 适合「服务器配置 / 物品介绍」栏目，但需要先确定内容范围 |
| 服务器卡片 | 客户端按视口查询 mcstatus.io，不依赖后端 | 本站是 Worker 站，更合适的是在 Worker 里代理并缓存服务器状态（避免浏览器直连 CORS/隐私问题），可复用卡片 UI |
| 可视化合成表 / 权限组对比 | 纯代码块 YAML 语法，作者门槛低 | 权限组对比很适合本站的「配置(/specs)」页展示会员/权限差异 |
| 局部预渲染 + 按需 JSON | 首屏预渲染、正文与搜索索引按需加载 | 与本站 SPA 不同，但「搜索索引单独 JSON、按需加载」「preload 数据文件」可借鉴到论坛搜索 |
| 域名与路径无关的 `WIKI_BASE_PATH` | 部署到子路径无需改代码 | 本站若做静态文档站可参考 |

## 7. 结论

- Lorely-Wiki 是「面向 Minecraft 内容的纯静态 Wiki 模板/生成器」，**不能直接作为依赖装进 mc-next**，但其 Minecraft 组件（服务器卡片、合成表、权限组对比、皮肤预览）和内容组织方式（front-matter 字段、双链/反向链接、构建期校验缺失引用）设计得很完整。
- 如果要在本站增加 Wiki 版块，建议路线：先确定词条范围（服务器玩法/配置/规则），把 Lorely 的 `crafting` / `permissions` / `server` 三个代码块语法移植为 Vue 组件，数据存 D1 或静态 JSON；部署上本站已经是 Cloudflare，无需引入 GitHub Pages。
- 学习时抓取的所有原始文件只保存在 `/tmp/lw`（临时目录），未对项目代码做任何修改。

---

## 8. 源码精读补充（第二轮：完整克隆仓库细读）

> 补充时间：2026-12-26。克隆 `Null-K/Lorely-Wiki`（`package.json` 版本 `0.1.0`）到本地细读 `src/` 源码。
> 许可证为 **MIT**，`Copyright (c) 2026 PuddingKC`，代码与素材可修改复用，但需保留版权与许可声明（已记录在本仓库 `THIRD_PARTY_NOTICES.md`）。

### 8.1 依赖清单出乎意料地少

`package.json` 的 `dependencies` 只有四个：`lucide`（图标）、`markdown-it`（Markdown 解析）、`vite`、`yaml`（代码块 YAML 解析）；`devDependencies` 只有 `sharp`（构建期图片打包/混淆用）。
**皮肤 3D 预览没有用 three.js / WebGL / skinview3d**，而是纯 2D Canvas 软件渲染器；合成表/提示框/权限组也没有用任何 UI 组件库，全部是构建期生成 HTML 字符串 + 原生 JS 事件委托。

### 8.2 皮肤系统源码精读（`skin.mjs` / `skin-card.js` / `skin-model.js` / `skin-viewer.js` / `skin.css`）

- **代码块语法**：` ```skin ` 里写 YAML，可以是字符串（皮肤路径）或键值对：
  - `src`（必填）：皮肤图片路径（支持 `public/skins/*.png`，也兼容图片打包混淆 `packed-images`）。
  - `name`：卡片标题（字符串）。
  - `model`：型号，只能是 `'auto'`（默认，自动识别）/ `'classic'`（强制宽臂）/ `'slim'`（强制细臂）——校验在 `component-assets.mjs` 的 `skinModel()`。
- **尺寸合法性（`validSkinSize`）**：`width > 0 && width % 64 === 0 && (width === height * 2 || width === height)`。即支持 `64×32` 旧版皮肤、`64×64` 新版皮肤，以及 2 倍、4 倍等整数放大版。
- **宽臂 / 细臂（Alex）自动识别（`skinLayout`）**：
  - `legacy = (width === height * 2)`，旧版一律按宽臂处理；
  - 新版 `model === 'auto'` 时，检查贴图上 `(54,20)` 和 `(46,52)` 起、宽 2 高 12（乘以缩放系数 `scale = width/64`）的两条条带 alpha 是否**全为 0**（原版 slim 模板这两条像素留空）。两者都空则判为细臂（arm 宽 3 像素），否则宽臂（arm 宽 4 像素）。
- **几何与 UV（`makeModel`）**：用 6 个部件（头 `8×8×8`、身体 `8×12×4`、双臂 `arm×12×4`、双腿 `4×12×4`），坐标以皮肤像素为单位，`+Y` 向下、`+Z` 朝向观察者，原点取身体中心附近（各部件有 pivot 支点偏移）。每个部件生成**内层 + 外层（overlay）两套 8 顶点长方体**：外层向外膨胀（头部高 8 膨 `0.5`，其余部件膨 `0.25`）。
  - 静态站姿带微小角度：双臂前后摆 `±8°`、外张 `∓7°`，双腿前后摆 `∓10°`、外张 `∓2°`（绕各自肩/髋支点旋转），避免僵硬的十字架站姿。
  - UV 偏移表（内层 base / 外层 overlay，单位为原 64×64 像素）：
    - 头：`[0,0]` / `[32,0]`；身体：`[16,16]` / `[16,32]`；
    - 右臂：`[40,16]` / `[40,32]`；左臂（非旧版）：`[32,48]` / `[48,48]`；
    - 右腿：`[0,16]` / `[0,32]`；左腿（非旧版）：`[16,48]` / `[0,48]`。
    - 旧版（`legacy`）左臂和左腿直接**镜像右腿/右臂的 UV**（`mirror = true`），并使用翻转顶点缠绕方向（`winding = -1`），兼容 1.7 及更早的皮肤格式。
  - 每个长方体 6 个面（front/back/left/right/top/bottom），底面顶点序反向 `-1`，坐标换算为贴图上的 `(u, v, w, h)` 矩形。
- **渲染器（`skinRenderer`）——纯软件光栅化**：
  - 在 `width×height`（卡片中 canvas 为 `448×608`）的 `ImageData` 与 `Float32Array` 深度缓冲 `depth` 上作画，无 GPU 上下文。
  - 相机只做 yaw（水平偏航）+ pitch（俯仰）的**正交投影**旋转（`unit = height / 38` 把模型缩放到画布高度内）；旋转时把 8 个顶点投影成屏幕坐标，对 6 个四边形面拆成 `(p0,p1,p2)` 与 `(p0,p2,p3)` 三角形（代码中以 `face(点i,点j,点k, ...)` 三次调用完成三个三角形：实际传入 `[4,5,6]`、`[1,0,3]` 等通过叉积覆盖四边形区域——精确地说是按面顶点 `b-a` 与 `c-a` 张成的平行四边形用 `0<=s,t<1` 重心参数遍历）。
  - **背面剔除**：`area = bx*cy - by*cx`（屏幕二维叉积），`area * winding < 0.001` 直接跳过。
  - **平行光照**：由面法线计算固定方向的亮度系数 `light`（左上方向光，不随相机角度变化），营造 3D 立体感。
  - **深度与透明混合**：遍历包围盒内每个像素中心 `(i+0.5, j+0.5)`，反解平行四边形参数 `(s, t)`，用最近邻（`Math.floor`）采样贴图 UV；若 `distance` 比 `depth[index]` 更近则写入颜色，并做**源 alpha + 目标 alpha 的标准半透明混合**（外套层半透明像素能正确透出内层皮肤！），最后 `context.putImageData`。
  - **性能**：不跑持续动画循环，只在拖动/按键时用 `requestAnimationFrame` 合并绘制单帧。
- **交互与可访问性（`skin-viewer.js` / `skin.css`）**：
  - 懒挂载：`IntersectionObserver`（`rootMargin: '180px'`）进入视口附近才 `new Image()` + `img.decode()` 并初始化，未启用 JS 时保留「查看皮肤文件」原始链接（渐进增强）。
  - 纹理缩放：原图先画到宽 `≤512` 的离屏 canvas（`imageSmoothingEnabled = false` 保持像素锐利），再 `getImageData` 读取像素数组。
  - 交互：指针拖拽（`setPointerCapture` 捕获指针，yaw 灵敏度 `1.2°/px`、pitch `-0.6°/px` 并夹在 `±75°`），按钮 `layer`（外层开关，`aria-pressed`）/ `left` / `right`（±30°）/ `reset`（重置回 `[-24°, -12°]` 经典 3/4 视角），键盘方向键 + `Home`；`touch-action: pan-y pinch-zoom` 保证手机上竖向滑页面不被横拖皮肤卡死。
  - 视觉细节：舞台点阵 + 径向渐变背景，底部椭圆阴影透明度 `--shadow-opacity` 随俯仰角变化（`Math.min(1, Math.max(0, (35-|pitch|)/15))`）；加载完显示型号标签「细臂 / 宽臂」。
- **与团队页的联动（`previewMember`）**：Lorely 的 `team.mjs` 支持成员卡点击后用 `<dialog class="skin-dialog">` 弹窗展示该成员皮肤（也是走同一个 `skinCard` 和 `mountSkin`）。

### 8.3 合成表与物品关系源码精读（`crafting.mjs` / `item-relations.mjs`）

- **工作台**（不写 `type`）：二选一传 `grid`（2×2 或 3×3 二维数组，空格 `null`）或 `ingredients`（1–9 个物品，自动按长度排成 2×2 或 3×3 的无序合成）。显式传工作站的字段（`input` 等）会报错提醒改用 `type`。
- **四种工作站 YAML 字段**（字段名写错直接抛错，构建期把问题拦下来）：
  - `furnace`（熔炉）：`input`（原料）、`fuel`（燃料，可选；可省略，渲染成火焰图标；`fuel` 只作视觉参考**不计入材料消耗总数**，因为 1 个煤炭能烧 8 个物品）；火焰图标区分输入上下位置。
  - `brewing`（酿造台）：`ingredient`（药材）、`base`（基底药水）、`fuel`（烈焰粉）；`count` 必须为 **1–3**，底部画 3 个瓶子槽，`i < count` 显示 `base` 物品，其余画烧瓶占位。
  - `smithing`（锻造台）：`template`（锻造模板）、`base`（装备）、`addition`（添加材料），中间用 `+` 连接。
  - `stonecutting`（切石机）：`input`（原料）。
- **产物与数量**：`result`（不填默认当前词条 `entry.slug`）、`count`（正整数，默认 1，酿造台单位「瓶」其他「个」，产物格右下角画 `×N`）。
- **来源 / 用途自动汇总（`collectRelations`）**：
  - 构建期遍历所有词条收集的 `_relations`（配方）和 `_drops`（掉落），按 `(输入物品及数量集合, 产物, 数量, 工作站...)` 去重，如果同配方在攻略页重复写了，优先链接到物品自身词条上的那个锚点（`host === result` 优先）。
  - 对每个物品生成两个索引：`sources`（哪些配方产出它 + 哪些生物掉落它）、`uses`（哪些配方的材料或燃料用到它）；追加到词条 HTML 末尾的 `mc-sources` 与 `mc-uses` 两个 `<section>`，每节先显示 4 条，超过 4 条收进 `<details><summary>其他 N 项</summary>` 折叠区。
  - 额外福利：物品 front-matter 的 `recipe` 字段还会驱动「批量制作计算器」（按目标数量反算需要的原材料数量）。

### 8.4 物品提示框细节（`item-tooltip.js` / `item-tooltip.css`）

- **样式还原 MC 经典提示框配色**：紫黑渐变背景 `linear-gradient(135deg, #1b0c1b, #291229)`、紫色描边 `#5b3199`、稀有度紫色胶囊、附魔浅青 `#86e9ee`、lore 淡紫斜体 `#d8aaff`、属性 `<dl>` 键灰值白；用 `role="tooltip"` + `aria-describedby` 关联触发元素。
- **内容**：图标+标题+稀有度 → 附魔列表（支持 §/MiniMessage 富文本）→ lore 列表（没有 lore 时桌面 tooltip 回退显示 `summary`）→ `stats` 键值表（如耐久度、攻击伤害、堆叠上限）→ 触屏模式额外显示「关闭」和「查看词条」按钮。
- **定位（`place`）**：`position: fixed` 居中于触发元素水平中点并夹在 `[12px, clientWidth - 12px - panelWidth]` 内；上方剩余空间 ≥ 面板高度时放上方，否则放下方；`maxHeight` 设为上下可用空间较大者，长 lore 可滚动（`overscroll-behavior: contain`）。
- **交互**：桌面 `pointerover` 显示；离开延迟 **140ms** 才关（且鼠标移入 tooltip 面板本身会 `clearTimeout` 取消关闭，方便移到面板上滚动读长文本）；键盘 `:focus-visible` 也能打开，ESC 关闭；触屏点击切换弹出（带关闭按钮，点外部关闭）；滚动时若焦点元素仍在视口内则跟随重定位，否则关闭。全局只用一个单例 DOM 节点，通过事件委托绑在 `#app` 上。

### 8.5 服务器卡片与 MOTD 富文本精读（`server.mjs` / `server-status.js` / `motd.js` / `minecraft-text.js`）

- **地址校验（`connectionAddress`）**：支持域名（可带下划线）、IPv4、IPv6（必须写成 `[::1]:25565` 方括号形式）；label 非空、长度 ≤63、首尾不能是 `-`；端口 `1–65535`；若 `address` 里已写端口，不允许再用 `port` 字段重复指定。
- **配置复用**：`src/config.js` 里维护 `servers` 字典，代码块只需写 `id: demo` 就能复用统一的服务器名称、图标、地址、版本等配置；支持 `edition: java | bedrock`、`status: true/false`（false 时只作静态名片展示不查在线状态）。
- **查询（`getServerStatus`）**：直连 `https://api.mcstatus.io/v2/status/${edition}/${address}`（Java 版附加 `?query=false` 不查 query 玩家列表以提速）；前端内存 `cache`（30 秒过期）+ `pending` Map **并发请求去重**（同一地址多张卡或连点只发一次请求）+ `AbortSignal.timeout(8000)` 超时；进入视口 `240px` 内才首次查询；多实例同地址一起刷新；手动刷新按钮绕过缓存。
- **状态字段**：`data.online` 布尔（离线也返回 HTTP 200 `{online:false}`），`players.online` / `players.max` 非负整数校验，版本取 `version.name_clean ?? version.name`（兼容基岩版没有 `name_clean`），MOTD 取 `motd.raw || motd.clean`。
- **MOTD 解析（`motd.js` + `minecraft-text.js`）**：
  - 自动判断是否含 MiniMessage 标签（正则 `/<(?:[a-z_]{2,}|[#!]|[a-z]:)/i`），不含则只按 `§` / `&` 颜色码解析，避免把服务器原文里的 `<TNT>`、`<3>` 当 HTML/标签吞掉。
  - `&` 颜色码做了**防误伤保护**：如果前面紧贴字母数字（如 `R&D`）或后面形如 `&xxx=`（URL 参数）就当作普通文字保留。
  - 支持 Java 传统 16 色、基岩版额外颜色码（`g/h/i/j/m/n/p/q/s/t/u/v`）、`§x§f§f§...` 或 `&#RRGGBB` 十六进制真彩、`&r` 重置、`l/m/n/o` 粗体/删除线/下划线/斜体；MiniMessage 标签用**栈结构**处理嵌套（`</...>` 回退到对应标签保存的样式，支持 `reset`/`newline`）。
  - 还支持 `<gradient:#94e6ff:#ffda8b>...</gradient>`、`<rainbow>`、`<transition>` 渐变效果：按 Unicode 字素切分字符后在首尾色标间插值 RGB（`interpolate`），先统计整段总长度再统一上色，保证渐变连续平滑。
  - **安全**：渲染时只 `document.createElement('span')` + `textContent` + 白名单 CSS 属性（`--mc-color`、`font-weight`、`font-style`、`text-decoration-line`），绝不用 `innerHTML` 拼接上游 MOTD，彻底免疫 XSS。

### 8.6 本次在本站的落地方式

- 皮肤 3D 渲染器改写为 TS 模块 `src/lib/mc-skin.ts` + Vue 组件 `src/components/mc/SkinViewer.vue`（补上 `crossOrigin` 与本地 blob URL 上传支持），封装在 `/team` 页的 `SkinStudio` 皮肤工坊里；玩家皮肤通过 Worker `/api/mc/skin/:player` 代理 `mc-heads.net`（校验 PNG 魔数），比 Lorely 纯本地路径更进一步支持任意正版玩家 ID。
- 颜色文本解析移植为 `src/lib/mc-text.ts`，MOTD 与物品 lore 共用；服务器状态查询由 Worker `/api/mc/server` 统一代理（增加内网地址拦截与边缘缓存），前端保留双缓存与并发去重逻辑，挂载在 `/status`。
- 合成表与物品提示框移植为 `McCraftingView.vue` / `McItemSlot.vue` / `McItemTooltip.vue`，配合 28 个物品的本地 JSON 数据组成 `/help` 页的「物品与配方百科」，完整保留了 Lorely 的「来源 / 用途」自动索引能力。
