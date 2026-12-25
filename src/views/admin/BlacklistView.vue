<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { api } from "@/lib/api";
import { Badge, Btn, Card, Empty, ErrorNote, Field, Input, StatusBadge, SuccessNote, fmtTime } from "@/components/ui";

interface BlackItem {
  id: number;
  ip: string;
  reason: string;
  created_at: string;
}

interface SharedIp {
  ip: string;
  accounts: number;
  usernames: string;
  banned: number;
  first_seen?: string;
  last_seen: string | null;
}

interface SharedFingerprint {
  fingerprint: string;
  accounts: number;
  usernames: string;
  banned: number;
}

interface RecentUser {
  id: number;
  username: string;
  email: string;
  status: string;
  register_ip: string;
  created_at: string;
}

interface RiskLog {
  id: number;
  action: string;
  ip: string;
  detail: string;
  created_at: string;
  username: string | null;
}

interface RiskData {
  score: number;
  level: { label: string; tone: "red" | "amber" | "blue" | "green"; desc: string };
  factors: { label: string; points: number; detail: string }[];
  stats: { total: number; banned: number; admins: number; new_24h: number; new_7d: number; active_7d: number };
  pending_apps: number;
  open_tickets: number;
  blacklist: BlackItem[];
  shared_register_ips: SharedIp[];
  shared_login_ips: SharedIp[];
  shared_fingerprints: SharedFingerprint[];
  recent_registrations: RecentUser[];
  recent_logs: RiskLog[];
  rate_limits: { key: string; count: number; expires_at: number }[];
}

const TONE: Record<string, { panel: string; badge: string; num: string }> = {
  red: { panel: "bg-red-50 border-red-200", badge: "bg-red-600", num: "text-red-700" },
  amber: { panel: "bg-amber-50 border-amber-200", badge: "bg-amber-500", num: "text-amber-700" },
  blue: { panel: "bg-sky-50 border-sky-200", badge: "bg-sky-500", num: "text-sky-700" },
  green: { panel: "bg-emerald-50 border-emerald-200", badge: "bg-emerald-600", num: "text-emerald-700" },
};

const ACTION_LABEL: Record<string, string> = {
  register: "注册",
  login: "登录",
  reset_password: "重置密码",
  forgot_password: "找回密码",
};

const risk = ref<RiskData | null>(null);
const error = ref("");
const success = ref("");
const busy = ref(false);
const ip = ref("");
const reason = ref("");
const tab = ref<"register" | "login" | "fingerprint">("register");

async function load() {
  try {
    risk.value = await api<RiskData>("/admin/risk");
  } catch (e) {
    error.value = e instanceof Error ? e.message : "加载失败";
    if (risk.value === null)
      risk.value = {
        score: 0,
        level: { label: "—", tone: "amber", desc: "风险数据加载失败，请稍后重试" },
        factors: [],
        stats: { total: 0, banned: 0, admins: 0, new_24h: 0, new_7d: 0, active_7d: 0 },
        pending_apps: 0,
        open_tickets: 0,
        blacklist: [],
        shared_register_ips: [],
        shared_login_ips: [],
        shared_fingerprints: [],
        recent_registrations: [],
        recent_logs: [],
        rate_limits: [],
      };
  }
}

onMounted(() => {
  void load();
});

async function add() {
  error.value = "";
  success.value = "";
  busy.value = true;
  try {
    await api("/admin/blacklist", { method: "POST", body: JSON.stringify({ ip: ip.value.trim(), reason: reason.value.trim() }) });
    success.value = `已封禁 ${ip.value.trim()}`;
    ip.value = "";
    reason.value = "";
    await load();
  } catch (err) {
    error.value = err instanceof Error ? err.message : "添加失败";
  } finally {
    busy.value = false;
  }
}

async function remove(b: BlackItem) {
  error.value = "";
  success.value = "";
  try {
    await api("/admin/blacklist/delete", { method: "POST", body: JSON.stringify({ id: b.id }) });
    success.value = `已移除 ${b.ip}`;
    await load();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "删除失败";
  }
}

async function quickBlock(targetIp: string, why: string) {
  if (!confirm(`确认将 ${targetIp} 加入黑名单？\n原因：${why}\n\n若为 NAT / 校园网出口 IP，可能影响大量正常用户。`)) return;
  error.value = "";
  success.value = "";
  try {
    await api("/admin/blacklist", { method: "POST", body: JSON.stringify({ ip: targetIp, reason: why }) });
    success.value = `已封禁 ${targetIp}`;
    await load();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "封禁失败";
  }
}

const sharedList = computed(() => {
  if (!risk.value) return [];
  return tab.value === "register"
    ? risk.value.shared_register_ips
    : tab.value === "login"
      ? risk.value.shared_login_ips
      : [];
});

const tone = computed(() => TONE[risk.value?.level.tone ?? "green"]);

const tabs = computed(() => [
  { key: "register" as const, label: "注册 IP", count: risk.value?.shared_register_ips.length ?? 0 },
  { key: "login" as const, label: "登录 IP", count: risk.value?.shared_login_ips.length ?? 0 },
  { key: "fingerprint" as const, label: "设备指纹", count: risk.value?.shared_fingerprints.length ?? 0 },
]);

const statCards = computed(() => {
  const r = risk.value;
  if (!r) return [];
  return [
    { label: "账号总数", value: r.stats.total, tone: "slate" },
    { label: "7 日活跃", value: r.stats.active_7d, tone: "green" },
    { label: "封禁账号", value: r.stats.banned, tone: "pink" },
    { label: "24h 新注册", value: r.stats.new_24h, tone: "blue" },
    { label: "待审核申请", value: r.pending_apps, tone: "amber" },
    { label: "未关闭工单", value: r.open_tickets, tone: "amber" },
  ];
});

function statCardClass(t: string) {
  return `stat-card sc-${t} rounded-[12px] p-3 ${t === "slate" ? "text-slate-700" : ""}`;
}

function actionLabelOf(action: string) {
  return ACTION_LABEL[action] || action;
}
</script>

<template>
  <div class="px-6 py-6">
    <div class="flex items-start justify-between gap-3 mb-6 flex-wrap">
      <div>
        <h1 class="text-[1.35rem] font-bold text-slate-900">风控看板</h1>
        <p class="text-[0.82rem] text-slate-400 mt-1">多账号关联、黑名单与近期注册行为一览，评分仅作排查参考。</p>
      </div>
      <Btn variant="ghost" size="sm" @click="load">刷新数据</Btn>
    </div>

    <ErrorNote :message="error" />
    <SuccessNote :message="success" />

    <Empty v-if="risk === null" text="正在计算风险评分..." />
    <template v-else>
      <div :class="`border rounded-[16px] p-6 mb-6 ${tone.panel}`">
        <div class="flex flex-col md:flex-row md:items-center gap-6">
          <div class="flex items-center gap-4">
            <div :class="`w-20 h-20 rounded-full bg-white/70 border ${tone.panel} flex flex-col items-center justify-center flex-shrink-0`">
              <span :class="`text-[1.9rem] font-extrabold leading-none ${tone.num}`">{{ risk.score }}</span>
              <span class="text-[0.68rem] text-slate-500 mt-1">风险分</span>
            </div>
            <div>
              <span :class="`inline-block px-3 py-1 rounded-full ${tone.badge} text-white text-[0.85rem] font-semibold`">
                {{ risk.level.label }}
              </span>
              <p class="text-[0.86rem] text-slate-600 mt-2 max-w-xl">{{ risk.level.desc }}</p>
            </div>
          </div>
          <div class="flex flex-wrap gap-2 md:ml-auto">
            <span v-if="risk.factors.length === 0" class="px-3 py-2 rounded-full bg-white/70 text-emerald-700 text-[0.8rem] border border-emerald-200">未发现异常信号</span>
            <template v-else>
              <span
                v-for="f in risk.factors"
                :key="f.label"
                :title="f.detail"
                class="px-3 py-2 rounded-full bg-white/80 text-slate-700 text-[0.8rem] border border-white/80"
              >
                {{ f.label }} <b class="text-slate-900">+{{ f.points }}</b>
              </span>
            </template>
          </div>
        </div>
      </div>

      <div class="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 mb-6">
        <div v-for="c in statCards" :key="c.label" :class="statCardClass(c.tone)">
          <div class="text-[1.5rem] font-extrabold">{{ c.value }}</div>
          <div class="text-[0.76rem] font-medium mt-1">{{ c.label }}</div>
        </div>
      </div>

      <Card class="mb-6">
        <div class="flex items-center justify-between gap-3 flex-wrap mb-4">
          <div>
            <h3 class="text-[1.05rem] font-bold text-slate-800">多账号关联</h3>
            <p class="text-[0.78rem] text-slate-400 mt-1">同一 IP 或浏览器指纹下出现多个账号时列出；移动网络与公共网络可能造成误判。</p>
          </div>
          <div class="flex gap-1 p-1 bg-slate-50 rounded-[12px]">
            <button
              v-for="t in tabs"
              :key="t.key"
              type="button"
              :class="`px-3 py-2 rounded-[8px] text-[0.8rem] font-semibold cursor-pointer ${
                tab === t.key ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'
              }`"
              @click="tab = t.key"
            >
              {{ t.label }} <span v-if="t.count > 0" class="text-slate-400">({{ t.count }})</span>
            </button>
          </div>
        </div>

        <template v-if="tab === 'fingerprint'">
          <Empty v-if="risk.shared_fingerprints.length === 0" text="未发现共用设备指纹的账号" />
          <div v-else class="flex flex-col divide-y divide-slate-100">
            <div v-for="f in risk.shared_fingerprints" :key="f.fingerprint" class="py-3 flex items-center justify-between gap-3 flex-wrap">
              <div class="min-w-0">
                <div class="font-mono text-[0.8rem] text-slate-600 truncate max-w-[420px]">{{ f.fingerprint }}</div>
                <div class="mt-1 text-[0.78rem] text-slate-500">
                  {{ f.accounts }} 个账号：{{ f.usernames }} <Badge v-if="f.banned > 0" color="red">含 {{ f.banned }} 个封禁</Badge>
                </div>
              </div>
            </div>
          </div>
        </template>
        <Empty v-else-if="sharedList.length === 0" text="未发现共用 IP 的账号" />
        <div v-else class="overflow-x-auto">
          <table class="w-full text-[0.86rem]">
            <thead>
              <tr class="text-left text-slate-500 text-[0.78rem] bg-slate-50 border-b border-slate-200">
                <th class="py-3 px-3">IP</th>
                <th class="py-3 px-3">账号</th>
                <th class="py-3 px-3">关联账号</th>
                <th class="py-3 px-3">最近活跃</th>
                <th class="py-3 px-3 text-right">操作</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-for="s in sharedList" :key="s.ip" class="hover:bg-slate-50">
                <td class="py-3 px-3 font-mono text-slate-700">{{ s.ip }}</td>
                <td class="py-3 px-3 text-slate-600">
                  {{ s.accounts }} 个 <Badge v-if="s.banned > 0" color="red">封禁 {{ s.banned }}</Badge>
                </td>
                <td class="py-3 px-3 text-slate-500 max-w-[340px]">
                  <div class="truncate" :title="s.usernames">{{ s.usernames }}</div>
                </td>
                <td class="py-3 px-3 text-slate-500 whitespace-nowrap">{{ fmtTime(s.last_seen) }}</td>
                <td class="py-3 px-3 text-right">
                  <Btn
                    variant="danger"
                    size="sm"
                    @click="quickBlock(s.ip, tab === 'register' ? '多账号共用注册 IP' : '多账号共用登录 IP')"
                  >
                    拉黑
                  </Btn>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </Card>

      <div class="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-6">
        <Card>
          <h3 class="text-[1.05rem] font-bold text-slate-800 mb-3">最近注册</h3>
          <Empty v-if="risk.recent_registrations.length === 0" text="暂无注册记录" />
          <div v-else class="flex flex-col divide-y divide-slate-100">
            <div v-for="u in risk.recent_registrations" :key="u.id" class="py-3 flex items-center justify-between gap-3">
              <div class="min-w-0">
                <div class="text-[0.88rem] font-medium text-slate-800 truncate">{{ u.username }}</div>
                <div class="text-[0.75rem] text-slate-500 truncate">{{ u.email }} · <span class="font-mono">{{ u.register_ip || "未知 IP" }}</span></div>
              </div>
              <div class="text-right flex-shrink-0">
                <StatusBadge :status="u.status" />
                <div class="text-[0.72rem] text-slate-400 mt-1">{{ fmtTime(u.created_at) }}</div>
              </div>
            </div>
          </div>
        </Card>

        <Card>
          <h3 class="text-[1.05rem] font-bold text-slate-800 mb-3">最近账号行为</h3>
          <Empty v-if="risk.recent_logs.length === 0" text="暂无行为记录" />
          <div v-else class="flex flex-col divide-y divide-slate-100">
            <div v-for="l in risk.recent_logs" :key="l.id" class="py-3 flex items-center justify-between gap-3">
              <div class="min-w-0">
                <div class="text-[0.86rem] text-slate-700">
                  <b>{{ l.username || "未知用户" }}</b> · {{ actionLabelOf(l.action) }}
                </div>
                <div class="text-[0.74rem] text-slate-500 truncate">{{ l.detail || "—" }} · <span class="font-mono">{{ l.ip || "—" }}</span></div>
              </div>
              <span class="text-[0.72rem] text-slate-400 flex-shrink-0">{{ fmtTime(l.created_at) }}</span>
            </div>
          </div>
        </Card>
      </div>
    </template>

    <Card class="mb-6">
      <h3 class="text-[1.05rem] font-bold text-slate-800 mb-4">IP 黑名单</h3>
      <form class="flex flex-col gap-4" @submit.prevent="add">
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="IP 地址">
            <Input v-model="ip" placeholder="如 1.2.3.4" :maxlength="45" required />
          </Field>
          <Field label="原因">
            <Input v-model="reason" placeholder="封禁原因 (可选)" :maxlength="200" />
          </Field>
        </div>
        <div>
          <button type="submit" :disabled="busy" class="px-6 py-2 rounded-[12px] bg-[#ef4444] text-white text-[0.9rem] font-semibold hover:bg-[#dc2626] transition-colors disabled:opacity-50">
            {{ busy ? "封禁中..." : "封禁 IP" }}
          </button>
        </div>
      </form>
    </Card>

    <Card>
      <h3 class="text-[1.05rem] font-bold text-slate-800 mb-4">已封禁 IP</h3>
      <Empty v-if="risk === null" text="加载中..." />
      <Empty v-else-if="risk.blacklist.length === 0" text="黑名单为空" />
      <div v-else class="flex flex-col divide-y divide-slate-100">
        <div v-for="b in risk.blacklist" :key="b.id" class="py-4 flex items-center justify-between gap-3">
          <div class="min-w-0">
            <div class="font-mono text-slate-800 font-medium">{{ b.ip }}</div>
            <div class="mt-1 text-[0.78rem] text-slate-500">{{ b.reason || "无原因" }} · {{ fmtTime(b.created_at) }}</div>
          </div>
          <Btn size="sm" variant="danger" @click="remove(b)">移除</Btn>
        </div>
      </div>
    </Card>
  </div>
</template>
