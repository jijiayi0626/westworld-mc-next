import { Hono } from "hono";
import type { AppEnv } from "../lib/auth";
import { requireAuth, requireAdmin } from "../lib/auth";
import { ok, fail } from "../lib/http";

const app = new Hono<AppEnv>();

/** 巡检探测结果 */
interface ProbeResult {
  status: string;
  players_online: number;
  max_players: number;
  version: string;
  motd: string;
  source: string;
  /** 在线玩家名单：只有探测源返回 sample / list 时才非空 */
  players: string[];
}

/** 统一清洗探测源返回的玩家名单（字符串 "无" / 数组 / [{name}] 都兼容） */
function parsePlayerNames(input: unknown): string[] {
  if (Array.isArray(input)) {
    return input
      .map((v) =>
        typeof v === "string" ? v : v && typeof v === "object" ? String((v as { name?: string }).name || "") : "",
      )
      .map((v) => v.trim())
      .filter(Boolean)
      .slice(0, 60);
  }
  if (typeof input === "string") {
    const text = input.trim();
    if (!text || text === "无" || text.toLowerCase() === "none") return [];
    return text
      .split(/[,，\s]+/)
      .map((v) => v.trim())
      .filter(Boolean)
      .slice(0, 60);
  }
  return [];
}

/** 兼容旧库：补上 players_list 列与采样表（失败不阻断巡检） */
async function ensureMonitorColumns(db: D1Database): Promise<void> {
  try {
    const info = await db.prepare("PRAGMA table_info(game_servers)").all<{ name: string }>();
    const names = new Set((info.results ?? []).map((r) => String(r.name)));
    if (!names.has("players_list")) {
      await db.prepare("ALTER TABLE game_servers ADD COLUMN players_list TEXT DEFAULT '[]'").run();
    }
  } catch {
    /* 迁移失败时仅显示人数 */
  }
  try {
    await db
      .prepare(
        `CREATE TABLE IF NOT EXISTS server_samples (
           id INTEGER PRIMARY KEY AUTOINCREMENT,
           server_id INTEGER NOT NULL,
           players INTEGER NOT NULL DEFAULT 0,
           max_players INTEGER NOT NULL DEFAULT 0,
           status TEXT NOT NULL DEFAULT 'offline',
           created_at TEXT NOT NULL DEFAULT (datetime('now'))
         )`,
      )
      .run();
    await db
      .prepare(
        "CREATE INDEX IF NOT EXISTS idx_server_samples_server_time ON server_samples(server_id, created_at)",
      )
      .run();
  } catch {
    /* 采样表创建失败不影响状态展示 */
  }
}

/** 写入在线人数采样：同一服务器 10 分钟内只记一条，避免公开接口把 D1 写爆 */
async function recordSample(
  db: D1Database,
  serverId: number,
  players: number,
  maxPlayers: number,
  status: string,
): Promise<void> {
  try {
    await db
      .prepare(
        `INSERT INTO server_samples (server_id, players, max_players, status)
         SELECT ?, ?, ?, ?
         WHERE NOT EXISTS (
           SELECT 1 FROM server_samples
           WHERE server_id = ? AND created_at > datetime('now', '-10 minutes')
         )`,
      )
      .bind(serverId, players, maxPlayers, status, serverId)
      .run();
  } catch {
    /* 采样失败不影响状态返回 */
  }
}

/**
 * 探测单个服务器，返回最新状态（探测失败返回 null）。
 * 优先使用 MineBBS /api/status（JSON 含 MOTD 纯文本，国内可达），失败回退 mcsrvstat.us。
 */
async function probeServer(
  host: string,
  port: number,
  db?: D1Database,
): Promise<ProbeResult | null> {
  const address = port === 25565 ? host : `${host}:${port}`;

  // 1) MineBBS MOTD API（可经 site_settings.motd_api_base 覆盖）
  const base = db ? await getMotdApiBase(db) : "https://motd.minebbs.com";
  try {
    const resp = await fetch(`${base}/api/status?host=${encodeURIComponent(address)}&stype=auto`, {
      signal: AbortSignal.timeout(8000),
    });
    if (resp.ok) {
      const data = (await resp.json()) as {
        status?: string;
        pureMotd?: string;
        motd?: { text?: string };
        version?: string;
        players?: { online?: number; max?: number; list?: unknown; sample?: unknown };
      };
      if (data && typeof data.status === "string") {
        const online = data.status !== "offline";
        return {
          status: online ? "online" : "offline",
          players_online: online ? Number(data.players?.online) || 0 : 0,
          max_players: online ? Number(data.players?.max) || 0 : 0,
          version: online ? String(data.version ?? "").slice(0, 50) : "",
          motd: online ? String(data.pureMotd ?? data.motd?.text ?? "").slice(0, 300) : "",
          source: "minebbs",
          players: online ? parsePlayerNames(data.players?.list ?? data.players?.sample) : [],
        };
      }
    }
  } catch {
    /* 回退到 mcsrvstat */
  }

  // 2) 回退：mcsrvstat.us 公开 API
  try {
    const resp = await fetch(`https://api.mcsrvstat.us/3/${encodeURIComponent(address)}`);
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      online?: boolean;
      players?: { online?: number; max?: number; list?: unknown };
      version?: string;
      motd?: { clean?: string[] };
    };
    if (!data.online) {
      return { status: "offline", players_online: 0, max_players: 0, version: "", motd: "", source: "mcsrvstat", players: [] };
    }
    return {
      status: "online",
      players_online: data.players?.online ?? 0,
      max_players: data.players?.max ?? 0,
      version: (data.version ?? "").slice(0, 50),
      motd: (data.motd?.clean ?? []).join(" ").slice(0, 300),
      source: "mcsrvstat",
      players: parsePlayerNames(data.players?.list),
    };
  } catch {
    return null;
  }
}

/** 巡检所有服务器（写回 game_servers）。供管理端「立即巡检」与定时任务（scheduled）复用 */
export async function checkAllServers(db: D1Database): Promise<number> {
  await ensureMonitorColumns(db);
  const { results } = await db
    .prepare("SELECT id, server_name, host, port FROM game_servers ORDER BY id ASC")
    .all();
  const servers = results as { id: number; server_name: string; host: string; port: number }[];

  for (const s of servers) {
    const probed = await probeServer(s.host, s.port, db);
    const status = probed?.status ?? "offline";
    const playersOnline = probed?.players_online ?? 0;
    const maxPlayers = probed?.max_players ?? 0;
    const version = probed?.version ?? "";
    const motd = probed?.motd ?? "";
    const playersList = JSON.stringify(probed?.players ?? []);
    await db
      .prepare(
        `UPDATE game_servers
         SET status = ?, players_online = ?, max_players = ?, version = ?, motd = ?, players_list = ?, last_check = datetime('now')
         WHERE id = ?`,
      )
      .bind(status, playersOnline, maxPlayers, version, motd, playersList, s.id)
      .run();
    await recordSample(db, s.id, playersOnline, maxPlayers, status);
  }
  return servers.length;
}

// 服务器状态查询（公开只读）
// 若 last_check 超过 2 分钟则同步重新探测一次，保证 Hero/导航显示真实在线人数；
// 探测失败时回退库内旧值。
app.get("/status", async (c) => {
  await ensureMonitorColumns(c.env.DB);
  const { results } = await c.env.DB.prepare(
    "SELECT id, server_name, host, port, game, version, status, players_online, max_players, motd, players_list, last_check FROM game_servers ORDER BY id ASC",
  ).all();
  const servers = results as {
    id: number;
    host: string;
    port: number;
    players_list: string | null;
    last_check: string | null;
  }[];

  const withPlayers = (rows: Record<string, unknown>[]) =>
    rows.map((row) => {
      let players: string[] = [];
      try {
        players = parsePlayerNames(JSON.parse(String(row.players_list || "[]")));
      } catch {
        players = [];
      }
      return { ...row, players };
    });

  const now = Date.now();
  const stale = (row: { last_check: string | null }) => {
    if (!row.last_check) return true;
    const t = new Date(row.last_check.replace(" ", "T") + "Z").getTime();
    return Number.isNaN(t) || now - t > 120_000;
  };

  if (servers.some(stale)) {
    for (const s of servers) {
      if (!stale(s)) continue;
      const probed = await probeServer(s.host, s.port, c.env.DB);
      if (!probed) {
        // 探测失败也刷新 last_check，避免公开接口被反复触发外呼放大
        await c.env.DB.prepare("UPDATE game_servers SET last_check = datetime('now') WHERE id = ?")
          .bind(s.id)
          .run();
        continue;
      }
      await c.env.DB.prepare(
        `UPDATE game_servers
         SET status = ?, players_online = ?, max_players = ?, version = ?, motd = ?, players_list = ?, last_check = datetime('now')
         WHERE id = ?`,
      )
        .bind(
          probed.status,
          probed.players_online,
          probed.max_players,
          probed.version,
          probed.motd,
          JSON.stringify(probed.players),
          s.id,
        )
        .run();
    }
    // 重新读取最新
    const { results: fresh } = await c.env.DB.prepare(
      "SELECT id, server_name, host, port, game, version, status, players_online, max_players, motd, players_list, last_check FROM game_servers ORDER BY id ASC",
    ).all();
    return ok(await withSamples(c.env.DB, withPlayers(fresh as Record<string, unknown>[])));
  }

  return ok(await withSamples(c.env.DB, withPlayers(results as Record<string, unknown>[])));
});

/** 返回前顺手记一条采样（10 分钟内去重），让趋势图在没有定时任务时也能积累数据 */
async function withSamples(
  db: D1Database,
  rows: (Record<string, unknown> & { players?: string[] })[],
): Promise<(Record<string, unknown> & { players?: string[] })[]> {
  for (const row of rows) {
    await recordSample(
      db,
      Number(row.id),
      Number(row.players_online) || 0,
      Number(row.max_players) || 0,
      String(row.status || "offline"),
    );
  }
  return rows;
}

/** 在线人数趋势：默认最近 24 小时，最多 168 小时 */
app.get("/history", async (c) => {
  await ensureMonitorColumns(c.env.DB);
  const hoursRaw = Number(c.req.query("hours"));
  const hours = Math.min(Math.max(Number.isFinite(hoursRaw) ? hoursRaw : 24, 1), 168);
  const serverId = Number(c.req.query("server_id")) || 0;
  const since = `-${hours} hours`;
  try {
    const stmt = serverId
      ? c.env.DB.prepare(
          `SELECT server_id, players, max_players, status, created_at FROM server_samples
           WHERE created_at >= datetime('now', ?) AND server_id = ?
           ORDER BY created_at ASC LIMIT 4000`,
        ).bind(since, serverId)
      : c.env.DB.prepare(
          `SELECT server_id, players, max_players, status, created_at FROM server_samples
           WHERE created_at >= datetime('now', ?)
           ORDER BY created_at ASC LIMIT 4000`,
        ).bind(since);
    const { results } = await stmt.all();
    return ok({ hours, samples: results });
  } catch {
    return ok({ hours, samples: [] });
  }
});

/** MOTD 查询源（可用 site_settings 键 motd_api_base 覆盖，默认 MineBBS 公开接口） */
async function getMotdApiBase(db: D1Database): Promise<string> {
  try {
    const row = await db.prepare("SELECT value FROM site_settings WHERE key = 'motd_api_base'").first<{ value: string }>();
    if (row?.value) return row.value.replace(/\/+$/, "");
  } catch {
    /* 用默认 */
  }
  return "https://motd.minebbs.com";
}

// MOTD 查询（公开只读）：代理外部 MOTD API（MineBBS /api/status），避免浏览器跨域
// 返回 { status, type, motd, icon, version, players: { online, max } }
app.get("/motd", async (c) => {
  const host = String(c.req.query("host") || "").trim().slice(0, 120);
  if (!host || !/^[a-zA-Z0-9.\-_:]+$/.test(host)) return fail("请输入有效的服务器地址", 400);
  const stypeRaw = String(c.req.query("stype") || "auto");
  const stype = ["auto", "je", "be"].includes(stypeRaw) ? stypeRaw : "auto";

  const base = await getMotdApiBase(c.env.DB);
  try {
    const resp = await fetch(`${base}/api/status?host=${encodeURIComponent(host)}&stype=${stype}`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) return fail(`MOTD 查询失败（上游 HTTP ${resp.status}）`, 502);
    const data = (await resp.json()) as {
      status?: string;
      type?: string;
      pureMotd?: string;
      motd?: { text?: string };
      icon?: string;
      version?: string;
      players?: { online?: number; max?: number };
    };
    const online = data.status !== "offline";
    const motdText = online ? String(data.pureMotd ?? data.motd?.text ?? "") : "";
    return ok({
      status: online ? "online" : "offline",
      type: String(data.type ?? "").slice(0, 20),
      motd: motdText.slice(0, 500),
      icon: online && typeof data.icon === "string" && data.icon.startsWith("data:image") ? data.icon : "",
      version: online ? String(data.version ?? "").slice(0, 60) : "",
      players: { online: Number(data.players?.online) || 0, max: Number(data.players?.max) || 0 },
    });
  } catch {
    return fail("MOTD 查询超时或上游不可用", 502);
  }
});

// —— 管理接口：更新服务器状态 & RCON 触发巡检 ——

app.use("/admin/*", requireAuth, requireAdmin);

// 手动更新（通常在 worker 内定时/触发时调用）；这里提供管理入口
app.post("/admin/update", async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const id = Number(body.id) || 1;
  const playersOnline = Number(body.players_online) || 0;
  const maxPlayers = Number(body.max_players) || 0;
  const status = body.status === "offline" ? "offline" : "online";
  const version = String(body.version || "").slice(0, 50);

  await c.env.DB.prepare(
    `UPDATE game_servers SET players_online = ?, max_players = ?, status = ?, version = ?, last_check = datetime('now') WHERE id = ?`,
  )
    .bind(playersOnline, maxPlayers, status, version, id)
    .run();
  return ok({ updated: true });
});

// 触发一次巡检（通过 mcsrvstat 公开 API 真实探测各服务器）
app.post("/admin/check", async (c) => {
  const total = await checkAllServers(c.env.DB);
  return ok({ checked: true, total });
});

export default app;