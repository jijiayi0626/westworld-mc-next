<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { api } from "@/lib/api";
import { Btn, Empty, ErrorNote, StatusBadge, SuccessNote, TextArea, fmtTime } from "@/components/ui";

interface Message {
  id: number;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: string;
  ip: string;
  created_at: string;
  reply: string | null;
}

interface ActionLog {
  id: number;
  user_id: number;
  action: string;
  detail: string;
  ip: string;
  created_at: string;
  username: string | null;
}

interface ActionLogsResp {
  logs: ActionLog[];
  total: number;
  page: number;
  size: number;
  types: string[];
}

interface NotifySettings {
  enabled: boolean;
  events: Record<string, boolean>;
  recipients: string[];
  mail_ready: boolean;
}

const MAIL_EVENT_LABELS: { key: string; label: string; desc: string }[] = [
  { key: "contact", label: "新的用户留言", desc: "官网留言板收到新留言时" },
  { key: "ticket", label: "新的工单", desc: "玩家提交工单时" },
  { key: "application", label: "新的入服申请", desc: "玩家提交入服申请时" },
  { key: "order", label: "新的订单", desc: "玩家下单或支付成功时" },
];

const STATUS_TABS: { key: string; label: string }[] = [
  { key: "all", label: "全部" },
  { key: "pending", label: "待回复" },
  { key: "replied", label: "已回复" },
];

const list = ref<Message[] | null>(null);
const error = ref("");
const success = ref("");
const busy = ref(false);

// 展开项
const openId = ref<number | null>(null);
const reply = ref("");

// 状态筛选
const statusTab = ref("all");

// 行为日志（折叠面板，默认收起）
const logsOpen = ref(false);
const logs = ref<ActionLogsResp | null>(null);
const logType = ref("");
const logUser = ref("");
const logPage = ref(1);
const logsBusy = ref(false);

// 消息通知设置
const notify = ref<NotifySettings | null>(null);
const notifyBusy = ref(false);
const cleanDays = ref("30");
const cleanBusy = ref(false);

async function load() {
  try {
    list.value = await api<Message[]>("/contact/admin/list");
  } catch (e) {
    error.value = e instanceof Error ? e.message : "加载失败";
    if (list.value === null) list.value = [];
  }
}

async function loadLogs(type: string, userId: string, page: number) {
  logsBusy.value = true;
  try {
    const qs = new URLSearchParams({ page: String(page) });
    if (type) qs.set("action", type);
    if (userId.trim()) qs.set("user_id", userId.trim());
    logs.value = await api<ActionLogsResp>(`/admin/action-logs?${qs.toString()}`);
  } catch {
    logs.value = null;
  } finally {
    logsBusy.value = false;
  }
}

async function loadNotify() {
  try {
    notify.value = await api<NotifySettings>("/contact/admin/notify-settings");
  } catch (e) {
    error.value = e instanceof Error ? e.message : "通知设置加载失败";
    if (notify.value === null) notify.value = { enabled: false, events: {}, recipients: [], mail_ready: false };
  }
}

onMounted(() => {
  void load();
  void loadNotify();
});

// 展开日志面板时按当前筛选加载
watch(
  [logsOpen, logType, logUser, logPage],
  ([isOpen]) => {
    if (isOpen) void loadLogs(logType.value, logUser.value, logPage.value);
  },
  { immediate: true },
);

function toggle(id: number) {
  openId.value = openId.value === id ? null : id;
  reply.value = "";
}

async function sendReply(id: number) {
  error.value = "";
  success.value = "";
  busy.value = true;
  try {
    await api("/contact/admin/reply", { method: "POST", body: JSON.stringify({ id, reply: reply.value.trim() }) });
    reply.value = "";
    openId.value = null;
    success.value = "已回复该留言";
    await load();
  } catch (err) {
    error.value = err instanceof Error ? err.message : "回复失败";
  } finally {
    busy.value = false;
  }
}

async function remove(id: number) {
  error.value = "";
  success.value = "";
  try {
    await api("/contact/admin/delete", { method: "POST", body: JSON.stringify({ id }) });
    if (openId.value === id) openId.value = null;
    await load();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "删除失败";
  }
}

async function saveNotify() {
  const n = notify.value;
  if (!n) return;
  error.value = "";
  success.value = "";
  notifyBusy.value = true;
  try {
    const saved = await api<NotifySettings>("/contact/admin/notify-settings", {
      method: "POST",
      body: JSON.stringify({ enabled: n.enabled, events: n.events, recipients: n.recipients.join("\n") }),
    });
    notify.value = saved;
    success.value = "通知设置已保存";
  } catch (e) {
    error.value = e instanceof Error ? e.message : "保存失败";
  } finally {
    notifyBusy.value = false;
  }
}

async function cleanup() {
  error.value = "";
  success.value = "";
  cleanBusy.value = true;
  try {
    const res = await api<{ days: number; messages: number; notifications: number }>("/contact/admin/cleanup", {
      method: "POST",
      body: JSON.stringify({ days: Number(cleanDays.value) || 30 }),
    });
    success.value = `清理完成：删除 ${res.messages} 条已回复留言、${res.notifications} 条已读站内通知`;
    await load();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "清理失败";
  } finally {
    cleanBusy.value = false;
  }
}

function inTab(m: Message, key: string) {
  return key === "all" ? true : key === "pending" ? !m.reply : !!m.reply;
}

const filtered = computed(() => (list.value ?? []).filter((m) => inTab(m, statusTab.value)));

function tabCount(key: string) {
  return (list.value ?? []).filter((m) => inTab(m, key)).length;
}

function toggleNotifyEnabled(e: Event) {
  if (notify.value) notify.value = { ...notify.value, enabled: (e.target as HTMLInputElement).checked };
}

function toggleEvent(key: string, e: Event) {
  const n = notify.value;
  if (!n) return;
  notify.value = { ...n, events: { ...n.events, [key]: (e.target as HTMLInputElement).checked } };
}

function onRecipientsInput(v: string) {
  const n = notify.value;
  if (!n) return;
  notify.value = { ...n, recipients: v.split(/[\n,;]/).map((s) => s.trim()).filter(Boolean) };
}

function onCleanDaysInput(e: Event) {
  cleanDays.value = (e.target as HTMLInputElement).value.replace(/[^\d]/g, "");
}

function onLogTypeChange(e: Event) {
  logType.value = (e.target as HTMLSelectElement).value;
  logPage.value = 1;
}

function onLogUserInput(e: Event) {
  logUser.value = (e.target as HTMLInputElement).value;
  logPage.value = 1;
}
</script>

<template>
  <div class="px-6 py-6">
    <h1 class="text-[1.35rem] font-bold text-slate-900 mb-4">
      消息通知
      <span class="ml-2 text-[0.82rem] font-normal text-slate-400">共 {{ (list ?? []).length }} 条</span>
    </h1>

    <ErrorNote :message="error" />
    <SuccessNote :message="success" />

    <!-- 类型筛选 -->
    <div class="flex items-center gap-2 mb-4">
      <button
        v-for="t in STATUS_TABS"
        :key="t.key"
        type="button"
        :class="`px-4 py-2 rounded-full text-[0.82rem] font-medium border transition-colors cursor-pointer ${
          statusTab === t.key
            ? 'bg-[color:var(--green,#10b981)] border-[color:var(--green,#10b981)] text-white'
            : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
        }`"
        @click="statusTab = t.key"
      >
        {{ t.label }}（{{ tabCount(t.key) }}）
      </button>
    </div>

    <div class="bg-white border border-slate-200 rounded-[16px] shadow-[0_1px_2px_rgba(0,0,0,0.04)] mb-4">
      <Empty v-if="list === null" text="加载中..." />
      <Empty v-else-if="filtered.length === 0" :text="statusTab === 'all' ? '暂无消息' : '该类型下暂无消息'" />
      <div v-else class="flex flex-col divide-y divide-slate-100">
        <div v-for="m in filtered" :key="m.id" class="py-4 px-6">
          <button type="button" class="w-full text-left cursor-pointer" @click="toggle(m.id)">
            <div class="flex items-center justify-between gap-3">
              <div class="flex items-center gap-3 min-w-0">
                <span class="font-mono text-slate-500 text-[0.82rem]">#{{ m.id }}</span>
                <span class="text-slate-800 font-medium truncate">{{ m.subject || "(无主题)" }}</span>
                <StatusBadge :status="m.status" />
              </div>
              <div class="flex items-center gap-2 flex-shrink-0">
                <span class="text-[0.78rem] text-slate-500">{{ m.name }}</span>
                <span class="text-[0.78rem] text-slate-500">{{ fmtTime(m.created_at) }}</span>
              </div>
            </div>
          </button>
          <div v-if="openId === m.id" class="mt-3">
            <div class="px-4 py-3 rounded-[12px] bg-slate-50 border border-slate-200 text-[0.9rem] text-slate-600 whitespace-pre-wrap leading-relaxed">
              {{ m.message }}
            </div>
            <div class="mt-2 text-[0.78rem] text-slate-500 flex items-center gap-3">
              <span v-if="m.email">{{ m.email }}</span>
              <span v-if="m.ip" class="font-mono">{{ m.ip }}</span>
            </div>
            <div v-if="m.reply" class="mt-2 px-4 py-3 rounded-[8px] bg-emerald-50 border border-emerald-200 text-[0.85rem] text-emerald-700">
              已回复：{{ m.reply }}
            </div>
            <form v-if="!m.reply" class="mt-3 flex flex-col gap-2" @submit.prevent="sendReply(m.id)">
              <TextArea v-model="reply" placeholder="回复内容..." :maxlength="5000" required />
              <div class="flex gap-2">
                <Btn type="submit" size="sm" :disabled="busy">{{ busy ? "发送中..." : "回复" }}</Btn>
              </div>
            </form>
            <div class="mt-3">
              <Btn size="sm" variant="danger" @click="remove(m.id)">删除留言</Btn>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 行为日志（折叠，默认收起） -->
    <div class="bg-white border border-slate-200 rounded-[16px] shadow-[0_1px_2px_rgba(0,0,0,0.04)] mb-4">
      <button
        type="button"
        class="w-full flex items-center justify-between gap-3 px-6 py-4 cursor-pointer"
        :aria-expanded="logsOpen"
        @click="logsOpen = !logsOpen"
      >
        <span class="flex items-center gap-2 font-semibold text-slate-800">
          行为日志
          <span class="text-[0.78rem] font-normal text-slate-400">用户注册 / 登录 / 绑定 / 聊天等操作记录</span>
        </span>
        <span class="text-slate-400 text-[0.8rem]">{{ logsOpen ? "收起 ▲" : "查看 ▼" }}</span>
      </button>

      <div v-if="logsOpen" class="px-6 pb-6 border-t border-slate-100 pt-4">
        <!-- 筛选器 -->
        <div class="flex flex-wrap items-center gap-3 mb-4">
          <select
            :value="logType"
            class="bg-slate-50 border border-slate-200 rounded-[12px] px-3 py-2 text-[0.85rem] text-slate-700 cursor-pointer"
            @change="onLogTypeChange"
          >
            <option value="">全部类型</option>
            <option v-for="t in logs?.types ?? []" :key="t" :value="t">{{ t }}</option>
          </select>
          <input
            :value="logUser"
            placeholder="按用户 ID 筛选"
            class="w-40 bg-slate-50 border border-slate-200 rounded-[12px] px-3 py-2 text-[0.85rem]"
            @input="onLogUserInput"
          />
          <Btn size="sm" variant="ghost" :disabled="logsBusy" @click="loadLogs(logType, logUser, logPage)">
            {{ logsBusy ? "刷新中..." : "刷新" }}
          </Btn>
          <span class="ml-auto text-[0.8rem] text-slate-400">
            {{ logs ? `共 ${logs.total} 条 · 第 ${logs.page} 页` : "" }}
          </span>
        </div>

        <Empty v-if="logs === null" :text="logsBusy ? '加载中...' : '暂无日志'" />
        <Empty v-else-if="logs.logs.length === 0" text="当前筛选下暂无日志" />
        <div v-else class="overflow-x-auto">
          <table class="w-full text-[0.85rem]">
            <thead>
              <tr class="text-left text-slate-400 text-[0.78rem] border-b border-slate-100">
                <th class="py-2 pr-4 font-medium">#</th>
                <th class="py-2 pr-4 font-medium">用户</th>
                <th class="py-2 pr-4 font-medium">类型</th>
                <th class="py-2 pr-4 font-medium">详情</th>
                <th class="py-2 pr-4 font-medium">IP</th>
                <th class="py-2 font-medium">时间</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-50">
              <tr v-for="l in logs.logs" :key="l.id" class="text-slate-600">
                <td class="py-3 pr-4 font-mono text-[0.8rem]">{{ l.id }}</td>
                <td class="py-3 pr-4 whitespace-nowrap">
                  <span v-if="l.username" class="text-slate-800">{{ l.username }}</span>
                  <span v-else class="text-slate-400">#{{ l.user_id }}</span>
                </td>
                <td class="py-3 pr-4">
                  <span class="px-2 py-1 rounded-full bg-slate-100 text-slate-600 text-[0.72rem] font-mono">{{ l.action }}</span>
                </td>
                <td class="py-3 pr-4 text-slate-500 max-w-[280px] truncate" :title="l.detail">{{ l.detail || "-" }}</td>
                <td class="py-3 pr-4 font-mono text-[0.78rem] text-slate-400">{{ l.ip || "-" }}</td>
                <td class="py-3 whitespace-nowrap text-slate-500">{{ fmtTime(l.created_at) }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- 分页 -->
        <div v-if="logs && logs.total > logs.size" class="flex items-center justify-end gap-2 mt-4">
          <Btn size="sm" variant="ghost" :disabled="logs.page <= 1" @click="logPage = Math.max(1, logPage - 1)">
            上一页
          </Btn>
          <span class="text-[0.8rem] text-slate-400">
            {{ logs.page }} / {{ Math.ceil(logs.total / logs.size) }}
          </span>
          <Btn size="sm" variant="ghost" :disabled="logs.page >= Math.ceil(logs.total / logs.size)" @click="logPage = logPage + 1">
            下一页
          </Btn>
        </div>
      </div>
    </div>

    <!-- 消息通知设置 -->
    <div class="bg-white border border-slate-200 rounded-[16px] shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      <div class="flex items-center justify-between gap-3 px-6 py-4">
        <span class="font-semibold text-slate-800">消息通知设置</span>
        <span :class="`text-[0.78rem] ${notify?.mail_ready ? 'text-emerald-600' : 'text-slate-400'}`">
          {{ notify?.mail_ready ? "SMTP 已配置，邮件通知可用" : "SMTP 未配置，仅站内通知" }}
        </span>
      </div>
      <div class="px-6 pb-6 border-t border-slate-100 pt-4">
        <Empty v-if="notify === null" text="加载中..." />
        <div v-else class="flex flex-col gap-4">
          <label class="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              :checked="notify.enabled"
              class="mt-1 h-4 w-4 accent-emerald-500"
              @change="toggleNotifyEnabled"
            />
            <span>
              <span class="block text-[0.88rem] font-medium text-slate-800">启用站内通知</span>
              <span class="block text-[0.78rem] text-slate-500">
                关闭后工单、入服申请等系统消息不再写入玩家通知中心（历史消息保留）。
              </span>
            </span>
          </label>

          <div>
            <p class="text-[0.88rem] font-medium text-slate-800 mb-2">管理员邮件提醒事件</p>
            <div class="grid gap-2 sm:grid-cols-2">
              <label v-for="ev in MAIL_EVENT_LABELS" :key="ev.key" class="flex items-start gap-3 rounded-[12px] border border-slate-200 bg-slate-50/60 px-3 py-2 cursor-pointer">
                <input
                  type="checkbox"
                  :checked="notify.events[ev.key] !== false"
                  class="mt-1 h-4 w-4 accent-emerald-500"
                  @change="toggleEvent(ev.key, $event)"
                />
                <span>
                  <span class="block text-[0.84rem] text-slate-800">{{ ev.label }}</span>
                  <span class="block text-[0.74rem] text-slate-400">{{ ev.desc }}</span>
                </span>
              </label>
            </div>
          </div>

          <div>
            <p class="text-[0.88rem] font-medium text-slate-800 mb-2">接收提醒的邮箱</p>
            <TextArea
              :model-value="notify.recipients.join('\n')"
              placeholder="每行一个邮箱，最多 10 个"
              :rows="3"
              @update:model-value="onRecipientsInput"
            />
            <p class="mt-1 text-[0.74rem] text-slate-400">未配置 SMTP 时此处只保存配置，不会实际发信。</p>
          </div>

          <div class="flex items-center gap-2">
            <Btn size="sm" :disabled="notifyBusy" @click="saveNotify">
              {{ notifyBusy ? "保存中..." : "保存通知设置" }}
            </Btn>
          </div>

          <div class="border-t border-slate-100 pt-4">
            <p class="text-[0.88rem] font-medium text-slate-800 mb-2">历史消息清理</p>
            <p class="text-[0.78rem] text-slate-500 mb-2">
              删除超过指定天数的“已回复留言”和“已读站内通知”，避免两套 D1 持续增长。
            </p>
            <div class="flex items-center gap-2">
              <input
                :value="cleanDays"
                class="w-20 rounded-[12px] border border-slate-200 bg-slate-50 px-3 py-2 text-[0.85rem]"
                placeholder="30"
                @input="onCleanDaysInput"
              />
              <span class="text-[0.82rem] text-slate-500">天前</span>
              <Btn size="sm" variant="ghost" :disabled="cleanBusy" @click="cleanup">
                {{ cleanBusy ? "清理中..." : "立即清理" }}
              </Btn>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
