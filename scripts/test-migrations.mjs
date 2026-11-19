// 迁移回归测试：旧库（users 无 points 列）执行 scripts/migrate-points.sql 后，
// /api/user/me 等依赖 users.points 的查询必须恢复正常。
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

const db = new DatabaseSync(":memory:");

// 模拟升级前的库：users 表已存在，但没有 points 列
db.exec(`
  CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    email TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE UNIQUE INDEX idx_users_email ON users(email);
  INSERT INTO users (username, email) VALUES ('alice', 'alice@example.com');
`);

// 缺陷复现：缺少 points 时，/api/user/me 的查询直接抛 “no such column”
let missingColumn = false;
try {
  db.prepare("SELECT u.points FROM users u WHERE u.id = 1").get();
} catch (err) {
  missingColumn = /no such column: (u\.)?points/i.test(String(err && err.message));
}
assert(missingColumn, "旧库应因缺少 users.points 而查询失败");

// 应用迁移
const migration = readFileSync(new URL("./migrate-points.sql", import.meta.url), "utf8");
db.exec(migration);

// 迁移后：查询正常，默认 0，累加可用，流水表与索引存在
const row = db.prepare("SELECT u.points FROM users u WHERE u.id = 1").get();
assert(row && row.points === 0, "迁移后 users.points 默认应为 0");

db.prepare("UPDATE users SET points = points + 5 WHERE id = 1").run();
const updated = db.prepare("SELECT points FROM users WHERE id = 1").get();
assert(updated && updated.points === 5, "迁移后积分应可累加");

assert(
  db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'points_logs'").get(),
  "迁移后应存在 points_logs 表",
);
assert(
  db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'idx_points_logs_user'").get(),
  "迁移后应存在 idx_points_logs_user 索引",
);

db.close();
console.log("migrate-points: ok");
