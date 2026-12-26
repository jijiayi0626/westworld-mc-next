import { Hono } from "hono";
import type { AppEnv } from "../lib/auth";
import { requireAuth, requireAdmin } from "../lib/auth";
import { ok, fail } from "../lib/http";
import { str } from "../lib/validate";
import { logOp } from "../lib/log";

/**
 * Minecraft 外部数据代理（参考 Lorely-Wiki 的 server 思路，改为 Worker 代理 + 缓存）：
 * - GET /api/mc/server?address=play.example.com&edition=java|bedrock
 *   代理 api.mcstatus.io，30 秒内存缓存 + 并发去重 + 8 秒超时，避免浏览器跨域与第三方限流。
 * - GET /api/mc/skin/:player
 *   代理 mc-heads.net 的玩家皮肤 PNG，校验 PNG 魔数与尺寸，避免前端 canvas 跨域污染。
 */
const app = new Hono<AppEnv>();

interface ServerStatusPayload {
  state: "online" | "offline";
  address: string;
  edition: "java" | "bedrock";
  playersOnline: number;
  playersMax: number;
  version: string;
  motdRaw: string;
  motdClean: string;
  icon: string;
  fetchedAt: number;
}

const CACHE_TTL = 30_000;
const serverCache = new Map<string, { expires: number; payload: ServerStatusPayload }>();
const pending = new Map<string, Promise<ServerStatusPayload>>();

/** 拒绝内网/保留地址，校验域名或 IPv4/IPv6 与端口 */
function normalizeAddress(raw: string): { ok: true; value: string } | { ok: false; message: string } {
  const text = raw.trim().toLowerCase();
  if (!text || text.length > 270) return { ok: false, message: "请输入有效的服务器地址" };
  const m = /^(\[[\da-f:.]+\]|[a-z0-9_.-]+)(?::(\d{1,5}))?$/.exec(text);
  if (!m) return { ok: false, message: "地址格式不正确，可填写域名或域名:端口" };

  let host = m[1] as string;
  const portStr = m[2];
  if (portStr) {
    const port = Number(portStr);
    if (!Number.isInteger(port) || port < 1 || port > 65535) return { ok: false, message: "端口需在 1 至 65535 之间" };
  }

  if (host.startsWith("[")) {
    const inner = host.slice(1, -1);
    if (!inner.includes(":") || inner === "::1" || /^(fe80|fc|fd)/.test(inner) || inner === "::") {
      return { ok: false, message: "不支持查询内网地址" };
    }
  } else if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    const parts = host.split(".").map(Number);
    if (parts.some((n) => n > 255)) return { ok: false, message: "IP 地址无效" };
    const [a, b] = parts as [number, number];
    if (a === 0 || a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || a >= 224) {
      return { ok: false, message: "不支持查询内网地址" };
    }
  } else {
    if (host.length > 253 || host.startsWith(".") || host.endsWith(".")) return { ok: false, message: "域名无效" };
    const labels = host.split(".");
    for (const label of labels) {
      if (!label || label.length > 63 || label.startsWith("-") || label.endsWith("-")) {
        return { ok: false, message: "域名格式无效" };
      }
    }
    // 拒绝 localhost 等无点本机名
    if (labels.length < 2 && host !== "localhost.invalid" && !portStr) {
      // 允许如 "mc" 这类短名？外网必然带点，统一要求带点域名，减少无效上游请求
      return { ok: false, message: "请填写完整域名，如 play.example.com" };
    }
    if (labels[labels.length - 1] === "localhost") return { ok: false, message: "不支持查询内网地址" };
  }

  if (portStr) {
    const n = Number(portStr);
    if (host.startsWith("[")) return { ok: true, value: `${host}:${n}` };
    return { ok: true, value: `${host}:${n}` };
  }
  return { ok: true, value: host };
}

function cleanMotdField(val: unknown): string {
  if (typeof val === "string") return val.slice(0, 300);
  if (Array.isArray(val)) return val.map((v) => String(v ?? "")).join("\n").slice(0, 300);
  return "";
}

async function fetchServerStatus(address: string, edition: "java" | "bedrock"): Promise<ServerStatusPayload> {
  const cacheKey = `${edition}:${address}`;
  const now = Date.now();
  const saved = serverCache.get(cacheKey);
  if (saved && saved.expires > now) return saved.payload;
  const inflight = pending.get(cacheKey);
  if (inflight) return inflight;

  const req = (async () => {
    const query = edition === "java" ? "?query=false" : "";
    const url = `https://api.mcstatus.io/v2/status/${edition}/${address}${query}`;
    const resp = await fetch(url, {
      signal: AbortSignal.timeout(8000),
      headers: { accept: "application/json" },
      cf: { cacheTtl: 25, cacheEverything: true },
    } as RequestInit);
    if (!resp.ok) throw new Error(`上游 HTTP ${resp.status}`);
    const data = (await resp.json()) as {
      online?: boolean;
      players?: { online?: number; max?: number };
      version?: { name_clean?: string; name?: string };
      motd?: { raw?: unknown; clean?: unknown };
      icon?: string;
    };
    const online = data.online === true;
    const ver = (data.version?.name_clean || data.version?.name || "").slice(0, 60);
    const payload: ServerStatusPayload = {
      state: online ? "online" : "offline",
      address,
      edition,
      playersOnline: online ? Number(data.players?.online) || 0 : 0,
      playersMax: online ? Number(data.players?.max) || 0 : 0,
      version: online ? ver : "",
      motdRaw: online ? cleanMotdField(data.motd?.raw) : "",
      motdClean: online ? cleanMotdField(data.motd?.clean) : "",
      icon: online && typeof data.icon === "string" && data.icon.startsWith("data:image/png;base64,") && data.icon.length < 150_000 ? data.icon : "",
      fetchedAt: Date.now(),
    };
    serverCache.set(cacheKey, { expires: Date.now() + CACHE_TTL, payload });
    if (serverCache.size > 300) {
      const oldest = serverCache.keys().next().value;
      if (oldest) serverCache.delete(oldest);
    }
    return payload;
  })().finally(() => {
    pending.delete(cacheKey);
  });

  pending.set(cacheKey, req);
  return req;
}

app.get("/server", async (c) => {
  const parsed = normalizeAddress(String(c.req.query("address") || ""));
  if (!parsed.ok) return fail(parsed.message, 400);
  const editionRaw = String(c.req.query("edition") || "java");
  const edition: "java" | "bedrock" = editionRaw === "bedrock" ? "bedrock" : "java";
  try {
    const payload = await fetchServerStatus(parsed.value, edition);
    return ok(payload, 200, { "Cache-Control": "public, max-age=20" });
  } catch (err) {
    console.error("[mc] status query failed:", err instanceof Error ? err.message : err);
    return fail("查询超时或状态服务暂不可用，请稍后重试", 502);
  }
});

app.get("/skin/:player", async (c) => {
  const player = String(c.req.param("player") || "");
  if (!/^([A-Za-z0-9_]{3,16}|[0-9a-fA-F]{32}|[0-9a-fA-F-]{36})$/.test(player)) {
    return fail("玩家 ID 格式无效（3–16 位字母数字下划线）", 400);
  }
  try {
    const resp = await fetch(`https://mc-heads.net/skin/${encodeURIComponent(player)}`, {
      signal: AbortSignal.timeout(8000),
      cf: { cacheTtl: 86400, cacheEverything: true },
    } as RequestInit);
    if (!resp.ok) return fail("未找到该玩家的皮肤（请确认是正版游戏 ID）", 404);
    const buf = await resp.arrayBuffer();
    if (buf.byteLength < 68 || buf.byteLength > 128 * 1024) return fail("皮肤文件尺寸异常", 502);
    const head = new Uint8Array(buf.slice(0, 8));
    const pngMagic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    if (!pngMagic.every((b, i) => head[i] === b)) return fail("上游返回的文件不是 PNG", 502);
    return new Response(buf, {
      headers: {
        "Content-Type": "image/png",
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "public, max-age=86400, s-maxage=86400",
      },
    });
  } catch (err) {
    console.error("[mc] skin fetch failed:", err instanceof Error ? err.message : err);
    return fail("获取皮肤超时，请稍后重试", 502);
  }
});

// —— 物品与配方百科（后台可编辑，公开读取） ——

const MC_WIKI_KEY = "mc_wiki";
const ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const MAT_RE = /^[a-zA-Z0-9_.:-]{1,80}$/;

function cleanStrList(v: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const x of v) {
    if (typeof x !== "string") continue;
    const t = x.trim().slice(0, maxLen);
    if (t) out.push(t);
    if (out.length >= maxItems) break;
  }
  return out;
}

function cleanMat(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return MAT_RE.test(t) ? t : null;
}

function sanitizeWikiRecipe(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const type = r.type === "furnace" || r.type === "brewing" || r.type === "smithing" || r.type === "stonecutting" ? r.type : undefined;
  const count = Math.min(64, Math.max(1, Math.round(Number(r.count) || 1)));
  const result = cleanMat(r.result);
  const out: Record<string, unknown> = { count };
  if (result) out.result = result;
  if (type) {
    out.type = type;
    if (type === "furnace") {
      out.input = cleanMat(r.input);
      out.fuel = cleanMat(r.fuel);
    } else if (type === "stonecutting") {
      out.input = cleanMat(r.input);
    } else if (type === "smithing") {
      out.template = cleanMat(r.template);
      out.base = cleanMat(r.base);
      out.addition = cleanMat(r.addition);
    } else if (type === "brewing") {
      out.fuel = cleanMat(r.fuel);
      out.ingredient = cleanMat(r.ingredient);
      out.base = cleanMat(r.base);
    }
    return out;
  }
  if (Array.isArray(r.grid)) {
    const rows = r.grid.slice(0, 3).map((row) => {
      const arr = Array.isArray(row) ? row.slice(0, 3).map(cleanMat) : [];
      return arr;
    });
    if (rows.length === 2) out.grid = rows.map((row) => [row[0] ?? null, row[1] ?? null]);
    else out.grid = [0, 1, 2].map((i) => rows[i]?.length ? [0, 1, 2].map((j) => rows[i][j] ?? null) : [null, null, null]);
  } else {
    out.ingredients = cleanStrList(r.ingredients, 9, 80).filter((s) => MAT_RE.test(s));
  }
  return out;
}

function sanitizeWikiItems(rawItems: unknown): { ok: true; items: Record<string, unknown>[] } | { ok: false; message: string } {
  if (!Array.isArray(rawItems) || rawItems.length < 1 || rawItems.length > 200) {
    return { ok: false, message: "物品数量需在 1 至 200 个之间" };
  }
  const seen = new Set<string>();
  const items: Record<string, unknown>[] = [];
  const cats = new Set(["blocks", "items", "equipment"]);
  for (const entry of rawItems) {
    if (!entry || typeof entry !== "object") return { ok: false, message: "物品格式不正确" };
    const it = entry as Record<string, unknown>;
    const id = String(it.id || "").trim();
    if (!ID_RE.test(id)) return { ok: false, message: `物品 ID「${id || "空"}」无效：仅限英文、数字、下划线、连字符` };
    if (seen.has(id)) return { ok: false, message: `物品 ID 重复：${id}` };
    seen.add(id);
    const name = str(it.name, 60).trim();
    if (!name) return { ok: false, message: `物品 ${id} 的名称不能为空` };
    const category = cats.has(String(it.category)) ? String(it.category) : "items";
    const stats: Record<string, string> = {};
    if (it.stats && typeof it.stats === "object" && !Array.isArray(it.stats)) {
      for (const [k, v] of Object.entries(it.stats as Record<string, unknown>).slice(0, 30)) {
        const key = k.trim().slice(0, 40);
        if (key && (typeof v === "string" || typeof v === "number")) stats[key] = String(v).slice(0, 80);
      }
    }
    const recipes = Array.isArray(it.recipes)
      ? it.recipes.slice(0, 40).map(sanitizeWikiRecipe).filter(Boolean)
      : [];
    items.push({
      id,
      name,
      icon: str(it.icon, 300).trim() || "/mc-sprites/grass-block.png",
      category,
      rarity: str(it.rarity, 40).trim(),
      summary: str(it.summary, 600).trim(),
      tags: cleanStrList(it.tags, 16, 30),
      stats,
      enchantments: cleanStrList(it.enchantments, 20, 60),
      lore: cleanStrList(it.lore, 20, 200),
      recipes,
    });
  }
  return { ok: true, items };
}

app.get("/wiki", async (c) => {
  const row = await c.env.DB.prepare("SELECT value FROM site_settings WHERE key = 'mc_wiki'").first<{ value: string }>();
  if (!row?.value) return ok(null, 200, { "Cache-Control": "public, max-age=15" });
  try {
    return ok(JSON.parse(row.value), 200, { "Cache-Control": "public, max-age=15" });
  } catch {
    return ok(null);
  }
});

app.post("/admin/wiki", requireAuth, requireAdmin, async (c) => {
  const body = await c.req.json().catch(() => ({}));
  if (body?.reset === true) {
    await c.env.DB.prepare("DELETE FROM site_settings WHERE key = ?").bind(MC_WIKI_KEY).run();
    await logOp(c.env.DB, c, c.get("user")!.id, "mc_wiki_reset", "恢复内置百科物品库");
    return ok({ reset: true });
  }
  const parsed = sanitizeWikiItems(body?.items);
  if (!parsed.ok) return fail(parsed.message, 400);
  const gather: Record<string, string> = {};
  if (body.gather && typeof body.gather === "object" && !Array.isArray(body.gather)) {
    for (const [k, v] of Object.entries(body.gather as Record<string, unknown>).slice(0, 200)) {
      const key = k.trim();
      const val = typeof v === "string" ? v.trim().slice(0, 600) : "";
      if (ID_RE.test(key) && val) gather[key] = val;
    }
  }
  const payload = { items: parsed.items, gather };
  const raw = JSON.stringify(payload);
  if (raw.length > 900_000) return fail("百科数据过大，请控制在 200 个物品以内", 400);
  await c.env.DB.prepare(
    `INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
  )
    .bind(MC_WIKI_KEY, raw)
    .run();
  await logOp(c.env.DB, c, c.get("user")!.id, "mc_wiki_update", `更新百科物品 ${parsed.items.length} 个`);
  return ok({ saved: true, count: parsed.items.length });
});

export default app;
