-- ============================================================
-- 迁移：社区积分（2026-11-19）
-- 为已有 users 表补充积分余额字段，并创建积分流水表
-- 应用（远程）：npx wrangler d1 execute mc-next --remote --file scripts/migrate-points.sql
-- 应用（本地）：npx wrangler d1 execute mc-next --local  --file scripts/migrate-points.sql
-- 说明：SQLite 不支持 ADD COLUMN IF NOT EXISTS；报 duplicate column 表示已存在，可忽略。
--       未补列时 /api/user/me 等查询会因 “no such column: points” 返回 500。
-- ============================================================
ALTER TABLE users ADD COLUMN points INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS points_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  amount INTEGER NOT NULL,
  reason TEXT NOT NULL,
  detail TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_points_logs_user ON points_logs(user_id, created_at);
