# API 接口文档

本文档描述 `westworld-mc-next` 对外暴露的 HTTP API。所有接口均挂载在 `/api/*` 下，由 Cloudflare Workers（Hono）处理；静态资源（`out/`）与 `/static/*`（R2 图片）由同一 Worker 托管。

## 约定

### 统一响应格式

成功：

```json
{ "code": 0, "message": "ok", "data": {} }
```

失败：

```json
{ "code": 401, "message": "未登录", "data": null }
```

- `code`：业务码，成功为 `0`；失败时与 HTTP 状态码一致（`400` / `401` / `403` / `404` / `429` / `500`）。
- 前端 `src/lib/api.ts` 的 `api<T>()` 在 `!res.ok || body.code !== 0` 时抛出 `ApiError`。
- 未捕获异常统一由全局 `onError` 返回 `{ code: 500, message: "服务器内部错误，请稍后再试", data: null }`。
- 不存在的接口返回 `404 { code: 404, message: "接口不存在", data: null }`。

### 鉴权

| 方式 | 说明 |
|---|---|
| Cookie | 登录后写入 `auth_token=<JWT>; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=<TOKEN_TTL_HOURS*3600>` |
| Bearer | `Authorization: Bearer <JWT>`，适合脚本 / 外部调用 |

- 鉴权中间件位于 `src/worker/lib/auth.ts`：
  - `requireAuth`：必须登录；封禁账号返回 `403 账号已被封禁`；令牌无效或过期返回 `401 登录已过期`。
  - `requireAdmin`：在 `requireAuth` 之后校验 `role === "admin"`，否则 `403 无权限`。
  - `optionalAuth`：可选登录态（用于 `/api/user/me` 等公开探测接口），未登录或令牌无效时按游客放行，不返回 401。
- 每次请求都会从 `users` 表读取最新 `status / role`，封禁与降权即时生效。
- 写操作（非 `GET/HEAD`）且有 Cookie 登录态时，校验 `Origin` / `Referer` / `Sec-Fetch-Site` 是否同源（或命中 `SITE_URL`、`CORS_ORIGINS` 白名单），否则 `403 跨站请求已拒绝`。Bearer 调用不受此限制。
- 跨域：默认同域部署不开放 CORS；仅当请求 `Origin` 命中 `CORS_ORIGINS` 或 `SITE_URL` 时返回 `Access-Control-Allow-*` 响应头。

### 限流与安全

- 登录 / 注册 / 找回密码 / 留言等写接口带固定窗口限流（`rate_limits` 表 + `src/worker/lib/ratelimit.ts`）。
- IP 黑名单（`ip_blacklist` 表）会在敏感接口拦截。
- 用户行为记录写入 `user_logs`，管理员操作写入 `op_logs`。

### 健康检查

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/health` | 存活探针，返回 `{ app: "mc-next", ts }` |
| GET | `/api/health/db` | 同时探测主库 `DB` 与论坛库 `FORUM_DB`，任一失败返回 HTTP 500、`code: 1` 及 `checks` 明细 |

### 模块挂载总览

`src/worker/index.ts` 中挂载的模块如下（前缀 + 路由文件）：

| 前缀 | 文件 | 说明 |
|---|---|---|
| `/api/auth` | `routes/auth.ts` | 注册 / 登录 / 登出 / 找回密码 / 重置 |
| `/api/user` | `routes/user.ts` | 个人信息 / 改密 / 通知 / 日志 / 绑定 |
| `/api/admin` | `routes/admin.ts` | 后台管理（用户、设置、风控、日志、D1 用量） |
| `/api/content` | `routes/content.ts` | 站点内容与主题 |
| `/api/announce` | `routes/announce.ts` | 官网公告 |
| `/api/contact` | `routes/contact.ts` | 留言板 |
| `/api/ticket` | `routes/ticket.ts` | 工单 |
| `/api/application` | `routes/application.ts` | 入服申请 |
| `/api/ai` | `routes/ai.ts` | AI 助手与后台 AI 配置 |
| `/api/shop` | `routes/shop.ts` | 商城商品 / 订单 / 经济插件 |
| `/api/points` | `routes/points.ts` | 积分中心 |
| `/api/presence` | `routes/presence.ts` | 在线心跳与在线玩家 |
| `/api/pay` | `routes/pay.ts` | 易支付 / Creem 支付 |
| `/api/microsoft` | `routes/microsoft.ts` | 微软 OAuth 绑定 |
| `/api/inu` | `routes/inu.ts` | INU 通行证 OAuth |
| `/api/upop` | `routes/upop.ts` | UPOP 统一认证绑定 |
| `/api/chat` | `routes/chat.ts` | 社区私信 / 群聊 / 好友 |
| `/api/forum` | `routes/forum.ts` | 社区帖子 / 回复 / 签到 / 通知 / 收藏 |
| `/api/monitor` | `routes/monitor.ts` | 服务器状态 / 历史 / MOTD |
| `/api/search` | `routes/search.ts` | 全站搜索 |
| `/api/rcon` | `routes/rcon.ts` | RCON 命令与白名单配置 |
| `/api/upload` | `routes/upload.ts` | 图片上传 / 图片库管理 |
| `/api/rainyun` | `routes/rainyun.ts` | 雨云面板 |
| `/api/backup` | `routes/backup.ts` | 数据导出 / 备份 / 恢复 |
| `/static/*` | `routes/assets.ts` | R2 对象读取（图片等） |

> 下文各表默认未标“鉴权”的接口为公开只读；标 `登录` 的接口需要有效登录态（`requireAuth`）；标 `管理员` 的接口需要管理员（`requireAdmin`）。带 `*` 的路由组表示该前缀下所有接口统一鉴权。

---

## 认证 `/api/auth`

| 方法 | 路径 | 鉴权 | 请求 | 说明 |
|---|---|---|---|---|
| POST | `/register` | 公开 | `{ username, email, password, mc_name? }` | 注册并自动登录，写入 Cookie；用户名 / 邮箱唯一，密码需符合 `isValidPassword` |
| POST | `/login` | 公开 | `{ username, password }` | 账号密码登录，写入 Cookie；支持用户名或邮箱 |
| GET | `/csrf` | 公开 | — | 获取 / 初始化 CSRF 相关状态 |
| POST | `/forgot` | 公开 | `{ email }` | 发送重置密码邮件（需先配置邮件服务） |
| POST | `/reset` | 公开 | `{ token, password }` | 使用邮件中的令牌重置密码 |
| POST | `/logout` | 公开 | — | 清除登录 Cookie；若绑定了 INU 会调用 `/oauth/revoke` 撤销令牌 |

## 用户中心 `/api/user`

| 方法 | 路径 | 鉴权 | 说明 |
|---|---|---|---|
| GET | `/me` | `optionalAuth` | 当前用户信息；未登录返回 `200 { data: null }`，不产生 401 |
| POST | `/profile` | 登录 | 修改资料（昵称、MC 名、社交链接等） |
| POST | `/password` | 登录 | 修改密码 `{ old_password, new_password }` |
| GET | `/notifications` | 登录 | 站内通知列表 |
| POST | `/notifications/read` | 登录 | 将通知标记为已读 `{ id? }`（省略则全部已读） |
| GET | `/logs` | 登录 | 个人操作日志（`user_logs`） |
| GET | `/bindings` | 登录 | 当前账号的三方绑定状态（微软 / INU / UPOP） |

## 管理后台 `/api/admin`（`*` 管理员）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/integrations` | 三方集成配置（微软 / INU / UPOP 启用状态与字段） |
| POST | `/integrations/microsoft` | 保存微软 OAuth 配置 |
| POST | `/integrations/inu` | 保存 INU OAuth 配置 |
| GET | `/chat-config` | 聊天室 / 社区配置 |
| POST | `/chat-config` | 保存聊天室配置 |
| GET | `/action-logs` | 操作日志（`op_logs`），支持筛选与分页 |
| GET | `/health` | 后台运行状态汇总 |
| GET | `/stats` | 后台首页统计（用户、订单、工单、申请、留言等） |
| GET | `/users` | 用户列表（搜索、筛选、分页） |
| GET | `/users/stats` | 用户统计 |
| POST | `/users` | 新建用户 |
| POST | `/users/:id/status` | 封禁 / 解封 / 启用账号 |
| POST | `/users/:id/profile` | 修改用户资料（角色、MC 名等） |
| POST | `/users/:id/reset-password` | 重置用户密码 |
| POST | `/users/:id/update-email` | 修改用户邮箱 |
| GET | `/settings` | 站点设置键值（`site_settings`） |
| POST | `/settings` | 保存站点设置 |
| GET | `/mail-config` | 邮件服务配置 |
| POST | `/mail-config` | 保存邮件服务配置 |
| POST | `/mail-test` | 发送测试邮件 |
| GET | `/pay-config` | 支付配置（易支付 / Creem） |
| POST | `/pay-config` | 保存支付配置 |
| POST | `/pay-config/test` | 支付配置连通性测试 |
| POST | `/users/notify` | 向指定用户批量发送站内通知 / 邮件 |
| GET | `/oplogs` | 管理员操作日志 |
| GET | `/risk` | 风控看板数据（风险分、共享 IP / 指纹、近期注册与日志、黑名单等） |
| GET | `/blacklist` | IP 黑名单列表 |
| POST | `/blacklist` | 添加 IP 黑名单 |
| POST | `/blacklist/delete` | 删除 IP 黑名单 |
| GET | `/d1-usage` | D1 用量统计 |
| POST | `/d1-usage/config` | 保存 D1 用量配置 |

## 社区论坛 `/api/forum`

| 方法 | 路径 | 鉴权 | 说明 |
|---|---|---|---|
| GET | `/announcements` | 公开 | 社区公告列表 |
| GET | `/boards` | 公开 | 分区列表（`general` / `qa` / `share` / `guide`） |
| GET | `/posts` | 公开 | 帖子列表。查询参数：`board`、`page`、`sort`（`new` / `hot`）、`keyword`、`author_id`、`mine=1`（当前登录用户，未登录返回空列表） |
| GET | `/posts/:id` | 公开 | 帖子详情（浏览数 +1，含回复与点赞状态） |
| POST | `/posts` | 登录 | 发帖 `{ title, content, board }` |
| POST | `/posts/:id/reply` | 登录 | 回复帖子 `{ content }` |
| POST | `/posts/:id/like` | 登录 | 点赞 / 取消点赞 |
| PUT | `/posts/:id` | 登录 | 编辑自己的帖子（仅作者 / 管理员） |
| POST | `/posts/:id/bookmark` | 登录 | 收藏 / 取消收藏 |
| GET | `/bookmarks` | 登录 | 我的收藏列表 |
| GET | `/feed.xml` | 公开 | 社区 RSS 订阅源 |
| POST | `/posts/:id/delete` | 登录 | 删除帖子（作者 / 管理员），同步清理收藏、点赞、回复与通知 |
| POST | `/replies/:id/delete` | 登录 | 删除回复（作者 / 管理员） |
| GET | `/notifications` | 登录 | 社区通知列表 |
| GET | `/notifications/unread` | 登录 | 未读通知数量 |
| POST | `/notifications/read` | 登录 | 标记通知已读 |
| GET | `/checkin` | 登录 | 今日签到状态与签到记录 |
| POST | `/checkin` | 登录 | 每日签到（发放积分，按连续签到奖励） |
| GET | `/users/:id` | 公开 | 用户主页信息（发帖 / 回复 / 获赞统计，`ProfileView` 使用） |
| POST | `/reports` | 登录 | 举报帖子 / 回复 `{ target_type, target_id, reason }` |
| POST | `/admin/announcements` | 管理员 | 发布论坛公告 |
| PUT | `/admin/announcements/:id` | 管理员 | 编辑论坛公告 |
| DELETE | `/admin/announcements/:id` | 管理员 | 删除论坛公告 |
| GET | `/admin/reports` | 管理员 | 举报列表 |
| POST | `/admin/reports/:id` | 管理员 | 处理举报（删除内容 / 忽略等） |

> 社区数据存放在独立的论坛库 `FORUM_DB`（`westworld-forum`），表结构见 `src/worker/db/schema-forum.sql`。首次访问时会自动检查并初始化表与默认分区。

## 社区私信与群聊 `/api/chat`

| 方法 | 路径 | 鉴权 | 说明 |
|---|---|---|---|
| GET | `/limits` | 公开 | 聊天限制配置（字数、频率、日限额等） |
| GET | `/rooms` | 登录 | 我的会话（群聊 / 私信）列表 |
| POST | `/rooms` | 登录 | 创建群聊 |
| GET | `/rooms/:id` | 登录 | 会话详情 |
| PATCH | `/rooms/:id` | 登录 | 修改群聊信息（群主 / 管理员） |
| DELETE | `/rooms/:id` | 登录 | 解散 / 退出群聊 |
| POST | `/rooms/:id/join` | 登录 | 加入群聊 |
| POST | `/rooms/:id/leave` | 登录 | 离开群聊 |
| POST | `/rooms/:id/read` | 登录 | 上报已读位置（限制在会话最新消息以内） |
| POST | `/rooms/:id/alias` | 登录 | 设置群内昵称 |
| POST | `/rooms/:id/remark` | 登录 | 设置会话备注 |
| POST | `/rooms/:id/members` | 登录 | 邀请成员 |
| POST | `/rooms/:id/members/:uid/role` | 登录 | 调整成员角色 |
| DELETE | `/rooms/:id/members/:uid` | 登录 | 移除成员 |
| GET | `/rooms/:id/messages` | 登录 | 拉取消息（分页 / 增量） |
| POST | `/rooms/:id/send` | 登录 | 发送文字消息 |
| POST | `/rooms/:id/image` | 登录 | 发送图片消息（multipart 上传） |
| POST | `/messages/:id/recall` | 登录 | 撤回消息（2 分钟内本人 / 管理员） |
| GET | `/contacts` | 登录 | 好友列表 |
| POST | `/contacts` | 登录 | 发起好友申请 |
| GET | `/contacts/requests` | 登录 | 收到的好友申请 |
| POST | `/contacts/requests/:id` | 登录 | 同意 / 拒绝好友申请 |
| PATCH | `/contacts/:id` | 登录 | 修改好友备注 / 分组 |
| DELETE | `/contacts/:id` | 登录 | 删除好友 |
| GET | `/users/search` | 登录 | 搜索用户（添加好友 / 发起私信） |
| POST | `/dm` | 登录 | 发起或获取与指定用户的私信会话 |
| GET | `/unread` | 登录 | 未读消息汇总 |
| GET | `/messages` | 公开 | 公告聊天室消息（旧版兼容） |
| POST | `/send` | 登录 | 公告聊天室发送（旧版兼容） |
| POST | `/image` | 登录 | 公告聊天室发图（旧版兼容） |
| POST | `/delete-own` | 登录 | 删除自己的消息 |
| GET | `/admin/rooms` | 管理员 | 后台会话列表 |
| POST | `/admin/rooms/:id/delete` | 管理员 | 后台删除会话 |
| POST | `/admin/delete` | 管理员 | 后台删除消息 |

## 工单 `/api/ticket`

| 方法 | 路径 | 鉴权 | 说明 |
|---|---|---|---|
| POST | `/create` | 登录 | 提交工单 `{ subject, category, priority, content, attachments? }` |
| GET | `/mine` | 登录 | 我的工单列表 |
| GET | `/:id` | 登录 | 工单详情与回复（仅本人或管理员） |
| POST | `/:id/reply` | 登录 | 追加回复（支持 `attachments`） |
| GET | `/admin/list` | 管理员 | 全部工单（可按状态筛选） |
| POST | `/admin/:id/ai-summary` | 管理员 | AI 生成工单摘要 |
| POST | `/admin/:id/ai-reply` | 管理员 | AI 起草回复 |
| POST | `/admin/:id/status` | 管理员 | 关闭 / 重开工单 |

## 入服申请 `/api/application`

| 方法 | 路径 | 鉴权 | 说明 |
|---|---|---|---|
| POST | `/submit` | 登录 | 提交入服申请 `{ mc_name, type, intro, channel }` |
| GET | `/mine` | 登录 | 我的申请记录 |
| GET | `/admin/list` | 管理员 | 申请列表与统计（按状态） |
| POST | `/admin/:id/ai-review` | 管理员 | AI 预审（给出建议与理由） |
| POST | `/admin/:id/review` | 管理员 | 审核通过 / 拒绝 / 需补充；通过后可经 RCON 自动加白名单 |

## 商城 `/api/shop`

| 方法 | 路径 | 鉴权 | 说明 |
|---|---|---|---|
| GET | `/products` | 公开 | 上架商品列表 |
| GET | `/products/:id` | 公开 | 商品详情 |
| GET | `/economy-info` | 登录 | 游戏币支付信息（是否启用、货币名） |
| GET | `/balance` | 登录 | 查询当前账号 MC 名对应的游戏币余额（RCON） |
| POST | `/order` | 登录 | 下单 `{ product_id, qty, mc_name? }`；游戏币支付当场扣款，在线支付返回支付参数 |
| GET | `/orders` | 登录 | 我的订单 |
| GET | `/admin/economy` | 管理员 | 读取经济插件配置（启用、货币名、查询 / 扣款 / 发放指令） |
| POST | `/admin/economy` | 管理员 | 保存经济插件配置 |
| POST | `/admin/economy/test` | 管理员 | 对在线玩家执行一次余额查询测试 |
| GET | `/admin/products` | 管理员 | 全部商品（含下架） |
| POST | `/admin/product` | 管理员 | 新建商品 |
| POST | `/admin/product/:id/update` | 管理员 | 编辑商品 |
| POST | `/admin/product/:id/delete` | 管理员 | 删除商品 |
| GET | `/admin/orders` | 管理员 | 全部订单（按状态筛选） |
| POST | `/admin/order/:id/deliver` | 管理员 | 手动发货（填写发货记录） |
| POST | `/admin/order/:id/retry-delivery` | 管理员 | 重试自动发货 |

## 支付 `/api/pay`

| 方法 | 路径 | 鉴权 | 说明 |
|---|---|---|---|
| GET | `/config` | 公开 | 可用支付渠道（易支付类型 / Creem） |
| POST | `/create` | 登录 | 创建支付订单 `{ product_id, qty, provider, mc_name? }` |
| GET / POST | `/notify` | 公开（签名校验） | 易支付异步通知回调 |
| POST | `/webhook` | 公开（签名校验） | Creem Webhook 回调 |
| POST | `/verify` | 管理员 | 主动查询并核验订单支付状态 |
| GET | `/status/:orderNo` | 登录 | 查询订单支付状态 |

## 积分 `/api/points`

| 方法 | 路径 | 鉴权 | 说明 |
|---|---|---|---|
| GET | `/` | 登录 | 我的积分余额与明细 |
| POST | `/exchange` | 登录 | 积分兑换（商品 / 游戏币，按后台配置） |
| GET | `/admin/config` | 管理员 | 积分规则配置 |
| POST | `/admin/config` | 管理员 | 保存积分规则配置 |

## 在线状态 `/api/presence`

| 方法 | 路径 | 鉴权 | 说明 |
|---|---|---|---|
| POST | `/heartbeat` | 登录 | 客户端心跳上报在线状态 |
| POST | `/status` | 登录 | 上报当前页面 / 状态 |
| GET | `/` | 登录 | 在线玩家 / 在线用户列表 |

## 服务器监控 `/api/monitor`

| 方法 | 路径 | 鉴权 | 说明 |
|---|---|---|---|
| GET | `/status` | 公开 | 服务器实时状态（在线人数、版本、MOTD 等） |
| GET | `/history` | 公开 | 历史采样（`server_samples` 表，约 10 分钟一条，保留 14 天） |
| GET | `/motd` | 公开 | MOTD 查询（MineBBS API，可由 `motd_api_base` 覆盖） |
| POST | `/admin/update` | 管理员 | 更新服务器配置（地址、端口、名称、显示顺序等） |
| POST | `/admin/check` | 管理员 | 立即执行一次巡检探测 |

## 公告 `/api/announce`

| 方法 | 路径 | 鉴权 | 说明 |
|---|---|---|---|
| GET | `/` | 公开 | 已发布官网公告列表 |
| GET | `/:id` | 公开 | 公告详情 |
| GET | `/admin/list` | 管理员 | 全部公告（草稿 / 发布 / 归档） |
| GET | `/admin/:id` | 管理员 | 公告详情（管理端） |
| POST | `/admin/create` | 管理员 | 新建公告 |
| POST | `/admin/update` | 管理员 | 更新公告 |
| POST | `/admin/delete` | 管理员 | 删除公告 |

## 留言板 `/api/contact`

| 方法 | 路径 | 鉴权 | 说明 |
|---|---|---|---|
| POST | `/submit` | 公开（限流） | 提交留言 `{ name, email, content }` |
| GET | `/admin/list` | 管理员 | 留言列表 |
| POST | `/admin/reply` | 管理员 | 回复留言（可发送邮件通知） |
| POST | `/admin/delete` | 管理员 | 删除留言 |
| GET | `/admin/notify-settings` | 管理员 | 邮件通知设置 |
| POST | `/admin/notify-settings` | 管理员 | 保存邮件通知设置（启用开关、事件、收件人） |
| POST | `/admin/cleanup` | 管理员 | 清理 N 天前的历史留言 |

## AI 助手 `/api/ai`

| 方法 | 路径 | 鉴权 | 说明 |
|---|---|---|---|
| POST | `/chat` | 登录 | 与玩家 AI 助手对话 `{ content, conversation_id?, model? }`，返回 `{ conversation_id, reply, model }` |
| GET | `/models` | 登录 | 当前可选模型列表（脱敏）`{ models, default_model, ai_enabled }` |
| GET | `/conversations` | 登录 | 我的对话列表 |
| GET | `/conversations/:id` | 登录 | 对话详情（含消息） |
| POST | `/conversations/:id/delete` | 登录 | 删除对话 |
| GET | `/admin/providers` | 管理员 | 接口模板列表（含 `models`、`template`、`enabled`，密钥脱敏）与当前启用项 |
| POST | `/admin/providers/save` | 管理员 | 保存接口模板列表（支持多模型 `models`、协议模板 `template`、开关 `enabled`） |
| POST | `/admin/providers/activate` | 管理员 | 切换启用接口模板 `{ id, model? }`（可同时设默认模型） |
| POST | `/admin/providers/health` | 管理员 | 启用模板连通性体检，当前不可用自动切到首个可用模板 |
| POST | `/admin/providers/test` | 管理员 | 测试指定模板连通 `{ id }` 或未保存草稿 `{ provider }` |
| POST | `/admin/providers/pull-models` | 管理员 | 拉取上游模型列表 `{ id?, provider?, scope?, base_url?, template? }` |
| POST | `/admin/providers/speedtest` | 管理员 | 流式测速 t/s `{ id?, provider?, scope?, model?, template? }`，返回 `{ tps, ttft_ms, total_ms, tokens, estimated, preview }` |
| GET | `/admin/config` | 管理员 | AI 基础配置（启用、密钥、地址、默认模型 `model`、多模型 `models`、协议模板 `template`、日限额） |
| POST | `/admin/config` | 管理员 | 保存 AI 基础配置 |
| GET | `/admin/usage` | 管理员 | 用户用量统计 |
| GET | `/admin/scenarios` | 管理员 | 多场景配置（`chat` / `ticket_summary` / `application_review` / `reply_draft`） |
| POST | `/admin/scenarios` | 管理员 | 保存场景配置（提示词、温度、Token 上限、开关） |
| POST | `/admin/scenarios/test` | 管理员 | 用示例输入测试场景 |

## 搜索 `/api/search`

| 方法 | 路径 | 鉴权 | 说明 |
|---|---|---|---|
| GET | `/?q=关键词` | 公开 | 全站搜索：社区帖子 + 用户，公开只读 |

## RCON `/api/rcon`（`*` 管理员）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/ping` | RCON 连通性检测 |
| POST | `/command` | 执行 RCON 命令 `{ command }` |
| GET | `/whitelist-config` | 白名单配置（开关、批准 / 拒绝提示模板、超时） |
| POST | `/whitelist-config` | 保存白名单配置 |
| POST | `/whitelist-test` | 测试向服务器添加白名单 |

## 上传与图片库 `/api/upload`

| 方法 | 路径 | 鉴权 | 说明 |
|---|---|---|---|
| POST | `/avatar` | 登录 | 上传头像（multipart，写入 R2） |
| POST | `/image` | 登录 | 上传通用图片（帖子 / 聊天） |
| POST | `/ticket-file` | 登录 | 上传工单附件（图片 / PDF / ZIP） |
| GET | `/file` | 公开 | 读取已上传文件（按 `key`） |
| GET | `/admin/library` | 管理员 | 图片库列表（`tab=mine|system`） |
| POST | `/admin/library/delete` | 管理员 | 删除图片（系统图片受保护） |
| POST | `/admin/library/rename` | 管理员 | 重命名图片 |
| GET | `/admin/library/orphans` | 管理员 | 查找未被引用的孤儿图片 |
| POST | `/admin/library/cleanup` | 管理员 | 批量清理孤儿图片 |

## 雨云面板 `/api/rainyun`（`*` 管理员）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/admin/config` | 读取雨云配置（API Key、实例 ID、启用状态） |
| POST | `/admin/config` | 保存雨云配置 |
| GET | `/admin/overview` | 实例概览（状态、到期时间、用量） |
| POST | `/admin/action` | 实例操作（开机 / 关机 / 重启），带频控与 SSRF 防护 |

## 数据备份 `/api/backup`（`*` 管理员）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/admin/export` | 导出配置 / 完整数据 JSON |
| POST | `/admin/create` | 生成备份并保存到 R2 |
| GET | `/admin/list` | 备份列表 |
| GET | `/admin/download` | 下载备份文件 |
| POST | `/admin/delete` | 删除备份 |
| POST | `/admin/restore` | 从备份恢复（需 `RESTORE` 二次确认，可选清空，20MB 限制） |

## 内容与站点 `/api/content`

| 方法 | 路径 | 鉴权 | 说明 |
|---|---|---|---|
| GET | `/site` | 公开 | 站点内容聚合（供前台各页面渲染） |
| GET | `/theme` | 公开 | 可用主题与当前主题 |
| GET | `/favicon` | 公开 | 站点图标 |
| POST | `/admin/favicon` | 管理员 | 更新站点图标 |
| GET | `/` | 公开 | 站点内容列表 |
| GET | `/:page` | 公开 | 按页面读取内容块 |
| POST | `/admin/site` | 管理员 | 整页保存内容块 |
| POST | `/admin/set` | 管理员 | 设置单个内容键 |
| POST | `/admin/delete` | 管理员 | 删除内容块 |

## 三方登录 / 绑定

### 微软 `/api/microsoft`

| 方法 | 路径 | 鉴权 | 说明 |
|---|---|---|---|
| GET | `/authorize-url` | 登录 | 获取微软 OAuth 授权地址 |
| GET | `/callback` | 公开 | OAuth 回调 |
| POST | `/unbind` | 登录 | 解绑微软账号 |

### INU 通行证 `/api/inu`

| 方法 | 路径 | 鉴权 | 说明 |
|---|---|---|---|
| GET | `/start` | 公开 | 发起 INU OAuth 登录（PKCE） |
| GET | `/bind` | 登录 | 发起绑定（已登录状态） |
| GET | `/status` | 公开 | INU 登录是否启用 |
| GET | `/binding` | 登录 | 当前绑定状态 |
| GET | `/callback` | 公开 | OAuth 回调地址（`/api/inu/callback`） |
| POST | `/unbind` | 登录 | 解绑 INU 账号 |

### UPOP `/api/upop`

| 方法 | 路径 | 鉴权 | 说明 |
|---|---|---|---|
| GET | `/status` | 公开 | UPOP 是否启用 |
| GET | `/authorize-url` | 登录 | 获取 UPOP 授权地址 |
| GET | `/callback` | 公开 | OAuth 回调 |
| GET | `/bindings` | 登录 | 已绑定列表 |
| POST | `/unbind` | 登录 | 解绑 UPOP |

## 静态资源 `/static/*`

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/*` | 从 R2 桶 `mc-next-assets` 读取对象，带缓存头返回图片 / 文件；未命中返回 404 |

---

## 错误码一览

| HTTP | code | 典型 message | 说明 |
|---|---|---|---|
| 400 | 400 | 参数错误 / 验证失败 | 请求体字段缺失或格式错误 |
| 401 | 401 | 未登录 / 登录已过期 / 账号不存在 | 未带令牌或令牌失效 |
| 403 | 403 | 无权限 / 账号已被封禁 / 跨站请求已拒绝 | 权限不足、封禁或 CSRF 校验失败 |
| 404 | 404 | 接口不存在 / 资源不存在 | 路径或资源不存在 |
| 429 | 429 | 请求过于频繁 | 触发限流 |
| 500 | 500 | 服务器内部错误，请稍后再试 | 未捕获异常（详细堆栈仅写入 Worker 日志） |

## 新增接口约定

1. 在 `src/worker/routes/<模块>.ts` 中定义路由，并在 `src/worker/index.ts` 以 `app.route("/api/<前缀>", ...)` 挂载。
2. 统一用 `ok(data)` / `fail(message, status, code)` 返回；不要直接返回裸 `Response`（除非明确需要自定义头，如 `Set-Cookie`）。
3. 需要登录加 `requireAuth`，需要管理员加 `requireAdmin`，公开探测接口用 `optionalAuth`。
4. 写操作需在 `logOp` 记录管理员操作，或在 `user_logs` 记录用户行为。
5. 新表结构同步更新 `src/worker/db/schema.sql`（主库）或 `schema-forum.sql`（论坛库），并在 `scripts/` 下提供迁移 SQL；同时更新备份模块 `routes/backup.ts` 的表清单。
