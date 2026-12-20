# Westworld 西域之光 · 工程交接文档

> 面向接手开发的助手。读完这份文档再动代码，能避免大部分返工和线上事故。
> 最后更新：v0.10.5.1（2026-12-18）。

---

## 0. 快速上手（5 分钟）

1. 先读两份最高优先级文件：
   - `.trae/rules/project_rules.md`：设计、排版、表单、动效、侧边栏规范（最高优先级）
   - `AGENTS.md`：工程约定、版本规则、构建与部署
2. 安装依赖：`npm ci`（工作区可能被环境重置清空 `node_modules`，缺命令时先重装）
3. 改完必跑：
   ```bash
   npm run typecheck
   npm run build
   ```
4. 提交与推送：
   - Git 作者/提交者只允许 `jijiayi0626 <mr_jijiayi@outlook.com>`
   - 提交信息写“为什么”，不得出现禁用字样，不得加 `Co-authored-by`
   - 推送目标为 `origin/main`；本地分支名可能不是 `main`，用 `git push origin HEAD:main`
5. 部署：`CLOUDFLARE_API_TOKEN=... npx wrangler deploy`
6. 上线后必须验证（至少）：
   ```bash
   curl -s -o /dev/null -w "%{http_code}\n" https://westworld.inumc.dpdns.org/
   curl -s https://westworld.inumc.dpdns.org/api/health
   curl -s https://westworld.inumc.dpdns.org/api/monitor/status
   curl -s "https://westworld.inumc.dpdns.org/api/search?q=测试"
   curl -s "https://westworld.inumc.dpdns.org/api/monitor/history?hours=24"
   ```

> 密钥（GitHub Token、Cloudflare Token、APP_SECRET、SMTP、AI Key 等）不要写进仓库、不要写进本文件。需要时向用户索取或使用当前环境变量。

---

## 1. 项目基本信息

| 项 | 值 |
|---|---|
| 项目 | Westworld 西域之光官网（mc-next） |
| 线上地址 | https://westworld.inumc.dpdns.org |
| 仓库 | https://github.com/jijiayi0626/westworld-mc-next |
| 服务器地址 | `sdcmc.chipzz.top:23400`（Java / 基岩通用，Geyser） |
| 技术栈 | Vue 3 + Vite 静态 SPA + Tailwind；Cloudflare Workers + Hono + D1 + R2 + Durable Objects |
| 构建产物 | `out/`（`vite.config.ts` 指定） |
| 部署方式 | `npx wrangler deploy`（`wrangler.jsonc` 同时托管静态资源与 Worker） |
| 版本号 | `src/lib/version.ts` 的 `APP_VERSION`，四位 `X.Y.Z.N` |
| 当前版本 | `0.10.5.1` |

---

## 2. 不可违反的约束

### 2.1 设计与交互（详见 `.trae/rules/project_rules.md`）

- 中性色为主（黑 / 白 / 灰 / 米白），品牌绿仅用于主按钮、当前导航、选中 Tab：`#10b981 → #059669`，文字白色。
- 除品牌绿渐变外不要装饰性渐变；不要彩色外发光、neon、glow。
- 间距只用 4 / 8 / 12 / 16 / 24 / 32 / 48 / 64 px；圆角只用 8 / 12 / 16 / 24 px。
- 设置项：名称左、控件右，一行一项；顺序表单：名称上、控件下；错误提示紧贴控件下方占满整行。
- 去掉页面最外层卡片，内容直接落在页面背景上；每个分组有标题，组间留白大于组内；删除类操作单独放置。
- 动效：只用 `transform` / `opacity` / `filter`，不做阻塞式加载层；退场轻（移 4–8px 再淡出），入场 ease-out，图标交叉淡化；必须支持 `prefers-reduced-motion: reduce`。
- 等宽数字 `font-variant-numeric: tabular-nums`；同心圆角（外圆角 = 内圆角 + 内边距）；标题 `text-wrap: balance`；多层柔和阴影代替硬边框。
- 不用表情符号、感叹号、装饰性徽章；全站一套线性图标（内联 SVG 或 lucide 风格）。

### 2.2 工程约定

- Git 作者与提交者：`jijiayi0626 <mr_jijiayi@outlook.com>`，提交中不得出现其他作者名，不得加 `Co-authored-by`。
- 版本号：修复 / 小功能递增第四位；成体系功能递增第三位；重大改版进位第二位。每次功能改动同步更新：
  - `src/lib/version.ts`
  - `CHANGELOG.md`
  - `public/docs/CHANGELOG.md`
- 构建：`npm run build`（会先构建主题包、复制 vendor 样式，再 vite build）。
- 部署：`npx wrangler deploy`，密钥通过环境变量或 `wrangler secret` 注入，不写入仓库。
- 提交信息写“为什么”，同类改动不要复用同一条总结。

### 2.3 用户特别强调过的需求（不能回退）

1. 社区群、群聊、私信、好友必须在同一个 QQ / 微信式消息页（`MessagesView`）。
2. 社区左上角必须是站点图标（`SiteMark`），不能是写死的“西”。
3. 在线玩家名单能拿到就展示；拿不到时明确说明“服务器未开放 query 查询，暂时只能显示人数”，不要静默空白。
4. 全站响应式按断点自适应，不写死固定档位，用 `clamp()` / `minmax()` / 多断点灵活处理。
5. 首页手机端右侧溢出问题必须保持修复状态。
6. 所有历史提交与远端分支只保留 `jijiayi0626` 的贡献，不能出现其他作者名。

---

## 3. 技术架构与请求链路

```
浏览器
  │  Vue 3 SPA（src/，构建到 out/）
  ▼
Cloudflare CDN / Workers（westworld-mc-next）
  ├─ 静态资源：ASSETS（out/），not_found_handling = single-page-application
  ├─ /api/*、/static/*：run_worker_first，进入 Hono
  ├─ D1 主库 DB（mc-next）：用户、内容、工单、申请、商城、监控、日志等
  ├─ D1 论坛库 FORUM_DB（westworld-forum）：公告帖、回复、点赞、收藏、通知、签到、聊天、好友、在线状态
  ├─ R2 ASSETS（mc-next-assets）：头像、图库、聊天图片、工单附件
  └─ Durable Object RCON（RconDO）：RCON 长连接
```

### 3.1 Worker 入口（`src/worker/index.ts`）

- 全局中间件：
  - CORS：默认同源；仅当配置 `CORS_ORIGINS` 或 `SITE_URL` 白名单时放行。
  - CSRF：Cookie 鉴权的写操作校验 `Origin` / `Referer`，`sec-fetch-site: cross-site` 直接 403；Bearer 客户端不受影响。
- 路由挂载前缀见第 6 节。
- `/api/health`、`/api/health/db` 健康检查。
- `app.notFound` 与 `app.onError` 统一返回 `{ code, message, data }` JSON。
- `fetch` 中对所有 `/api/*` 请求调用 `maybeRunMaintenance(env)`（`ctx.waitUntil`），用 `site_settings.maintenance_lock` 原子抢占，每 5 分钟最多执行一次。

### 3.2 统一响应与前端请求

后端 `src/worker/lib/http.ts`：

```ts
ok(data)   // { code: 0, message: "ok", data }，HTTP 200
fail(msg, status = 400, code = 1) // { code, message: msg, data: null }
```

前端 `src/lib/api.ts`：

- `api<T>(path, init?)` 自动请求 `/api${path}`，同源 Cookie 自动携带。
- 仅当 `body` 是字符串时自动补 `Content-Type: application/json`；`FormData` 不要手写 Content-Type。
- 自动解包 `data`；`res.ok === false` 或 `body.code !== 0` 抛出 `ApiError`。
- 401 时广播 `auth:unauthorized`（`/auth/*` 与 `/user/me` 除外），`stores/auth.ts` 收到后清理用户并跳转 `/login`。

### 3.3 鉴权

- JWT 存在 HttpOnly + Secure + SameSite=Lax 的 `auth_token` Cookie，也支持 `Authorization: Bearer`。
- `requireAuth` 每次请求都查 `users` 表校验账号存在且 `status = 'active'`，封禁/降权立即生效。
- `requireAdmin` 检查 `user.role === 'admin'`。
- 密钥 `APP_SECRET` 至少 16 字符，缺失时鉴权抛错。
- 管理员后台路由统一 `app.use("/admin/*", requireAuth, requireAdmin)` 或模块级 `app.use("*", requireAuth, requireAdmin)`。

### 3.4 维护任务（`src/worker/lib/maintenance.ts`）

每 5 分钟最多执行一次，内容：

1. 写入 `site_settings.last_cron_run` 心跳。
2. 清理过期 `rate_limits`。
3. 商城：补发失败订单、取消超时未支付订单并归还库存。
4. 服务器巡检：按 `site_settings.monitor_interval_minutes`（默认 15 分钟）判断 `game_servers.last_check` 是否过期，过期则 `checkAllServers`。
5. 清理 14 天前的 `server_samples`。

---

## 4. 目录结构地图

```
src/
├── main.ts / App.vue            # 入口；App 挂 RouterView + CommandPalette + BackToTop + OfflineBanner
├── router/index.ts              # 路由表、meta.title / css / bodyClass、prefetchRoute
├── views/
│   ├── public/                  # 前台页面（Home / About / Community / Contact / Faq / Features / Gallery / Status / Help / Rules / Specs / Team）
│   ├── user/                    # 用户中心（Overview / Security / Logs / Notifications / Points / Application / Tickets / Orders / Ai / Chat / Forum）
│   ├── admin/                   # 后台页面 + settings/ 子页
│   └── community/ForumView.vue  # /forum 入口，挂 CommunityApp
├── components/
│   ├── community/               # CommunityApp / FeedView / MessagesView / NotificationsView / ProfileView / RoomsView / SiteMark / CommunityModal / NavGlyph / shared.ts
│   ├── chat/                    # ChatPanel / RoomList / useChatRoom / ChatAvatar / ChatDialog（明暗主题共用）
│   ├── admin-settings/          # 设置页通用组件
│   ├── content-block-editors/   # 可视化内容编辑块
│   ├── content-editors/         # 内容编辑基础控件
│   ├── ui/                      # Fuxsto 组件封装
│   ├── CommandPalette.vue       # 全站搜索命令面板（Ctrl/Cmd+K）
│   ├── BackToTop.vue / OfflineBanner.vue
│   ├── Navbar.vue / Footer.vue / ServerStatus.vue / Hero.vue / ...
│   └── Shell.vue                # 用户中心 / 后台外壳
├── layouts/                     # PublicLayout / UserLayout / AdminLayout
├── lib/
│   ├── api.ts                   # 统一请求封装
│   ├── route-css.ts             # 按路由 meta.css 动态挂载/预取样式表
│   ├── content.ts               # 站点默认内容
│   ├── fonts.ts / md.ts / inu.ts / version.ts / appearance-boot.ts
├── stores/                      # auth.ts / site.ts / theme.ts
├── themes/
│   ├── registry.ts / generated.ts
│   ├── v1/                      # 现代模板：Layout / Home / Nav / theme.json
│   └── v3/                      # 经典模板：Layout / Home / Nav / FooterV3 / theme.css / theme.json
├── assets/globals.css           # Tailwind 基础与全站公共样式
├── styles/original/             # 原版分区样式源（front / admin / user）
└── worker/
    ├── index.ts                 # Hono 挂载 + 健康检查 + 维护触发
    ├── routes/                  # 25 个业务路由模块（见第 6 节）
    ├── lib/                     # auth / http / jwt / cipher / validate / log / ratelimit / points / presence / mail / epay / inu / net / notify / password / rcon-client / maintenance
    ├── db/                      # schema.sql（主库）/ schema-forum.sql（论坛库）
    └── do/rcon-do.ts            # RCON Durable Object
public/
├── css/                         # 构建生成的 front/admin/user/shell/mobile/fonts/fuxsto 等
├── docs/CHANGELOG.md            # 后台可在线查看的更新日志
├── themes/                      # 构建生成的主题包
├── png/ images/ team/ gallery/  # 静态资源
├── robots.txt / sitemap.xml / manifest.webmanifest
└── _headers                     # 静态资源缓存头
scripts/
├── build-themes.mjs / copy-vendor.mjs
├── theme-install.mjs
├── seed-admin.mjs
├── e2e.mjs                      # 旧端到端脚本，路径写死且较旧，使用前需修正
└── migrate-*.sql                # 历史库迁移
```

---

## 5. 前端路由表

| 路径 | 组件 | meta.css | 说明 |
|---|---|---|---|
| `/` | `views/public/HomeView.vue` | public | 首页（按主题渲染） |
| `/about` `/community` `/contact` `/faq` `/features` `/gallery` `/help` `/rules` `/specs` `/team` | `views/public/*` | public | 公共页面 |
| `/status` | `views/public/StatusView.vue` | public | 服务器状态页（新增） |
| `/forum` | `views/community/ForumView.vue` | community | 西域社区（动态 / 消息 / 通知） |
| `/login` | `views/LoginView.vue` | login | 登录 / 注册 / 找回密码 |
| `/user` 及子路由 | `UserLayout` + `views/user/*` | user | 个人中心 |
| `/admin` 及子路由 | `AdminLayout` + `views/admin/*` | admin | 管理后台 |
| `/:pathMatch(.*)*` | `views/NotFoundView.vue` | public | 404 |

- 路由 `afterEach` 设置 `document.title`、`applyRouteCss(meta.css)`、`document.body.className`。
- `meta.css` 分区：`public` / `admin` / `user` / `login` / `community`，对应 `src/lib/route-css.ts` 的样式表集合；样式表 URL 带 `?v=APP_VERSION`，避免长缓存不更新。
- `prefetchRoute(path)` 在悬停/按下时预取目标路由懒加载分包与样式。
- 公共导航（`Navbar.vue`）：首页、社区、状态、配置、下载；更多：相册、特色、团队、规则、FAQ、社区介绍、联系；另有搜索按钮触发 `open-command-palette`。
- 社区 URL 参数：`?view=feed|messages|notifications`、`?post=ID`、`?user=ID`、`?room=ID`、`?tab=friends`。

---

## 6. 后端 API 全清单

> 约定：路径均省略 `/api` 前缀；`公开` 表示无需登录；`登录` 表示 `requireAuth`；`管理员` 表示 `requireAuth + requireAdmin`。
> 响应统一 `{ code, message, data }`，`code = 0` 成功。

### 6.1 `/api/auth`（`routes/auth.ts`）

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| POST | `/register` | 公开 | 注册，返回 csrf |
| POST | `/login` | 公开 | 账号（用户名/邮箱）+ 密码登录，设置 Cookie |
| GET | `/csrf` | 公开 | 获取 CSRF token |
| POST | `/forgot` | 公开 | 发送找回密码邮件 |
| POST | `/reset` | 公开 | 重置密码 |
| POST | `/logout` | 公开 | 退出登录 |

### 6.2 `/api/user`（`routes/user.ts`，全部登录）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/me` | 当前用户信息（未登录 401，不广播） |
| POST | `/profile` | 更新资料（bio / avatar / qq / discord / mc_username） |
| POST | `/password` | 修改密码 |
| GET | `/notifications` | 站内通知 |
| POST | `/notifications/read` | 标记通知已读 |
| GET | `/logs` | 个人操作日志 |
| GET | `/bindings` | 三方绑定状态 |

### 6.3 `/api/admin`（`routes/admin.ts`，全部管理员）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/integrations` | 三方集成配置总览 |
| POST | `/integrations/microsoft` | 保存微软 OAuth 配置 |
| POST | `/integrations/inu` | 保存 INU OAuth 配置 |
| GET/POST | `/chat-config` | 聊天室配置读取 / 保存 |
| GET | `/action-logs` | 用户行为日志 |
| GET | `/health` | 系统健康（维护任务心跳、D1 等） |
| GET | `/stats` | 后台统计 |
| GET | `/users` | 用户列表 |
| GET | `/users/stats` | 用户统计 |
| POST | `/users` | 新建用户 |
| POST | `/users/:id/status` | 封禁 / 解封 |
| POST | `/users/:id/profile` | 修改用户资料 |
| POST | `/users/:id/reset-password` | 重置用户密码 |
| POST | `/users/:id/update-email` | 修改邮箱 |
| GET/POST | `/settings` | 站点键值设置读取 / 保存 |
| GET/POST | `/mail-config` | 邮件配置读取 / 保存 |
| POST | `/mail-test` | 发送测试邮件 |
| GET/POST | `/pay-config` | 支付配置读取 / 保存 |
| POST | `/pay-config/test` | 支付连通性测试 |
| POST | `/users/notify` | 批量通知用户 |
| GET | `/oplogs` | 管理员操作日志 |
| GET | `/risk` | 风控看板数据 |
| GET/POST | `/blacklist` | IP 黑名单列表 / 添加 |
| POST | `/blacklist/delete` | 移除黑名单 |
| GET | `/d1-usage` | D1 用量统计 |
| POST | `/d1-usage/config` | D1 用量配置 |

### 6.4 `/api/content`（`routes/content.ts`）

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/site` | 公开 | 站点内容（按页面字段合并） |
| GET | `/theme` | 公开 | 当前主题、可用 slots、字体 |
| GET | `/favicon` | 公开 | 站点图标 |
| GET | `/` | 公开 | 全部内容块 |
| GET | `/:page` | 公开 | 指定页面内容 |
| POST | `/admin/favicon` | 管理员 | 更新站点图标 |
| POST | `/admin/site` | 管理员 | 批量更新站点内容 |
| POST | `/admin/set` | 管理员 | 设置单个字段 |
| POST | `/admin/delete` | 管理员 | 删除内容字段 |

### 6.5 `/api/announce`（`routes/announce.ts`）

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/` | 公开 | 已发布公告列表 |
| GET | `/:id` | 公开 | 公告详情 |
| GET | `/admin/list` | 管理员 | 全部公告 |
| GET | `/admin/:id` | 管理员 | 公告详情（管理） |
| POST | `/admin/create` | 管理员 | 新建公告 |
| POST | `/admin/update` | 管理员 | 更新公告 |
| POST | `/admin/delete` | 管理员 | 删除公告 |

### 6.6 `/api/contact`（`routes/contact.ts`）

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| POST | `/submit` | 公开 | 提交留言 |
| GET | `/admin/list` | 管理员 | 留言列表 |
| POST | `/admin/reply` | 管理员 | 回复留言 |
| POST | `/admin/delete` | 管理员 | 删除留言 |
| GET/POST | `/admin/notify-settings` | 管理员 | 留言通知设置 |
| POST | `/admin/cleanup` | 管理员 | 清理留言 |

### 6.7 `/api/ticket`（`routes/ticket.ts`）

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| POST | `/create` | 登录 | 创建工单 |
| GET | `/mine` | 登录 | 我的工单 |
| GET | `/:id` | 登录 | 工单详情 |
| POST | `/:id/reply` | 登录 | 回复工单 |
| GET | `/admin/list` | 管理员 | 全部工单 |
| POST | `/admin/:id/ai-summary` | 管理员 | AI 生成摘要 |
| POST | `/admin/:id/ai-reply` | 管理员 | AI 起草回复 |
| POST | `/admin/:id/status` | 管理员 | 修改工单状态 |

### 6.8 `/api/application`（`routes/application.ts`）

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| POST | `/submit` | 登录 | 提交入服申请 |
| GET | `/mine` | 登录 | 我的申请 |
| GET | `/admin/list` | 管理员 | 申请列表 |
| POST | `/admin/:id/ai-review` | 管理员 | AI 预审 |
| POST | `/admin/:id/review` | 管理员 | 审核（通过可经 RCON 加白） |

### 6.9 `/api/ai`（`routes/ai.ts`）

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/admin/providers` | 管理员 | 供应商列表 |
| POST | `/admin/providers/save` | 管理员 | 保存供应商 |
| POST | `/admin/providers/activate` | 管理员 | 启用供应商 |
| POST | `/admin/providers/health` | 管理员 | 健康检查 |
| POST | `/admin/providers/test` | 管理员 | 测试供应商 |
| GET | `/admin/config` | 管理员 | AI 配置 |
| POST | `/admin/config` | 管理员 | 保存 AI 配置 |
| GET | `/admin/usage` | 管理员 | 用量统计 |
| GET/POST | `/admin/scenarios` | 管理员 | 场景配置读取 / 保存 |
| POST | `/admin/scenarios/test` | 管理员 | 场景测试 |
| POST | `/chat` | 登录 | 与 AI 对话 |
| GET | `/conversations` | 登录 | 会话列表 |
| GET | `/conversations/:id` | 登录 | 会话消息 |
| POST | `/conversations/:id/delete` | 登录 | 删除会话 |

### 6.10 `/api/shop`（`routes/shop.ts`）

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/products` | 公开 | 商品列表 |
| GET | `/products/:id` | 公开 | 商品详情 |
| GET | `/economy-info` | 登录 | 经济插件信息 |
| GET | `/balance` | 登录 | 用户余额 |
| POST | `/order` | 登录 | 下单 |
| GET | `/orders` | 登录 | 我的订单 |
| GET/POST | `/admin/economy` | 管理员 | 经济配置 |
| POST | `/admin/economy/test` | 管理员 | 经济连通测试 |
| GET | `/admin/products` | 管理员 | 商品管理列表 |
| POST | `/admin/product` | 管理员 | 新建商品 |
| POST | `/admin/product/:id/update` | 管理员 | 更新商品 |
| POST | `/admin/product/:id/delete` | 管理员 | 删除商品 |
| GET | `/admin/orders` | 管理员 | 订单列表 |
| POST | `/admin/order/:id/deliver` | 管理员 | 手动发货 |
| POST | `/admin/order/:id/retry-delivery` | 管理员 | 重试自动发货 |

### 6.11 `/api/points`（`routes/points.ts`）

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/` | 登录 | 积分与流水 |
| POST | `/exchange` | 登录 | 积分兑换 |
| GET/POST | `/admin/config` | 管理员 | 积分规则配置 |

### 6.12 `/api/presence`（`routes/presence.ts`，全部登录）

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/heartbeat` | 在线心跳（25 秒一次，90 秒窗口） |
| POST | `/status` | 设置状态与文案（online / away / busy / invisible） |
| GET | `/` | 在线状态查询 |

### 6.13 `/api/pay`（`routes/pay.ts`）

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/config` | 公开 | 支付配置 |
| POST | `/create` | 登录 | 创建支付 |
| GET/POST | `/notify` | 公开（易支付回调） | 支付异步通知 |
| POST | `/webhook` | 公开 | Creem webhook |
| POST | `/verify` | 管理员 | 手动核验订单 |
| GET | `/status/:orderNo` | 登录 | 查询订单支付状态 |

### 6.14 OAuth 绑定

`/api/microsoft`（`routes/microsoft.ts`）

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/authorize-url` | 登录 | 获取微软 OAuth 地址 |
| GET | `/callback` | 公开 | 微软回调 |
| POST | `/unbind` | 登录 | 解绑微软 |

`/api/inu`（`routes/inu.ts`）

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/start` | 公开 | 开始 INU 登录 |
| GET | `/bind` | 公开 | 绑定入口 |
| GET | `/status` | 公开 | 启用状态 |
| GET | `/binding` | 公开 | 绑定信息 |
| GET | `/callback` | 公开 | 回调 |
| POST | `/unbind` | 公开 | 解绑 |

`/api/upop`（`routes/upop.ts`）

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/status` | 公开 | 状态 |
| GET | `/authorize-url` | 登录 | 授权地址 |
| GET | `/callback` | 公开 | 回调 |
| GET | `/bindings` | 登录 | 绑定列表 |
| POST | `/unbind` | 登录 | 解绑 |

### 6.15 `/api/chat`（`routes/chat.ts`）

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/limits` | 公开 | 社区限制（开关、字数、建群权限等） |
| GET | `/rooms` | 登录 | 我的会话列表（含未读） |
| POST | `/rooms` | 登录 | 创建群聊 |
| GET | `/rooms/:id` | 登录 | 会话详情 |
| PATCH | `/rooms/:id` | 登录 | 修改群资料 |
| DELETE | `/rooms/:id` | 登录 | 解散 / 退出群 |
| POST | `/rooms/:id/join` | 登录 | 加入群聊 |
| POST | `/rooms/:id/leave` | 登录 | 退出群聊 |
| POST | `/rooms/:id/read` | 登录 | 标记已读 |
| POST | `/rooms/:id/alias` | 登录 | 设置群内昵称 |
| POST | `/rooms/:id/remark` | 登录 | 设置备注 |
| POST | `/rooms/:id/members` | 登录 | 添加成员 |
| POST | `/rooms/:id/members/:uid/role` | 登录 | 设置成员角色 |
| DELETE | `/rooms/:id/members/:uid` | 登录 | 移除成员 |
| GET | `/rooms/:id/messages` | 登录 | 消息列表 |
| POST | `/rooms/:id/send` | 登录 | 发送文字消息 |
| POST | `/rooms/:id/image` | 登录 | 发送图片消息 |
| POST | `/messages/:id/recall` | 登录 | 撤回消息 |
| GET | `/contacts` | 登录 | 好友列表 |
| POST | `/contacts` | 登录 | 添加好友 |
| GET | `/contacts/requests` | 登录 | 好友申请列表 |
| POST | `/contacts/requests/:id` | 登录 | 处理好友申请 |
| PATCH | `/contacts/:id` | 登录 | 修改好友备注 |
| DELETE | `/contacts/:id` | 登录 | 删除好友 |
| GET | `/users/search` | 登录 | 搜索用户 |
| POST | `/dm` | 登录 | 发起 / 获取私信会话 |
| GET | `/unread` | 登录 | 未读统计 |
| GET | `/messages` | 公开（兼容旧版） | 社区群消息 |
| POST | `/send` | 登录（兼容旧版） | 发送社区群消息 |
| POST | `/image` | 登录（兼容旧版） | 发送社区群图片 |
| POST | `/delete-own` | 登录（兼容旧版） | 删除自己的消息 |
| GET | `/admin/rooms` | 管理员 | 全部会话 |
| POST | `/admin/rooms/:id/delete` | 管理员 | 删除会话 |
| POST | `/admin/delete` | 管理员 | 删除消息 |

### 6.16 `/api/forum`（`routes/forum.ts`）

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/announcements` | 公开 | 公告帖列表 |
| GET | `/boards` | 公开 | 分区列表 |
| GET | `/posts` | 公开 | 帖子列表：`board`、`page`、`keyword`、`sort=latest\|hot`；返回含 `views`、`reply_count`、`like_count` |
| GET | `/posts/:id` | 公开 | 帖子详情（累加 `views`，返回 `replies`、`liked`、`bookmarked`） |
| POST | `/posts` | 登录 | 发帖（频控：账号 10 分钟 6 帖、IP 20 帖、30 秒间隔） |
| PUT | `/posts/:id` | 登录 | 编辑帖子（作者或管理员） |
| POST | `/posts/:id/reply` | 登录 | 回帖 / 楼中楼（频控 10 分钟 30 条、IP 60 条、10 秒间隔） |
| POST | `/posts/:id/like` | 登录 | 点赞 / 取消 |
| POST | `/posts/:id/bookmark` | 登录 | 收藏 / 取消 |
| GET | `/bookmarks` | 登录 | 我的收藏 |
| GET | `/feed.xml` | 公开 | 公告 RSS（`application/rss+xml`，缓存 300s） |
| POST | `/posts/:id/delete` | 登录 | 删除帖子（作者或管理员，级联清理） |
| POST | `/replies/:id/delete` | 登录 | 删除回复（作者或管理员，连带子回复） |
| GET | `/notifications` | 登录 | 通知列表与未读数 |
| GET | `/notifications/unread` | 登录 | 未读数 |
| POST | `/notifications/read` | 登录 | 标记单条或全部已读 |
| GET | `/checkin` | 登录 | 签到状态、连续天数、积分 |
| POST | `/checkin` | 登录 | 每日签到（北京时间自然日） |
| GET | `/users/:id` | 公开 | 玩家主页（资料、统计、帖子、评论、在线状态） |
| POST | `/reports` | 登录 | 举报帖子 / 回复 |
| POST | `/admin/announcements` | 管理员 | 发布公告帖 |
| PUT | `/admin/announcements/:id` | 管理员 | 修改公告帖 |
| DELETE | `/admin/announcements/:id` | 管理员 | 删除公告帖 |
| GET | `/admin/reports` | 管理员 | 举报列表 |
| POST | `/admin/reports/:id` | 管理员 | 处理举报 |

### 6.17 `/api/monitor`（`routes/monitor.ts`）

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/status` | 公开 | 服务器状态列表（含 `players` 数组；`last_check` 超过 2 分钟会同步探测；顺手写采样） |
| GET | `/history` | 公开 | 采样趋势：`hours` 1–168（默认 24）、可选 `server_id`；返回 `{ hours, samples }` |
| GET | `/motd` | 公开 | MOTD 查询代理（MineBBS，`host` + `stype`） |
| POST | `/admin/update` | 管理员 | 手动更新服务器状态 |
| POST | `/admin/check` | 管理员 | 立即巡检全部服务器 |

### 6.18 `/api/search`（`routes/search.ts`）

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/?q=` | 公开 | 搜索帖子（`forum_posts` 的 title/content）与用户（`users` 的 username/mc_username），各最多 8 条；`q` 最长 40，过滤 LIKE 通配符 |

### 6.19 `/api/rcon`（`routes/rcon.ts`，全部管理员）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/ping` | RCON 连通性 |
| POST | `/command` | 执行 RCON 命令 |
| GET/POST | `/whitelist-config` | 白名单配置 |
| POST | `/whitelist-test` | 白名单命令测试 |

### 6.20 `/api/upload`（`routes/upload.ts`）

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| POST | `/avatar` | 登录 | 上传头像（≤2MB，PNG/JPG/WEBP/GIF） |
| POST | `/image` | 登录 | 上传图库图片（≤8MB） |
| POST | `/ticket-file` | 登录 | 上传工单附件（≤10MB，含 PDF/ZIP） |
| GET | `/admin/library` | 管理员 | 图库列表（`tab=mine\|system\|all`，带 `in_use`） |
| POST | `/admin/library/delete` | 管理员 | 删除图片 |
| POST | `/admin/library/rename` | 管理员 | 重命名图片 |
| GET | `/admin/library/orphans` | 管理员 | 孤儿图片检测 |
| POST | `/admin/library/cleanup` | 管理员 | 批量清理孤儿图片 |

### 6.21 `/api/rainyun`（`routes/rainyun.ts`，全部管理员）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET/POST | `/admin/config` | 雨云 API 配置 |
| GET | `/admin/overview` | 实例概览 |
| POST | `/admin/action` | 开机 / 关机 / 重启 |

### 6.22 `/api/backup`（`routes/backup.ts`，全部管理员）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/admin/export` | 导出 JSON |
| POST | `/admin/create` | 创建备份（可存 R2） |
| GET | `/admin/list` | 备份列表 |
| GET | `/admin/download` | 下载备份 |
| POST | `/admin/delete` | 删除备份 |
| POST | `/admin/restore` | 恢复备份（需二次确认，20MB 上限） |

### 6.23 其他

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/static/*` | 从 R2 读取图片 / 附件（`routes/assets.ts`） |
| GET | `/api/health` | 应用健康检查 |
| GET | `/api/health/db` | 主库与论坛库探测，任一失败返回 500 |

---

## 7. 数据库表

### 7.1 主库 `DB`（`mc-next`，`src/worker/db/schema.sql`）

- 用户：`users`（含 points、status、avatar、bio、qq、discord、mc_username、登录信息）、`user_logs`
- 积分：`points_logs`
- 通知：`notifications`
- 内容：`site_content`（page + field 唯一）、`site_settings`（键值，含 `maintenance_lock`、`last_cron_run`、`monitor_interval_minutes`、`motd_api_base` 等）
- 公告 / 留言：`announcements`、`contact_messages`
- 工单 / 申请 / AI：`support_tickets`、`support_ticket_replies`、`whitelist_applications`、`ai_conversations`、`ai_conversation_messages`、`ai_usage`
- 商城：`shop_products`、`shop_orders`、`shop_order_locks`
- 监控：`game_servers`（含 `players_list`、`last_check`）、`server_samples`（趋势采样，保留 14 天）
- 安全：`ip_blacklist`、`rate_limits`、`op_logs`
- 三方：`oauth_states`、`microsoft_bindings`、`inu_accounts`、`upop_bindings`
- 旧聊天：`chat_messages`（兼容保留）
- 图片：`image_meta`

### 7.2 论坛库 `FORUM_DB`（`westworld-forum`，`src/worker/db/schema-forum.sql`）

- `forum_posts`（含 `board`、`pinned`、`views`、`image_url`、`ip_region`）
- `forum_replies`（含 `parent_id`、`image_url`）
- `forum_likes`、`forum_bookmarks`
- `forum_notifications`、`forum_reports`
- `forum_checkins`
- `chat_rooms`、`chat_room_members`、`chat_messages`、`user_contacts`（会话 / 成员 / 消息 / 好友）
- `user_presence`（运行时建表，在线状态）

### 7.3 惰性迁移模式

- 项目没有强依赖迁移脚本，多数新表/新列在路由内用 `CREATE TABLE IF NOT EXISTS` 与 `PRAGMA table_info` + `ALTER TABLE` 惰性补齐，并用模块级布尔变量避免重复执行。
- 新增表/列时：
  1. 在 `schema.sql` / `schema-forum.sql` 同步补上（新库一次建好）。
  2. 在对应路由的 `ensure*Schema` 中补迁移逻辑（旧库平滑升级）。
  3. 迁移失败要 `try/catch` 吞掉，不能阻断读取。
- 注意：模块级 `schemaReady` 只在当前 Worker 隔离实例内有效；新部署或冷启动会重新检查一次，但不要依赖它做跨实例状态。

---

## 8. 关键模块实现思路

### 8.1 社区与消息页（重点）

- `/forum` → `views/community/ForumView.vue` → `components/community/CommunityApp.vue`。
- `CommunityApp` 负责：
  - 顶栏：`SiteMark` 站点图标（`/api/content/favicon`，模块级缓存共享一次请求）、服务器在线小徽章（60 秒轮询）、返回官网、用户入口。
  - 左侧导航：社区动态 / 消息 / 通知；移动端底部固定导航。
  - 在线心跳：登录后 25 秒一次 `POST /presence/heartbeat`，页面隐藏暂停；90 秒无心跳视为离线；可设置状态与文案。
  - 未读：每 10 秒拉 `/chat/rooms` 统计会话未读，每 20 秒拉 `/forum/notifications/unread`；未读总数 > 0 时把 `document.title` 改成 `(n) 西域社区`，卸载恢复。
  - URL 参数同步：`view`、`user`、`room`、`tab`、`post`。
- `FeedView.vue`：
  - 帖子列表：分区筛选、关键词搜索、最新 / 热门排序、分页（每页 15）。
  - 发帖：标题 ≥5 字、正文 ≥5 字或至少一张图；上传图片 `/upload/image`；草稿本地自动保存（`ww:forum:draft`，400ms 防抖），发布成功清除。
  - 详情弹窗：点赞、收藏、分享复制链接、评论 / 楼中楼、举报、删除；作者/管理员可编辑。
  - 侧栏：每日签到、服务器状态、官方公告（含 RSS 链接）、社区公约。
- `MessagesView.vue`（QQ / 微信式双栏）：
  - 左栏：会话 / 好友 Tab、搜索好友、好友申请管理入口、会话列表 `RoomList`。
  - 右栏：`ChatPanel`（复用 `src/components/chat/`）、好友管理 `RoomsView mode="friends"` 或空状态。
  - 桌面（≥1024px）左右双栏；窄屏单栏，点会话进聊天、返回回列表；进入聊天时通过 `chat-open` 隐藏底部导航。
  - `closeManage()` 返回时重新拉好友与会话，修复返回后不刷新。
- `ProfileView.vue`：玩家主页，帖子 / 评论 / 收藏（仅自己）三个 Tab；切换他人主页自动退回帖子 Tab。
- `CommunityModal.vue`：社区弹窗统一封装，不依赖 Fuxsto 样式包，避免 `/forum` 未加载后台 CSS 时错位。

### 8.2 聊天（`src/components/chat/`）

- `ChatPanel` / `RoomList` / `useChatRoom`：明暗两套主题共用，支持文字、图片、撤回、回复、群成员管理、备注、静音等。
- `/user/chat` 与社区消息页复用同一套组件。
- 房间类型：`community`（固定 id=1 社区群）、`group`（群聊）、`dm`（私信）。
- 会话未读依赖 `chat_room_members.last_read_id` 与消息 id 计算。

### 8.3 服务器状态页与趋势

- 页面：`views/public/StatusView.vue`，路由 `/status`。
- 数据：
  - `GET /api/monitor/status`：读取 `game_servers`，`players_list` 解析为 `players` 数组；`last_check` 超过 2 分钟同步探测（MineBBS 优先，失败回退 mcsrvstat）；每次返回顺手写采样。
  - `GET /api/monitor/history?hours=24`：读取 `server_samples`。
- 采样：`recordSample` 用 `INSERT ... SELECT ... WHERE NOT EXISTS` 实现同一 `server_id` 10 分钟内只写一条，避免公开接口把 D1 写爆；维护任务清理 14 天前数据。
- 展示：汇总在线人数 / 在线服务器数 / 采样区间；每台服务器卡片显示状态点、名称、地址复制、玩家数、版本、上次巡检、MOTD、24h SVG 折线、峰值 / 平均 / 在线率、玩家名单（`mc-heads.net/avatar/{name}/40`，失败回退首字母）。
- 轮询：60 秒；`visibilitychange` 可见时刷新。
- 玩家名单拿不到时的文案：“服务器未开放 query 查询，暂时只能显示人数。”

### 8.4 全站搜索与命令面板

- 组件：`src/components/CommandPalette.vue`，挂载在 `App.vue`。
- 打开方式：`Ctrl / Cmd + K`；导航栏搜索按钮派发 `open-command-palette` 事件。
- 能力：页面直达、帖子 / 玩家搜索（180ms 防抖请求 `/api/search?q=`）、↑↓ 选择、Enter 打开、Esc 关闭、最近搜索（`ww:search:recent`）。
- 帖子跳 `/forum?post=id`，玩家跳 `/forum?user=id`。
- 后端 `search.ts` 目前直接查 `c.env.DB` 的 `forum_posts`；若论坛数据只存在 `FORUM_DB`，搜索可能为空，接手时建议优先查 `FORUM_DB ?? DB` 并补齐回退。

### 8.5 主题与样式分区

- 主题包：`src/themes/v1`（现代）与 `v3`（经典）；`registry.ts` 管理主题定义与 slots，`generated.ts` 由 `scripts/build-themes.mjs` 生成。
- 可用主题由 `THEME_SLOTS` 环境变量决定（当前 `v1,v3`），后台「外观模板」切换。
- 首屏防闪烁：`index.html` 内联脚本读取 `front_theme_cache_v1`、`front_font_cache_v1` 与外观偏好。
- 样式分区：`route-css.ts` 按 `meta.css` 挂载 `/css/front.css`、`/css/admin.css`、`/css/user.css` 等，避免全局规则互相污染；新页面要选对 `meta.css`。
- 后台与用户中心用 `fuxsto-design-pro`，`scripts/copy-vendor.mjs` 生成 `public/css/fuxsto.css`，绿色覆盖在 `public/css/fuxsto-theme.css`。
- 写 Fuxsto 组件前先查 `https://design-dev.fuxsto.com` 的 `/api/components/{name}/api`，不要凭记忆猜参数。

### 8.6 站点内容与主题初始化

- `stores/site.ts`：默认内容立即可用，启动时拉 `/api/content/site` 深合并覆盖。
- `stores/theme.ts`：先套缓存，再拉 `/api/content/theme` 更新主题、slots、字体。
- `stores/auth.ts`：启动 `refresh()` 拉 `/user/me`；`login` / `register` / `logout` 后刷新；401 广播统一跳登录。

### 8.7 上传与图库

- 上传走 R2：头像 `uploads/avatars/`、图库 `uploads/library/`、工单 `uploads/tickets/`；对外路径 `/static/<key>`。
- 图库列表通过 `collectImageRefs` 扫描全站文本判断 `in_use`；系统图片 `assets/img/` 受保护；1 小时内新图不参与孤儿清理。

### 8.8 AI / 商城 / 备份 / 风控 / 雨云

- AI：OpenAI 兼容接口，多供应商模板、场景化提示词、用量统计；演示模式在无 Key 时也能回复。
- 商城：订单 + 支付（易支付 / Creem）+ 自动发货（RCON 指令模板），失败订单由维护任务重试；经济插件支持余额查询与扣款指令模板。
- 备份：配置 / 完整模式导出 JSON，可存 R2、下载、恢复（20MB 上限、二次确认）。
- 风控：按注册 / 登录 IP 与 UA 指纹聚合风险评分，支持黑名单快捷拉黑。
- 雨云：只读概览 + 开机 / 关机 / 重启，带频控与 SSRF 防护。

---

## 9. 近期迭代记录（0.10.4.x → 0.10.5.1）

### 0.10.4.x

- 社区消息页统一为双栏 QQ / 微信式：社区群、群聊、私信、好友在同一页。
- 社区左上角改为站点图标（`SiteMark`），图标请求去重。
- 在线玩家名单接入，探测源支持 `players_list`；拿不到时给出明确提示。
- 全站响应式：多断点 + `clamp()` / `minmax()` 自适应；首页手机端右侧溢出修复。
- 电脑端侧边栏背景透明度对齐，避免过黑看不到背景。
- 历史提交重写，贡献者只保留 `jijiayi0626`。

### 0.10.5.0

- `/status` 状态页、`server_samples` 采样、`/api/monitor/history`、24h 趋势。
- `/api/search` + `CommandPalette` 全站搜索（`Ctrl/Cmd+K`）。
- 发帖草稿自动保存与恢复。
- 社区未读标题、好友管理返回刷新、导航「相册」收进更多。

### 0.10.5.1

- 帖子收藏 + 个人主页收藏列表。
- 帖子编辑（作者 / 管理员）。
- 帖子浏览数（详情自动累加，列表与详情展示）。
- 动态「最新 / 热门」排序。
- 公告 RSS `/api/forum/feed.xml`，社区公告卡片 RSS 入口。
- 状态页峰值 / 平均在线 / 在线率。
- 返回顶部、离线提示、404 入口、`robots.txt`、`sitemap.xml`、`manifest.webmanifest`。

---

## 10. 经验与踩坑（接手必看）

### 10.1 环境与流程

1. **`node_modules` 可能被环境重置清空**：看到 `vue-tsc: not found` 先跑 `npm ci`，不要怀疑代码。
2. **Git 身份必须显式设置**：仓库本地配置可能丢失，提交前确认 `user.name = jijiayi0626`、`user.email = mr_jijiayi@outlook.com`，必要时用 `GIT_AUTHOR_*` / `GIT_COMMITTER_*` 覆盖。
3. **推送凭据**：HTTPS 推送需要 askpass 脚本 + Token，`/tmp` 会在会话间清空，失败时重建即可；不要修改远端为带 Token 的 URL。
4. **本地分支不等于 main**：当前本地分支名可能与 `origin/main` 不同，推送用 `git push origin HEAD:main`；不要随意强推历史，除非用户明确要求清理贡献者。
5. **部署需要环境变量**：`CLOUDFLARE_API_TOKEN` 通过命令前缀注入，不要写进 `wrangler.jsonc`。
6. **部署后必须线上验证**：至少跑一遍第 0 节的 curl；接口返回 200 不代表数据结构正确，要检查 `code` 与关键字段。

### 10.2 后端与 D1

1. **D1 的 `datetime('now')` 是 UTC**：前端解析要 `raw.replace(" ", "T") + "Z"`，否则时间显示偏差 8 小时。
2. **`ok()` / `fail()` 返回裸 Response**：在中间件里 `next()` 之前调用 `c.header()` 会丢，必须在 `next()` 之后设置（CORS 头已按此处理）。
3. **Hono 中间件顺序**：`app.use("/admin/*", requireAuth, requireAdmin)` 要写在对应路由之前；模块级 `app.use("*")` 会拦截该模块全部路由。
4. **D1 写入去重**：公开接口频繁触发写入会打爆 D1，采样用 `INSERT ... SELECT ... WHERE NOT EXISTS` 做时间窗口去重。
5. **旧库兼容**：新列用 `PRAGMA table_info` + `ALTER TABLE` 惰性补；新表用 `CREATE TABLE IF NOT EXISTS`；所有迁移 `try/catch`，不能阻断读取。
6. **论坛数据在 `FORUM_DB`，用户资料在 `DB`**：不能跨库 JOIN，论坛接口用 `avatarMap(db, ids)` 批量补头像；未绑定 `FORUM_DB` 时回退主库。
7. **并发点赞**：用 `INSERT OR IGNORE` 后判断 `meta.changes > 0`，否则会重复发积分 / 通知。
8. **限流**：`rateLimit(db, key, limit, windowSeconds)` 存 `rate_limits` 表，维护任务清理过期记录；发帖 / 回复 / 聊天 / 登录都要考虑频控。
9. **错误信息不要透传内部细节**：`requireAuth` 捕获异常只写日志，返回统一“登录状态异常”。

### 10.3 前端与样式

1. **样式分区会互相污染**：新页面必须设置正确的 `meta.css`；社区页 `community` 不加载后台 CSS，所以社区弹窗用 `CommunityModal`，不要依赖 Fuxsto。
2. **响应式不要写死四档**：优先 `clamp()`、`minmax(min(100%, 380px), 1fr)`、`auto-fit`；断点只是补充。手机端要检查横向溢出（`overflow-x` 不能掩盖内容被撑开）。
3. **Vue `v-if / v-else` 链不能被打断**：在 `v-else` 前插入新元素会导致编译/渲染异常；新增兄弟节点要放在整条链之后并带自己的条件。
4. **表单与设置排版**：设置项名称左控件右；顺序表单名称在上；错误提示紧跟控件下方；删除操作独立放置。
5. **动效性能**：只动 `transform` / `opacity` / `filter`；尊重 `prefers-reduced-motion`；不要阻塞式全屏加载层。
6. **图标请求去重**：站点图标 `SiteMark` 用模块级缓存共享一次 `/api/content/favicon` 请求，避免多实例重复请求。
7. **URL 状态同步**：社区页用 `history.replaceState` 同步 `view / room / user / post` 参数，刷新或分享链接能恢复；`try/catch` 包裹，静态环境失败不影响交互。
8. **前端轮询要判断页面可见性**：`document.visibilityState === "visible"` 才请求；组件卸载清理 `setInterval` 与事件监听。
9. **接口返回类型要对齐**：`api<T>()` 已解包 `data`，不要在调用处再取 `.data`；上传 `FormData` 时不要手动设置 `Content-Type`。

### 10.4 已知小问题 / 可优化点

- `src/worker/routes/search.ts` 直接查 `c.env.DB` 的 `forum_posts`，若论坛库独立则搜不到帖子；建议改为 `FORUM_DB ?? DB`。
- `scripts/e2e.mjs` 里的路径写死为 `/root/workspace/mc-next/...`，且接口可能落后于当前版本；使用前先修正路径并核对响应结构。
- `StatusView.vue` 的 `.trend-peak` 样式已不再使用（被 `.trend-stats` 替代），可清理。
- 帖子详情每次打开都会累加 `views`，刷新也会 +1，属于轻量统计，未做去重。
- `forumSchemaReady` 等模块级标记在单实例内生效，多实例冷启动会各自检查一次，属于可接受开销。

---

## 11. 本地开发、构建、部署

### 11.1 本地

```bash
npm ci
npm run dev        # Vite 5173，/api 与 /static 代理到 127.0.0.1:8787
npx wrangler dev   # Worker 本地调试（需 D1/R2/DO 绑定与 .dev.vars）
npm run typecheck
npm run build
```

`.dev.vars.example` 列出了本地需要的变量：`APP_SECRET`、INU / 微软 OAuth、AI、SMTP、Creem、`SITE_URL`。生产环境用 `wrangler secret put` 或后台设置页配置。

### 11.2 数据库初始化 / 升级

```bash
npx wrangler d1 execute mc-next --remote --file src/worker/db/schema.sql
npx wrangler d1 execute westworld-forum --remote --file src/worker/db/schema-forum.sql
```

已有库升级按需执行 `scripts/migrate-*.sql`；不过新功能多数已做惰性迁移，部署后首次访问会自动补表 / 补列。

### 11.3 构建与部署

```bash
npm run build
CLOUDFLARE_API_TOKEN=<token> npx wrangler deploy
```

部署会同时上传 `out/` 静态资源与 Worker 代码；绑定见 `wrangler.jsonc`：
`DB`（mc-next）、`FORUM_DB`（westworld-forum）、`ASSETS`（mc-next-assets R2）、`RCON`（RconDO）。

### 11.4 发布前检查

- [ ] `npm run typecheck` 通过
- [ ] `npm run build` 通过
- [ ] `src/lib/version.ts`、`CHANGELOG.md`、`public/docs/CHANGELOG.md` 同步
- [ ] 设计红线自检（无渐变 / 无发光 / 无表情 / 无感叹号 / 间距圆角档位 / 左对齐 / 表单排布 / 无外层卡片 / 分组标题 / 删除独立 / 动效可打断）
- [ ] Git 作者仅为 `jijiayi0626 <mr_jijiayi@outlook.com>`，提交信息无禁用字样、无 `Co-authored-by`
- [ ] 部署后线上验证关键接口与页面
- [ ] 推送 `origin/main`

---

## 12. 后续可以继续做的方向

按用户“功能越多越好、顺手修 bug”的偏好，可优先考虑：

1. **搜索增强**：修复 `/api/search` 查 `FORUM_DB`；支持按分区、时间筛选；搜索结果高亮。
2. **社区**：帖子草稿多份管理、@ 提醒、话题标签、精华帖、关注作者、我的发帖入口。
3. **消息页**：消息搜索、会话置顶、免打扰、未读定位、图片预览灯箱、消息发送状态。
4. **状态页**：多服务器切换、7 天趋势、采样间隔说明、状态变化记录。
5. **体验**：页面切换骨架、图片懒加载占位、键盘快捷键帮助面板、主题色对比度检查。
6. **后台**：批量操作、导出 CSV、操作审计筛选、监控告警通知。
7. **性能**：首屏分包体积、长列表虚拟滚动、接口缓存头。
8. **测试**：更新 `scripts/e2e.mjs` 路径与用例，补充论坛收藏 / 编辑 / 热门排序 / RSS / 状态历史接口的自动化验证。

---

## 13. 交接自检清单

- [ ] 已读 `.trae/rules/project_rules.md` 与 `AGENTS.md`
- [ ] 知道当前版本号与两份 CHANGELOG 位置
- [ ] 知道 `api()` 自动解包、`ok()/fail()` 响应结构
- [ ] 知道 `FORUM_DB` 与 `DB` 的分工，不跨库 JOIN
- [ ] 知道新表 / 新列要同时改 schema 与惰性迁移
- [ ] 知道社区消息页的组件分工与 URL 参数
- [ ] 知道状态页采样去重与 14 天清理
- [ ] 知道提交身份与推送方式
- [ ] 部署后会做线上 curl 验证
- [ ] 不把任何密钥写入仓库或文档
