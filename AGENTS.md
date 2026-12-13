# AGENTS.md · 项目记忆

Westworld 西域之光官网（Vue 3 + Vite 静态 SPA + Cloudflare Workers + Hono + D1 + R2）。

## 开工顺序（必须）

1. 先读 [.trae/rules/project_rules.md](.trae/rules/project_rules.md)（设计与交互规范，最高优先级）。
2. 再读本文件（工程约定）。
3. 涉及版本时读 [CHANGELOG.md](CHANGELOG.md) 顶部规则。
4. 做 UI / 视觉 / 设计评审前，加载 [.trae/skills/refactoring-ui/SKILL.md](.trae/skills/refactoring-ui/SKILL.md)（Refactoring UI 规则与诊断）。

## 工程约定

- **Git 作者**：`jijiayi0626 <mr_jijiayi@outlook.com>`；提交中不得出现 trae，不得添加 `Co-authored-by`。
- **版本号**：四位 `X.Y.Z.N`。修复与小功能递增第四位；成体系的功能更新递增第三位；仅重大改版进位第二位。每次功能改动同步更新 `src/lib/version.ts` 与 `CHANGELOG.md`、`public/docs/CHANGELOG.md`。
- **构建**：`npm run build`（Vite 静态构建，含主题包构建，产物在 `out/`）。
- **部署**：`npx wrangler deploy`（Cloudflare Workers，密钥通过环境变量注入，不写入仓库）。
- **前端**：`src/main.ts` 入口，`src/router/index.ts` 路由，`src/stores/` 鉴权与站点状态，页面在 `src/views/`，组件在 `src/components/`。
- **聊天**：`src/components/chat/` 是聊天面板与会话列表（`ChatPanel` / `RoomList` / `useChatRoom`），明暗两套主题共用；`/user/chat` 与论坛社区群都复用它。
- **社区**：`src/components/community/` 是深色独立页（动态 / 消息 / 通知）；消息页 `MessagesView` 把社区群、群聊、私信、好友收在同一个双栏页面，桌面左侧会话、右侧聊天，窄屏单栏切换；弹窗统一用 `CommunityModal`，不依赖 Fuxsto 样式包，避免 `/forum` 未加载后台 CSS 时弹窗错位。
- **状态与搜索**：`/status` 读取 `/api/monitor/status` 与 `/api/monitor/history`（采样表 `server_samples`，10 分钟一条、保留 14 天）；全站搜索 `CommandPalette` 挂在 `App.vue`，`Ctrl / Cmd + K` 唤起，后端为 `/api/search`（帖子 + 用户，公开只读）。
- **后台 UI**：后台与用户中心使用 `fuxsto-design-pro`，样式由 `scripts/copy-vendor.mjs` 生成 `public/css/fuxsto.css`，绿色主题在 `public/css/fuxsto-theme.css` 覆盖；新增后台界面优先复用 `src/components/ui` 的库封装。
- **Fuxsto 知识服务**：组件 API / 示例 / 令牌可查 `https://design-dev.fuxsto.com`；REST 入口为 `/api/*`（公开免鉴权，清单见 `/api/openapi.json`），MCP 配置见根目录 `.mcp.json`（SSE：`https://design-dev.fuxsto.com/sse`）。写组件前先核对 `GET /api/components/{name}/api`，避免凭记忆猜参数。
- **主题**：`src/themes/<key>/` 为独立主题包（`theme.json`、`Layout.vue`、`Home.vue`、`Nav.vue`、`theme.css`）；可用主题由 `THEME_SLOTS` 决定，后台「外观模板」切换。
- **提交训练**：提交信息写“为什么”，同类改动不要复用同一条总结。

## 设计红线（详见项目规则）

中性色配色、无渐变无发光、固定间距与圆角档位、设置项名称左控件右、表单名称上、去外层卡片、分组标题、删除操作独立、动效可打断且轻退场、等宽数字、同心圆角、多层柔和阴影。
