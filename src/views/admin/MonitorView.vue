<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { api } from "@/lib/api";
import MotdQuery from "@/components/MotdQuery.vue";
import { Btn, Card, Empty, ErrorNote, Field, Input, PageHeader, Select, SuccessNote, StatusBadge, fmtTime } from "@/components/ui";

interface ServerStatus {
  id: number;
  server_name: string;
  host: string;
  port: number;
  game: string;
  version: string;
  status: string;
  players_online: number;
  max_players: number;
  motd: string;
  last_check: string | null;
}

const servers = ref<ServerStatus[] | null>(null);
const error = ref("");
const success = ref("");
const busy = ref(false);

// 手动更新表单
const players = ref("0");
const maxPlayers = ref("0");
const status = ref("online");
const version = ref("");

// RCON
const cmd = ref("");
const cmdOutput = ref("");

// 自动巡检间隔（分钟；Cloudflare Cron 每 5 分钟触发，到期才真正巡检）
const intervalMin = ref("15");
const intervalLoaded = ref(false);

onMounted(() => {
  api<{ key: string; value: string }[]>("/admin/settings")
    .then((rows) => {
      const row = rows.find((s) => s.key === "monitor_interval_minutes");
      if (row) intervalMin.value = row.value;
      intervalLoaded.value = true;
    })
    .catch(() => (intervalLoaded.value = true));
  void load();
});

async function saveInterval() {
  const v = Math.max(5, Math.min(1440, Number(intervalMin.value) || 15));
  intervalMin.value = String(v);
  success.value = "";
  try {
    await api("/admin/settings", { method: "POST", body: JSON.stringify({ key: "monitor_interval_minutes", value: String(v) }) });
    success.value = `自动巡检间隔已保存：每 ${v} 分钟自动探测一次`;
  } catch (e) {
    error.value = e instanceof Error ? e.message : "保存失败";
  }
}

async function load() {
  try {
    servers.value = await api<ServerStatus[]>("/monitor/status");
  } catch (e) {
    error.value = e instanceof Error ? e.message : "加载失败";
    if (servers.value === null) servers.value = [];
  }
}

async function manualUpdate() {
  error.value = "";
  success.value = "";
  busy.value = true;
  try {
    await api("/monitor/admin/update", {
      method: "POST",
      body: JSON.stringify({ players_online: Number(players.value), max_players: Number(maxPlayers.value), status: status.value, version: version.value }),
    });
    success.value = "服务器状态已更新";
    await load();
  } catch (err) {
    error.value = err instanceof Error ? err.message : "更新失败";
  } finally {
    busy.value = false;
  }
}

async function check() {
  error.value = "";
  success.value = "";
  busy.value = true;
  try {
    await api("/monitor/admin/check", { method: "POST" });
    success.value = "已触发巡检";
    await load();
  } catch (err) {
    error.value = err instanceof Error ? err.message : "巡检失败";
  } finally {
    busy.value = false;
  }
}

async function runCommand() {
  error.value = "";
  success.value = "";
  cmdOutput.value = "";
  busy.value = true;
  try {
    const data = await api<{ output: string }>("/rcon/command", { method: "POST", body: JSON.stringify({ server_id: 1, command: cmd.value.trim() }) });
    cmdOutput.value = data.output;
    success.value = "命令已执行";
    await load();
  } catch (err) {
    error.value = err instanceof Error ? err.message : "执行失败";
  } finally {
    busy.value = false;
  }
}

const defaultHost = computed(() => (servers.value?.[0] ? `${servers.value[0].host}:${servers.value[0].port}` : undefined));
</script>

<template>
  <PageHeader title="服务器监控" desc="服务器状态与 RCON 命令" />

  <ErrorNote :message="error" />
  <SuccessNote :message="success" />

  <!-- 自动巡检设置 -->
  <Card>
    <h3 class="text-[1.05rem] font-bold text-slate-800 mb-1">自动巡检</h3>
    <p class="text-[0.8rem] text-slate-400 mb-3">系统每 5 分钟检查一次是否到期，到期后自动探测全部服务器并更新状态（默认每 15 分钟）。</p>
    <div class="flex flex-wrap items-end gap-3">
      <Field label="巡检间隔（分钟）">
        <Select v-model="intervalMin" class="w-[140px]">
          <option value="5">每 5 分钟</option>
          <option value="10">每 10 分钟</option>
          <option value="15">每 15 分钟</option>
          <option value="30">每 30 分钟</option>
          <option value="60">每 1 小时</option>
          <option value="120">每 2 小时</option>
          <option value="360">每 6 小时</option>
          <option value="720">每 12 小时</option>
          <option value="1440">每 24 小时</option>
        </Select>
      </Field>
      <Btn @click="saveInterval" :disabled="!intervalLoaded">保存间隔</Btn>
    </div>
  </Card>

  <Card class="mb-6">
    <h3 class="text-[1.05rem] font-bold text-slate-800 mb-1">MOTD 在线查询</h3>
    <p class="text-[0.8rem] text-slate-400 mb-3">通过 MineBBS MOTD API 查询任意服务器的图标、MOTD、版本与在线人数；前台「帮助」页也提供同款查询。</p>
    <MotdQuery :default-host="defaultHost" />
  </Card>

  <div class="flex flex-col gap-4 mb-6">
    <Empty v-if="servers === null" text="加载中..." />
    <Empty v-else-if="servers.length === 0" text="暂无服务器记录" />
    <template v-else>
      <Card v-for="s in servers" :key="s.id">
        <div class="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <div class="text-slate-800 font-bold">{{ s.server_name }}</div>
            <div class="mt-1 text-[0.82rem] text-slate-500 font-mono">{{ s.host }}:{{ s.port }} · {{ s.game }}</div>
          </div>
          <div class="flex items-center gap-3">
            <StatusBadge :status="s.status" />
            <span class="text-[0.9rem] text-slate-600">{{ s.players_online }} / {{ s.max_players }} 在线</span>
          </div>
        </div>
        <div class="mt-2 text-[0.8rem] text-slate-500">
          版本：{{ s.version || "未知" }} · 最近检测：{{ fmtTime(s.last_check) }}
        </div>
        <div v-if="s.motd" class="mt-2 rounded-[8px] bg-slate-50 border border-slate-100 px-3 py-2 text-[0.8rem] text-slate-600 whitespace-pre-wrap break-words font-mono max-h-20 overflow-y-auto">
          {{ s.motd }}
        </div>
        <div class="mt-3">
          <Btn size="sm" variant="ghost" @click="check" :disabled="busy">{{ busy ? "巡检中..." : "触发巡检" }}</Btn>
        </div>
      </Card>
    </template>
  </div>

  <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
    <Card>
      <h3 class="text-[1.05rem] font-bold text-slate-800 mb-4">手动更新状态</h3>
      <form class="flex flex-col gap-4" @submit.prevent="manualUpdate">
        <div class="grid grid-cols-2 gap-4">
          <Field label="在线人数">
            <Input v-model="players" type="number" min="0" />
          </Field>
          <Field label="最大人数">
            <Input v-model="maxPlayers" type="number" min="0" />
          </Field>
        </div>
        <Field label="状态">
          <Select v-model="status">
            <option value="online">在线</option>
            <option value="offline">离线</option>
          </Select>
        </Field>
        <Field label="版本">
          <Input v-model="version" placeholder="如 26.2" maxlength="50" />
        </Field>
        <div>
          <Btn type="submit" :disabled="busy">{{ busy ? "保存中..." : "保存" }}</Btn>
        </div>
      </form>
    </Card>

    <Card>
      <h3 class="text-[1.05rem] font-bold text-slate-800 mb-1">RCON 命令</h3>
      <p class="text-[0.8rem] text-slate-500 mb-4">RCON 未开启（RCON_ENABLED=false）时不可用，需在 wrangler 配置中开启并设置服务器密码。</p>
      <form class="flex flex-col gap-3" @submit.prevent="runCommand">
        <Field label="命令">
          <Input v-model="cmd" placeholder="如 list / say hi" maxlength="500" />
        </Field>
        <div>
          <Btn type="submit" variant="ghost" :disabled="busy">{{ busy ? "执行中..." : "执行" }}</Btn>
        </div>
      </form>
      <div v-if="cmdOutput" class="mt-4 px-4 py-3 rounded-[12px] bg-white border border-slate-200 font-mono text-[0.82rem] text-emerald-300 whitespace-pre-wrap">
        {{ cmdOutput }}
      </div>
    </Card>
  </div>
</template>
