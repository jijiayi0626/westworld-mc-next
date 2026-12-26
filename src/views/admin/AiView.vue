<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { api } from "@/lib/api";
import { Card, Empty, ErrorNote, SuccessNote, fmtTime } from "@/components/ui";
import AiModelChips from "@/components/admin/AiModelChips.vue";
import AiModelPullPanel from "@/components/admin/AiModelPullPanel.vue";

type AiApiTemplate = "auto" | "openai" | "anthropic" | "gemini";

interface Usage {
  id: number;
  username: string;
  total_usage: number;
  last_used: string | null;
}

interface AiProvider {
  id: string;
  name: string;
  base_url: string;
  model: string;
  models: string[];
  api_key: string;
  template: AiApiTemplate;
  enabled: boolean;
}

interface AiScenario {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  system_prompt: string;
  temperature: number;
  max_tokens: number;
}

interface AiConfig {
  enabled: boolean;
  api_key: string;
  api_key_tail?: string;
  base_url: string;
  model: string;
  models: string[];
  template: AiApiTemplate;
  daily_limit: number;
}

interface SpeedResult {
  ok: boolean;
  model: string;
  tps?: number;
  ttft_ms?: number;
  total_ms?: number;
  tokens?: number;
  estimated?: boolean;
  streamed?: boolean;
  template_used?: string;
  preview?: string;
  message?: string;
}

const TEMPLATE_OPTIONS: { value: AiApiTemplate; label: string; hint: string }[] = [
  { value: "auto", label: "自动匹配 / 自动切换", hint: "按 Base URL 和模型名自动识别 OpenAI / Anthropic / Gemini 格式，失败时自动换协议重试" },
  { value: "openai", label: "OpenAI 兼容 (/chat/completions)", hint: "适用于 OpenAI、DeepSeek、通义千问、Kimi、GLM、硅基流动及绝大多数中转网关" },
  { value: "anthropic", label: "Anthropic Messages (/v1/messages)", hint: "Claude 官方原生接口格式（x-api-key + anthropic-version）" },
  { value: "gemini", label: "Google Gemini (generateContent)", hint: "Gemini 原生接口格式（x-goog-api-key + generateContent）" },
];

const PRESET_PROVIDERS: { name: string; base_url: string; template: AiApiTemplate; model: string }[] = [
  { name: "OpenAI", base_url: "https://api.openai.com/v1", template: "openai", model: "gpt-4o-mini" },
  { name: "DeepSeek", base_url: "https://api.deepseek.com/v1", template: "openai", model: "deepseek-chat" },
  { name: "Anthropic Claude", base_url: "https://api.anthropic.com/v1", template: "anthropic", model: "claude-3-5-sonnet-latest" },
  { name: "Google Gemini", base_url: "https://generativelanguage.googleapis.com/v1beta", template: "gemini", model: "gemini-2.0-flash" },
  { name: "阿里云百炼 · 通义千问", base_url: "https://dashscope.aliyuncs.com/compatible-mode/v1", template: "openai", model: "qwen-plus" },
  { name: "Moonshot Kimi", base_url: "https://api.moonshot.cn/v1", template: "openai", model: "moonshot-v1-8k" },
  { name: "智谱 GLM", base_url: "https://open.bigmodel.cn/api/paas/v4", template: "openai", model: "glm-4-flash" },
  { name: "硅基流动 SiliconFlow", base_url: "https://api.siliconflow.cn/v1", template: "openai", model: "Qwen/Qwen2.5-7B-Instruct" },
  { name: "OpenRouter", base_url: "https://openrouter.ai/api/v1", template: "openai", model: "openai/gpt-4o-mini" },
];

function templateLabel(t: AiApiTemplate): string {
  return TEMPLATE_OPTIONS.find((o) => o.value === t)?.label || "自动匹配";
}
function templateHint(t: AiApiTemplate): string {
  return TEMPLATE_OPTIONS.find((o) => o.value === t)?.hint || "";
}

const SCENARIO_SAMPLES: Record<string, string> = {
  chat: "你好，我想了解一下服务器怎么加入，Java 版和基岩版都能进吗？",
  ticket_summary: "用户反馈：昨晚充值后商城订单一直显示待发货，已重启游戏也没收到物品，希望尽快处理。",
  application_review: "游戏名：Steve_2026；Java 版；来源：B站；自我介绍：玩 MC 五年，喜欢红石和建筑，想和朋友一起长期玩。",
  reply_draft: "用户反馈：登录时提示账号或密码错误，但确认密码没问题，已经尝试重置还是不行。",
};

const emptyProvider = (): AiProvider => ({
  id: "",
  name: "",
  base_url: "https://api.openai.com/v1",
  model: "gpt-4o-mini",
  models: ["gpt-4o-mini"],
  api_key: "",
  template: "auto",
  enabled: true,
});

const list = ref<Usage[] | null>(null);
const error = ref("");
const success = ref("");
const busy = ref(false);

// AI 配置表单
const cfg = ref<AiConfig | null>(null);
const newKey = ref("");
const clearKey = ref(false);
const globalTestBusy = ref(false);
const globalTestResult = ref<{ ok: boolean; message: string } | null>(null);

// 接口模板
const providers = ref<AiProvider[] | null>(null);
const activeId = ref("");
const editing = ref<AiProvider | null>(null);
const editingKeyHint = ref("");
const testResult = ref<Record<string, { ok: boolean; message: string }>>({});
const draftTestResult = ref<{ ok: boolean; message: string } | null>(null);
const draftTesting = ref(false);
const healthBusy = ref(false);
const healthMsg = ref("");
const provBusy = ref("");

// 拉取模型面板状态（同一时间只展开一处）
const pullOwner = ref(""); // "editor" | "global" | providerId
const pullModels = ref<string[]>([]);
const pullLoading = ref(false);
const pullSaving = ref(false);
const pullError = ref("");
const pullTemplateUsed = ref("");
const pullSource = ref<{ scope: "editor" | "card" | "global"; id?: string }>({ scope: "editor" });

// 测速状态
const speedMap = ref<Record<string, SpeedResult>>({});
const speedBusy = ref<Record<string, string>>({}); // ownerKey -> 正在测的 model / "all"
const bulkSpeedBusy = ref(false);
const bulkSpeedMsg = ref("");

// 多场景
const scenarios = ref<AiScenario[] | null>(null);
const scenarioDefaults = ref<AiScenario[]>([]);
const scenarioBusy = ref("");
const scenarioTest = ref<Record<string, { ok: boolean; message: string; text?: string }>>({});

onMounted(() => {
  api<Usage[]>("/ai/admin/usage")
    .then((d) => (list.value = d))
    .catch((e) => {
      error.value = e instanceof Error ? e.message : "加载失败";
      if (list.value === null) list.value = [];
    });
  api<AiConfig>("/ai/admin/config")
    .then((d) => {
      d.models = Array.isArray(d.models) && d.models.length ? d.models : d.model ? [d.model] : [];
      d.template = d.template || "auto";
      cfg.value = d;
    })
    .catch(() => {});
  api<{ providers: AiProvider[]; active_id: string }>("/ai/admin/providers")
    .then((d) => {
      providers.value = d.providers.map((p) => ({
        ...p,
        models: Array.isArray(p.models) && p.models.length ? p.models : p.model ? [p.model] : [],
        template: p.template || "auto",
        enabled: p.enabled !== false,
      }));
      activeId.value = d.active_id;
    })
    .catch(() => (providers.value = []));
  api<{ scenarios: AiScenario[]; defaults: AiScenario[] }>("/ai/admin/scenarios")
    .then((d) => {
      scenarios.value = d.scenarios;
      scenarioDefaults.value = d.defaults;
    })
    .catch(() => (scenarios.value = []));
});

const total = computed(() => (list.value ?? []).reduce((a, u) => a + u.total_usage, 0));

/** 当前生效的已启用接口模板（非空时聊天优先走该模板而非全局配置） */
const activeProvider = computed(
  () => (providers.value ?? []).find((p) => p.id === activeId.value && p.enabled) || null,
);

async function testGlobal() {
  if (!cfg.value) return;
  globalTestBusy.value = true;
  globalTestResult.value = null;
  try {
    const d = await api<{ ok?: boolean; message: string }>("/ai/admin/providers/test", {
      method: "POST",
      body: JSON.stringify({
        scope: "global",
        base_url: cfg.value.base_url,
        model: cfg.value.model,
        models: cfg.value.models,
        template: cfg.value.template,
        api_key: newKey.value || undefined,
      }),
    });
    globalTestResult.value = { ok: !!d.ok, message: d.message };
  } catch (e) {
    globalTestResult.value = { ok: false, message: e instanceof Error ? e.message : "测试失败" };
  } finally {
    globalTestBusy.value = false;
  }
}

async function useGlobalAsActive() {
  error.value = "";
  try {
    await api("/ai/admin/providers/activate", { method: "POST", body: JSON.stringify({ id: "" }) });
    activeId.value = "";
    success.value = "已设为优先使用全局 AI 配置（聊天仍会保留模板兜底故障转移）";
  } catch (e) {
    error.value = e instanceof Error ? e.message : "切换失败";
  }
}

async function saveConfig() {
  if (!cfg.value) return;
  error.value = "";
  success.value = "";
  busy.value = true;
  try {
    const updated = await api<AiConfig>("/ai/admin/config", {
      method: "POST",
      body: JSON.stringify({
        enabled: cfg.value.enabled,
        base_url: cfg.value.base_url,
        model: cfg.value.model,
        models: cfg.value.models,
        template: cfg.value.template,
        daily_limit: cfg.value.daily_limit,
        api_key: newKey.value,
        clear_key: clearKey.value,
      }),
    });
    updated.models = Array.isArray(updated.models) ? updated.models : [];
    cfg.value = updated;
    newKey.value = "";
    clearKey.value = false;
    success.value = "AI 配置已保存（含接口模板与多个模型）";
  } catch (e) {
    error.value = e instanceof Error ? e.message : "保存失败";
  } finally {
    busy.value = false;
  }
}

// —— 测速结果辅助 ——
function speedKey(owner: string, model: string) {
  return `${owner}::${model}`;
}
function getSpeed(owner: string, model: string): SpeedResult | undefined {
  return speedMap.value[speedKey(owner, model)];
}
function speedLabels(owner: string): Record<string, string> {
  const out: Record<string, string> = {};
  const prefix = `${owner}::`;
  for (const [k, v] of Object.entries(speedMap.value)) {
    if (k.startsWith(prefix) && v.ok && v.tps !== undefined) {
      out[k.slice(prefix.length)] = `${v.tps} t/s`;
    }
  }
  return out;
}

/** 当前测速最快且可用的已保存模板（用于一键切到最快） */
const fastestProvider = computed(() => {
  let best: { id: string; model: string; tps: number } | null = null;
  for (const p of providers.value ?? []) {
    if (!p.enabled) continue;
    for (const m of p.models) {
      const r = getSpeed(p.id, m);
      if (r?.ok && r.tps !== undefined && (!best || r.tps > best.tps)) {
        best = { id: p.id, model: m, tps: r.tps };
      }
    }
  }
  return best;
});

// —— 拉取模型 ——
async function openPull(scope: "editor" | "card" | "global", p?: AiProvider) {
  const owner = scope === "editor" ? "editor" : scope === "global" ? "global" : p!.id;
  pullOwner.value = owner;
  pullSource.value = { scope, id: p?.id };
  pullModels.value = [];
  pullError.value = "";
  pullTemplateUsed.value = "";

  let payload: Record<string, unknown> = {};
  if (scope === "editor" && editing.value) {
    payload = { id: editing.value.id, provider: { ...editing.value } };
  } else if (scope === "card" && p) {
    payload = { id: p.id };
  } else if (scope === "global" && cfg.value) {
    payload = {
      scope: "global",
      base_url: cfg.value.base_url,
      template: cfg.value.template,
      model: cfg.value.model,
      api_key: newKey.value || undefined,
    };
  }
  await fetchPull(payload);
}

async function fetchPull(payload: Record<string, unknown>) {
  pullLoading.value = true;
  pullError.value = "";
  try {
    const d = await api<{ models: string[]; template_used: string }>("/ai/admin/providers/pull-models", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    pullModels.value = d.models;
    pullTemplateUsed.value = d.template_used;
  } catch (e) {
    pullError.value = e instanceof Error ? e.message : "拉取模型失败";
  } finally {
    pullLoading.value = false;
  }
}

async function reloadPull() {
  const s = pullSource.value;
  if (s.scope === "editor" && editing.value) {
    await fetchPull({ id: editing.value.id, provider: { ...editing.value } });
  } else if (s.scope === "card" && s.id) {
    await fetchPull({ id: s.id });
  } else if (s.scope === "global" && cfg.value) {
    await fetchPull({
      scope: "global",
      base_url: cfg.value.base_url,
      template: cfg.value.template,
      model: cfg.value.model,
      api_key: newKey.value || undefined,
    });
  }
}

async function applyPulled(selected: string[]) {
  if (!selected.length) return;
  const s = pullSource.value;
  if (s.scope === "editor" && editing.value) {
    const merged = [...editing.value.models];
    for (const m of selected) if (!merged.includes(m) && merged.length < 30) merged.push(m);
    editing.value.models = merged;
    if (!editing.value.model) editing.value.model = merged[0] || "";
    pullOwner.value = "";
    success.value = `已加入 ${selected.length} 个模型，记得点击「保存模板」生效`;
  } else if (s.scope === "global" && cfg.value) {
    const merged = [...cfg.value.models];
    for (const m of selected) if (!merged.includes(m) && merged.length < 30) merged.push(m);
    cfg.value.models = merged;
    if (!cfg.value.model) cfg.value.model = merged[0] || "";
    pullOwner.value = "";
    success.value = `已加入 ${selected.length} 个模型，记得点击「保存 AI 设置」生效`;
  } else if (s.scope === "card" && s.id) {
    pullSaving.value = true;
    const target = providers.value?.find((x) => x.id === s.id);
    if (target) {
      const merged = [...target.models];
      for (const m of selected) if (!merged.includes(m) && merged.length < 30) merged.push(m);
      await saveProviders((providers.value ?? []).map((x) => (x.id === target.id ? { ...target, models: merged } : x)), `已为「${target.name}」添加 ${selected.length} 个模型`);
      pullOwner.value = "";
    }
    pullSaving.value = false;
  }
}

// —— 测速 ——
async function runSpeedtest(owner: string, model: string, payload: Record<string, unknown>) {
  speedBusy.value = { ...speedBusy.value, [owner]: model };
  try {
    const d = await api<SpeedResult>("/ai/admin/providers/speedtest", {
      method: "POST",
      body: JSON.stringify({ ...payload, model }),
    });
    speedMap.value = { ...speedMap.value, [speedKey(owner, model)]: { ...d, model } };
    return d;
  } catch (e) {
    const res: SpeedResult = { ok: false, model, message: e instanceof Error ? e.message : "测速失败" };
    speedMap.value = { ...speedMap.value, [speedKey(owner, model)]: res };
    return res;
  } finally {
    const next = { ...speedBusy.value };
    delete next[owner];
    speedBusy.value = next;
  }
}

function speedDraftModel() {
  if (!editing.value) return;
  const m = editing.value.model || editing.value.models[0] || "gpt-4o-mini";
  void runSpeedtest("draft", m, { id: editing.value.id, provider: { ...editing.value } });
}

function speedGlobalModel() {
  if (!cfg.value) return;
  const m = cfg.value.model || "gpt-4o-mini";
  void runSpeedtest("global", m, {
    scope: "global",
    base_url: cfg.value.base_url,
    template: cfg.value.template,
    api_key: newKey.value || undefined,
  });
}

function speedCardModel(p: AiProvider, m?: string) {
  const model = m || p.model || p.models[0] || "gpt-4o-mini";
  void runSpeedtest(p.id, model, { id: p.id, model });
}

async function speedAllModelsOf(p: AiProvider) {
  const models = p.models.length ? p.models : [p.model];
  for (const m of models) {
    await runSpeedtest(p.id, m, { id: p.id, model: m });
  }
}

async function speedAllProviders() {
  if (bulkSpeedBusy.value) return;
  bulkSpeedBusy.value = true;
  bulkSpeedMsg.value = "";
  const targets = (providers.value ?? []).filter((p) => p.enabled && p.api_key);
  if (!targets.length) {
    bulkSpeedMsg.value = "暂无可测速的已配置密钥模板";
    bulkSpeedBusy.value = false;
    return;
  }
  // 并发 3 个模板，逐个模板测默认模型
  let cursor = 0;
  let done = 0;
  const worker = async () => {
    while (cursor < targets.length) {
      const p = targets[cursor++];
      await runSpeedtest(p.id, p.model, { id: p.id, model: p.model });
      done++;
      bulkSpeedMsg.value = `正在测速... (${done}/${targets.length})`;
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, targets.length) }, worker));
  const okCount = targets.filter((p) => getSpeed(p.id, p.model)?.ok).length;
  bulkSpeedMsg.value = `全部测速完成：${okCount}/${targets.length} 个默认模型测速成功`;
  bulkSpeedBusy.value = false;
}

// —— 接口模板操作 ——
async function saveProviders(next: AiProvider[], msg = "接口模板已保存") {
  error.value = "";
  success.value = "";
  provBusy.value = "save";
  try {
    const clean = next.map((p) => {
      const models = Array.isArray(p.models) ? p.models.filter(Boolean) : [];
      const model = p.model || models[0] || "gpt-4o-mini";
      return { ...p, model, models: models.includes(model) ? models : [model, ...models] };
    });
    const d = await api<{ providers: AiProvider[] }>("/ai/admin/providers/save", {
      method: "POST",
      body: JSON.stringify({ providers: clean }),
    });
    providers.value = d.providers;
    editing.value = null;
    editingKeyHint.value = "";
    success.value = msg;
  } catch (e) {
    error.value = e instanceof Error ? e.message : "保存失败";
  } finally {
    provBusy.value = "";
  }
}

async function activateProvider(id: string, model?: string) {
  provBusy.value = id;
  error.value = "";
  try {
    await api("/ai/admin/providers/activate", { method: "POST", body: JSON.stringify({ id, model }) });
    activeId.value = id;
    if (model && providers.value) {
      providers.value = providers.value.map((p) =>
        p.id === id ? { ...p, model, models: p.models.includes(model) ? p.models : [model, ...p.models] } : p,
      );
    }
    success.value = model ? `已切换到该接口，并选用模型 ${model}` : "已切换当前使用的 AI 接口";
  } catch (e) {
    error.value = e instanceof Error ? e.message : "切换失败";
  } finally {
    provBusy.value = "";
  }
}

async function testProvider(id: string) {
  provBusy.value = id;
  try {
    const d = await api<{ ok?: boolean; message: string }>("/ai/admin/providers/test", {
      method: "POST",
      body: JSON.stringify({ id }),
    });
    testResult.value = { ...testResult.value, [id]: { ok: !!d.ok, message: d.message } };
  } catch (e) {
    testResult.value = { ...testResult.value, [id]: { ok: false, message: e instanceof Error ? e.message : "测试失败" } };
  } finally {
    provBusy.value = "";
  }
}

async function testDraft() {
  if (!editing.value) return;
  draftTesting.value = true;
  draftTestResult.value = null;
  try {
    const d = await api<{ ok?: boolean; message: string }>("/ai/admin/providers/test", {
      method: "POST",
      body: JSON.stringify({ id: editing.value.id, provider: { ...editing.value } }),
    });
    draftTestResult.value = { ok: !!d.ok, message: d.message };
  } catch (e) {
    draftTestResult.value = { ok: false, message: e instanceof Error ? e.message : "测试失败" };
  } finally {
    draftTesting.value = false;
  }
}

async function runHealth() {
  healthBusy.value = true;
  healthMsg.value = "";
  try {
    const d = await api<{
      results: { id: string; name: string; ok: boolean; ms: number; message: string }[];
      active_id: string;
      switched_to: string;
    }>("/ai/admin/providers/health", { method: "POST" });
    const next = { ...testResult.value };
    for (const r of d.results) next[r.id] = { ok: r.ok, message: r.message };
    testResult.value = next;
    activeId.value = d.active_id;
    const healthy = d.results.filter((r) => r.ok).length;
    const switched = d.results.find((r) => r.id === d.switched_to);
    healthMsg.value = d.switched_to
      ? `已自动切换到可用接口「${switched?.name || d.switched_to}」`
      : `体检完成：${healthy}/${d.results.length} 个接口可用`;
  } catch (e) {
    healthMsg.value = e instanceof Error ? e.message : "体检失败";
  } finally {
    healthBusy.value = false;
  }
}

function fillPresetInto(p: AiProvider, presetName: string) {
  const preset = PRESET_PROVIDERS.find((x) => x.name === presetName);
  if (!preset) return;
  p.name = p.name && PRESET_PROVIDERS.some((x) => x.name === p.name) ? preset.name : p.name || preset.name;
  p.base_url = preset.base_url;
  p.template = preset.template;
  p.model = preset.model;
  p.models = [preset.model];
}

function newProvider(presetName?: string) {
  const p: AiProvider = { ...emptyProvider(), id: crypto.randomUUID(), models: [] };
  p.models = [];
  if (presetName) {
    fillPresetInto(p, presetName);
  } else {
    p.models = [p.model];
  }
  editing.value = p;
  editingKeyHint.value = "";
  draftTestResult.value = null;
  pullOwner.value = "";
}

function editProvider(p: AiProvider) {
  // 输入框留空展示：避免把脱敏串填进密码框造成误粘贴；后端对空密钥自动沿用已存密钥
  editing.value = JSON.parse(JSON.stringify({ ...p, api_key: "" })) as AiProvider;
  editingKeyHint.value = p.api_key || "";
  draftTestResult.value = null;
  pullOwner.value = "";
}

function onPresetChange(e: Event) {
  const val = (e.target as HTMLSelectElement).value;
  if (editing.value && val) fillPresetInto(editing.value, val);
}

function saveEditingProvider() {
  if (!editing.value) return;
  if (!editing.value.models.length && editing.value.model) editing.value.models = [editing.value.model];
  const list = providers.value ?? [];
  const exists = list.some((p) => p.id === editing.value!.id);
  void saveProviders(exists ? list.map((p) => (p.id === editing.value!.id ? { ...editing.value! } : p)) : [...list, { ...editing.value }]);
}

function removeProvider(p: AiProvider) {
  if (confirm(`确定删除模板「${p.name}」？`)) void saveProviders((providers.value ?? []).filter((x) => x.id !== p.id));
}

function toggleProvider(p: AiProvider) {
  void saveProviders((providers.value ?? []).map((x) => (x.id === p.id ? { ...x, enabled: !p.enabled } : x)), `已${p.enabled ? "停用" : "启用"}模板「${p.name}」`);
}

// —— 场景操作 ——
function patchScenario(id: string, patch: Partial<AiScenario>) {
  if (!scenarios.value) return;
  scenarios.value = scenarios.value.map((s) => (s.id === id ? { ...s, ...patch } : s));
}

async function saveScenarios() {
  if (!scenarios.value) return;
  error.value = "";
  success.value = "";
  scenarioBusy.value = "save";
  try {
    const d = await api<{ scenarios: AiScenario[] }>("/ai/admin/scenarios", {
      method: "POST",
      body: JSON.stringify({ scenarios: scenarios.value }),
    });
    scenarios.value = d.scenarios;
    success.value = "AI 场景配置已保存";
  } catch (e) {
    error.value = e instanceof Error ? e.message : "保存失败";
  } finally {
    scenarioBusy.value = "";
  }
}

async function testScenario(id: string) {
  scenarioBusy.value = id;
  try {
    const d = await api<{ ok: boolean; message: string; text?: string }>("/ai/admin/scenarios/test", {
      method: "POST",
      body: JSON.stringify({ id, sample: SCENARIO_SAMPLES[id] || "" }),
    });
    scenarioTest.value = { ...scenarioTest.value, [id]: { ok: d.ok, message: d.message, text: d.text } };
  } catch (e) {
    scenarioTest.value = { ...scenarioTest.value, [id]: { ok: false, message: e instanceof Error ? e.message : "测试失败" } };
  } finally {
    scenarioBusy.value = "";
  }
}
</script>

<template>
  <div class="px-6 py-6">
    <h1 class="text-[1.35rem] font-bold text-slate-900 mb-6">AI 管理</h1>

    <div class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
      <div
        v-for="c in [
          { label: '使用用户数', value: list?.length ?? 0, tone: 'green' },
          { label: '总调用次数', value: total, tone: 'blue' },
          { label: 'AI 功能', value: cfg?.enabled ? '开启' : '关闭', tone: 'slate' },
          { label: '接口模板', value: providers?.length ?? 0, tone: 'amber' },
        ]"
        :key="c.label"
        :class="`stat-card sc-${c.tone} rounded-[16px] p-4`"
      >
        <div class="text-[0.82rem] font-medium">{{ c.label }}</div>
        <div class="text-[1.8rem] font-extrabold mt-1">{{ c.value }}</div>
      </div>
    </div>

    <ErrorNote :message="error" class="mb-3" />
    <SuccessNote :message="success" class="mb-3" />

    <!-- AI 配置表单 -->
    <div class="bg-white border border-slate-200 rounded-[16px] shadow-[0_1px_2px_rgba(0,0,0,0.04)] mb-6 p-6">
      <div class="flex items-center justify-between mb-4">
        <h3 class="text-[1.05rem] font-bold text-slate-800">全局 AI 配置（全局兜底接口，可直接测试与使用）</h3>
      </div>
      <p v-if="cfg === null" class="text-slate-400 text-sm">加载配置中...</p>
      <div v-else class="flex flex-col gap-4">
        <div
          v-if="activeProvider"
          class="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-[12px] bg-amber-50/80 border border-amber-200 text-[0.82rem] text-amber-800"
        >
          <span>当前聊天优先使用接口模板<b>「{{ activeProvider.name }}」</b>（模型 {{ activeProvider.model }}，密钥 {{ activeProvider.api_key }}）。若模板密钥失效会自动回退到下方全局配置。</span>
          <button type="button" @click="useGlobalAsActive" class="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-800 text-[0.78rem] font-medium hover:bg-amber-100 cursor-pointer">改为优先使用全局配置</button>
        </div>
        <div class="flex items-center justify-between gap-3">
          <span class="text-[0.9rem] text-slate-600">启用 AI 功能总开关</span>
          <button
            type="button"
            role="switch"
            :aria-checked="cfg.enabled"
            @click="cfg = { ...cfg, enabled: !cfg.enabled }"
            class="relative w-11 h-6 rounded-full transition-colors duration-300 cursor-pointer"
            :class="cfg.enabled ? 'bg-[color:var(--green,#10b981)]' : 'bg-slate-200'"
          >
            <span class="absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all duration-300" :class="cfg.enabled ? 'left-[22px]' : 'left-0.5'" />
          </button>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div class="flex flex-col gap-2">
            <label class="text-slate-600 text-[0.85rem] font-medium">接口协议模板</label>
            <select v-model="cfg.template" class="w-full bg-slate-50 border border-slate-200 rounded-[12px] px-3 py-3 text-slate-800 text-[0.86rem] focus:outline-none focus:border-[#3b82f6] cursor-pointer">
              <option v-for="o in TEMPLATE_OPTIONS" :key="o.value" :value="o.value">{{ o.label }}</option>
            </select>
            <span class="text-[0.74rem] text-slate-400 leading-snug">{{ templateHint(cfg.template) }}</span>
          </div>
          <div class="flex flex-col gap-2">
            <label class="text-slate-600 text-[0.85rem] font-medium">API 端点 Base URL</label>
            <input v-model="cfg.base_url" class="w-full bg-slate-50 border border-slate-200 rounded-[12px] px-4 py-3 text-slate-800 text-[0.9rem] focus:outline-none focus:border-[#3b82f6]" placeholder="https://api.openai.com/v1" />
          </div>
          <div class="flex flex-col gap-2">
            <label class="text-slate-600 text-[0.85rem] font-medium">默认模型</label>
            <input v-model="cfg.model" class="w-full bg-slate-50 border border-slate-200 rounded-[12px] px-4 py-3 text-slate-800 text-[0.9rem] font-mono focus:outline-none focus:border-[#3b82f6]" placeholder="gpt-4o-mini" />
          </div>
        </div>

        <div class="bg-slate-50/70 border border-slate-200 rounded-[12px] p-4">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
            <span class="text-[0.86rem] font-semibold text-slate-700">多个模型（点击标签切换默认模型，默认模型失败可自动尝试备选）</span>
            <div class="flex items-center gap-2">
              <button type="button" @click="openPull('global')" class="px-3 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-700 text-[0.8rem] font-medium hover:bg-emerald-50 cursor-pointer">拉取模型</button>
              <button type="button" :disabled="speedBusy['global'] !== undefined" @click="speedGlobalModel" class="px-3 py-1.5 rounded-lg bg-white border border-sky-300 text-sky-700 text-[0.8rem] font-medium hover:bg-sky-50 disabled:opacity-50 cursor-pointer">
                {{ speedBusy['global'] ? `测速中 (${speedBusy['global']})...` : "测当前模型速度 t/s" }}
              </button>
            </div>
          </div>
          <AiModelChips
            v-model:models="cfg.models"
            v-model:model="cfg.model"
            :speed-labels="speedLabels('global')"
          />
          <div v-if="getSpeed('global', cfg.model)" class="mt-3 text-[0.82rem] rounded-lg px-3 py-2 border" :class="getSpeed('global', cfg.model)!.ok ? 'bg-sky-50 border-sky-200 text-sky-800' : 'bg-red-50 border-red-200 text-red-600'">
            <template v-if="getSpeed('global', cfg.model)!.ok">
              <b class="text-sky-900">{{ getSpeed('global', cfg.model)!.tps }} t/s</b>
              · 首字延迟 {{ getSpeed('global', cfg.model)!.ttft_ms }}ms · 总耗时 {{ getSpeed('global', cfg.model)!.total_ms }}ms · 输出约 {{ getSpeed('global', cfg.model)!.tokens }} tokens
              <span v-if="getSpeed('global', cfg.model)!.estimated" class="text-[0.74rem]">（估算/平均）</span>
            </template>
            <template v-else>{{ getSpeed('global', cfg.model)!.message }}</template>
          </div>
          <AiModelPullPanel
            v-if="pullOwner === 'global'"
            :models="pullModels"
            :loading="pullLoading"
            :error="pullError"
            :template-used="pullTemplateUsed"
            @apply="applyPulled"
            @close="pullOwner = ''"
            @reload="reloadPull"
          />
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div class="flex flex-col gap-2">
            <label class="text-slate-600 text-[0.85rem] font-medium">
              API 密钥
              <span v-if="cfg.api_key" class="text-emerald-600 text-[0.78rem]">（{{ cfg.api_key }}{{ cfg.api_key_tail ? `，尾号 ${cfg.api_key_tail}` : "" }}，留空不改）</span>
              <span v-else class="text-red-500 text-[0.78rem]">（未配置）</span>
            </label>
            <input
              type="password"
              v-model="newKey"
              @input="clearKey = false"
              class="w-full bg-slate-50 border border-slate-200 rounded-[12px] px-4 py-3 text-slate-800 text-[0.9rem] focus:outline-none focus:border-[#3b82f6]"
              placeholder="粘贴对应供应商的 API Key"
              autocomplete="new-password"
            />
          </div>
          <div class="flex flex-col gap-2">
            <label class="text-slate-600 text-[0.85rem] font-medium">每日限额</label>
            <input type="number" min="1" max="1000" :value="cfg.daily_limit" @input="cfg = { ...cfg, daily_limit: Number(($event.target as HTMLInputElement).value) }" class="w-full bg-slate-50 border border-slate-200 rounded-[12px] px-4 py-3 text-slate-800 text-[0.9rem] focus:outline-none focus:border-[#3b82f6]" />
          </div>
        </div>
        <p v-if="clearKey" class="text-red-500 text-[0.8rem]">保存后将清除已配置的 API 密钥</p>
        <button v-if="cfg.api_key && !clearKey" type="button" @click="clearKey = true; newKey = ''" class="text-left text-[0.8rem] text-red-500 hover:text-red-600 cursor-pointer bg-transparent border-none">清除已保存的密钥</button>
        <div class="flex flex-wrap items-center gap-3">
          <button type="button" @click="saveConfig" :disabled="busy" class="px-6 py-2 rounded-[12px] bg-[color:var(--green,#10b981)] text-white text-[0.9rem] font-semibold hover:bg-[color:var(--green-dark,#059669)] transition-colors disabled:opacity-50 cursor-pointer">{{ busy ? "保存中..." : "保存 AI 设置" }}</button>
          <button type="button" @click="testGlobal" :disabled="globalTestBusy" class="px-4 py-2 rounded-[12px] bg-white border border-slate-300 text-slate-700 text-[0.88rem] font-medium hover:bg-slate-50 disabled:opacity-50 cursor-pointer">{{ globalTestBusy ? "测试中..." : "测试连通（用当前输入的新 Key）" }}</button>
          <span v-if="globalTestResult" class="text-[0.82rem]" :class="globalTestResult.ok ? 'text-emerald-600' : 'text-red-500'">{{ globalTestResult.message }}</span>
        </div>
      </div>
    </div>

    <!-- 总开关未开启警告 -->
    <div v-if="cfg && !cfg.enabled" class="mb-6 px-4 py-3 rounded-[12px] bg-amber-50 border border-amber-200 text-amber-700 text-[0.88rem] flex items-start gap-3">
      <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="mt-1 flex-shrink-0" aria-hidden="true">
        <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
        <path d="M12 9v4" />
        <path d="M12 17h.01" />
      </svg>
      <span>
        AI 总开关未开启，当前为<b>演示模式</b>：即使下方模板已配置并切换，聊天也不会真正调用接口。请先打开上方「启用 AI 功能总开关」并保存。
      </span>
    </div>

    <!-- 接口模板 -->
    <div class="bg-white border border-slate-200 rounded-[16px] shadow-[0_1px_2px_rgba(0,0,0,0.04)] mb-6 p-6">
      <div class="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h3 class="text-[1.05rem] font-bold text-slate-800">接口模板与多模型</h3>
          <p class="text-[0.82rem] text-slate-500 mt-1 leading-relaxed max-w-3xl">
            支持 <b>自动匹配并切换接口协议</b>（OpenAI / Anthropic / Gemini）、<b>填多个模型</b>（失败自动换备选模型/模板）、<b>拉取上游模型列表</b>、<b>流式测速 t/s</b>。调用失败会自动按顺序切换可用接口并记忆为当前接口。
          </p>
          <p v-if="healthMsg" class="mt-1 text-[0.8rem] text-emerald-600">{{ healthMsg }}</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            :disabled="healthBusy || !(providers ?? []).length"
            @click="runHealth()"
            class="px-4 py-2 rounded-[12px] bg-slate-50 border border-slate-200 text-slate-600 text-[0.85rem] font-medium hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            {{ healthBusy ? "体检中..." : "一键体检" }}
          </button>
          <button
            type="button"
            :disabled="bulkSpeedBusy || !(providers ?? []).length"
            @click="speedAllProviders"
            class="px-4 py-2 rounded-[12px] bg-sky-50 border border-sky-200 text-sky-700 text-[0.85rem] font-semibold hover:bg-sky-100 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            {{ bulkSpeedBusy ? "测速中..." : "全部测速 t/s" }}
          </button>
          <button
            type="button"
            @click="newProvider()"
            class="px-4 py-2 rounded-[12px] bg-[color:var(--green,#10b981)] text-white text-[0.85rem] font-semibold hover:bg-[color:var(--green-dark,#059669)] transition-colors whitespace-nowrap cursor-pointer"
          >
            + 新增模板
          </button>
        </div>
      </div>

      <div v-if="bulkSpeedMsg || fastestProvider" class="mb-4 flex flex-wrap items-center gap-3 px-4 py-2.5 rounded-[12px] bg-sky-50/60 border border-sky-100 text-[0.84rem] text-sky-900">
        <span v-if="bulkSpeedMsg">{{ bulkSpeedMsg }}</span>
        <template v-if="fastestProvider && !bulkSpeedBusy">
          <span class="text-sky-700">
            最快：<b class="font-mono">{{ fastestProvider.model }}</b>（{{ fastestProvider.tps }} t/s）
          </span>
          <button
            type="button"
            @click="activateProvider(fastestProvider.id, fastestProvider.model)"
            class="px-3 py-1 rounded-lg bg-sky-600 text-white text-[0.78rem] font-semibold hover:bg-sky-700 cursor-pointer border-none"
          >一键启用最快模型</button>
        </template>
      </div>

      <!-- 编辑模板 -->
      <div v-if="editing" class="border border-emerald-200 bg-emerald-50/40 rounded-[12px] p-5 mb-5 flex flex-col gap-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h4 class="font-semibold text-slate-800 text-[0.95rem] m-0">{{ providers?.some((p) => p.id === editing!.id) ? "编辑接口模板" : "新增接口模板" }}</h4>
          <div class="flex items-center gap-2">
            <span class="text-[0.8rem] text-slate-500">快捷填充供应商模板：</span>
            <select @change="onPresetChange($event)" class="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-[0.8rem] text-slate-700 cursor-pointer">
              <option value="" selected disabled>选择供应商预设...</option>
              <option v-for="pr in PRESET_PROVIDERS" :key="pr.name" :value="pr.name">{{ pr.name }}</option>
            </select>
          </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div class="md:col-span-3 flex flex-col gap-1.5">
            <label class="text-slate-600 text-[0.82rem] font-medium">模板名称</label>
            <input v-model="editing.name" class="w-full bg-white border border-slate-200 rounded-[10px] px-3 py-2 text-[0.88rem] focus:outline-none focus:border-emerald-500" placeholder="如：DeepSeek 主力" />
          </div>
          <div class="md:col-span-5 flex flex-col gap-1.5">
            <label class="text-slate-600 text-[0.82rem] font-medium">接口协议模板（自动切换报文格式）</label>
            <select v-model="editing.template" class="w-full bg-white border border-slate-200 rounded-[10px] px-3 py-2 text-[0.86rem] focus:outline-none focus:border-emerald-500 cursor-pointer">
              <option v-for="o in TEMPLATE_OPTIONS" :key="o.value" :value="o.value">{{ o.label }}</option>
            </select>
            <span class="text-[0.72rem] text-slate-500 leading-snug">{{ templateHint(editing.template) }}</span>
          </div>
          <div class="md:col-span-4 flex flex-col gap-1.5">
            <label class="text-slate-600 text-[0.82rem] font-medium">启用状态</label>
            <label class="flex items-center gap-2 bg-white border border-slate-200 rounded-[10px] px-3 py-2.5 text-[0.85rem] text-slate-700 cursor-pointer">
              <input type="checkbox" v-model="editing.enabled" class="accent-emerald-600" />
              <span>启用该模板参与自动调用与故障切换</span>
            </label>
          </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div class="flex flex-col gap-1.5">
            <label class="text-slate-600 text-[0.82rem] font-medium">API 端点 Base URL</label>
            <input v-model="editing.base_url" class="w-full bg-white border border-slate-200 rounded-[10px] px-3 py-2 text-[0.88rem] font-mono focus:outline-none focus:border-emerald-500" placeholder="https://api.openai.com/v1" />
          </div>
          <div class="flex flex-col gap-1.5">
            <label class="text-slate-600 text-[0.82rem] font-medium">API 密钥 <span v-if="editingKeyHint" class="text-emerald-600 text-[0.76rem]">（已保存 {{ editingKeyHint }}，留空不改，粘贴新 Key 可更换）</span></label>
            <input type="password" v-model="editing.api_key" class="w-full bg-white border border-slate-200 rounded-[10px] px-3 py-2 text-[0.88rem] focus:outline-none focus:border-emerald-500" :placeholder="editingKeyHint ? '留空沿用已保存密钥，或粘贴新密钥' : 'sk-...'" autocomplete="new-password" />
          </div>
        </div>

        <div class="bg-white border border-slate-200 rounded-[12px] p-4">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <span class="text-[0.86rem] font-semibold text-slate-700">多个模型</span>
              <span class="ml-2 text-[0.76rem] text-slate-500">★ 为默认模型；默认失败时自动尝试列表中其余模型（最多前 3 个）</span>
            </div>
            <div class="flex items-center gap-2">
              <button type="button" @click="openPull('editor')" class="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[0.8rem] font-medium hover:bg-emerald-100 cursor-pointer">拉取模型</button>
              <button
                type="button"
                :disabled="speedBusy['draft'] !== undefined || !editing.model"
                @click="speedDraftModel"
                class="px-3 py-1.5 rounded-lg bg-sky-50 border border-sky-200 text-sky-700 text-[0.8rem] font-medium hover:bg-sky-100 disabled:opacity-50 cursor-pointer"
              >{{ speedBusy['draft'] ? `测速中 (${speedBusy['draft']})...` : "测当前模型速度 t/s" }}</button>
            </div>
          </div>
          <AiModelChips
            v-model:models="editing.models"
            v-model:model="editing.model"
            :speed-labels="speedLabels('draft')"
          />
          <div v-if="editing.model && getSpeed('draft', editing.model)" class="mt-3 text-[0.82rem] rounded-lg px-3 py-2 border" :class="getSpeed('draft', editing.model)!.ok ? 'bg-sky-50 border-sky-200 text-sky-800' : 'bg-red-50 border-red-200 text-red-600'">
            <template v-if="getSpeed('draft', editing.model)!.ok">
              <b class="text-sky-900 text-[0.95rem]">{{ getSpeed('draft', editing.model)!.tps }} t/s</b>
              · 首字延迟 {{ getSpeed('draft', editing.model)!.ttft_ms }}ms · 总耗时 {{ getSpeed('draft', editing.model)!.total_ms }}ms · 输出约 {{ getSpeed('draft', editing.model)!.tokens }} tokens
              <span class="text-[0.75rem] ml-1">({{ getSpeed('draft', editing.model)!.template_used }}<template v-if="getSpeed('draft', editing.model)!.estimated">，估算/平均速率</template>)</span>
              <div v-if="getSpeed('draft', editing.model)!.preview" class="mt-1 text-[0.76rem] text-slate-500 truncate">输出预览：{{ getSpeed('draft', editing.model)!.preview }}</div>
            </template>
            <template v-else>测速失败：{{ getSpeed('draft', editing.model)!.message }}</template>
          </div>
          <AiModelPullPanel
            v-if="pullOwner === 'editor'"
            :models="pullModels"
            :loading="pullLoading"
            :error="pullError"
            :template-used="pullTemplateUsed"
            @apply="applyPulled"
            @close="pullOwner = ''"
            @reload="reloadPull"
          />
        </div>

        <div class="flex flex-wrap items-center gap-3">
          <button
            type="button"
            :disabled="provBusy === 'save' || !editing.name.trim()"
            @click="saveEditingProvider"
            class="px-4 py-2 rounded-[10px] bg-[color:var(--green,#10b981)] text-white text-[0.85rem] font-semibold hover:bg-[color:var(--green-dark,#059669)] transition-colors disabled:opacity-50 cursor-pointer"
          >
            {{ provBusy === "save" ? "保存中..." : "保存模板" }}
          </button>
          <button
            type="button"
            :disabled="draftTesting || (!editing.api_key && !editingKeyHint)"
            @click="testDraft"
            class="px-4 py-2 rounded-[10px] bg-white border border-slate-200 text-slate-700 text-[0.85rem] hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >{{ draftTesting ? "测试中..." : "测试连通" }}</button>
          <button type="button" @click="editing = null" class="px-4 py-2 rounded-[10px] bg-white border border-slate-200 text-slate-600 text-[0.85rem] hover:bg-slate-50 cursor-pointer">取消</button>
          <span v-if="draftTestResult" class="text-[0.82rem]" :class="draftTestResult.ok ? 'text-emerald-600' : 'text-red-500'">{{ draftTestResult.message }}</span>
        </div>
      </div>

      <p v-if="providers === null" class="text-slate-400 text-sm">加载模板中...</p>
      <p v-else-if="providers.length === 0 && !editing" class="text-slate-400 text-sm leading-relaxed">
        暂无接口模板。点击「+ 新增模板」添加后，可享受多模型选择、自动协议切换、拉取模型和 t/s 测速；不添加时使用上方「全局 AI 配置」中的端点。
      </p>

      <div v-else class="flex flex-col gap-3">
        <div
          v-for="p in providers"
          :key="p.id"
          class="border rounded-[12px] p-4"
          :class="activeId === p.id ? 'border-emerald-400 bg-emerald-50/50 ring-1 ring-emerald-100' : p.enabled ? 'border-slate-200 bg-white' : 'border-slate-200 bg-slate-50/70 opacity-85'"
        >
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-semibold text-slate-800 text-[0.96rem]">{{ p.name }}</span>
            <span v-if="activeId === p.id" class="px-2 py-0.5 rounded-full bg-[color:var(--green,#10b981)] text-white text-[0.7rem] font-medium">使用中</span>
            <span v-if="!p.enabled" class="px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 text-[0.7rem] font-medium">已停用</span>
            <span class="px-2 py-0.5 rounded-md bg-sky-50 border border-sky-100 text-sky-700 text-[0.7rem] font-medium">{{ p.template === 'auto' ? '自动模板' : p.template }}</span>
            <span class="text-[0.78rem] text-slate-400 font-mono truncate max-w-[360px]">{{ p.base_url }}</span>

            <div class="ml-auto flex flex-wrap items-center gap-1.5">
              <button v-if="activeId !== p.id" type="button" :disabled="provBusy === p.id" @click="activateProvider(p.id)" class="px-3 py-1.5 rounded-lg bg-[color:var(--green,#10b981)] text-white text-[0.8rem] font-medium hover:bg-[color:var(--green-dark,#059669)] disabled:opacity-50 cursor-pointer">一键启用</button>
              <button type="button" :disabled="speedBusy[p.id] !== undefined" @click="speedCardModel(p)" class="px-3 py-1.5 rounded-lg bg-sky-50 border border-sky-200 text-sky-700 text-[0.8rem] hover:bg-sky-100 disabled:opacity-50 cursor-pointer">
                {{ speedBusy[p.id] ? `测速中` : "测速 t/s" }}
              </button>
              <button v-if="p.models.length > 1" type="button" :disabled="speedBusy[p.id] !== undefined" @click="speedAllModelsOf(p)" class="px-2.5 py-1.5 rounded-lg bg-sky-50/60 border border-sky-100 text-sky-700 text-[0.78rem] hover:bg-sky-100 disabled:opacity-50 cursor-pointer">全部模型测速</button>
              <button type="button" @click="openPull('card', p)" class="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[0.8rem] hover:bg-emerald-100 cursor-pointer">拉取模型</button>
              <button type="button" :disabled="provBusy === p.id" @click="testProvider(p.id)" class="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-600 text-[0.8rem] hover:bg-slate-100 disabled:opacity-50 cursor-pointer">连通</button>
              <button type="button" @click="editProvider(p)" class="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-600 text-[0.8rem] hover:bg-slate-100 cursor-pointer">编辑</button>
              <button type="button" @click="toggleProvider(p)" class="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-600 text-[0.8rem] hover:bg-slate-100 cursor-pointer">{{ p.enabled ? "停用" : "启用" }}</button>
              <button type="button" @click="removeProvider(p)" class="px-3 py-1.5 rounded-lg bg-red-50 border border-red-200 text-red-600 text-[0.8rem] hover:bg-red-100 cursor-pointer">删除</button>
            </div>
          </div>

          <!-- 该模板下的多个模型：点击标签即切换当前默认模型 -->
          <div class="mt-3 flex flex-wrap items-center gap-1.5">
            <span class="text-[0.78rem] text-slate-500 mr-1">模型（{{ p.models.length }}）：</span>
            <template v-for="m in p.models" :key="m">
              <button
                type="button"
                :title="m === p.model ? '当前默认模型' : '点击将该模型设为当前接口默认模型并启用'"
                @click="activateProvider(p.id, m)"
                class="px-2.5 py-1 rounded-lg border text-[0.76rem] font-mono transition-colors cursor-pointer inline-flex items-center gap-1.5"
                :class="m === p.model ? 'bg-emerald-600 text-white border-emerald-600 font-semibold' : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-emerald-400'"
              >
                <span>{{ m }}</span>
                <span v-if="getSpeed(p.id, m)?.ok" class="text-[0.7rem] font-bold" :class="m === p.model ? 'text-emerald-100' : 'text-sky-600'">{{ getSpeed(p.id, m)!.tps }} t/s</span>
              </button>
            </template>
          </div>

          <!-- 各模型测速结果 -->
          <div v-if="p.models.some((m) => getSpeed(p.id, m))" class="mt-3 grid grid-cols-1 md:grid-cols-2 gap-2">
            <div
              v-for="m in p.models.filter((x) => getSpeed(p.id, x))"
              :key="m"
              class="rounded-lg border px-3 py-2 text-[0.8rem]"
              :class="getSpeed(p.id, m)!.ok ? 'bg-white border-sky-200' : 'bg-red-50 border-red-200'"
            >
              <template v-if="getSpeed(p.id, m)!.ok">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-mono font-medium text-slate-800 truncate">{{ m }}</span>
                  <b class="text-sky-700 text-[0.92rem]">{{ getSpeed(p.id, m)!.tps }} t/s</b>
                </div>
                <div class="text-[0.72rem] text-slate-500 mt-1">
                  TTFT {{ getSpeed(p.id, m)!.ttft_ms }}ms · 总耗时 {{ getSpeed(p.id, m)!.total_ms }}ms · {{ getSpeed(p.id, m)!.tokens }} tokens<span v-if="getSpeed(p.id, m)!.estimated">（估算）</span>
                </div>
              </template>
              <template v-else>
                <div class="font-mono text-[0.78rem] text-slate-700 truncate">{{ m }}</div>
                <div class="text-[0.76rem] text-red-600 mt-1">{{ getSpeed(p.id, m)!.message }}</div>
              </template>
            </div>
          </div>

          <p v-if="testResult[p.id]" class="mt-3 text-[0.8rem]" :class="testResult[p.id].ok ? 'text-emerald-600' : 'text-red-500'">{{ testResult[p.id].message }}</p>

          <AiModelPullPanel
            v-if="pullOwner === p.id"
            :models="pullModels"
            :loading="pullLoading"
            :saving="pullSaving"
            :error="pullError"
            :template-used="pullTemplateUsed"
            @apply="applyPulled"
            @close="pullOwner = ''"
            @reload="reloadPull"
          />
        </div>
      </div>
    </div>

    <!-- 多场景 -->
    <div class="bg-white border border-slate-200 rounded-[16px] shadow-[0_1px_2px_rgba(0,0,0,0.04)] mb-6 p-6">
      <div class="flex items-center justify-between gap-3 mb-4 flex-wrap">
        <div>
          <h3 class="text-[1.05rem] font-bold text-slate-800">多场景配置</h3>
          <p class="text-[0.8rem] text-slate-400 mt-1">
            同一套 AI 接口可分别用于玩家对话、工单摘要、入服预审与回复草稿，按场景独立控制提示词、温度和长度。
          </p>
        </div>
        <div class="flex items-center gap-2">
          <button
            type="button"
            :disabled="scenarioBusy === 'save'"
            @click="scenarios = scenarioDefaults"
            class="px-4 py-2 rounded-[12px] bg-slate-50 border border-slate-200 text-slate-600 text-[0.85rem] hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
          >
            恢复默认提示词
          </button>
          <button
            type="button"
            :disabled="scenarioBusy === 'save' || !scenarios"
            @click="saveScenarios()"
            class="px-4 py-2 rounded-[12px] bg-[color:var(--green,#10b981)] text-white text-[0.85rem] font-semibold hover:bg-[color:var(--green-dark,#059669)] disabled:opacity-50 cursor-pointer"
          >
            {{ scenarioBusy === "save" ? "保存中..." : "保存场景配置" }}
          </button>
        </div>
      </div>

      <p v-if="scenarios === null" class="text-slate-400 text-sm">加载场景配置中...</p>
      <div v-else class="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div
          v-for="s in scenarios"
          :key="s.id"
          class="border rounded-[12px] p-4"
          :class="s.enabled ? 'border-slate-200 bg-white' : 'border-slate-200 bg-slate-50/60'"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="font-semibold text-slate-800 text-[0.95rem]">{{ s.name }}</span>
                <span class="text-[0.7rem] font-mono text-slate-400">{{ s.id }}</span>
                <span v-if="!s.enabled" class="px-2 py-1 rounded-full bg-slate-200 text-slate-500 text-[0.68rem]">已停用</span>
              </div>
              <p class="text-[0.78rem] text-slate-500 mt-1 leading-relaxed">{{ s.description }}</p>
            </div>
            <button
              type="button"
              role="switch"
              :aria-checked="s.enabled"
              @click="patchScenario(s.id, { enabled: !s.enabled })"
              class="relative w-11 h-6 rounded-full transition-colors duration-300 cursor-pointer flex-shrink-0"
              :class="s.enabled ? 'bg-[color:var(--green,#10b981)]' : 'bg-slate-200'"
              :title="s.enabled ? '点击停用' : '点击启用'"
            >
              <span class="absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all duration-300" :class="s.enabled ? 'left-[22px]' : 'left-0.5'" />
            </button>
          </div>

          <label class="block text-slate-600 text-[0.8rem] font-medium mt-3 mb-2">系统提示词</label>
          <textarea
            :value="s.system_prompt"
            @input="patchScenario(s.id, { system_prompt: ($event.target as HTMLTextAreaElement).value })"
            rows="5"
            maxlength="4000"
            class="w-full bg-slate-50 border border-slate-200 rounded-[12px] px-3 py-2 text-slate-700 text-[0.84rem] leading-relaxed focus:outline-none focus:border-[#3b82f6] resize-y"
          />

          <div class="grid grid-cols-2 gap-3 mt-3">
            <label class="flex flex-col gap-1">
              <span class="text-slate-500 text-[0.76rem]">温度（0-2，越低越稳定）</span>
              <input
                type="number"
                min="0"
                max="2"
                step="0.1"
                :value="s.temperature"
                @input="patchScenario(s.id, { temperature: Number(($event.target as HTMLInputElement).value) })"
                class="w-full bg-slate-50 border border-slate-200 rounded-[8px] px-3 py-2 text-[0.85rem] focus:outline-none focus:border-[#3b82f6]"
              />
            </label>
            <label class="flex flex-col gap-1">
              <span class="text-slate-500 text-[0.76rem]">最大输出 tokens</span>
              <input
                type="number"
                min="64"
                max="4096"
                step="64"
                :value="s.max_tokens"
                @input="patchScenario(s.id, { max_tokens: Number(($event.target as HTMLInputElement).value) })"
                class="w-full bg-slate-50 border border-slate-200 rounded-[8px] px-3 py-2 text-[0.85rem] focus:outline-none focus:border-[#3b82f6]"
              />
            </label>
          </div>

          <div class="mt-3 flex items-center gap-2">
            <button
              type="button"
              :disabled="scenarioBusy === s.id"
              @click="testScenario(s.id)"
              class="px-3 py-2 rounded-[8px] bg-slate-50 border border-slate-200 text-slate-600 text-[0.8rem] hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
            >
              {{ scenarioBusy === s.id ? "测试中..." : "用示例测试" }}
            </button>
            <span class="text-[0.75rem] text-slate-400">强制测试，不受总开关/场景开关影响</span>
          </div>
          <div
            v-if="scenarioTest[s.id]"
            class="mt-3 px-3 py-2 rounded-[8px] text-[0.8rem] whitespace-pre-wrap"
            :class="scenarioTest[s.id].ok ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-600 border border-red-200'"
          >
            <div>{{ scenarioTest[s.id].message }}</div>
            <div v-if="scenarioTest[s.id].text" class="mt-2 font-mono text-[0.76rem] leading-relaxed max-h-32 overflow-y-auto">{{ scenarioTest[s.id].text }}</div>
          </div>
        </div>
      </div>
    </div>

    <!-- AI 配置说明 -->
    <div class="bg-white border border-slate-200 rounded-[16px] shadow-[0_1px_2px_rgba(0,0,0,0.04)] mb-6">
      <details class="group">
        <summary class="cursor-pointer flex items-center justify-between gap-3 px-6 py-4 font-semibold text-slate-800 list-none [&::-webkit-details-marker]:hidden">
          AI 接口模板与测速说明
          <span class="text-[0.82rem] text-slate-400 font-normal">自动切换 / 拉取模型 / t/s 测速 / 多模型</span>
        </summary>
        <div class="px-6 pb-4 text-[0.85rem] text-slate-500 leading-relaxed border-t border-slate-100 pt-3 space-y-1.5">
          <p>· <b>自动切换接口模板</b>：选「自动匹配」时按 URL 与模型名优先选协议（如 claude- 走 Anthropic、gemini- 走 Gemini，其余走 OpenAI），失败时自动尝试其他协议；当前接口报错时自动切换其他已启用模板，成功后自动记忆为当前模板。</p>
          <p>· <b>拉取模型</b>：向 <code class="font-mono bg-slate-100 px-1 rounded">/models</code>（或 Gemini <code class="font-mono bg-slate-100 px-1 rounded">/models</code>、Anthropic <code class="font-mono bg-slate-100 px-1 rounded">/v1/models</code>）拉取真实可用模型，勾选后批量填入。</p>
          <p>· <b>测速 t/s</b>：发送固定约 150 字测试提示，优先以 SSE 流式测量首字延迟（TTFT）与流式生成速率；若上游不返回精确 usage token 数或一次性整块返回，则按文本估算 token 并标注「估算」，非流式接口显示平均输出速率。</p>
          <p>· <b>填多个模型</b>：每个模板可填最多 30 个模型；默认模型失败会自动尝试前几个备选模型；玩家端「AI 助手」也可在下拉框中选用后台已配置的模型。</p>
        </div>
      </details>
    </div>

    <Card>
      <h3 class="text-[1.05rem] font-bold text-slate-800 mb-4">用量统计</h3>
      <Empty v-if="list === null" text="加载中..." />
      <Empty v-else-if="list.length === 0" text="暂无使用记录" />
      <div v-else class="overflow-x-auto">
        <table class="w-full text-[0.88rem]">
          <thead>
            <tr class="text-left text-slate-500 text-[0.8rem] bg-slate-50 border-b border-slate-200">
              <th class="py-3 px-4">排名</th>
              <th class="py-3 px-4">用户</th>
              <th class="py-3 px-4">调用次数</th>
              <th class="py-3 px-4">最近使用</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-for="(u, idx) in list" :key="u.id" class="hover:bg-slate-50">
              <td class="py-3 px-4 text-slate-500">{{ idx + 1 }}</td>
              <td class="py-3 px-4 font-medium text-slate-800">{{ u.username }}</td>
              <td class="py-3 px-4 text-slate-600">{{ u.total_usage }}</td>
              <td class="py-3 px-4 text-slate-500">{{ fmtTime(u.last_used) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </Card>
  </div>
</template>
