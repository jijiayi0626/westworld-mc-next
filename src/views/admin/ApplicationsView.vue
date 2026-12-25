<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { api } from "@/lib/api";
import { Badge, Btn, Card, Empty, ErrorNote, PageHeader, StatusBadge, TextArea, fmtTime } from "@/components/ui";

interface Application {
  id: number;
  mc_name: string;
  type: string;
  intro: string;
  channel: string;
  status: string;
  created_at: string;
  review_note: string;
  sync_status: string;
  sync_log: string;
  ip: string;
  user_id: number;
  username: string;
}

interface RconConfig {
  enabled: boolean;
  host: string;
  port: number;
  has_password: boolean;
  approve_template: string;
  reject_template: string;
  timeout: number;
}

type Tab = "all" | "pending" | "approved" | "rejected";

interface AppStats {
  total: number;
  pending: number;
  needs_info: number;
  approved: number;
  rejected: number;
  unsynced: number;
}

const PLACEHOLDERS: { key: string; label: string }[] = [
  { key: "mc_name", label: "游戏 ID" },
  { key: "reason", label: "审核备注" },
  { key: "username", label: "网站用户名" },
  { key: "email", label: "用户邮箱" },
  { key: "app_id", label: "申请 ID" },
  { key: "user_id", label: "用户 ID" },
  { key: "source", label: "来源" },
];

const SAMPLE: Record<string, string> = {
  mc_name: "xiaohu_sever",
  reason: "资料不完整",
  username: "玩家小虎",
  email: "demo@example.com",
  app_id: "128",
  user_id: "42",
  source: "B站",
};

// —— RCON 向导：仿原版「白名单自动同步向导」样式 ——
const cfg = ref<RconConfig | null>(null);
const password = ref("");
const passwordDirty = ref(false);
const clearPwd = ref(false);
const showPwd = ref(false);
const testing = ref(false);
const saving = ref(false);
const rconTestResult = ref<{ ok: boolean; message: string } | null>(null);
const rconError = ref("");
const rconSuccess = ref("");
const approveRef = ref<HTMLInputElement | null>(null);
const rejectRef = ref<HTMLInputElement | null>(null);
const lastFocusTarget = ref<"approve" | "reject">("approve");

async function loadConfig() {
  try {
    cfg.value = await api<RconConfig>("/rcon/whitelist-config");
  } catch (e) {
    rconError.value = e instanceof Error ? e.message : "配置加载失败";
  }
}

function setCfg(patch: Partial<RconConfig>) {
  if (cfg.value) cfg.value = { ...cfg.value, ...patch };
}

function onFocusTarget(target: "approve" | "reject") {
  lastFocusTarget.value = target;
}

function setPort(e: Event) {
  setCfg({ port: Number((e.target as HTMLInputElement).value) });
}

function setRconTimeout(e: Event) {
  setCfg({ timeout: Number((e.target as HTMLInputElement).value) });
}

function insertPlaceholder(ph: string) {
  if (!cfg.value) return;
  const target = lastFocusTarget.value;
  const input = target === "reject" ? rejectRef.value : approveRef.value;
  const current = target === "reject" ? cfg.value.reject_template : cfg.value.approve_template;
  const start = input?.selectionStart ?? current.length;
  const end = input?.selectionEnd ?? current.length;
  const next = current.slice(0, start) + ph + current.slice(end);
  setCfg(target === "reject" ? { reject_template: next } : { approve_template: next });
  const pos = start + ph.length;
  requestAnimationFrame(() => {
    const el = target === "reject" ? rejectRef.value : approveRef.value;
    el?.focus();
    try {
      el?.setSelectionRange(pos, pos);
    } catch {
      /* ignore */
    }
  });
}

function renderPreview(tpl: string) {
  let out = tpl || "";
  for (const { key } of PLACEHOLDERS) out = out.split(`{${key}}`).join(SAMPLE[key] ?? "");
  return out || "(空)";
}

async function saveRcon() {
  if (!cfg.value) return;
  rconError.value = "";
  rconSuccess.value = "";
  saving.value = true;
  try {
    await api("/rcon/whitelist-config", {
      method: "POST",
      body: JSON.stringify({
        enabled: cfg.value.enabled,
        host: cfg.value.host,
        port: cfg.value.port,
        approve_template: cfg.value.approve_template,
        reject_template: cfg.value.reject_template,
        timeout: cfg.value.timeout,
        password_present: passwordDirty.value || clearPwd.value,
        password: clearPwd.value ? "" : password.value,
      }),
    });
    rconSuccess.value = "配置已保存";
    password.value = "";
    passwordDirty.value = false;
    clearPwd.value = false;
    cfg.value = await api<RconConfig>("/rcon/whitelist-config");
  } catch (e) {
    rconError.value = e instanceof Error ? e.message : "保存失败";
  } finally {
    saving.value = false;
  }
}

async function testRcon() {
  if (!cfg.value) return;
  rconError.value = "";
  rconSuccess.value = "";
  rconTestResult.value = null;
  testing.value = true;
  try {
    const data = await api<{ connected: boolean; output: string }>("/rcon/whitelist-test", {
      method: "POST",
      body: JSON.stringify({
        host: cfg.value.host,
        port: cfg.value.port,
        password: password.value,
        use_saved: !password.value && !passwordDirty.value,
        timeout: cfg.value.timeout,
      }),
    });
    rconTestResult.value = { ok: true, message: data.output ? `连接成功，返回：${data.output.slice(0, 120)}` : "连接成功" };
  } catch (e) {
    rconTestResult.value = { ok: false, message: e instanceof Error ? e.message : "连接失败" };
  } finally {
    testing.value = false;
  }
}

const inputBase =
  "w-full bg-white border border-slate-200 rounded-[12px] px-4 py-3 text-slate-800 text-[0.95rem] transition-all duration-300 focus:outline-none focus:border-accent-emerald focus:bg-white";
const labelBase = "text-slate-500 text-[0.82rem] font-medium mb-2 block";

const tab = ref<Tab>("pending");
const list = ref<Application[] | null>(null);
const stats = ref<AppStats | null>(null);
const error = ref("");
const busyId = ref(0);
const note = ref("");
const aiBusyId = ref(0);
const aiResults = ref<Record<number, string>>({});

async function load() {
  try {
    const data = await api<{ items: Application[]; stats: AppStats }>(`/application/admin/list?status=${tab.value}`);
    list.value = data.items;
    stats.value = data.stats;
  } catch (e) {
    error.value = e instanceof Error ? e.message : "加载失败";
    if (list.value === null) list.value = [];
  }
}

watch(tab, () => void load(), { immediate: true });

onMounted(() => {
  void loadConfig();
});

async function review(id: number, status: "approved" | "rejected") {
  error.value = "";
  busyId.value = id;
  try {
    await api(`/application/admin/${id}/review`, { method: "POST", body: JSON.stringify({ status, note: note.value.trim() }) });
    note.value = "";
    await load();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "审核失败";
  } finally {
    busyId.value = 0;
  }
}

async function aiReview(id: number) {
  error.value = "";
  aiBusyId.value = id;
  try {
    const d = await api<{ suggestion: string }>(`/application/admin/${id}/ai-review`, { method: "POST" });
    aiResults.value = { ...aiResults.value, [id]: d.suggestion };
  } catch (e) {
    error.value = e instanceof Error ? e.message : "AI 预审失败";
  } finally {
    aiBusyId.value = 0;
  }
}

const tabs = computed<{ key: Tab; label: string; count?: number }[]>(() => [
  { key: "all", label: "全部", count: stats.value?.total },
  { key: "pending", label: "待审核", count: stats.value?.pending },
  { key: "approved", label: "已通过", count: stats.value?.approved },
  { key: "rejected", label: "已拒绝", count: stats.value?.rejected },
]);
</script>

<template>
  <PageHeader title="入服审核" desc="审核玩家白名单申请，可配置 RCON 自动同步" />

  <div class="flex gap-2 mb-6 p-1 bg-slate-50 rounded-[12px] w-fit">
    <button
      v-for="t in tabs"
      :key="t.key"
      type="button"
      @click="tab = t.key"
      class="px-6 py-2 rounded-[8px] text-[0.88rem] font-semibold transition-all cursor-pointer"
      :class="tab === t.key ? 'bg-accent-emerald/90 text-white' : 'text-slate-500 hover:text-slate-800'"
    >
      {{ t.label }}
      <span v-if="typeof t.count === 'number'" class="ml-2 text-[0.75rem]" :class="tab === t.key ? 'text-white/75' : 'text-slate-400'">{{ t.count }}</span>
    </button>
  </div>

  <!-- 申请统计卡（图12） -->
  <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
    <div
      v-for="c in [
        { label: '全部', value: stats?.total ?? 0, tone: 'slate' },
        { label: '待审核', value: stats?.pending ?? 0, tone: 'amber' },
        { label: '需补充', value: stats?.needs_info ?? 0, tone: 'blue' },
        { label: '已通过', value: stats?.approved ?? 0, tone: 'green' },
        { label: '已拒绝', value: stats?.rejected ?? 0, tone: 'pink' },
        { label: '未同步', value: stats?.unsynced ?? 0, tone: 'amber' },
      ]"
      :key="c.label"
      :class="`stat-card sc-${c.tone} rounded-[12px] p-3 text-center`"
    >
      <div class="text-[1.4rem] font-extrabold">{{ c.value }}</div>
      <div class="text-[0.78rem] font-medium mt-1">{{ c.label }}</div>
    </div>
  </div>

  <Card class="mb-6">
    <details v-if="cfg" class="group" open>
      <summary class="cursor-pointer flex items-center justify-between gap-3 font-extrabold text-slate-800 list-none [&::-webkit-details-marker]:hidden">
        <span class="flex items-center gap-3">
          <span class="w-2 h-2 rounded-full bg-accent-emerald inline-block" />
          白名单自动同步向导（RCON）
        </span>
        <span class="text-[0.82rem] text-slate-500 font-medium group-open:hidden">可选功能，点击展开</span>
        <span class="text-[0.82rem] text-slate-500 font-medium hidden group-open:inline">点击收起</span>
      </summary>

      <div class="mt-4 flex flex-col gap-4">
        <!-- 橙色：服务器设置说明 -->
        <div class="rounded-[16px] px-4 py-3 bg-[#fff7ed] border border-[#fed7aa]">
          <strong class="block text-[#c2410c] mb-2">服务器只要这样设置</strong>
          <div class="bg-[#fff] border border-[#ffedd5] rounded-[12px] px-4 py-3 font-mono text-[0.84rem] leading-[1.8] text-[#7c2d12]">
            enable-rcon=true<br />
            rcon.port=25575<br />
            rcon.password=自己设置一个密码
          </div>
          <p class="mt-2 text-[#9a3412] text-[0.82rem] leading-relaxed">
            保存后重启服务器，并仅向网站服务器 IP 放行这个端口，不要直接暴露到公网。
          </p>
        </div>

        <!-- 绿色：自动执行开关 + 连接信息 -->
        <div class="rounded-[16px] px-4 py-3 bg-[#f0fdf4] border border-[#bbf7d0]">
          <label class="flex items-center justify-between gap-3 cursor-pointer mb-3">
            <strong class="text-[#15803d] text-[0.95rem]">审核后自动执行命令</strong>
            <button
              type="button"
              role="switch"
              :aria-checked="cfg.enabled"
              @click="setCfg({ enabled: !cfg.enabled })"
              class="relative w-11 h-6 rounded-full transition-colors duration-300 cursor-pointer"
              :class="cfg.enabled ? 'bg-emerald-500' : 'bg-white/20'"
            >
              <span
                class="absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all duration-300"
                :class="cfg.enabled ? 'left-[22px]' : 'left-0.5'"
              />
            </button>
          </label>

          <div class="grid grid-cols-1 sm:grid-cols-[1fr_110px_1fr_auto] gap-3">
            <div>
              <label :class="labelBase">服务器地址</label>
              <input
                :class="inputBase"
                v-model="cfg.host"
                placeholder="IP 或域名"
                autocomplete="off"
              />
            </div>
            <div>
              <label :class="labelBase">端口</label>
              <input
                type="number"
                :class="inputBase"
                min="1"
                max="65535"
                :value="cfg.port"
                @input="setPort"
              />
            </div>
            <div>
              <label :class="labelBase">密码</label>
              <div class="relative">
                <input
                  :type="showPwd ? 'text' : 'password'"
                  :class="`${inputBase} pr-16`"
                  v-model="password"
                  @input="passwordDirty = true; clearPwd = false"
                  :placeholder="cfg.has_password && !passwordDirty ? '已保存，留空不改' : 'RCON 密码'"
                  autocomplete="new-password"
                />
                <button
                  type="button"
                  @click="showPwd = !showPwd"
                  title="显示/隐藏"
                  class="absolute right-9 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 text-sm cursor-pointer"
                >
                  {{ showPwd ? "隐藏" : "显示" }}
                </button>
                <button
                  v-if="cfg.has_password"
                  type="button"
                  @click="clearPwd = true; password = ''; passwordDirty = true"
                  title="清除已保存的密码"
                  class="absolute right-2 top-1/2 -translate-y-1/2 text-red-400 hover:text-red-300 text-sm cursor-pointer"
                >
                  <span class="text-[0.8rem]">清除</span>
                </button>
              </div>
              <small v-if="clearPwd" class="text-red-400 mt-1 block text-[0.75rem]">保存后将清除已保存的 RCON 密码</small>
            </div>
            <div class="flex items-end pb-1">
              <Btn variant="ghost" @click="testRcon" :disabled="testing" class="whitespace-nowrap">
                {{ testing ? "测试中..." : "测试连接" }}
              </Btn>
            </div>
          </div>

          <div
            v-if="rconTestResult"
            class="mt-3 px-4 py-3 rounded-[12px] border text-[0.85rem]"
            :class="rconTestResult.ok ? 'text-emerald-700 bg-emerald-50 border-emerald-200' : 'text-red-700 bg-red-50 border-red-200'"
            role="status"
          >
            {{ rconTestResult.message }}
          </div>
          <p class="mt-2 text-[#64748b] text-[0.82rem] leading-relaxed">
            可直接测试当前输入，无需先保存。不开自动同步也能用，审核后仍可查看同步命令记录。
          </p>
        </div>

        <!-- 灰色：命令模板 -->
        <div class="rounded-[16px] px-4 py-3 bg-[#f8fafc] border border-[#e2e8f0]">
          <div class="flex items-center justify-between gap-3 mb-3">
            <strong class="text-[#334155] text-[0.95rem]">自定义命令模板</strong>
            <span class="text-[#94a3b8] text-[0.8rem]">不同白名单插件改这里即可</span>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-[1fr_1fr_120px] gap-3">
            <div>
              <label :class="labelBase">通过时执行</label>
              <input
                ref="approveRef"
                :class="inputBase"
                v-model="cfg.approve_template"
                @focus="onFocusTarget('approve')"
                placeholder="/whitelist add {mc_name}"
              />
            </div>
            <div>
              <label :class="labelBase">拒绝时执行</label>
              <input
                ref="rejectRef"
                :class="inputBase"
                v-model="cfg.reject_template"
                @focus="onFocusTarget('reject')"
                placeholder="/whitelist remove {mc_name}"
              />
            </div>
            <div>
              <label :class="labelBase">超时秒数</label>
              <input
                type="number"
                :class="inputBase"
                min="1"
                max="60"
                :value="cfg.timeout"
                @input="setRconTimeout"
              />
            </div>
          </div>

          <div class="mt-3 text-[#64748b] text-[0.8rem]">点击下方占位符插入到光标位置：</div>
          <div class="flex flex-wrap gap-2 mt-2">
            <button
              v-for="p in PLACEHOLDERS"
              :key="p.key"
              type="button"
              @click="insertPlaceholder(`{${p.key}}`)"
              class="px-3 py-1 rounded-lg text-[0.78rem] font-mono bg-white border border-slate-200 text-slate-600 cursor-pointer hover:border-emerald-400 hover:text-emerald-600 transition-colors"
              :title="p.label"
            >
              {{ "{" + p.key + "}" }}
              <span class="ml-1 text-[0.7rem] text-slate-500 font-normal not-italic">{{ p.label }}</span>
            </button>
          </div>

          <div class="mt-3 bg-[#0f172a] rounded-[12px] px-4 py-3 font-mono text-[0.84rem] text-slate-200 leading-[1.8]">
            <div class="text-slate-500 text-[0.76rem] mb-2">实时预览（用示例数据替换占位符）</div>
            <div>
              通过时：<span class="text-emerald-400">{{ renderPreview(cfg.approve_template) }}</span>
            </div>
            <div>
              拒绝时：<span class="text-rose-400">{{ renderPreview(cfg.reject_template) }}</span>
            </div>
          </div>
          <p class="mt-2 text-[#94a3b8] text-[0.8rem]">
            示例：<code class="font-mono">/whitelist add {mc_name}</code>、<code class="font-mono">/easywl approve {mc_name}</code>、
            <code class="font-mono">/lp user {mc_name} parent add default</code>、<code class="font-mono">/vmc reject {mc_name} {reason}</code>
          </p>
        </div>

        <ErrorNote :message="rconError" />
        <div v-if="rconSuccess" class="px-4 py-3 rounded-[12px] bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[0.88rem]">{{ rconSuccess }}</div>

        <div class="flex justify-end">
          <Btn @click="saveRcon" :disabled="saving">{{ saving ? "保存中..." : "保存配置" }}</Btn>
        </div>
      </div>
    </details>
    <p v-else class="text-slate-500 text-sm">加载配置中...</p>
  </Card>

  <ErrorNote :message="error" />

  <Card v-if="tab === 'pending' || tab === 'all'" class="mb-4">
    <label class="flex flex-col gap-2 text-left">
      <span class="text-slate-500 text-[0.85rem] font-medium ml-1">审核备注（选填，随操作一并提交）</span>
      <TextArea v-model="note" placeholder="如通过原因 / 拒绝理由..." maxlength="1000" />
    </label>
  </Card>

  <Empty v-if="list === null" text="加载中..." />
  <Empty v-else-if="list.length === 0" :text="tab === 'all' ? '暂无入服申请' : '该分类暂无申请，可切换到「全部」查看'" />
  <div v-else class="flex flex-col gap-4">
    <Card v-for="a in list" :key="a.id">
      <div class="flex items-center justify-between gap-3 flex-wrap">
        <div class="flex items-center gap-3 flex-wrap">
          <span class="font-mono text-slate-800 font-semibold text-[1.02rem]">{{ a.mc_name }}</span>
          <Badge :color="a.type === 'bedrock' ? 'blue' : 'gray'">{{ a.type === "bedrock" ? "基岩版" : "Java" }}</Badge>
          <StatusBadge :status="a.status" />
          <Badge v-if="a.sync_status === 'synced'" color="green">已同步</Badge>
          <Badge v-else-if="a.sync_status === 'failed'" color="red">同步失败</Badge>
          <Badge v-else-if="a.sync_status === 'skipped'" color="gray">已跳过</Badge>
          <Badge v-else-if="a.sync_status === 'off'" color="gray">未开启</Badge>
        </div>
        <div class="flex items-center gap-3 text-[0.78rem] text-slate-500">
          <span>申请人：{{ a.username }}</span>
          <span>{{ fmtTime(a.created_at) }}</span>
          <span v-if="a.ip" class="font-mono">{{ a.ip }}</span>
        </div>
      </div>
      <div v-if="a.channel" class="mt-2 text-[0.8rem] text-slate-500">来源：{{ a.channel }}</div>
      <div class="mt-3 px-4 py-3 rounded-[12px] bg-slate-50 border border-slate-200 text-[0.9rem] text-slate-600 whitespace-pre-wrap leading-relaxed">
        {{ a.intro }}
      </div>
      <div v-if="a.sync_log" class="mt-2 px-4 py-3 rounded-[8px] text-[0.82rem] font-mono text-slate-500 bg-slate-500/10 border border-slate-200">
        同步：{{ a.sync_log }}
      </div>
      <div
        v-if="a.review_note"
        class="mt-3 px-4 py-3 rounded-[8px] text-[0.85rem]"
        :class="a.status === 'approved' ? 'text-emerald-300 bg-emerald-500/10 border border-emerald-500/20' : 'text-red-300 bg-red-500/10 border border-red-500/20'"
      >
        备注：{{ a.review_note }}
      </div>
      <div v-if="a.status === 'pending'" class="mt-4">
        <div class="flex gap-2 flex-wrap">
          <Btn variant="primary" size="sm" :disabled="busyId === a.id" @click="review(a.id, 'approved')">
            {{ busyId === a.id ? "处理中..." : "通过" }}
          </Btn>
          <Btn variant="danger" size="sm" :disabled="busyId === a.id" @click="review(a.id, 'rejected')">拒绝</Btn>
          <Btn variant="ghost" size="sm" :disabled="aiBusyId === a.id" @click="aiReview(a.id)">
            {{ aiBusyId === a.id ? "预审中..." : aiResults[a.id] ? "重新 AI 预审" : "AI 预审" }}
          </Btn>
        </div>
        <div v-if="aiResults[a.id]" class="mt-3 px-4 py-3 rounded-[12px] bg-sky-50 border border-sky-200">
          <div class="flex items-center justify-between gap-2 mb-2 flex-wrap">
            <span class="text-[0.8rem] font-semibold text-sky-700">AI 预审建议</span>
            <button
              type="button"
              @click="note = aiResults[a.id].slice(0, 1000)"
              class="text-[0.75rem] text-sky-600 hover:text-sky-800 underline cursor-pointer bg-transparent border-none"
            >
              填入审核备注
            </button>
          </div>
          <div class="text-[0.86rem] text-sky-900 whitespace-pre-wrap leading-relaxed max-h-56 overflow-y-auto">{{ aiResults[a.id] }}</div>
          <p class="mt-2 text-[0.72rem] text-sky-600/70">AI 仅提供辅助建议，最终审核结果由管理员决定。</p>
        </div>
      </div>
    </Card>
  </div>
</template>
