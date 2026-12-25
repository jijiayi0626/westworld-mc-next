<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { api } from "@/lib/api";
import { Card, Empty, ErrorNote, PageHeader, SuccessNote, fmtTime } from "@/components/ui";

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
  api_key: string;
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
  base_url: string;
  model: string;
  daily_limit: number;
}

const SCENARIO_SAMPLES: Record<string, string> = {
  chat: "你好，我想了解一下服务器怎么加入，Java 版和基岩版都能进吗？",
  ticket_summary: "用户反馈：昨晚充值后商城订单一直显示待发货，已重启游戏也没收到物品，希望尽快处理。",
  application_review: "游戏名：Steve_2026；Java 版；来源：B站；自我介绍：玩 MC 五年，喜欢红石和建筑，想和朋友一起长期玩。",
  reply_draft: "用户反馈：登录时提示账号或密码错误，但确认密码没问题，已经尝试重置还是不行。",
};

const emptyProvider = (): AiProvider => ({ id: "", name: "", base_url: "https://api.openai.com/v1", model: "gpt-4o-mini", api_key: "" });

const list = ref<Usage[] | null>(null);
const error = ref("");
const success = ref("");
const busy = ref(false);

// AI 配置表单
const cfg = ref<AiConfig | null>(null);
const newKey = ref("");
const clearKey = ref(false);

// 接口模板（多供应商一键切换）
const providers = ref<AiProvider[] | null>(null);
const activeId = ref("");
const editing = ref<AiProvider | null>(null);
const testResult = ref<Record<string, { ok: boolean; message: string }>>({});
const healthBusy = ref(false);
const healthMsg = ref("");
const provBusy = ref("");

// 多场景（提示词 / 参数 / 独立开关）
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
  api<AiConfig>("/ai/admin/config").then((d) => (cfg.value = d)).catch(() => {});
  api<{ providers: AiProvider[]; active_id: string }>("/ai/admin/providers")
    .then((d) => {
      providers.value = d.providers;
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
        daily_limit: cfg.value.daily_limit,
        api_key: newKey.value,
        clear_key: clearKey.value,
      }),
    });
    cfg.value = updated;
    newKey.value = "";
    clearKey.value = false;
    success.value = "AI 配置已保存";
  } catch (e) {
    error.value = e instanceof Error ? e.message : "保存失败";
  } finally {
    busy.value = false;
  }
}

const total = computed(() => (list.value ?? []).reduce((a, u) => a + u.total_usage, 0));

// —— 接口模板操作 ——
async function saveProviders(next: AiProvider[]) {
  error.value = "";
  success.value = "";
  provBusy.value = "save";
  try {
    const d = await api<{ providers: AiProvider[] }>("/ai/admin/providers/save", {
      method: "POST",
      body: JSON.stringify({ providers: next }),
    });
    providers.value = d.providers;
    editing.value = null;
    success.value = "接口模板已保存";
  } catch (e) {
    error.value = e instanceof Error ? e.message : "保存失败";
  } finally {
    provBusy.value = "";
  }
}

async function activateProvider(id: string) {
  provBusy.value = id;
  try {
    await api("/ai/admin/providers/activate", { method: "POST", body: JSON.stringify({ id }) });
    activeId.value = id;
    success.value = "已切换当前使用的 AI 接口";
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

function newProvider() {
  editing.value = { ...emptyProvider(), id: crypto.randomUUID() };
}

function saveEditingProvider() {
  if (!editing.value) return;
  const list = providers.value ?? [];
  const exists = list.some((p) => p.id === editing.value!.id);
  void saveProviders(exists ? list.map((p) => (p.id === editing.value!.id ? editing.value! : p)) : [...list, editing.value]);
}

function removeProvider(p: AiProvider) {
  if (confirm(`确定删除模板「${p.name}」？`)) void saveProviders((providers.value ?? []).filter((x) => x.id !== p.id));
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

    <!-- 统计卡（图20） -->
    <div class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
      <div
        v-for="c in [
          { label: '使用用户数', value: list?.length ?? 0, tone: 'green' },
          { label: '总调用次数', value: total, tone: 'blue' },
          { label: 'AI 功能', value: cfg?.enabled ? '开启' : '关闭', tone: 'slate' },
          { label: '近 7 天', value: '-', tone: 'amber' },
        ]"
        :key="c.label"
        :class="`stat-card sc-${c.tone} rounded-[16px] p-4`"
      >
        <div class="text-[0.82rem] font-medium">{{ c.label }}</div>
        <div class="text-[1.8rem] font-extrabold mt-1">{{ c.value }}</div>
      </div>
    </div>

    <!-- AI 配置表单（后台直接设置） -->
    <div class="bg-white border border-slate-200 rounded-[16px] shadow-[0_1px_2px_rgba(0,0,0,0.04)] mb-6 p-6">
      <h3 class="text-[1.05rem] font-bold text-slate-800 mb-4">AI 配置</h3>
      <p v-if="cfg === null" class="text-slate-400 text-sm">加载配置中...</p>
      <div v-else class="flex flex-col gap-4">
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
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div class="flex flex-col gap-2">
            <label class="text-slate-600 text-[0.85rem] font-medium">API 端点 Base URL</label>
            <input v-model="cfg.base_url" class="w-full bg-slate-50 border border-slate-200 rounded-[12px] px-4 py-3 text-slate-800 text-[0.9rem] focus:outline-none focus:border-[#3b82f6]" placeholder="https://api.openai.com/v1" />
          </div>
          <div class="flex flex-col gap-2">
            <label class="text-slate-600 text-[0.85rem] font-medium">默认模型</label>
            <input v-model="cfg.model" class="w-full bg-slate-50 border border-slate-200 rounded-[12px] px-4 py-3 text-slate-800 text-[0.9rem] focus:outline-none focus:border-[#3b82f6]" placeholder="gpt-4o-mini" />
          </div>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div class="flex flex-col gap-2">
            <label class="text-slate-600 text-[0.85rem] font-medium">
              API 密钥
              <span v-if="cfg.api_key" class="text-emerald-600 text-[0.78rem]">（{{ cfg.api_key }}，留空不改）</span>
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
            <label class="text-slate-600 text-[0.85rem] font-medium">每日限额（未启用演示模式）</label>
            <input type="number" min="1" max="1000" :value="cfg.daily_limit" @input="cfg = { ...cfg, daily_limit: Number(($event.target as HTMLInputElement).value) }" class="w-full bg-slate-50 border border-slate-200 rounded-[12px] px-4 py-3 text-slate-800 text-[0.9rem] focus:outline-none focus:border-[#3b82f6]" />
          </div>
        </div>
        <p v-if="clearKey" class="text-red-500 text-[0.8rem]">保存后将清除已配置的 API 密钥</p>
        <button v-if="cfg.api_key && !clearKey" type="button" @click="clearKey = true; newKey = ''" class="text-left text-[0.8rem] text-red-500 hover:text-red-600 cursor-pointer bg-transparent border-none">清除已保存的密钥</button>
        <div class="flex items-center gap-3">
          <button type="button" @click="saveConfig" :disabled="busy" class="px-6 py-2 rounded-[12px] bg-[color:var(--green,#10b981)] text-white text-[0.9rem] font-semibold hover:bg-[color:var(--green-dark,#059669)] transition-colors disabled:opacity-50">{{ busy ? "保存中..." : "保存 AI 设置" }}</button>
          <span v-if="success" class="text-emerald-600 text-[0.85rem]">{{ success }}</span>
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

    <!-- 接口模板：多供应商一键切换 -->
    <div class="bg-white border border-slate-200 rounded-[16px] shadow-[0_1px_2px_rgba(0,0,0,0.04)] mb-6 p-6">
      <div class="flex items-center justify-between gap-3 mb-4">
        <div>
          <h3 class="text-[1.05rem] font-bold text-slate-800">接口模板</h3>
          <p class="text-[0.8rem] text-slate-400 mt-1">
            可添加多个 AI 供应商模板；调用失败会自动按顺序切换备用接口，也可一键体检并自动启用可用模板。
          </p>
          <p v-if="healthMsg" class="mt-1 text-[0.78rem] text-emerald-600">{{ healthMsg }}</p>
        </div>
        <div class="flex items-center gap-2">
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
            @click="newProvider"
            class="px-4 py-2 rounded-[12px] bg-[color:var(--green,#10b981)] text-white text-[0.85rem] font-semibold hover:bg-[color:var(--green-dark,#059669)] transition-colors whitespace-nowrap cursor-pointer"
          >
            + 新增模板
          </button>
        </div>
      </div>

      <div v-if="editing" class="border border-emerald-200 bg-emerald-50/50 rounded-[12px] p-4 mb-4 flex flex-col gap-3">
        <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div class="flex flex-col gap-2">
            <label class="text-slate-600 text-[0.82rem] font-medium">模板名称</label>
            <input v-model="editing.name" class="w-full bg-white border border-slate-200 rounded-[12px] px-3 py-2 text-[0.9rem] focus:outline-none focus:border-[color:var(--green,#10b981)]" placeholder="如：OpenAI 主力" />
          </div>
          <div class="flex flex-col gap-2 md:col-span-2">
            <label class="text-slate-600 text-[0.82rem] font-medium">API 端点 Base URL</label>
            <input v-model="editing.base_url" class="w-full bg-white border border-slate-200 rounded-[12px] px-3 py-2 text-[0.9rem] focus:outline-none focus:border-[color:var(--green,#10b981)]" placeholder="https://api.openai.com/v1" />
          </div>
          <div class="flex flex-col gap-2">
            <label class="text-slate-600 text-[0.82rem] font-medium">模型</label>
            <input v-model="editing.model" class="w-full bg-white border border-slate-200 rounded-[12px] px-3 py-2 text-[0.9rem] focus:outline-none focus:border-[color:var(--green,#10b981)]" placeholder="gpt-4o-mini" />
          </div>
          <div class="flex flex-col gap-2 md:col-span-2">
            <label class="text-slate-600 text-[0.82rem] font-medium">API 密钥 <span v-if="editing.api_key" class="text-emerald-600 text-[0.78rem]">（已保存，留空不改）</span></label>
            <input type="password" v-model="editing.api_key" class="w-full bg-white border border-slate-200 rounded-[12px] px-3 py-2 text-[0.9rem] focus:outline-none focus:border-[color:var(--green,#10b981)]" placeholder="sk-..." autocomplete="new-password" />
          </div>
        </div>
        <div class="flex items-center gap-3">
          <button
            type="button"
            :disabled="provBusy === 'save' || !editing.name.trim()"
            @click="saveEditingProvider"
            class="px-4 py-2 rounded-[12px] bg-[color:var(--green,#10b981)] text-white text-[0.85rem] font-semibold hover:bg-[color:var(--green-dark,#059669)] transition-colors disabled:opacity-50 cursor-pointer"
          >
            {{ provBusy === "save" ? "保存中..." : "保存模板" }}
          </button>
          <button type="button" @click="editing = null" class="px-4 py-2 rounded-[12px] bg-white border border-slate-200 text-slate-600 text-[0.85rem] hover:bg-slate-50 cursor-pointer">取消</button>
        </div>
      </div>

      <p v-if="providers === null" class="text-slate-400 text-sm">加载模板中...</p>
      <p v-else-if="providers.length === 0" class="text-slate-400 text-sm">暂无模板。添加后无需再改代码即可切换 AI 供应商；不添加时使用下方「AI 配置」中的全局端点。</p>
      <div v-else class="flex flex-col gap-3">
        <div
          v-for="p in providers"
          :key="p.id"
          class="border rounded-[12px] p-4"
          :class="activeId === p.id ? 'border-[color:var(--green,#10b981)] bg-[color:var(--green-light,#f0fdf4)]' : 'border-slate-200 bg-white'"
        >
          <div class="flex flex-wrap items-center gap-3">
            <span class="font-semibold text-slate-800 text-[0.95rem]">{{ p.name }}</span>
            <span v-if="activeId === p.id" class="px-2 py-1 rounded-full bg-[color:var(--green,#10b981)] text-white text-[0.7rem] font-medium">使用中</span>
            <span class="text-[0.78rem] text-slate-400 font-mono truncate max-w-[320px]">{{ p.base_url }} · {{ p.model }}</span>
            <div class="ml-auto flex items-center gap-2">
              <button v-if="activeId !== p.id" type="button" :disabled="provBusy === p.id" @click="activateProvider(p.id)" class="px-3 py-2 rounded-[8px] bg-[color:var(--green,#10b981)] text-white text-[0.8rem] font-medium hover:bg-[color:var(--green-dark,#059669)] disabled:opacity-50 cursor-pointer">一键启用</button>
              <button type="button" :disabled="provBusy === p.id" @click="testProvider(p.id)" class="px-3 py-2 rounded-[8px] bg-slate-50 border border-slate-200 text-slate-600 text-[0.8rem] hover:bg-slate-100 disabled:opacity-50 cursor-pointer">{{ provBusy === p.id ? "测试中..." : "测试连通" }}</button>
              <button type="button" @click="editing = { ...p, api_key: p.api_key }" class="px-3 py-2 rounded-[8px] bg-slate-50 border border-slate-200 text-slate-600 text-[0.8rem] hover:bg-slate-100 cursor-pointer">编辑</button>
              <button type="button" @click="removeProvider(p)" class="px-3 py-2 rounded-[8px] bg-red-50 border border-red-200 text-red-600 text-[0.8rem] hover:bg-red-100 cursor-pointer">删除</button>
            </div>
          </div>
          <p v-if="testResult[p.id]" class="mt-3 text-[0.8rem]" :class="testResult[p.id].ok ? 'text-emerald-600' : 'text-red-500'">{{ testResult[p.id].message }}</p>
        </div>
      </div>
    </div>

    <!-- 多场景：每个场景独立提示词与参数 -->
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
      <ErrorNote :message="error" />
      <SuccessNote :message="success" />
    </div>

    <!-- AI 配置说明（图20 折叠面板） -->
    <div class="bg-white border border-slate-200 rounded-[16px] shadow-[0_1px_2px_rgba(0,0,0,0.04)] mb-6">
      <details class="group">
        <summary class="cursor-pointer flex items-center justify-between gap-3 px-6 py-4 font-semibold text-slate-800 list-none [&::-webkit-details-marker]:hidden">
          AI 配置说明
          <span class="text-[0.82rem] text-slate-400 font-normal">启用开关 / API 密钥 / 模型（当前 AI_ENABLED=false）</span>
        </summary>
        <div class="px-6 pb-4 text-[0.85rem] text-slate-500 leading-relaxed border-t border-slate-100 pt-3">
          <p>· 在 <code class="font-mono bg-slate-100 px-1 rounded">wrangler.jsonc</code> 的 vars 中将 <code class="font-mono bg-slate-100 px-1 rounded">AI_ENABLED</code> 设为 <code class="font-mono bg-slate-100 px-1 rounded">"true"</code> 并部署。</p>
          <p>· 通过 <code class="font-mono bg-slate-100 px-1 rounded">wrangler secret put AI_API_KEY</code> 配置 API 密钥，vars 中设置 <code class="font-mono bg-slate-100 px-1 rounded">AI_BASE_URL</code> 与 <code class="font-mono bg-slate-100 px-1 rounded">AI_MODEL</code>（默认 gpt-4o-mini）。</p>
          <p>· 启用后玩家可在用户中心使用 AI 助手，本页将显示用量统计。</p>
        </div>
      </details>
    </div>

    <Card>
      <h3 class="text-[1.05rem] font-bold text-slate-800 mb-4">用量统计</h3>
      <p v-if="error" class="text-red-400 text-sm mb-3">{{ error }}</p>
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
