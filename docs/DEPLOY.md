# 部署与运维手册

本文档说明 `westworld-mc-next` 的本地开发、Cloudflare 资源准备、上线部署、日常运维与故障排查。示例域名以生产站 `https://westworld.inumc.dpdns.org` 为例。

## 1. 架构与资源

```
浏览器 ── Cloudflare CDN ── Cloudflare Workers（Hono API + 静态资源 out/）
                                ├── D1 主库      DB        = mc-next
                                ├── D1 论坛库    FORUM_DB  = westworld-forum
                                ├── R2 桶        ASSETS    = mc-next-assets
                                └── Durable Object RCON   = RconDO（RCON 长连接）
```

| 资源 | 绑定名 | 名称 / 说明 | 配置位置 |
|---|---|---|---|
| Worker | — | `westworld-mc-next` | `wrangler.jsonc` |
| 静态资源 | — | `out/`（`not_found_handling = single-page-application`） | `wrangler.jsonc` `assets` |
| D1 主库 | `DB` | `mc-next`，用户 / 内容 / 工单 / 商城 / AI 等 | `wrangler.jsonc` `d1_databases` |
| D1 论坛库 | `FORUM_DB` | `westworld-forum`，帖子 / 回复 / 签到 / 举报 / 收藏 / 群聊 | `wrangler.jsonc` `d1_databases` |
| R2 | `ASSETS` | `mc-next-assets`，图片 / 聊天图片 / 系统图片 | `wrangler.jsonc` `r2_buckets` |
| DO | `RCON` | `RconDO`，按 `host-port` 维持 RCON 长连接 | `wrangler.jsonc` `durable_objects` + `migrations` |

Worker 路由：`westworld.inumc.dpdns.org/*`（Custom Domain 绑定在 `inumc.dpdns.org` 区域）。`run_worker_first` 为 `["/api/*", "/static/*"]`，其余请求命中静态资源，找不到时回退 `index.html`（SPA 路由）。

## 2. 环境变量与密钥

### 2.1 `wrangler.jsonc` 中的普通变量（`vars`）

| 变量 | 默认值 | 说明 |
|---|---|---|
| `APP_NAME` | `Westworld西域之光` | 站点名称 |
| `SITE_URL` | `https://westworld.inumc.dpdns.org` | 站点地址，用于同源校验与链接生成 |
| `TOKEN_TTL_HOURS` | `168` | 登录 Cookie / JWT 有效期（小时） |
| `TURNSTILE_ENABLED` | `false` | 是否开启 Turnstile 人机校验 |
| `MICROSOFT_OAUTH_ENABLED` | `false` | 微软 OAuth 登录开关（也可后台配置） |
| `AI_ENABLED` | `true` | AI 助手总开关 |
| `RCON_ENABLED` | `false` | RCON 总开关 |
| `MONITOR_ENABLED` | `true` | 服务器巡检总开关 |
| `TRUST_PROXY` | `false` | 是否信任代理头获取客户端 IP |
| `INU_ORIGIN` | `https://pass.inumc.dpdns.org` | INU OAuth 站点地址 |
| `INU_REDIRECT_URI` | `https://westworld.inumc.dpdns.org/api/inu/callback` | INU OAuth 回调地址 |
| `INU_SCOPES` | `profile email` | INU OAuth 授权范围 |
| `THEME_SLOTS` | `v1,v3` | 可用主题包槽位（需与构建时一致） |
| `CORS_ORIGINS`（可选） | — | 跨域白名单，逗号分隔；默认同域部署无需配置 |

### 2.2 密钥（Secrets，不入库）

通过 `npx wrangler secret put <NAME>` 写入，或通过 Cloudflare 控制台配置：

| 名称 | 必填 | 说明 |
|---|---|---|
| `APP_SECRET` | 是 | 会话签名密钥，**至少 16 字符**；未配置时登录 / 注册会 500（报错 `APP_SECRET 未配置（至少 16 字符）`） |
| `INU_CLIENT_ID` / `INU_CLIENT_SECRET` | 否 | INU 通行证 OAuth 凭据（也可在后台「三方集成」配置，后台优先） |
| `MICROSOFT_CLIENT_ID` / `MICROSOFT_CLIENT_SECRET` | 否 | 微软 OAuth 凭据 |
| `CREEM_API_KEY` / `CREEM_WEBHOOK_SECRET` / `CREEM_PRODUCT_ID` / `CREEM_API_BASE` | 否 | Creem 支付配置（也可后台「支付配置」保存） |

> 其余敏感配置（AI 密钥、易支付、UPOP、RCON、邮件服务、雨云 API Key 等）都在后台「网站设置」页保存到数据库（敏感字段用 `src/worker/lib/cipher.ts` 加密存储），修改后即时生效，无需重新部署。

### 2.3 本地开发密钥 `.dev.vars`

本地 `wrangler dev` 不会读取线上 Secret，需要在项目根目录创建 `.dev.vars`（已加入 `.gitignore`，**不要提交**）：

```bash
APP_SECRET=local-dev-secret-0123456789abcdef
```

## 3. 本地开发

```bash
npm install
npm run dev             # Vite 开发服务器（前端热更新）
npx wrangler dev --port 8790 --local   # 本地 Workers + 本地 D1 模拟（需 .dev.vars）
npm run build           # 构建主题包 + 复制 vendor + 静态导出到 out/
npm run typecheck       # vue-tsc 类型检查
```

- 本地数据库建表：
  ```bash
  npx wrangler d1 execute mc-next --local --file src/worker/db/schema.sql
  npx wrangler d1 execute westworld-forum --local --file src/worker/db/schema-forum.sql
  ```
- 创建本地管理员账号：
  ```bash
  ADMIN_USERNAME=admin ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='至少8位的强密码' \
    node scripts/seed-admin.mjs > seed-admin.sql
  npx wrangler d1 execute mc-next --local --file=seed-admin.sql
  ```
- 健康检查：`curl http://127.0.0.1:8790/api/health` 应返回 200。
- 常见问题：本地登录 / 注册 500 → 检查 `.dev.vars` 的 `APP_SECRET` 是否缺失或不足 16 字符。

## 4. 首次部署（全新环境）

1. 登录 Cloudflare：`CLOUDFLARE_API_TOKEN=... npx wrangler whoami`。
2. 创建 D1 与 R2（若已有则跳过）：
   ```bash
   npx wrangler d1 create mc-next
   npx wrangler d1 create westworld-forum
   npx wrangler r2 bucket create mc-next-assets
   ```
   将返回的 `database_id` 填入 `wrangler.jsonc` 对应的 `d1_databases` 项。
3. 初始化表结构：
   ```bash
   npx wrangler d1 execute mc-next --remote --file src/worker/db/schema.sql
   npx wrangler d1 execute westworld-forum --remote --file src/worker/db/schema-forum.sql
   ```
4. 配置必需 Secret：
   ```bash
   npx wrangler secret put APP_SECRET
   ```
5. 创建管理员（见上节 `seed-admin.mjs`，把 `--local` 改为 `--remote` 执行）。
6. 构建并部署：
   ```bash
   npm run build
   npx wrangler deploy
   ```
7. 验证：
   ```bash
   curl -s https://westworld.inumc.dpdns.org/api/health
   curl -s https://westworld.inumc.dpdns.org/api/health/db
   ```

## 5. 日常发版流程

```bash
cd /workspace/westworld-mc-next
npm run typecheck
npm run build
npx wrangler deploy
```

发版前须遵守 `AGENTS.md` 约定：

1. 递增 `src/lib/version.ts` 的 `APP_VERSION`（四位 `X.Y.Z.N`，修复 / 小功能递增第四位，成体系功能递增第三位）。
2. 同步更新 `CHANGELOG.md` 与 `public/docs/CHANGELOG.md`（两份内容保持一致，最新条目置顶）。
3. 提交信息说明“为什么”，作者为 `jijiayi0626 <mr_jijiayi@outlook.com>`，不得出现 `trae`，不要加 `Co-authored-by`。
4. 提交并推送后部署，部署后做线上回归验证。

### 数据库迁移

已有库升级时按需执行对应的 `scripts/migrate-*.sql`（先看 SQL 内容确认幂等性）：

```bash
npx wrangler d1 execute mc-next --remote --file scripts/migrate-shop-delivery.sql
```

当前脚本：`migrate-game-servers-motd.sql`、`migrate-inu-oauth.sql`、`migrate-shop-delivery.sql`、`migrate-ticket-attachments.sql`、`migrate-user-mc-name.sql`、`migrate-users-login-info.sql`、`migrate-user-socials.sql`。论坛库表由代码在访问时自动 `CREATE TABLE IF NOT EXISTS`，一般无需手动执行。

> 新增表时必须同步 `src/worker/routes/backup.ts` 的备份表清单，否则恢复后缺表。

## 6. 定时任务与维护

- **不再依赖 Cron**：`src/worker/index.ts` 的 `fetch` 中，凡 `/api/*` 请求都会 `ctx.waitUntil(maybeRunMaintenance(env))` 惰性触发维护任务，5 分钟内只跑一次，由 `site_settings.maintenance_lock` 原子抢占，避免并发重复执行。
- 维护内容包括服务器巡检采样（`server_samples`，10 分钟一条、保留 14 天）与过期数据清理等。
- 服务器巡检可通过后台「服务器监控」→「立即巡检」手动触发，对应 `POST /api/monitor/admin/check`。

## 7. 运维检查清单

| 检查项 | 方法 | 正常表现 |
|---|---|---|
| Worker 存活 | `GET /api/health` | `200 { code: 0, data: { app: "mc-next", ... } }` |
| 数据库健康 | `GET /api/health/db` | `200 { code: 0, data: { checks: { DB: { ok: true }, FORUM_DB: { ok: true } } } }` |
| 前台页面 | 浏览器访问 `/`、`/forum`、`/status` | 无控制台报错，内容正常 |
| 游客探测 | 未登录访问任意公开页 | 控制台无 `/api/user/me` 401 报错 |
| 后台登录 | `/login` 用管理员账号登录 | 可进入 `/admin` |
| R2 图片 | `GET /static/<key>` | 返回图片，缓存命中 |
| 定时巡检 | `/admin/monitor` | 有最新采样时间 |

### 日志排查

```bash
npx wrangler tail          # 实时查看 Worker 日志（含 [api] 未捕获异常堆栈）
npx wrangler deployments list
npx wrangler d1 execute mc-next --remote --command "SELECT COUNT(*) FROM users"
```

- 全局异常日志格式：`[api] <METHOD> <PATH> -> <stack>`。
- 常见错误：
  - `APP_SECRET 未配置（至少 16 字符）` → 配置 Secret 后重新部署。
  - `跨站请求已拒绝` → 写请求来源与站点域名不一致；检查 `SITE_URL` / `CORS_ORIGINS`。
  - `无权限` → 账号不是管理员或角色被降级（每次请求实时读库，降权立即生效）。
  - `账号已被封禁` → 在后台「用户管理」解封。

## 8. 备份与恢复

- 入口：后台「数据备份」页（`/admin/backup`），对应 API `/api/backup/*`。
- 两种模式：**配置备份**（仅站点配置 / 内容 / 设置）与**完整备份**（含业务表数据）。
- 备份可下载到本地或保存到 R2；恢复必须输入 `RESTORE` 二次确认，可选“恢复前清空”，单文件限制 20MB。
- 涉及表清单见 `src/worker/routes/backup.ts`，包含主库（用户、内容、工单、商城、AI、监控、绑定等）与论坛库（帖子、回复、收藏、通知、举报、签到、群聊、成员、好友等）。

## 9. 回滚

- 代码回滚：`git revert <commit>` 后重新 `npm run build && npx wrangler deploy`。
- 版本回滚：Cloudflare 控制台 → Workers → `westworld-mc-next` → Deployments → 选择历史版本 Rollback。
- 数据回滚：使用后台「数据备份」恢复最近一次备份；恢复前建议先创建一份当前完整备份。

## 10. 设计 / 工程规范索引

- `.trae/rules/project_rules.md`：设计、排版、表单、动效、侧边栏规范（最高优先级）。
- `AGENTS.md`：工程约定、版本规则、构建与部署流程。
- 其他文档：[API 接口文档](./API.md)、[功能使用指南](./USAGE.md)、[CHANGELOG](../CHANGELOG.md)。
