-- ============================================================
-- Westworld西域之光 - D1 Database Schema
-- 应用：wrangler d1 migrations apply mc-next --local
-- ============================================================

-- ---------- 第 2 期：用户系统 ----------
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user',           -- user / admin
  points INTEGER NOT NULL DEFAULT 0,           -- 社区积分（签到等）
  status TEXT NOT NULL DEFAULT 'active',       -- active / banned / pending
  avatar TEXT,
  bio TEXT DEFAULT '',
  qq TEXT DEFAULT '',
  discord TEXT DEFAULT '',
  mc_username TEXT DEFAULT '',                 -- 手动绑定的 Minecraft 游戏名（微软绑定优先回退）
  ua_fingerprint TEXT DEFAULT '',
  csrf_token TEXT DEFAULT '',
  register_ip TEXT DEFAULT '',                 -- 注册时 IP（管理后台可见）
  last_login_ip TEXT DEFAULT '',
  last_login_ua TEXT DEFAULT '',               -- 最后登录浏览器 UA（管理后台可见）
  last_login_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS user_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  action TEXT NOT NULL,
  ip TEXT DEFAULT '',
  ua TEXT DEFAULT '',
  detail TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_user_logs_user ON user_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_user_logs_created ON user_logs(created_at);

CREATE TABLE IF NOT EXISTS points_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  amount INTEGER NOT NULL,
  reason TEXT NOT NULL,
  detail TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_points_logs_user ON points_logs(user_id, created_at);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  type TEXT DEFAULT 'info',                    -- info / system / ticket / whitelist / shop
  title TEXT NOT NULL,
  content TEXT DEFAULT '',
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);

-- ---------- 第 3 期：内容系统 + 公告 + 留言 ----------
CREATE TABLE IF NOT EXISTS site_content (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  page TEXT NOT NULL,                          -- hero / help / footer / contact ...
  field TEXT NOT NULL,                         -- title / subtitle / desc ...
  value TEXT DEFAULT '',
  updated_by INTEGER,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(page, field)
);

CREATE TABLE IF NOT EXISTS site_settings (
  key TEXT PRIMARY KEY,
  value TEXT DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS announcements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',        -- draft / published / archived
  created_by INTEGER,
  published_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS contact_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT DEFAULT '',
  subject TEXT DEFAULT '',
  message TEXT NOT NULL,
  ip TEXT DEFAULT '',
  ua TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'new',          -- new / replied / closed
  reply TEXT DEFAULT '',
  replied_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ---------- 第 4 期：工单 + 入服申请 + AI ----------
CREATE TABLE IF NOT EXISTS support_tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  subject TEXT NOT NULL,
  category TEXT DEFAULT 'general',             -- general / apply / bug / payment
  priority TEXT DEFAULT 'normal',              -- low / normal / high
  status TEXT NOT NULL DEFAULT 'open',         -- open / pending / closed
  ai_summary TEXT DEFAULT '',
  closed_by INTEGER,
  closed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_tickets_user ON support_tickets(user_id);
CREATE INDEX IF NOT EXISTS idx_tickets_status ON support_tickets(status);

CREATE TABLE IF NOT EXISTS support_ticket_replies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  content TEXT NOT NULL,
  attachments TEXT DEFAULT '',                 -- 附件 JSON：[{key,url,name,size,type}]
  is_staff INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ticket_replies ON support_ticket_replies(ticket_id);

CREATE TABLE IF NOT EXISTS whitelist_applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  mc_name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'java',           -- java / bedrock
  intro TEXT NOT NULL,
  channel TEXT DEFAULT '',
  ip TEXT DEFAULT '',
  ua TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',      -- pending / approved / rejected
  review_note TEXT DEFAULT '',
  sync_status TEXT DEFAULT '',                 -- off / synced / failed / skipped
  sync_log TEXT DEFAULT '',
  reviewed_by INTEGER,
  reviewed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_applications_user ON whitelist_applications(user_id);
CREATE INDEX IF NOT EXISTS idx_applications_status ON whitelist_applications(status);

CREATE TABLE IF NOT EXISTS ai_conversations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  title TEXT DEFAULT '新对话',
  status TEXT NOT NULL DEFAULT 'active',       -- active / deleted
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ai_conv_user ON ai_conversations(user_id);

CREATE TABLE IF NOT EXISTS ai_conversation_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id INTEGER NOT NULL,
  role TEXT NOT NULL,                          -- user / assistant
  content TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ai_msg_conv ON ai_conversation_messages(conversation_id);

CREATE TABLE IF NOT EXISTS ai_usage (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  date TEXT NOT NULL,                          -- YYYY-MM-DD
  count INTEGER NOT NULL DEFAULT 0,
  UNIQUE(user_id, date)
);
CREATE INDEX IF NOT EXISTS idx_ai_usage_user ON ai_usage(user_id);

-- ---------- 第 5 期：商城 + 支付 + 交付 ----------
CREATE TABLE IF NOT EXISTS shop_products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  price REAL NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'CNY',
  category TEXT DEFAULT 'general',             -- vip / item / whitelist ...
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,           -- 0/1
  stock INTEGER NOT NULL DEFAULT -1,           -- -1 = 不限库存
  delivery_cmd TEXT DEFAULT '',                -- 自动发货 RCON 指令模板，支持 {player} {qty} {order_no} {product}
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS shop_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_no TEXT NOT NULL UNIQUE,
  user_id INTEGER NOT NULL,
  product_id INTEGER NOT NULL,
  product_name TEXT NOT NULL,
  price REAL NOT NULL DEFAULT 0,
  qty INTEGER NOT NULL DEFAULT 1,
  total REAL NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'CNY',
  status TEXT NOT NULL DEFAULT 'pending',      -- pending / paid / completed / cancelled / refunded
  provider TEXT DEFAULT '',                    -- manual / creem / stripe
  payment_id TEXT DEFAULT '',
  mc_name TEXT DEFAULT '',                     -- 下单时绑定的游戏名快照（发货用）
  delivery TEXT DEFAULT '',
  delivery_cmd TEXT DEFAULT '',                -- 下单时的发货指令快照，避免商品改动影响历史订单
  delivery_status TEXT DEFAULT '',             -- '' / pending / sent / failed / exhausted / skipped
  delivery_attempts INTEGER NOT NULL DEFAULT 0,
  delivery_log TEXT DEFAULT '',
  next_retry_at TEXT,
  paid_at TEXT,
  completed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_orders_user ON shop_orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON shop_orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_order_no ON shop_orders(order_no);

-- 经济支付串行锁（防止同一用户并发下单重复扣款）
CREATE TABLE IF NOT EXISTS shop_order_locks (
  user_id INTEGER PRIMARY KEY,
  token TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

-- ---------- 第 5 期：服务器监控 + RCON ----------
CREATE TABLE IF NOT EXISTS game_servers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  server_name TEXT NOT NULL,
  host TEXT NOT NULL,
  port INTEGER NOT NULL DEFAULT 25565,
  password TEXT DEFAULT '',                    -- RCON 密码
  game TEXT DEFAULT 'minecraft',
  status TEXT NOT NULL DEFAULT 'offline',      -- online / offline
  version TEXT DEFAULT '',
  motd TEXT DEFAULT '',                        -- 巡检采集的服务器 MOTD 纯文本（MineBBS/mcsrvstat）
  players_online INTEGER NOT NULL DEFAULT 0,
  max_players INTEGER NOT NULL DEFAULT 0,
  players_list TEXT DEFAULT '[]',              -- 在线玩家名单（探测源支持 query 时才有）
  last_check TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT INTO game_servers (id, server_name, host, port, game, status)
  SELECT 1, '西域之光主服', 'sdcmc.chipzz.top', 23400, 'minecraft', 'online'
  WHERE NOT EXISTS (SELECT 1 FROM game_servers WHERE id = 1);

-- ---------- 监控：在线人数采样（趋势图用，保留 14 天） ----------
CREATE TABLE IF NOT EXISTS server_samples (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  server_id INTEGER NOT NULL,
  players INTEGER NOT NULL DEFAULT 0,
  max_players INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'offline',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_server_samples_server_time ON server_samples(server_id, created_at);

-- ---------- 安全：IP 黑名单 + 操作日志 ----------
CREATE TABLE IF NOT EXISTS ip_blacklist (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ip TEXT NOT NULL UNIQUE,
  reason TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 轻量限流（固定时间窗口计数；expires_at 为 UNIX 秒）
CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS op_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  operator_id INTEGER,
  action TEXT NOT NULL,
  target TEXT DEFAULT '',
  detail TEXT DEFAULT '',
  ip TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_op_logs_created ON op_logs(created_at);

-- ---------- 微软账号绑定 ----------
-- OAuth state 一次性存储（jti + PKCE verifier，回调时原子消费）
CREATE TABLE IF NOT EXISTS oauth_states (
  jti TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  verifier_enc TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS microsoft_bindings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL UNIQUE,
  ms_account_id TEXT NOT NULL,                 -- Microsoft account id (sub)
  ms_username TEXT NOT NULL,
  mc_uuid TEXT NOT NULL,
  mc_username TEXT NOT NULL,
  access_token TEXT DEFAULT '',
  refresh_token TEXT DEFAULT '',
  expires_at TEXT,
  bound_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ms_bindings_uuid ON microsoft_bindings(mc_uuid);
CREATE INDEX IF NOT EXISTS idx_ms_bindings_ms ON microsoft_bindings(ms_account_id);

-- INU 星际通行证 OAuth 登录（sub 为唯一标识；access_token 仅加密存储用于退出撤销）
CREATE TABLE IF NOT EXISTS inu_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL UNIQUE,
  inu_sub TEXT NOT NULL UNIQUE,
  inu_id TEXT DEFAULT '',
  name TEXT DEFAULT '',
  preferred_username TEXT DEFAULT '',
  orbit TEXT DEFAULT '',
  avatar_text TEXT DEFAULT '',
  tier TEXT DEFAULT '',
  tier_label TEXT DEFAULT '',
  email TEXT DEFAULT '',
  email_verified INTEGER NOT NULL DEFAULT 0,
  access_token_enc TEXT DEFAULT '',
  token_expires_at INTEGER,
  bound_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- UPOP 统一认证绑定（预留接口）
CREATE TABLE IF NOT EXISTS upop_bindings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL UNIQUE,
  external_id TEXT NOT NULL,                   -- UPOP 用户唯一 ID
  upop_username TEXT NOT NULL,
  userinfo TEXT DEFAULT '',                    -- 用户信息 JSON（截断存储）
  bound_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_upop_bindings_ext ON upop_bindings(external_id);

-- 聊天室消息（图片存 R2 uploads/chat/，此处仅存 key）
CREATE TABLE IF NOT EXISTS chat_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  username TEXT NOT NULL,
  avatar_url TEXT DEFAULT '',
  role TEXT NOT NULL DEFAULT 'user',
  content TEXT NOT NULL DEFAULT '',
  image_key TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_chat_messages_id ON chat_messages(id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_user ON chat_messages(user_id, created_at);

-- 图片命名（图库管理重命名用，key 对应 R2 对象）
CREATE TABLE IF NOT EXISTS image_meta (
  key TEXT PRIMARY KEY,
  name TEXT DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);