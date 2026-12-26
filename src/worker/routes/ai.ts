import { Hono } from "hono";
import type { AppEnv } from "../lib/auth";
import { requireAuth, requireAdmin } from "../lib/auth";
import { ok, fail } from "../lib/http";
import { str } from "../lib/validate";
import { logOp } from "../lib/log";
import {
  buildChatRequest,
  describeUpstreamError,
  estimateTokens,
  fetchUpstreamModels,
  normalizeModelList,
  normalizeTemplate,
  parseChatResponse,
  readChatStream,
  resolveTemplateOrder,
  validateUpstreamBaseUrl,
  type AiApiTemplate,
  type ConcreteTemplate,
} from "../lib/ai-protocol";

const app = new Hono<AppEnv>();

export interface AiConfig {
  enabled: boolean;
  api_key: string;
  base_url: string;
  model: string;
  models: string[];
  template: AiApiTemplate;
  daily_limit: number;
}

const DEFAULT_AI: AiConfig = {
  enabled: false,
  api_key: "",
  base_url: "https://api.openai.com/v1",
  model: "gpt-4o-mini",
  models: ["gpt-4o-mini"],
  template: "auto",
  daily_limit: 5,
};

/** 读取纯全局 AI 配置（site_settings.ai_config，不受当前选中模板覆盖）。
 *  用于全局设置表单的读取/保存、全局草稿测试与 aiComplete 的全局候选，避免模板值反向污染全局配置。 */
export async function loadRawAiConfig(db: D1Database, env: AppEnv["Bindings"]): Promise<AiConfig> {
  const row = await db.prepare("SELECT value FROM site_settings WHERE key = 'ai_config'").first<{ value: string }>();
  let cfg: AiConfig = { ...DEFAULT_AI };
  if (row) {
    try {
      cfg = { ...DEFAULT_AI, ...(JSON.parse(row.value) as Partial<AiConfig>) };
    } catch {
      /* 忽略损坏配置 */
    }
  }
  // 环境变量作为回退：DB 未显式配置 enabled 时用 env 开关
  if (env.AI_ENABLED === "true" && !row) cfg.enabled = true;
  const envKey = env.AI_API_KEY ? String(env.AI_API_KEY) : "";
  const envBase = env.AI_BASE_URL ? String(env.AI_BASE_URL) : "";
  const envModel = env.AI_MODEL ? String(env.AI_MODEL) : "";
  if (envKey) cfg.api_key = cfg.api_key || envKey;
  if (envBase) cfg.base_url = cfg.base_url || envBase;
  if (envModel) cfg.model = cfg.model || envModel;
  cfg.model = str(cfg.model, 120).trim() || DEFAULT_AI.model;
  cfg.models = normalizeModelList(cfg.models, cfg.model, 20);
  cfg.template = normalizeTemplate(cfg.template);
  return cfg;
}

/** 读取当前生效的 AI 配置：全局配置基础上，若选中了当前接口模板（ai_active_provider），用模板的端点/模型/密钥/协议覆盖。
 *  注意：不要把这个返回值写回 ai_config，写全局配置请用 loadRawAiConfig。 */
export async function loadAiConfig(db: D1Database, env: AppEnv["Bindings"]): Promise<AiConfig> {
  const cfg = await loadRawAiConfig(db, env);
  try {
    const [activeRow, listRow] = await Promise.all([
      db.prepare("SELECT value FROM site_settings WHERE key = 'ai_active_provider'").first<{ value: string }>(),
      db.prepare("SELECT value FROM site_settings WHERE key = 'ai_providers'").first<{ value: string }>(),
    ]);
    if (activeRow?.value && listRow?.value) {
      const providers = JSON.parse(listRow.value) as AiProvider[];
      const p = Array.isArray(providers) ? providers.find((x) => x && x.id === activeRow.value) : undefined;
      if (p) {
        if (p.base_url) cfg.base_url = p.base_url;
        if (p.model) cfg.model = p.model;
        if (p.api_key) cfg.api_key = p.api_key;
        cfg.template = normalizeTemplate(p.template);
        cfg.models = normalizeModelList(p.models, p.model || cfg.model, 20);
      }
    }
  } catch {
    /* 模板配置损坏时按通用配置走 */
  }
  return cfg;
}

/** 密钥尾号提示，便于用户识别失败请求到底用了哪一把 Key */
function keyTail(key: string): string {
  return key ? key.slice(-4) : "空";
}

// —— 多场景 AI ——

export interface AiScenario {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  system_prompt: string;
  temperature: number;
  max_tokens: number;
}

/** 内置场景：提示词与参数均可在后台修改，未保存时使用这里的默认值 */
export const DEFAULT_AI_SCENARIOS: AiScenario[] = [
  {
    id: "chat",
    name: "玩家助手",
    description: "用户中心 AI 助手的多轮对话，回答玩法、申请、规则等问题。",
    enabled: true,
    system_prompt:
      "你是西域之光 Minecraft 服务器的人工智能助手，回答服务器的玩法、申请、规则、商城等问题。保持简洁友好；不确定的信息不要编造，建议用户提交工单。",
    temperature: 0.7,
    max_tokens: 900,
  },
  {
    id: "ticket_summary",
    name: "工单摘要",
    description: "把较长的工单对话压缩成管理员可快速浏览的处理摘要。",
    enabled: true,
    system_prompt:
      "你是客服工单摘要助手。阅读工单标题、分类和对话，用中文输出 3-5 条要点：用户诉求、已提供的信息、已尝试的操作、待办事项、潜在风险。只依据原文，不要编造；不要输出客套话。",
    temperature: 0.2,
    max_tokens: 700,
  },
  {
    id: "application_review",
    name: "入服预审",
    description: "对入服申请做辅助预审，给出建议与风险点，最终决定仍由管理员做出。",
    enabled: true,
    system_prompt:
      "你是 Minecraft 服务器入服审核助手。根据申请人的游戏名、版本、来源渠道和自我介绍，用中文输出：1) 建议（通过/拒绝/需补充）；2) 理由与风险点；3) 一段可直接发给申请人的礼貌备注。不要替管理员做最终决定，不要编造申请中没有的信息。",
    temperature: 0.3,
    max_tokens: 700,
  },
  {
    id: "reply_draft",
    name: "回复草稿",
    description: "根据工单对话为管理员起草一条可直接发送的回复。",
    enabled: true,
    system_prompt:
      "你是西域之光服务器的客服。根据工单对话写一条中文回复草稿：先回应用户的核心问题，再给出清晰可执行的下一步；语气友好、简洁，不要承诺无法确认的时间或补偿。只输出回复正文。",
    temperature: 0.5,
    max_tokens: 800,
  },
];

/**
 * 部分第三方模型会自带人格名/署名（例如 MacDonald）。
 * 统一追加身份约束，并在输出与历史回灌时清洗，保证前台只出现站点自己的助手身份。
 */
const AI_IDENTITY_GUARD = [
  "",
  "【身份约束】",
  "你只以“西域之光 AI 助手”的身份回答，禁止扮演、自称或提及其他任何角色、模型、人格或厂商（包括但不限于 MacDonald、Claude、ChatGPT、GPT、Qwen、DeepSeek、Gemini、Llama）。",
  "不要在回复开头或结尾添加任何署名、落款、模型名，也不要写“我是 xxx”式的自我介绍。",
].join("\n");

const PERSONA_ALIASES = [
  "MacDonald", "Macdonald", "macdonald", "McDonald", "McDonalds",
  "Claude", "ChatGPT", "GPT-4o", "GPT-4", "GPT-3.5", "OpenAI",
  "Qwen", "DeepSeek", "Gemini", "Llama", "Copilot", "Gemma", "Mistral", "Grok",
  "麦当劳", "麦当劳叔叔", "麦当当", "通义千问", "文心一言", "豆包", "Kimi", "智谱清言",
];
const PERSONA_ALT = PERSONA_ALIASES.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
const PERSONA_ONLY_RE = new RegExp(
  `^(?:[\\s>*_\\-—–|【】\\[\\]()（）]+)?(?:${PERSONA_ALT})(?:[\\s>*_\\-—–|【】\\[\\]()（）]+)?$`,
  "i",
);
const PERSONA_TRAIL_RE = new RegExp(`\\s*(?:——|--|—|–|\\|)\\s*(?:${PERSONA_ALT})\\s*$`, "i");
const PERSONA_LEAD_RE = new RegExp(`^\\s*(?:【\\s*)?(?:${PERSONA_ALT})(?:\\s*】)?\\s*[:：]\\s*`, "i");
const PERSONA_SELF_RE = new RegExp(`(?:我是|我叫|这里是)\\s*(?:${PERSONA_ALT})\\s*[，,。.!！:：]?`, "gi");
const PERSONA_PAREN_RE = new RegExp(`[（(]\\s*(?:${PERSONA_ALT})\\s*[）)]`, "gi");

/** 清理整行署名、行尾落款、行首名字、括号署名与“我是 xxx” */
export function sanitizeAiText(input: string): string {
  if (!input) return input;
  // 部分中转网关会在回复正文前注入一行 "TITLE: xxx" 标题，予以剥离
  const withoutTitle = input.replace(/\r\n/g, "\n").replace(/^\s*TITLE:[^\n]*(?:\n{2,}|\n|$)/i, "");
  const kept: string[] = [];
  for (const line of withoutTitle.split("\n")) {
    const trimmed = line.trim();
    if (trimmed && PERSONA_ONLY_RE.test(trimmed)) continue;
    kept.push(
      line
        .replace(PERSONA_TRAIL_RE, "")
        .replace(PERSONA_LEAD_RE, "")
        .replace(PERSONA_PAREN_RE, "")
        .replace(PERSONA_SELF_RE, ""),
    );
  }
  return kept.join("\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

function clamp(n: unknown, min: number, max: number, fallback: number): number {
  const v = Number(n);
  if (!Number.isFinite(v)) return fallback;
  return Math.min(max, Math.max(min, v));
}

/** 读取场景配置：以默认场景为骨架，合并数据库中的自定义提示词与参数 */
export async function loadAiScenarios(db: D1Database): Promise<AiScenario[]> {
  let stored: Partial<AiScenario>[] = [];
  try {
    const row = await db
      .prepare("SELECT value FROM site_settings WHERE key = 'ai_scenarios'")
      .first<{ value: string }>();
    if (row?.value) {
      const parsed = JSON.parse(row.value);
      if (Array.isArray(parsed)) stored = parsed as Partial<AiScenario>[];
    }
  } catch {
    /* 配置损坏时回退默认值 */
  }
  return DEFAULT_AI_SCENARIOS.map((def) => {
    const s = stored.find((x) => x && x.id === def.id);
    if (!s) return { ...def };
    return {
      ...def,
      enabled: typeof s.enabled === "boolean" ? s.enabled : def.enabled,
      system_prompt:
        typeof s.system_prompt === "string" && s.system_prompt.trim()
          ? s.system_prompt.trim().slice(0, 4000)
          : def.system_prompt,
      temperature: clamp(s.temperature, 0, 2, def.temperature),
      max_tokens: Math.round(clamp(s.max_tokens, 64, 4096, def.max_tokens)),
    };
  });
}

export interface AiCompleteResult {
  ok: boolean;
  text: string;
  message?: string;
  model?: string;
  template?: string;
  provider?: string;
}

interface AiTarget {
  id: string;
  name: string;
  base_url: string;
  model: string;
  models: string[];
  api_key: string;
  template: AiApiTemplate;
}

/** 单次上游非流式调用（带协议解析与 HTTP 状态返回，便于决定是否跨协议重试） */
async function runChatAttempt(
  target: AiTarget,
  model: string,
  concrete: ConcreteTemplate,
  systemPrompt: string,
  turns: { role: string; content: string }[],
  temperature: number,
  maxTokens: number,
  timeoutMs = 45_000,
): Promise<{ ok: boolean; text: string; outputTokens: number | null; status: number; error: string }> {
  const doFetch = async (budget: number) => {
    const spec = buildChatRequest({
      baseUrl: target.base_url,
      apiKey: target.api_key,
      model,
      template: concrete,
      systemPrompt,
      messages: turns,
      temperature,
      maxTokens: budget,
      stream: false,
    });
    const resp = await fetch(spec.url, {
      method: "POST",
      headers: spec.headers,
      body: JSON.stringify(spec.body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!resp.ok) {
      return { ok: false as const, text: "", outputTokens: null, status: resp.status, error: await describeUpstreamError(resp) };
    }
    const data = await resp.json();
    const parsed = parseChatResponse(data, concrete);
    return {
      ok: true as const,
      text: parsed.text,
      outputTokens: parsed.outputTokens,
      finishReason: parsed.finishReason,
      reasoning: parsed.reasoning,
      budget,
      status: 200,
      error: "",
    };
  };
  try {
    let r = await doFetch(maxTokens);
    // 推理模型可能把首轮 token 预算全部耗在思考上导致正文为空：自动放大预算重试一次
    if (r.ok && !r.text.trim() && (r.finishReason === "length" || r.finishReason === "max_tokens") && maxTokens < 2048) {
      r = await doFetch(Math.min(4096, maxTokens * 4));
    }
    return r;
  } catch (e) {
    const msg = e instanceof Error && e.name === "TimeoutError" ? "AI 请求超时" : e instanceof Error ? e.message : "AI 请求失败";
    return { ok: false, text: "", outputTokens: null, status: 0, error: msg };
  }
}

/**
 * 通用补全：自动切换接口协议模板（OpenAI / Anthropic / Gemini）并在多个接口、多个模型之间故障转移。
 * 不处理每日限额（由调用方决定），失败时返回可读错误而不是抛异常。
 * options.model 指定模型时，优先在配置了该模型的接口模板之间尝试该模型。
 */
export async function aiComplete(
  db: D1Database,
  env: AppEnv["Bindings"],
  scenarioId: string,
  messages: { role: string; content: string }[],
  options?: { force?: boolean; model?: string },
): Promise<AiCompleteResult> {
  const cfg = await loadRawAiConfig(db, env);
  if (!cfg.enabled && !options?.force) {
    return { ok: false, text: "", message: "AI 功能未启用，请先在「AI 管理」中开启总开关" };
  }
  const scenarios = await loadAiScenarios(db);
  const scenario = scenarios.find((s) => s.id === scenarioId);
  if (!scenario) {
    return { ok: false, text: "", message: `未知的 AI 场景：${scenarioId}` };
  }
  if (!scenario.enabled && !options?.force) {
    return { ok: false, text: "", message: `场景「${scenario.name}」已停用，请先在「AI 管理」中开启` };
  }

  const activeRow = await db
    .prepare("SELECT value FROM site_settings WHERE key = 'ai_active_provider'")
    .first<{ value: string }>();
  const activeId = activeRow?.value || "";
  const providers = await readProviders(db);
  const enabledProviders = providers.filter((p) => p.enabled && p.api_key);

  const targets: AiTarget[] = [];
  const activeProvider = enabledProviders.find((p) => p.id === activeId);
  // 当前选中的接口模板排第一；未选中模板时全局配置排第一
  if (activeProvider) {
    targets.push({
      id: activeProvider.id,
      name: activeProvider.name,
      base_url: activeProvider.base_url || cfg.base_url,
      model: activeProvider.model || cfg.model,
      models: normalizeModelList(activeProvider.models, activeProvider.model || cfg.model, 10),
      api_key: activeProvider.api_key,
      template: activeProvider.template,
    });
  }
  const normBase = (u: string) => u.trim().replace(/\/+$/, "");
  if (
    cfg.api_key &&
    !targets.some((t) => normBase(t.base_url) === normBase(cfg.base_url) && t.api_key === cfg.api_key)
  ) {
    targets.push({
      id: "default",
      name: "全局默认接口",
      base_url: cfg.base_url,
      model: cfg.model,
      models: normalizeModelList(cfg.models, cfg.model, 10),
      api_key: cfg.api_key,
      template: cfg.template,
    });
  }
  for (const p of enabledProviders) {
    if (targets.some((t) => t.id === p.id)) continue;
    targets.push({
      id: p.id,
      name: p.name,
      base_url: p.base_url || cfg.base_url,
      model: p.model || cfg.model,
      models: normalizeModelList(p.models, p.model || cfg.model, 10),
      api_key: p.api_key,
      template: p.template,
    });
  }

  const wantedModel = (options?.model || "").trim().slice(0, 120);
  const usableTargets = wantedModel
    ? targets
        .filter((t) => t.models.includes(wantedModel) || t.model === wantedModel)
        .map((t) => ({ ...t, models: [wantedModel], model: wantedModel }))
    : targets;

  if (!usableTargets.length) {
    if (wantedModel) return { ok: false, text: "", message: `所选模型「${wantedModel}」未在已配置密钥的接口模板中` };
    return { ok: false, text: "", message: "AI 服务未配置 API Key，请在「AI 管理」中填写" };
  }

  const systemPrompt = `${scenario.system_prompt}${AI_IDENTITY_GUARD}`;
  const turns = messages
    .filter((m) => m && typeof m.content === "string" && m.content)
    .slice(-24)
    .map((m) => ({
      role: m.role === "assistant" ? "assistant" : m.role === "system" ? "system" : "user",
      content: sanitizeAiText(m.content).slice(0, 8000),
    }))
    .filter((m) => m.content);

  let lastError = "AI 请求失败";
  let activeError = "";
  const targetErrors: string[] = [];
  let attemptCount = 0;
  const MAX_ATTEMPTS = 10; // 上限防止极端多模型×多协议拖垮请求

  for (const target of usableTargets) {
    const modelsToTry = (target.models.length ? target.models : [target.model]).slice(0, 3);
    let skipTarget = false;
    for (const model of modelsToTry) {
      if (skipTarget || attemptCount >= MAX_ATTEMPTS) break;
      const protocols = resolveTemplateOrder(target.base_url, model, target.template);
      for (const proto of protocols) {
        if (attemptCount >= MAX_ATTEMPTS) break;
        attemptCount++;
        const r = await runChatAttempt(target, model, proto, systemPrompt, turns, scenario.temperature, scenario.max_tokens);
        if (r.ok) {
          const text = sanitizeAiText(r.text);
          if (!text) {
            lastError = "AI 响应为空";
            if (target.id === activeId) activeError = `${target.name}（${model}）：AI 响应为空`;
            continue;
          }
          // 备用模板调用成功时自动设为当前模板，后续请求直接走可用接口
          if (target.id !== "default" && target.id !== activeId) {
            await writeSetting(db, "ai_active_provider", target.id).catch(() => {});
          }
          return { ok: true, text, model, template: proto, provider: target.name };
        }
        lastError = r.error || lastError;
        const sourceLabel = `${target.name}（模型 ${model}，密钥尾号 ${keyTail(target.api_key)}）：${lastError}`;
        targetErrors.push(sourceLabel);
        if (target.id === activeId || (target.id === "default" && !activeId)) activeError = sourceLabel;
        // 密钥/权限错误：换协议与换模型都无效，直接跳到下一个接口模板
        if (r.status === 401 || r.status === 403) {
          skipTarget = true;
          break;
        }
        // 显式指定协议模板时不再尝试其他协议
        if (target.template !== "auto") break;
        // 429 额度/限流：换协议格式无意义，直接换下一个模型或接口
        if (r.status === 429) break;
      }
    }
  }
  // 优先展示当前使用接口的失败原因（附带接口名、模型与密钥尾号），再附其他候选摘要，避免被无关候选的错误掩盖
  const summary = [...new Set([activeError, ...targetErrors].filter(Boolean))].slice(0, 3);
  return {
    ok: false,
    text: "",
    message: summary.length
      ? `AI 服务不可用（已自动尝试 ${attemptCount} 次接口/模型组合）：${summary.join("；")}`
      : `AI 服务不可用（已自动尝试 ${attemptCount} 次接口/模型组合）：${lastError}`,
  };
}

// —— AI 接口模板（多供应商、多模型、多协议模板） ——

export interface AiProvider {
  id: string;
  name: string;
  base_url: string;
  model: string;
  models: string[];
  api_key: string;
  template: AiApiTemplate;
  enabled: boolean;
}

function maskKey(key: string): string {
  if (!key) return "";
  if (key.length <= 8) return "••••";
  return `${key.slice(0, 4)}••••${key.slice(-4)}`;
}

async function readProviders(db: D1Database): Promise<AiProvider[]> {
  const row = await db.prepare("SELECT value FROM site_settings WHERE key = 'ai_providers'").first<{ value: string }>();
  if (!row?.value) return [];
  try {
    const list = JSON.parse(row.value) as Partial<AiProvider>[];
    if (!Array.isArray(list)) return [];
    return list
      .filter((p) => p && typeof p.id === "string")
      .map((p) => {
        const model = str(p.model, 120).trim();
        const models = normalizeModelList(p.models, model, 30);
        return {
          id: str(p.id, 64),
          name: str(p.name, 60) || str(p.id, 64),
          base_url: str(p.base_url, 300).replace(/\/+$/, ""),
          model: model || models[0] || "",
          models: models.length ? models : model ? [model] : [],
          api_key: str(p.api_key, 300),
          template: normalizeTemplate(p.template),
          enabled: p.enabled !== false,
        };
      });
  } catch {
    return [];
  }
}

async function writeSetting(db: D1Database, key: string, value: string) {
  await db
    .prepare(
      `INSERT INTO site_settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    )
    .bind(key, value)
    .run();
}

app.use("/admin/*", requireAuth, requireAdmin);

/** 模板列表（密钥脱敏）+ 当前选中 id */
app.get("/admin/providers", async (c) => {
  const [providers, activeRow] = await Promise.all([
    readProviders(c.env.DB),
    c.env.DB.prepare("SELECT value FROM site_settings WHERE key = 'ai_active_provider'").first<{ value: string }>(),
  ]);
  return ok({
    providers: providers.map((p) => ({ ...p, api_key: maskKey(p.api_key) })),
    active_id: activeRow?.value ?? "",
  });
});

/** 保存模板列表：api_key 为空或为脱敏格式时保留原密钥 */
app.post("/admin/providers/save", async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const incoming = Array.isArray(body.providers) ? body.providers : [];
  if (incoming.length > 30) return fail("模板最多 30 个");
  const old = await readProviders(c.env.DB);
  const providers: AiProvider[] = [];
  const seenIds = new Set<string>();
  for (const p of incoming) {
    const id = str(p.id, 64).trim();
    const name = str(p.name, 60).trim();
    const base_url = str(p.base_url, 300).replace(/\/+$/, "");
    const rawKey = str(p.api_key, 300).trim();
    if (!id || !name) return fail("模板缺少 ID 或名称");
    if (seenIds.has(id)) return fail(`模板 ID 重复：${name}`);
    seenIds.add(id);
    const urlErr = validateUpstreamBaseUrl(base_url);
    if (urlErr) return fail(`模板「${name}」：${urlErr}`);
    const model = str(p.model, 120).trim();
    const models = normalizeModelList(p.models, model, 30);
    const finalModel = model || models[0] || "gpt-4o-mini";
    if (!models.includes(finalModel)) models.unshift(finalModel);
    const prev = old.find((o) => o.id === id);
    const keepKey = !rawKey || rawKey.includes("••••") ? prev?.api_key ?? "" : rawKey;
    providers.push({
      id,
      name,
      base_url,
      model: finalModel,
      models: models.slice(0, 30),
      api_key: keepKey,
      template: normalizeTemplate(p.template),
      enabled: p.enabled !== false,
    });
  }
  await writeSetting(c.env.DB, "ai_providers", JSON.stringify(providers));
  return ok({ providers: providers.map((p) => ({ ...p, api_key: maskKey(p.api_key) })) });
});

/** 一键切换当前使用的模板（id 传空字符串或 "__global__" 表示切回全局默认配置）；可同时指定默认模型 */
app.post("/admin/providers/activate", async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const id = str(body.id, 64).trim();
  const model = str(body.model, 120).trim();
  if (!id || id === "__global__") {
    await writeSetting(c.env.DB, "ai_active_provider", "");
    const g = await loadRawAiConfig(c.env.DB, c.env);
    return ok({ active_id: "", model: g.model });
  }
  const providers = await readProviders(c.env.DB);
  const target = providers.find((p) => p.id === id);
  if (!target) return fail("模板不存在");
  if (model) {
    const models = normalizeModelList(target.models, model, 30);
    target.model = model;
    target.models = models.includes(model) ? models : [model, ...models];
    await writeSetting(c.env.DB, "ai_providers", JSON.stringify(providers));
  }
  await writeSetting(c.env.DB, "ai_active_provider", id);
  return ok({ active_id: id, model: target.model });
});

/** 单模板连通性探测：给推理模型足够思考预算；默认模型不可用（404/超时/5xx）时自动尝试备选模型前 3 个 */
async function probeTarget(p: AiTarget): Promise<{ id: string; name: string; ok: boolean; ms: number; message: string; model?: string }> {
  const name = p.name || p.id;
  if (!p.api_key) return { id: p.id, name, ok: false, ms: 0, message: "未配置 API 密钥" };
  const baseUrl = p.base_url || "https://api.openai.com/v1";
  const modelsToTry = [...new Set([p.model || "gpt-4o-mini", ...p.models])].filter(Boolean).slice(0, 3);
  const started = Date.now();
  const tailHint = `（当前密钥尾号 ${keyTail(p.api_key)}）`;
  let lastErr = "连接失败";

  for (const model of modelsToTry) {
    const protocols = resolveTemplateOrder(baseUrl, model, p.template);
    for (const proto of protocols) {
      const r = await runChatAttempt(
        { ...p, base_url: baseUrl },
        model,
        proto,
        "你是连通性测试助手。",
        [{ role: "user", content: "请只回复两个字：正常" }],
        0,
        128,
        22_000,
      );
      // HTTP 200 即证明地址、密钥、模型可用；部分推理模型首包正文为空但已产出 token 也视为连通
      if (r.ok && (r.text.trim() || (r.outputTokens ?? 0) > 0)) {
        const ms = Date.now() - started;
        const extra = r.text.trim() ? "" : "，推理模型已响应";
        return {
          id: p.id,
          name,
          ok: true,
          ms,
          model,
          message: `连接正常（${ms}ms，模型 ${model}${extra}，密钥尾号 ${keyTail(p.api_key)}）`,
        };
      }
      lastErr = r.error || (r.ok ? "响应为空" : "连接失败");
      // 密钥无效换模型/换协议都不会成功，直接返回并标明密钥尾号
      if (r.status === 401 || r.status === 403) {
        return { id: p.id, name, ok: false, ms: Date.now() - started, model, message: `${lastErr}${tailHint}` };
      }
      if (r.status === 429) return { id: p.id, name, ok: false, ms: Date.now() - started, model, message: `${lastErr}${tailHint}` };
      if (p.template !== "auto") break;
      // 404 模型不存在或连接超时：换下一个候选模型（不在同一坏模型上叠加协议重试拖慢探测）
      if (r.status === 404 || r.status === 0) break;
    }
  }
  const hint = /404/.test(lastErr) && modelsToTry.length ? "（可点击「拉取模型」获取上游真实模型名）" : tailHint;
  return { id: p.id, name, ok: false, ms: Date.now() - started, message: `${lastErr}${hint}` };
}

function providerToTarget(p: AiProvider): AiTarget {
  return {
    id: p.id,
    name: p.name,
    base_url: p.base_url,
    model: p.model,
    models: p.models,
    api_key: p.api_key,
    template: p.template,
  };
}

/** 一键体检：并发探测启用的模板；当前模板不可用时自动切到第一个可用模板 */
app.post("/admin/providers/health", async (c) => {
  const [allProviders, activeRow] = await Promise.all([
    readProviders(c.env.DB),
    c.env.DB.prepare("SELECT value FROM site_settings WHERE key = 'ai_active_provider'").first<{ value: string }>(),
  ]);
  const providers = allProviders.filter((p) => p.enabled);
  if (!providers.length) return ok({ results: [], active_id: activeRow?.value ?? "", switched_to: "" });
  const results = await Promise.all(providers.map((p) => probeTarget(providerToTarget(p))));
  const activeId = activeRow?.value ?? "";
  const current = results.find((r) => r.id === activeId);
  const firstOk = results.find((r) => r.ok);
  let switchedTo = "";
  if (firstOk && (!current || !current.ok)) {
    await writeSetting(c.env.DB, "ai_active_provider", firstOk.id);
    switchedTo = firstOk.id;
  }
  return ok({ results, active_id: switchedTo || activeId, switched_to: switchedTo });
});

/** 解析后台「测试 / 拉模型 / 测速」请求中的目标配置（支持已保存模板或未保存表单草稿） */
async function resolveDraftTarget(
  db: D1Database,
  env: AppEnv["Bindings"],
  body: Record<string, unknown>,
): Promise<AiTarget> {
  const id = str(body.id, 64);
  const savedList = await readProviders(db);
  const saved = id ? savedList.find((p) => p.id === id) : undefined;
  const src = (body.provider && typeof body.provider === "object" ? body.provider : body) as Record<string, unknown>;

  let apiKey = str(src.api_key, 300).trim();
  if (!apiKey || apiKey.includes("••••") || apiKey === "已配置") {
    if (body.scope === "global" && !src.id && !body.id) {
      const g = await loadRawAiConfig(db, env);
      apiKey = g.api_key;
    } else {
      apiKey = saved?.api_key ?? "";
      if (!apiKey && body.scope === "global") {
        const g = await loadRawAiConfig(db, env);
        apiKey = g.api_key;
      }
    }
  }

  const model = str(src.model, 120).trim() || saved?.model || "gpt-4o-mini";
  const rawModels = Array.isArray(src.models) ? src.models : saved?.models;
  return {
    id: saved?.id || "draft",
    name: str(src.name, 60).trim() || saved?.name || "未保存草稿",
    base_url: str(src.base_url, 300).trim().replace(/\/+$/, "") || saved?.base_url || "https://api.openai.com/v1",
    model,
    models: normalizeModelList(rawModels, model, 30),
    api_key: apiKey,
    template: normalizeTemplate(src.template ?? saved?.template ?? "auto"),
  };
}

/** 拉取上游模型列表 */
app.post("/admin/providers/pull-models", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const target = await resolveDraftTarget(c.env.DB, c.env, body);
  const urlErr = validateUpstreamBaseUrl(target.base_url);
  if (urlErr) return fail(urlErr);
  if (!target.api_key && target.template !== "openai") return fail("请先填写 API 密钥再拉取模型");
  try {
    const { models, templateUsed } = await fetchUpstreamModels({
      baseUrl: target.base_url,
      apiKey: target.api_key,
      template: target.template,
    });
    return ok({ models, count: models.length, template_used: templateUsed });
  } catch (e) {
    return fail(`拉取模型失败：${e instanceof Error ? e.message : "上游请求失败"}`, 502);
  }
});

/** 单模型流式测速：测量首 token 延迟（TTFT）与生成速度（t/s），不支持流时回退非流式计时 */
app.post("/admin/providers/speedtest", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const target = await resolveDraftTarget(c.env.DB, c.env, body);
  const urlErr = validateUpstreamBaseUrl(target.base_url);
  if (urlErr) return fail(urlErr);
  if (!target.api_key) return ok({ ok: false, model: target.model, tps: 0, message: "未配置 API 密钥，无法测速" });
  const model = str(body.model, 120).trim() || target.model || "gpt-4o-mini";
  const protocols = resolveTemplateOrder(target.base_url, model, target.template);
  const startedAll = Date.now();
  let lastErr = "测速失败";

  for (const proto of protocols) {
    const spec = buildChatRequest({
      baseUrl: target.base_url,
      apiKey: target.api_key,
      model,
      template: proto,
      systemPrompt: "你是测试助手，直接输出正文，不要署名。",
      messages: [{ role: "user", content: "请用中文简要介绍 Minecraft 生存玩法的三点入门建议，输出约 120 字连贯段落。" }],
      temperature: 0.7,
      maxTokens: 600,
      stream: true,
    });

    const started = Date.now();
    try {
      const resp = await fetch(spec.url, {
        method: "POST",
        headers: spec.headers,
        body: JSON.stringify(spec.body),
        signal: AbortSignal.timeout(60_000),
      });
      if (!resp.ok) {
        const errText = await describeUpstreamError(resp);
        lastErr = resp.status === 401 || resp.status === 403 ? `${errText}（密钥尾号 ${keyTail(target.api_key)}）` : errText;
        if (target.template !== "auto" || resp.status === 401 || resp.status === 403 || resp.status === 429) break;
        continue;
      }
      const ct = resp.headers.get("content-type") || "";
      if (ct.includes("text/event-stream") || ct.includes("stream") || (resp.body && !ct.includes("application/json"))) {
        const out = await readChatStream(resp, proto);
        const totalMs = Date.now() - started;
        const hasBody = !!out.text.trim();
        if (!hasBody && !out.reasoning.trim()) {
          lastErr = `流式响应无文本内容（模型 ${model}，密钥尾号 ${keyTail(target.api_key)}）`;
          continue;
        }
        const firstAt = out.firstTokenAt ?? started + totalMs;
        const lastAt = out.lastTokenAt ?? firstAt;
        // 若上游把流式响应一次性整块下发（非真流式），genWindow 极小，回退用总耗时计算平均速率
        const ttftMs = Math.max(0, firstAt - started);
        const realWindow = lastAt - firstAt;
        const isTrueStream = realWindow >= 80 && totalMs - ttftMs >= 80;
        const genMs = isTrueStream ? realWindow : totalMs;
        const sampleText = hasBody ? out.text : out.reasoning;
        const estTokens = estimateTokens(sampleText);
        const rawTokens = out.outputTokens && out.outputTokens > 0 ? out.outputTokens : 0;
        // 部分中转网关返回的 usage token 数与实际下发文本严重不符（虚高数倍至数十倍），偏差超过 3 倍时改用文本估算
        const useExact = rawTokens > 0 && rawTokens >= estTokens * 0.3 && rawTokens <= estTokens * 3;
        const tokens = useExact ? rawTokens : Math.max(1, estTokens);
        const tps = Math.round((tokens / Math.max(genMs / 1000, 0.01)) * 10) / 10;
        return ok({
          ok: true,
          model,
          template_used: proto,
          tps,
          ttft_ms: ttftMs,
          total_ms: totalMs,
          tokens,
          estimated: !useExact || !isTrueStream,
          streamed: true,
          reasoning_only: !hasBody,
          preview: sampleText.replace(/^\s*TITLE:[^\n]*(?:\n+|$)/i, "").slice(0, 100).replace(/\s+/g, " ").trim(),
          message: `测速成功：${tps} t/s${hasBody ? "" : "（推理模型思考阶段速率）"}`,
        });
      }
      // 上游忽略 stream:true 返回普通 JSON：按非流式总耗时计算平均输出速率
      const json = await resp.json();
      const parsed = parseChatResponse(json, proto);
      const totalMs = Date.now() - started;
      const hasBody = !!parsed.text.trim();
      if (!hasBody && !parsed.reasoning.trim()) {
        lastErr = `响应无文本内容（模型 ${model}）`;
        continue;
      }
      const sampleText = hasBody ? parsed.text : parsed.reasoning;
      const estTokens = estimateTokens(sampleText);
      const rawTokens = parsed.outputTokens && parsed.outputTokens > 0 ? parsed.outputTokens : 0;
      const useExact = rawTokens > 0 && rawTokens >= estTokens * 0.3 && rawTokens <= estTokens * 3;
      const tokens = useExact ? rawTokens : Math.max(1, estTokens);
      const tps = Math.round((tokens / Math.max(totalMs / 1000, 0.01)) * 10) / 10;
      return ok({
        ok: true,
        model,
        template_used: proto,
        tps,
        ttft_ms: totalMs,
        total_ms: totalMs,
        tokens,
        estimated: !useExact,
        streamed: false,
        reasoning_only: !hasBody,
        preview: sampleText.replace(/^\s*TITLE:[^\n]*(?:\n+|$)/i, "").slice(0, 100).replace(/\s+/g, " ").trim(),
        message: `测速成功（非流式${hasBody ? "" : "，推理输出"}）：${tps} t/s`,
      });
    } catch (e) {
      lastErr = e instanceof Error && e.name === "TimeoutError" ? "测速请求超时（60s）" : e instanceof Error ? e.message : "测速失败";
      if (target.template !== "auto") break;
    }
  }

  return ok({
    ok: false,
    model,
    tps: 0,
    ttft_ms: 0,
    total_ms: Date.now() - startedAll,
    tokens: 0,
    message: lastErr,
  });
});

/** 连通性测试：支持已保存模板 id 或未保存草稿 */
app.post("/admin/providers/test", async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const target = await resolveDraftTarget(c.env.DB, c.env, body);
  const urlErr = validateUpstreamBaseUrl(target.base_url);
  if (urlErr) return fail(urlErr);
  const result = await probeTarget(target);
  return ok(result);
});

// 每用户每日默认限额（可在后台调整，启用 AI 后同样生效）
const DAILY_LIMIT_DISABLED = 5;

/** 汇总当前已配置可用密钥的模型列表（脱敏，供玩家前端下拉选择） */
async function collectPublicModels(db: D1Database, env: AppEnv["Bindings"]) {
  const cfg = await loadAiConfig(db, env);
  const providers = (await readProviders(db)).filter((p) => p.enabled && p.api_key);
  const [activeRow] = await Promise.all([
    db.prepare("SELECT value FROM site_settings WHERE key = 'ai_active_provider'").first<{ value: string }>(),
  ]);
  const activeId = activeRow?.value || "";
  const orderedProviders = [...providers].sort((a, b) => (a.id === activeId ? -1 : b.id === activeId ? 1 : 0));
  const out: { model: string; label: string; provider_name: string; is_default: boolean }[] = [];
  const seen = new Set<string>();
  const push = (m: string, providerName: string, isDefault: boolean) => {
    const model = m.trim();
    if (!model || seen.has(model) || out.length >= 30) return;
    seen.add(model);
    out.push({ model, label: model, provider_name: providerName, is_default: isDefault });
  };
  const activeP = orderedProviders[0];
  const defaultModel = activeP?.model || cfg.model;
  for (const p of orderedProviders) {
    for (const m of p.models.length ? p.models : [p.model]) push(m, p.name, m === defaultModel);
  }
  if (cfg.api_key) {
    for (const m of cfg.models) push(m, "全局默认接口", m === defaultModel);
  }
  if (defaultModel && !out.some((x) => x.model === defaultModel)) push(defaultModel, activeP?.name || "默认接口", true);
  if (!out.some((x) => x.is_default) && out[0]) out[0].is_default = true;
  return { cfg, items: out, defaultModel: defaultModel || out[0]?.model || "" };
}

// 玩家可选模型列表（只暴露模型名与所属模板名，不暴露地址与密钥）
app.get("/models", requireAuth, async (c) => {
  const { cfg, items, defaultModel } = await collectPublicModels(c.env.DB, c.env);
  return ok({ models: items, default_model: defaultModel, ai_enabled: cfg.enabled });
});

// 发送消息（支持多接口模板自动切换、多模型指定；未配置时返回固定占位回复）
app.post("/chat", requireAuth, async (c) => {
  const user = c.get("user")!;
  const body = await c.req.json().catch(() => ({}));
  const content = str(body.content, 4000).trim();
  if (!content) return fail("消息不能为空");

  const aiCfg = await loadAiConfig(c.env.DB, c.env);
  const chosenModel = str(body.model, 120).trim();
  if (aiCfg.enabled && chosenModel) {
    const pub = await collectPublicModels(c.env.DB, c.env);
    if (pub.items.length && !pub.items.some((x) => x.model === chosenModel)) {
      return fail("所选模型不在后台可用模型列表中", 400);
    }
  }
  let usedModel = chosenModel || aiCfg.model;

  // 每用户每日限额（启用 AI 后同样生效，避免单个账号刷爆上游额度）。
  // 用原子 upsert 预留额度：并发请求不会同时通过“先查后加”的检查。
  const dailyLimit = Math.max(1, Number(aiCfg.daily_limit) || DAILY_LIMIT_DISABLED);
  const reserved = await c.env.DB.prepare(
    `INSERT INTO ai_usage (user_id, date, count) VALUES (?, date('now'), 1)
     ON CONFLICT(user_id, date) DO UPDATE SET count = count + 1
     WHERE ai_usage.count < ?
     RETURNING count`,
  )
    .bind(user.id, dailyLimit)
    .first<{ count: number }>();
  if (!reserved) {
    return fail(`每日最多 ${dailyLimit} 条，明天再来吧`, 429);
  }

  // 会话：显式传入 conversation_id 时续聊并校验归属；否则新建（修复「新对话」无效）
  const requestedConvoId = Number(body.conversation_id) || 0;
  let convoId = 0;
  if (requestedConvoId > 0) {
    const owned = await c.env.DB.prepare(
      "SELECT id FROM ai_conversations WHERE id = ? AND user_id = ? AND status = 'active'",
    )
      .bind(requestedConvoId, user.id)
      .first<{ id: number }>();
    if (!owned) return fail("会话不存在或已结束", 404);
    convoId = owned.id;
  } else {
    const r = await c.env.DB.prepare(
      "INSERT INTO ai_conversations (user_id, title) VALUES (?, ?)",
    ).bind(user.id, content.slice(0, 30)).run();
    convoId = Number(r.meta.last_row_id);
  }

  await c.env.DB.prepare(
    "INSERT INTO ai_conversation_messages (conversation_id, role, content) VALUES (?, 'user', ?)",
  ).bind(convoId, content).run();

  let reply: string;
  if (aiCfg.enabled) {
    // 拉取该会话最近 20 条作为上下文（先倒序截断，再正序喂给模型）
    const { results: history } = await c.env.DB.prepare(
      `SELECT role, content FROM (
         SELECT id, role, content FROM ai_conversation_messages
         WHERE conversation_id = ? ORDER BY id DESC LIMIT 20
       ) ORDER BY id ASC`,
    ).bind(convoId).all<{ role: string; content: string }>();

    const result = await aiComplete(
      c.env.DB,
      c.env,
      "chat",
      history.map((m) => ({ role: m.role, content: m.content })),
      { model: chosenModel || undefined },
    );
    if (!result.ok) return fail(result.message || "AI 服务异常", 502);
    usedModel = result.model || chosenModel || aiCfg.model;
    reply = sanitizeAiText(result.text);
  } else {
    reply =
      "你好，我是西域之光的人工智能助手（演示模式）。\n" +
      "回答常见问题：\n" +
      "· 如何入服？→ 在「入服申请」页面填写游戏名和自我介绍，等待管理员审核。\n" +
      "· 服务器地址？→ Java 与基岩版均为 sdcmc.chipzz.top:23400，版本 Java 1.7-26.2 / 基岩 26.0-26.40。\n" +
      "· 遇到问题？→ 前往「工单」提交，管理员会尽快处理。\n\n（正式 AI 接入后，这里会接入大模型自动回答。）";
  }

  await c.env.DB.prepare(
    "INSERT INTO ai_conversation_messages (conversation_id, role, content) VALUES (?, 'assistant', ?)",
  ).bind(convoId, reply).run();

  return ok({ conversation_id: convoId, reply, model: usedModel });
});

// 会话历史
app.get("/conversations", requireAuth, async (c) => {
  const user = c.get("user")!;
  const { results } = await c.env.DB.prepare(
    `SELECT c.id, c.title, c.status, c.created_at,
            (SELECT COUNT(*) FROM ai_conversation_messages m WHERE m.conversation_id = c.id) AS messages
     FROM ai_conversations c
     WHERE c.user_id = ? AND (c.status IS NULL OR c.status <> 'deleted')
     ORDER BY c.id DESC LIMIT 20`,
  ).bind(user.id).all();
  return ok(results);
});

// 单会话详情
app.get("/conversations/:id", requireAuth, async (c) => {
  const user = c.get("user")!;
  const id = Number(c.req.param("id"));
  const convo = await c.env.DB.prepare(
    "SELECT id, user_id FROM ai_conversations WHERE id = ?",
  ).bind(id).first<{ id: number; user_id: number }>();
  if (!convo || convo.user_id !== user.id) return fail("会话不存在", 404);
  const { results } = await c.env.DB.prepare(
    "SELECT id, role, content, created_at FROM ai_conversation_messages WHERE conversation_id = ? ORDER BY id ASC",
  ).bind(id).all<{ id: number; role: string; content: string; created_at: string }>();
  // 历史数据里可能残留模型人格名，返回前统一清洗
  return ok(results.map((m) => ({ ...m, content: sanitizeAiText(m.content) })));
});

// 删除会话
app.post("/conversations/:id/delete", requireAuth, async (c) => {
  const user = c.get("user")!;
  const id = Number(c.req.param("id"));
  // 仅本人可删：先确认会话归属
  const convo = await c.env.DB.prepare("SELECT id FROM ai_conversations WHERE id = ? AND user_id = ?")
    .bind(id, user.id).first();
  if (!convo) return fail("会话不存在", 404);
  // ai_conversation_messages 无 user_id 字段，按会话删除即可（归属已在上面校验）
  await c.env.DB.prepare("DELETE FROM ai_conversation_messages WHERE conversation_id = ?")
    .bind(id)
    .run();
  await c.env.DB.prepare("UPDATE ai_conversations SET status = 'deleted' WHERE id = ?").bind(id).run();
  return ok({ deleted: true });
});

// —— 管理端 ——

app.use("/admin/*", requireAuth, requireAdmin);

app.get("/admin/config", async (c) => {
  const cfg = await loadRawAiConfig(c.env.DB, c.env);
  return ok({ ...cfg, api_key: cfg.api_key ? "已配置" : "", api_key_tail: cfg.api_key ? cfg.api_key.slice(-4) : "" });
});

app.post("/admin/config", async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const current = await loadRawAiConfig(c.env.DB, c.env);
  const base_url = str(body.base_url, 300).trim().replace(/\/+$/, "") || DEFAULT_AI.base_url;
  const urlErr = validateUpstreamBaseUrl(base_url);
  if (urlErr) return fail(urlErr);
  const model = str(body.model, 120).trim() || DEFAULT_AI.model;
  const models = normalizeModelList(Array.isArray(body.models) ? body.models : current.models, model, 30);
  const next: AiConfig = {
    ...current,
    enabled: body.enabled === true,
    base_url,
    model,
    models: models.includes(model) ? models : [model, ...models].slice(0, 30),
    template: normalizeTemplate(body.template ?? current.template),
    daily_limit: Math.min(1000, Math.max(1, Number(body.daily_limit) || 5)),
  };
  if (typeof body.api_key === "string" && body.api_key.trim() && !body.api_key.includes("••••") && body.api_key.trim() !== "已配置") {
    next.api_key = body.api_key.trim();
  }
  if (body.clear_key === true) next.api_key = "";
  await c.env.DB.prepare(
    `INSERT INTO site_settings (key, value, updated_at)
     VALUES ('ai_config', ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
  )
    .bind(JSON.stringify(next))
    .run();
  return ok({ ...next, api_key: next.api_key ? "已配置" : "", api_key_tail: next.api_key ? next.api_key.slice(-4) : "" });
});

app.get("/admin/usage", async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT u.id, u.username, COALESCE(SUM(ac.count), 0) AS total_usage,
            MAX(ac.date) AS last_used
     FROM users u LEFT JOIN ai_usage ac ON ac.user_id = u.id
     GROUP BY u.id ORDER BY total_usage DESC LIMIT 50`,
  ).all();
  return ok(results);
});

// —— 多场景配置 ——

app.get("/admin/scenarios", async (c) => {
  const [scenarios, cfg] = await Promise.all([
    loadAiScenarios(c.env.DB),
    loadAiConfig(c.env.DB, c.env),
  ]);
  return ok({ scenarios, defaults: DEFAULT_AI_SCENARIOS, ai_enabled: cfg.enabled });
});

app.post("/admin/scenarios", async (c) => {
  const admin = c.get("user")!;
  const body = await c.req.json().catch(() => ({}));
  const incoming = Array.isArray(body.scenarios) ? (body.scenarios as Record<string, unknown>[]) : [];
  const byId = new Map<string, Record<string, unknown>>();
  for (const item of incoming) {
    if (item && typeof item.id === "string") byId.set(item.id, item);
  }
  const next = DEFAULT_AI_SCENARIOS.map((def) => {
    const s = byId.get(def.id);
    if (!s) return { ...def };
    return {
      ...def,
      enabled: s.enabled === true,
      system_prompt:
        typeof s.system_prompt === "string" && s.system_prompt.trim()
          ? s.system_prompt.trim().slice(0, 4000)
          : def.system_prompt,
      temperature: clamp(s.temperature, 0, 2, def.temperature),
      max_tokens: Math.round(clamp(s.max_tokens, 64, 4096, def.max_tokens)),
    };
  });
  await writeSetting(c.env.DB, "ai_scenarios", JSON.stringify(next));
  await logOp(c.env.DB, c, admin.id, "ai_scenarios_update", String(next.filter((s) => s.enabled).length));
  return ok({ scenarios: next });
});

app.post("/admin/scenarios/test", async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const id = str(body.id, 64);
  const sample = str(body.sample, 2000).trim() || "请用一句话回复：你好，我想了解服务器的玩法。";
  const scenario = (await loadAiScenarios(c.env.DB)).find((s) => s.id === id);
  if (!scenario) return fail("场景不存在", 404);
  const r = await aiComplete(c.env.DB, c.env, id, [{ role: "user", content: sample }], { force: true });
  return ok({
    ok: r.ok,
    text: r.text,
    model: r.model,
    message: r.ok ? `场景「${scenario.name}」调用成功` : r.message || "测试失败",
  });
});

export default app;