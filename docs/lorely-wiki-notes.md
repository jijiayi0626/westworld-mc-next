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
