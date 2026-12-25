<script setup lang="ts">
import { onMounted, ref } from "vue";
import { api } from "@/lib/api";
import { Badge, Btn, Card, Empty, ErrorNote, Field, Input, PageHeader, SuccessNote, fmtTime } from "@/components/ui";

interface RainyunConfigView {
  enabled: boolean;
  base_url: string;
  server_id: string;
  api_key_set: boolean;
  api_key_preview: string;
}

interface Instance {
  id: number;
  name: string;
  status: string;
  status_tone: "green" | "gray" | "amber" | "red";
  raw_status: string;
  stop_reason: string;
  ip: string;
  domain: string;
  zone: string;
  plan: string;
  cpu: number;
  memory: number;
  mem_usage: number;
  disk: number;
  net_in: number;
  net_out: number;
  expires_at: number;
  expires_in_days: number | null;
  created_at: number;
}

interface Overview {
  configured: boolean;
  enabled: boolean;
  base_url?: string;
  server_id?: string;
  instances: Instance[];
  error: string;
  fetched_at?: string;
}

const TONE: Record<Instance["status_tone"], "green" | "gray" | "yellow" | "red"> = {
  green: "green",
  gray: "gray",
  amber: "yellow",
  red: "red",
};

function fmtMem(mb: number): string {
  if (!mb) return "—";
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${mb} MB`;
}

function fmtNet(bytes: number): string {
  if (!bytes) return "—";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let v = bytes;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${v.toFixed(v >= 100 ? 0 : 1)} ${units[i]}`;
}

function fmtDate(seconds: number): string {
  if (!seconds) return "—";
  return fmtTime(new Date(seconds * 1000).toISOString());
}

const cfg = ref<RainyunConfigView | null>(null);
const overview = ref<Overview | null>(null);
const error = ref("");
const success = ref("");
const busy = ref(false);
const actionBusy = ref(0);

// 表单
const enabled = ref(false);
const apiKey = ref("");
const baseUrl = ref("https://api.v2.rainyun.com");
const serverId = ref("");
const clearKey = ref(false);

async function loadConfig() {
  const data = await api<RainyunConfigView>("/rainyun/admin/config");
  cfg.value = data;
  enabled.value = data.enabled;
  baseUrl.value = data.base_url;
  serverId.value = data.server_id;
}

async function loadOverview() {
  try {
    overview.value = await api<Overview>("/rainyun/admin/overview");
  } catch (e) {
    error.value = e instanceof Error ? e.message : "读取雨云实例失败";
    if (overview.value === null)
      overview.value = { configured: false, enabled: false, instances: [], error: error.value };
  }
}

onMounted(() => {
  loadConfig().catch((e) => (error.value = e instanceof Error ? e.message : "加载配置失败"));
  void loadOverview();
});

async function save() {
  error.value = "";
  success.value = "";
  busy.value = true;
  try {
    const data = await api<RainyunConfigView>("/rainyun/admin/config", {
      method: "POST",
      body: JSON.stringify({
        enabled: enabled.value,
        api_key: apiKey.value.trim(),
        base_url: baseUrl.value.trim(),
        server_id: serverId.value.trim(),
        clear_key: clearKey.value,
      }),
    });
    cfg.value = data;
    apiKey.value = "";
    clearKey.value = false;
    success.value = "雨云配置已保存";
    await loadOverview();
  } catch (err) {
    error.value = err instanceof Error ? err.message : "保存失败";
  } finally {
    busy.value = false;
  }
}

async function refresh() {
  error.value = "";
  success.value = "";
  busy.value = true;
  try {
    await loadOverview();
    success.value = "已刷新实例状态";
  } finally {
    busy.value = false;
  }
}

async function act(ins: Instance, action: "start" | "stop" | "reboot") {
  const labels = { start: "开机", stop: "关机", reboot: "重启" };
  if (!window.confirm(`确定要对「${ins.name}」执行${labels[action]}吗？`)) return;
  error.value = "";
  success.value = "";
  actionBusy.value = ins.id;
  try {
    const data = await api<{ message: string }>("/rainyun/admin/action", {
      method: "POST",
      body: JSON.stringify({ id: ins.id, action }),
    });
    success.value = data.message || `${labels[action]}指令已提交`;
    await loadOverview();
  } catch (err) {
    error.value = err instanceof Error ? err.message : `${labels[action]}失败`;
  } finally {
    actionBusy.value = 0;
  }
}
</script>

<template>
  <PageHeader title="雨云面板" desc="通过雨云 API 查看游戏云实例并执行开机 / 关机 / 重启">
    <template #right>
      <Btn variant="ghost" size="sm" @click="refresh" :disabled="busy">{{ busy ? "刷新中..." : "刷新状态" }}</Btn>
    </template>
  </PageHeader>

  <ErrorNote :message="error" />
  <SuccessNote :message="success" />

  <Card class="mb-6">
    <h3 class="text-[1.05rem] font-bold text-slate-800 mb-1">API 配置</h3>
    <p class="text-[0.8rem] text-slate-400 mb-4">
      在雨云控制台「个人中心 → API 密钥」生成密钥。填写服务器 ID 后，面板只允许操作该实例，避免误操作其他机器。
    </p>
    <form class="grid grid-cols-1 md:grid-cols-2 gap-4" @submit.prevent="save">
      <Field label="API Key" :hint="cfg?.api_key_set ? `已配置：${cfg.api_key_preview}，留空保持不变` : '尚未配置'">
        <Input
          type="password"
          v-model="apiKey"
          :placeholder="cfg?.api_key_set ? '留空保留现有 Key' : '粘贴雨云 API Key'"
          autocomplete="new-password"
        />
      </Field>
      <Field label="API 地址" hint="一般保持默认，自建代理时才需要修改">
        <Input v-model="baseUrl" placeholder="https://api.v2.rainyun.com" />
      </Field>
      <Field label="绑定实例 ID" hint="留空表示可查看/操作账号下全部游戏云">
        <Input v-model="serverId" placeholder="如 123456" maxlength="30" />
      </Field>
      <div class="flex flex-col gap-3 justify-end pb-1">
        <label class="flex items-center gap-2 text-[0.88rem] text-slate-600">
          <input type="checkbox" v-model="enabled" />
          启用雨云面板
        </label>
        <label class="flex items-center gap-2 text-[0.88rem] text-slate-600">
          <input type="checkbox" v-model="clearKey" />
          清除已保存的 API Key
        </label>
      </div>
      <div class="md:col-span-2">
        <Btn type="submit" :disabled="busy">{{ busy ? "保存中..." : "保存配置" }}</Btn>
      </div>
    </form>
  </Card>

  <div class="flex items-center justify-between mb-3">
    <h3 class="text-[1.05rem] font-bold text-slate-800">实例列表</h3>
    <span v-if="overview?.fetched_at" class="text-[0.78rem] text-slate-400">更新于 {{ fmtTime(overview.fetched_at) }}</span>
  </div>

  <Empty v-if="overview === null" text="加载中..." />
  <Card v-else-if="!overview.enabled">
    <Empty text="雨云面板尚未启用，请在上方配置中勾选「启用雨云面板」并保存" />
  </Card>
  <Card v-else-if="overview.error">
    <div class="text-[0.9rem] text-red-600 font-medium mb-2">无法读取雨云实例</div>
    <div class="text-[0.84rem] text-slate-500 break-words">{{ overview.error }}</div>
  </Card>
  <Card v-else-if="overview.instances.length === 0">
    <Empty :text="overview.configured ? '账号下没有可显示的游戏云实例' : '请先配置 API Key'" />
  </Card>
  <div v-else class="grid grid-cols-1 lg:grid-cols-2 gap-4">
    <Card v-for="ins in overview.instances" :key="ins.id">
      <div class="flex items-start justify-between gap-3">
        <div>
          <div class="text-slate-900 font-bold">{{ ins.name }}</div>
          <div class="text-[0.78rem] text-slate-400 font-mono mt-1">#{{ ins.id }}{{ ins.zone ? ` · ${ins.zone}` : "" }}</div>
        </div>
        <Badge :color="TONE[ins.status_tone]">{{ ins.status }}</Badge>
      </div>

      <div class="grid grid-cols-2 gap-x-4 gap-y-2 mt-4 text-[0.82rem]">
        <div class="text-slate-400">IP</div>
        <div class="text-slate-700 font-mono break-all">{{ ins.ip || "—" }}</div>
        <template v-if="ins.domain">
          <div class="text-slate-400">内网域名</div>
          <div class="text-slate-700 font-mono break-all">{{ ins.domain }}</div>
        </template>
        <div class="text-slate-400">套餐</div>
        <div class="text-slate-700">{{ ins.plan || "—" }}</div>
        <div class="text-slate-400">CPU / 内存</div>
        <div class="text-slate-700">{{ ins.cpu ? `${ins.cpu} 核` : "—" }} / {{ fmtMem(ins.memory) }}{{ ins.mem_usage ? `（已用 ${fmtMem(ins.mem_usage)}）` : "" }}</div>
        <div class="text-slate-400">磁盘</div>
        <div class="text-slate-700">{{ ins.disk ? `${ins.disk} GB` : "—" }}</div>
        <div class="text-slate-400">流量</div>
        <div class="text-slate-700">入 {{ fmtNet(ins.net_in) }} · 出 {{ fmtNet(ins.net_out) }}</div>
        <div class="text-slate-400">到期时间</div>
        <div class="text-slate-700">
          {{ fmtDate(ins.expires_at) }}
          <span v-if="ins.expires_in_days !== null" :class="ins.expires_in_days <= 7 ? ' text-red-600 font-semibold' : ''">
            {{ ins.expires_in_days > 0 ? `（剩 ${ins.expires_in_days} 天）` : "（已到期）" }}
          </span>
        </div>
      </div>
      <div v-if="ins.stop_reason" class="mt-2 text-[0.78rem] text-amber-600">停机原因：{{ ins.stop_reason }}</div>

      <div class="mt-4 flex flex-wrap gap-2">
        <Btn size="sm" @click="act(ins, 'start')" :disabled="actionBusy === ins.id || ins.status === '运行中'">开机</Btn>
        <Btn size="sm" variant="ghost" @click="act(ins, 'reboot')" :disabled="actionBusy === ins.id || ins.status !== '运行中'">重启</Btn>
        <Btn size="sm" variant="danger" @click="act(ins, 'stop')" :disabled="actionBusy === ins.id || ins.status !== '运行中'">关机</Btn>
      </div>
    </Card>
  </div>
</template>
