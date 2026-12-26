/**
 * AI 接口协议模板层（零外部依赖，仅使用 Web 标准 fetch / ReadableStream）。
 * 支持 OpenAI Chat Completions 兼容、Anthropic Messages、Google Gemini generateContent 三种报文格式，
 * 并提供按 Base URL / 模型名自动匹配模板（auto）与自动切换候选协议的能力。
 */

export type AiApiTemplate = "auto" | "openai" | "anthropic" | "gemini";
export type ConcreteTemplate = "openai" | "anthropic" | "gemini";

export const TEMPLATE_LABELS: Record<AiApiTemplate, string> = {
  auto: "自动匹配",
  openai: "OpenAI 兼容 (/chat/completions)",
  anthropic: "Anthropic Messages (/v1/messages)",
  gemini: "Google Gemini (generateContent)",
};

export interface ChatTurn {
  role: string;
  content: string;
}

export interface ChatRequestOptions {
  baseUrl: string;
  apiKey: string;
  model: string;
  template: ConcreteTemplate;
  systemPrompt?: string;
  messages: ChatTurn[];
  temperature?: number;
  maxTokens?: number;
  stream?: boolean;
}

export interface ChatRequestSpec {
  url: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
}

export interface ChatOutput {
  text: string;
  /** 推理模型的思考过程（reasoning_content / thinking），不计入正文回复 */
  reasoning: string;
  outputTokens: number | null;
  firstTokenAt: number | null;
  lastTokenAt: number | null;
}

export function isConcreteTemplate(v: unknown): v is ConcreteTemplate {
  return v === "openai" || v === "anthropic" || v === "gemini";
}

export function normalizeTemplate(v: unknown): AiApiTemplate {
  return v === "auto" || isConcreteTemplate(v) ? v : "auto";
}

/** 清洗模型列表：去空白、去重、限制数量与单条长度，并确保默认模型在列表首位或其中 */
export function normalizeModelList(models: unknown, fallbackModel = "", max = 30): string[] {
  const raw: unknown[] = Array.isArray(models) ? models : [];
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const m = item.trim();
    if (!m || m.length > 120) continue;
    if (!out.includes(m)) out.push(m);
    if (out.length >= max) break;
  }
  const fb = fallbackModel.trim().slice(0, 120);
  if (fb && !out.includes(fb)) out.unshift(fb);
  return out;
}

/**
 * 根据接口模板配置解析候选协议顺序。
 * 显式指定模板时只使用该协议；auto 时按 URL / 模型名特征优先匹配，并保留其他协议作为兜底切换顺序。
 */
export function resolveTemplateOrder(baseUrl: string, model: string, template?: string): ConcreteTemplate[] {
  if (isConcreteTemplate(template)) return [template];
  const b = (baseUrl || "").toLowerCase();
  const m = (model || "").toLowerCase();
  if (b.includes("anthropic") || b.includes("/claude") || m.startsWith("claude-")) {
    return ["anthropic", "openai", "gemini"];
  }
  if (b.includes("generativelanguage.googleapis.com") || b.includes("gemini") || m.startsWith("gemini-")) {
    return ["gemini", "openai", "anthropic"];
  }
  return ["openai", "anthropic", "gemini"];
}

/** 上游地址基础安全校验：只允许 http/https，禁止指向本机与内网保留地址 */
export function validateUpstreamBaseUrl(raw: string): string | null {
  const trimmed = (raw || "").trim().replace(/\/+$/, "");
  if (!trimmed) return "Base URL 不能为空";
  let u: URL;
  try {
    u = new URL(trimmed);
  } catch {
    return "Base URL 格式不正确";
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return "Base URL 仅支持 http/https";
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal") || host === "0.0.0.0") {
    return "Base URL 不允许指向本机或内网地址";
  }
  if (/^127\./.test(host) || /^10\./.test(host) || /^169\.254\./.test(host) || /^192\.168\./.test(host)) {
    return "Base URL 不允许指向内网地址";
  }
  const m172 = host.match(/^172\.(\d+)\./);
  if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) return "Base URL 不允许指向内网地址";
  if (host === "::1" || host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80")) {
    return "Base URL 不允许指向内网地址";
  }
  return null;
}

/** OpenAI 兼容聊天端点 */
function openAiChatUrl(baseUrl: string): string {
  let b = baseUrl.trim().replace(/\/+$/, "");
  if (b.endsWith("/chat/completions")) return b;
  if (b.endsWith("/models")) b = b.slice(0, -"/models".length);
  return `${b}/chat/completions`;
}

/** Anthropic 消息端点 */
function anthropicChatUrl(baseUrl: string): string {
  let b = baseUrl.trim().replace(/\/+$/, "");
  if (b.endsWith("/v1/messages") || b.endsWith("/messages")) return b;
  if (b.endsWith("/chat/completions")) b = b.slice(0, -"/chat/completions".length);
  if (b.endsWith("/v1")) return `${b}/messages`;
  return `${b}/v1/messages`;
}

/** Gemini generateContent / streamGenerateContent 端点 */
function geminiChatUrl(baseUrl: string, model: string, stream: boolean): string {
  const b = baseUrl.trim().replace(/\/+$/, "");
  if (b.includes(":generateContent") || b.includes(":streamGenerateContent")) return b;
  const root = b.endsWith("/models") ? b.slice(0, -"/models".length) : b;
  const action = stream ? "streamGenerateContent?alt=sse" : "generateContent";
  return `${root}/models/${encodeURIComponent(model)}:${action}`;
}

/** 拉取模型列表端点 */
function modelsEndpoint(baseUrl: string, template: ConcreteTemplate): string {
  let b = baseUrl.trim().replace(/\/+$/, "");
  if (template === "gemini") {
    b = b.replace(/:generateContent.*$|:streamGenerateContent.*$/, "").replace(/\/+$/, "");
    if (b.endsWith("/models")) return b;
    return `${b}/models`;
  }
  if (b.endsWith("/chat/completions")) b = b.slice(0, -"/chat/completions".length);
  if (b.endsWith("/messages")) b = b.slice(0, -"/messages".length);
  if (template === "anthropic") {
    return b.endsWith("/v1") ? `${b}/models` : `${b}/v1/models`;
  }
  if (b.endsWith("/models")) return b;
  return `${b}/models`;
}

function splitSystemAndTurns(systemPrompt: string | undefined, messages: ChatTurn[]) {
  const sysParts: string[] = [];
  if (systemPrompt && systemPrompt.trim()) sysParts.push(systemPrompt.trim());
  const turns: { role: "user" | "assistant"; content: string }[] = [];
  for (const m of messages) {
    if (!m || typeof m.content !== "string" || !m.content) continue;
    if (m.role === "system") {
      sysParts.push(m.content);
      continue;
    }
    turns.push({ role: m.role === "assistant" ? "assistant" : "user", content: m.content });
  }
  return { system: sysParts.join("\n\n"), turns };
}

/** 部分 OpenAI 推理模型仅接受 max_completion_tokens 且不支持自定义 temperature（兼容带前缀的模型名如 xxx/gpt-5） */
function isOpenAiCompletionTokensOnly(model: string): boolean {
  return /(?:^|\/)(?:o1|o3|o4|gpt-5)/i.test(model.trim());
}

export function buildChatRequest(opts: ChatRequestOptions): ChatRequestSpec {
  const { template, model, apiKey, stream } = opts;
  const temperature = opts.temperature ?? 0.7;
  const maxTokens = Math.min(8192, Math.max(1, Math.round(opts.maxTokens || 512)));
  const { system, turns } = splitSystemAndTurns(opts.systemPrompt, opts.messages);

  if (template === "anthropic") {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "anthropic-version": "2023-06-01",
    };
    if (apiKey) headers["x-api-key"] = apiKey;
    const body: Record<string, unknown> = {
      model,
      max_tokens: maxTokens,
      messages: turns.length ? turns : [{ role: "user", content: "hi" }],
      temperature,
      stream: !!stream,
    };
    if (system) body.system = system;
    return { url: anthropicChatUrl(opts.baseUrl), headers, body };
  }

  if (template === "gemini") {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (apiKey) headers["x-goog-api-key"] = apiKey;
    const body: Record<string, unknown> = {
      contents: turns.length
        ? turns.map((t) => ({ role: t.role === "assistant" ? "model" : "user", parts: [{ text: t.content }] }))
        : [{ role: "user", parts: [{ text: "hi" }] }],
      generationConfig: { temperature, maxOutputTokens: maxTokens },
    };
    if (system) body.systemInstruction = { parts: [{ text: system }] };
    return { url: geminiChatUrl(opts.baseUrl, model, !!stream), headers, body };
  }

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  const body: Record<string, unknown> = {
    model,
    messages: [
      ...(system ? [{ role: "system", content: system }] : []),
      ...(turns.length ? turns : [{ role: "user" as const, content: "hi" }]),
    ],
    stream: !!stream,
  };
  if (isOpenAiCompletionTokensOnly(model)) {
    body.max_completion_tokens = maxTokens;
  } else {
    body.max_tokens = maxTokens;
    body.temperature = temperature;
  }
  if (stream) body.stream_options = { include_usage: true };
  return { url: openAiChatUrl(opts.baseUrl), headers, body };
}

/** 上游非 2xx 错误转为中文可读摘要 */
export async function describeUpstreamError(resp: Response): Promise<string> {
  let detail = "";
  try {
    const txt = await resp.text();
    try {
      const j = JSON.parse(txt) as { error?: { message?: string } | string; message?: string };
      if (typeof j.error === "object" && j.error?.message) detail = j.error.message;
      else if (typeof j.error === "string") detail = j.error;
      else if (typeof j.message === "string") detail = j.message;
      else detail = txt;
    } catch {
      detail = txt;
    }
  } catch {
    /* ignore */
  }
  detail = detail.slice(0, 180).replace(/\s+/g, " ").trim();
  const map: Record<number, string> = {
    400: "请求参数不被接受（400）",
    401: "API 密钥无效或未授权（401）",
    403: "无权访问该模型（403）",
    404: "端点或模型不存在（404），请检查 Base URL、接口模板与模型名",
    405: "请求方法不被允许（405），接口模板可能不匹配",
    408: "上游请求超时（408）",
    429: "额度用尽或请求过于频繁（429）",
    500: "供应商服务异常（500）",
    502: "供应商网关异常（502）",
    503: "供应商服务不可用（503）",
  };
  const hint = map[resp.status] ? `${map[resp.status]}：` : `HTTP ${resp.status}：`;
  return hint + detail;
}

function extractTextFromUnknownContent(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((p) => {
        if (typeof p === "string") return p;
        if (p && typeof p === "object" && typeof (p as { text?: unknown }).text === "string") {
          return (p as { text: string }).text;
        }
        return "";
      })
      .join("");
  }
  return "";
}

export interface ParsedChatResponse {
  text: string;
  reasoning: string;
  outputTokens: number | null;
  finishReason: string | null;
}

/** 非流式响应解析：返回正文、推理过程与精确输出 token 数（若上游提供 usage） */
export function parseChatResponse(data: unknown, template: ConcreteTemplate): ParsedChatResponse {
  const j = (data ?? {}) as Record<string, unknown>;
  if (template === "anthropic") {
    let text = "";
    let reasoning = "";
    if (Array.isArray(j.content)) {
      const blocks = j.content as Record<string, unknown>[];
      text = blocks
        .filter((b) => b && b.type === "text" && typeof b.text === "string")
        .map((b) => b.text as string)
        .join("");
      reasoning = blocks
        .filter((b) => b && b.type === "thinking" && typeof b.thinking === "string")
        .map((b) => b.thinking as string)
        .join("");
    }
    if (!text && typeof j.completion === "string") text = j.completion;
    const usage = j.usage as { output_tokens?: number } | undefined;
    return {
      text,
      reasoning,
      outputTokens: typeof usage?.output_tokens === "number" ? usage.output_tokens : null,
      finishReason: typeof j.stop_reason === "string" ? j.stop_reason : null,
    };
  }

  if (template === "gemini") {
    const candidates = j.candidates as { finishReason?: string; content?: { parts?: unknown[] } }[] | undefined;
    const parts = candidates?.[0]?.content?.parts;
    let text = "";
    let reasoning = "";
    if (Array.isArray(parts)) {
      for (const p of parts as Record<string, unknown>[]) {
        if (!p || typeof p.text !== "string") continue;
        if (p.thought === true) reasoning += p.text;
        else text += p.text;
      }
    }
    const usage = j.usageMetadata as { candidatesTokenCount?: number } | undefined;
    return {
      text,
      reasoning,
      outputTokens: typeof usage?.candidatesTokenCount === "number" ? usage.candidatesTokenCount : null,
      finishReason: candidates?.[0]?.finishReason || null,
    };
  }

  const choices = j.choices as
    | { message?: { content?: unknown; reasoning_content?: unknown }; finish_reason?: string; text?: string }[]
    | undefined;
  const first = choices?.[0];
  const text = extractTextFromUnknownContent(first?.message?.content) || (typeof first?.text === "string" ? first.text : "");
  const reasoning =
    typeof first?.message?.reasoning_content === "string" ? first.message.reasoning_content : "";
  const usage = j.usage as { completion_tokens?: number } | undefined;
  return {
    text,
    reasoning,
    outputTokens: typeof usage?.completion_tokens === "number" ? usage.completion_tokens : null,
    finishReason: first?.finish_reason || null,
  };
}

function extractSseDelta(
  payload: Record<string, unknown>,
  template: ConcreteTemplate,
): { text: string; reasoning: string; tokens: number | null } {
  if (template === "anthropic") {
    let text = "";
    let reasoning = "";
    if (payload.type === "content_block_delta") {
      const d = payload.delta as { type?: string; text?: string; thinking?: string } | undefined;
      if (d && typeof d.text === "string") text = d.text;
      if (d && typeof d.thinking === "string") reasoning = d.thinking;
    } else if (typeof payload.completion === "string") {
      text = payload.completion;
    }
    const usageObj = (payload.usage ?? (payload.message as Record<string, unknown> | undefined)?.usage) as
      | { output_tokens?: number }
      | undefined;
    const tokens = typeof usageObj?.output_tokens === "number" ? usageObj.output_tokens : null;
    return { text, reasoning, tokens };
  }
  if (template === "gemini") {
    const parsed = parseChatResponse(payload, "gemini");
    return { text: parsed.text, reasoning: parsed.reasoning, tokens: parsed.outputTokens };
  }
  const choices = payload.choices as
    | { delta?: { content?: unknown; reasoning_content?: unknown; reasoning?: unknown }; message?: { content?: unknown }; text?: string }[]
    | undefined;
  const c = choices?.[0];
  const text =
    extractTextFromUnknownContent(c?.delta?.content) ||
    (typeof c?.text === "string" ? c.text : "") ||
    (c?.message ? extractTextFromUnknownContent(c.message.content) : "");
  const rawReasoning = c?.delta?.reasoning_content ?? c?.delta?.reasoning;
  const reasoning = typeof rawReasoning === "string" ? rawReasoning : "";
  const usage = payload.usage as { completion_tokens?: number } | undefined;
  return { text, reasoning, tokens: typeof usage?.completion_tokens === "number" ? usage.completion_tokens : null };
}

/** 解析 SSE 流并记录首 token / 末 token 时间（毫秒时间戳，用于计算 TTFT 与生成速率） */
export async function readChatStream(resp: Response, template: ConcreteTemplate): Promise<ChatOutput> {
  if (!resp.body) throw new Error("上游未返回可读流");
  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let text = "";
  let reasoning = "";
  let outputTokens: number | null = null;
  let firstTokenAt: number | null = null;
  let lastTokenAt: number | null = null;

  const consumeLine = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith("data:")) return;
    const raw = trimmed.slice(5).trim();
    if (!raw || raw === "[DONE]") return;
    let json: Record<string, unknown>;
    try {
      json = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return; // 忽略非 JSON 心跳/注释
    }
    if (json.type === "error" || json.error) {
      const err = json.error as { message?: string } | undefined;
      throw new Error(`上游流式错误：${err?.message || JSON.stringify(json).slice(0, 120)}`);
    }
    const { text: delta, reasoning: rDelta, tokens } = extractSseDelta(json, template);
    if (tokens !== null) outputTokens = tokens;
    if (delta || rDelta) {
      const now = Date.now();
      if (firstTokenAt === null) firstTokenAt = now;
      lastTokenAt = now;
      text += delta;
      reasoning += rDelta;
    }
  };

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let idx: number;
      while ((idx = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 1);
        consumeLine(line);
      }
      if (buffer.length > 2_000_000) throw new Error("上游流式响应缓冲区异常");
    }
    buffer += decoder.decode();
    if (buffer.trim()) consumeLine(buffer);
  } finally {
    reader.releaseLock();
  }

  return { text, reasoning, outputTokens, firstTokenAt, lastTokenAt };
}

/** 粗略估算 token 数（仅当上游未返回 usage 时兜底）：中文约 1 字/token，英文/符号按字符折算 */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  let cjk = 0;
  let other = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0) || 0;
    if ((code >= 0x4e00 && code <= 0x9fff) || (code >= 0x3000 && code <= 0x303f) || (code >= 0xff00 && code <= 0xffef)) {
      cjk++;
    } else if (code > 32) {
      other++;
    }
  }
  return Math.max(1, Math.round(cjk * 1.1 + other * 0.27));
}

/** 过滤明显的非对话模型（向量、语音、绘图、重排等），避免拉取后误测速失败 */
function looksLikeChatModel(id: string): boolean {
  return !/(embedding|embed[-_]|rerank|reranker|tts|whisper|dall-e|babbage|davinci|moderation|speech|transcribe)/i.test(id);
}

/** 从模型列表上游响应中提取模型 id 列表 */
export function parseModelListPayload(data: unknown, template: ConcreteTemplate): string[] {
  const out: string[] = [];
  const push = (raw: unknown) => {
    if (typeof raw !== "string") return;
    let id = raw.trim();
    if (template === "gemini" && id.startsWith("models/")) id = id.slice("models/".length);
    if (!id || id.length > 120 || out.includes(id)) return;
    if (looksLikeChatModel(id)) out.push(id);
  };

  if (Array.isArray(data)) {
    for (const item of data) {
      if (typeof item === "string") push(item);
      else if (item && typeof item === "object") push((item as { id?: unknown; name?: unknown }).id ?? (item as { name?: unknown }).name);
    }
  } else if (data && typeof data === "object") {
    const j = data as Record<string, unknown>;
    if (Array.isArray(j.data)) {
      for (const item of j.data as Record<string, unknown>[]) {
        if (item && typeof item === "object") push(item.id ?? item.name);
        else push(item);
      }
    }
    if (Array.isArray(j.models)) {
      for (const item of j.models as Record<string, unknown>[]) {
        if (!item || typeof item !== "object") continue;
        if (template === "gemini" && Array.isArray(item.supportedGenerationMethods)) {
          if (!item.supportedGenerationMethods.includes("generateContent")) continue;
        }
        push(item.id ?? item.name);
      }
    }
  }
  return out.sort((a, b) => a.localeCompare(b));
}

/** 拉取上游模型列表：按候选协议模板顺序尝试，任一成功即返回 */
export async function fetchUpstreamModels(opts: {
  baseUrl: string;
  apiKey: string;
  template?: AiApiTemplate;
}): Promise<{ models: string[]; templateUsed: ConcreteTemplate }> {
  const candidates = resolveTemplateOrder(opts.baseUrl, "", opts.template);
  let lastErr = "拉取模型失败";
  for (const t of candidates) {
    const url = modelsEndpoint(opts.baseUrl, t) + (t === "anthropic" ? "?limit=100" : t === "gemini" ? "?pageSize=200" : "");
    const headers: Record<string, string> = {};
    if (opts.apiKey) {
      if (t === "anthropic") headers["x-api-key"] = opts.apiKey;
      else if (t === "gemini") headers["x-goog-api-key"] = opts.apiKey;
      else headers.Authorization = `Bearer ${opts.apiKey}`;
    }
    if (t === "anthropic") headers["anthropic-version"] = "2023-06-01";
    try {
      const resp = await fetch(url, { method: "GET", headers, signal: AbortSignal.timeout(12_000) });
      if (!resp.ok) {
        lastErr = await describeUpstreamError(resp);
        if (resp.status === 401) return Promise.reject(new Error(lastErr)); // 密钥错误换协议无用
        continue;
      }
      const json = await resp.json();
      const models = parseModelListPayload(json, t);
      if (models.length) return { models: models.slice(0, 200), templateUsed: t };
      lastErr = "上游返回成功，但模型列表为空";
    } catch (e) {
      lastErr = e instanceof Error && e.name === "TimeoutError" ? "拉取模型超时（12s）" : e instanceof Error ? e.message : "拉取模型失败";
    }
  }
  throw new Error(lastErr);
}

/** 单次非流式调用，返回文本与耗时（供内部补全和测速回退使用） */
export async function callNonStreamChat(
  spec: ChatRequestSpec,
  template: ConcreteTemplate,
  timeoutMs = 30_000,
): Promise<{ text: string; reasoning: string; outputTokens: number | null; finishReason: string | null; totalMs: number }> {
  const start = Date.now();
  const resp = await fetch(spec.url, {
    method: "POST",
    headers: spec.headers,
    body: JSON.stringify(spec.body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!resp.ok) throw new Error(await describeUpstreamError(resp));
  const data = await resp.json();
  const parsed = parseChatResponse(data, template);
  return { ...parsed, totalMs: Date.now() - start };
}
