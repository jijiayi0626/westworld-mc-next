import { Hono } from "hono";
import type { AppEnv } from "../lib/auth";
import { ok } from "../lib/http";

const app = new Hono<AppEnv>();

/** 去掉 LIKE 通配符，避免用户输入 % / _ 把整表扫出来 */
function likeTerm(raw: string): string {
  return `%${raw.replace(/[%_\\]/g, "")}%`;
}

// 全站搜索（公开只读）：帖子 + 用户，各取前 8 条
app.get("/", async (c) => {
  const q = String(c.req.query("q") || "").trim().slice(0, 40);
  if (!q) return ok({ posts: [], users: [] });
  const term = likeTerm(q);

  let posts: Record<string, unknown>[] = [];
  let users: Record<string, unknown>[] = [];

  // 论坛帖子在独立社区库 FORUM_DB（未绑定时才回落主库），用户资料始终在主库
  const forumDb = c.env.FORUM_DB ?? c.env.DB;
  try {
    const { results } = await forumDb
      .prepare(
        `SELECT id, title, board, author_name, created_at
         FROM forum_posts
         WHERE title LIKE ? OR content LIKE ?
         ORDER BY id DESC
         LIMIT 8`,
      )
      .bind(term, term)
      .all<Record<string, unknown>>();
    posts = results ?? [];
  } catch {
    /* 论坛表尚未创建时返回空 */
  }

  try {
    const { results } = await c.env.DB.prepare(
      `SELECT id, username, avatar, mc_username
       FROM users
       WHERE username LIKE ? OR mc_username LIKE ?
       ORDER BY id ASC
       LIMIT 8`,
    )
      .bind(term, term)
      .all<Record<string, unknown>>();
    users = results ?? [];
  } catch {
    /* 用户表异常时返回空 */
  }

  return ok({ posts, users });
});

export default app;
