<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { api } from "@/lib/api";
import { Badge, Btn, Card, Empty, ErrorNote, StatusBadge, SuccessNote, TextArea, fmtTime } from "@/components/ui";
import AttachmentList from "@/components/AttachmentList.vue";
import AttachmentUploader from "@/components/AttachmentUploader.vue";
import type { TicketAttachment } from "@/components/ticket-attachments";

interface TicketRow {
  id: number;
  subject: string;
  category: string;
  priority: string;
  status: string;
  created_at: string;
  username: string;
  reply_count: number;
}

interface TicketDetail {
  ticket: { id: number; subject: string; category: string; priority: string; status: string; user_id: number; created_at: string; updated_at: string; ai_summary?: string };
  replies: Array<{ id: number; user_id: number; content: string; attachments: TicketAttachment[]; is_staff: number; created_at: string }>;
}

const list = ref<TicketRow[] | null>(null);
const detail = ref<TicketDetail | null>(null);
const error = ref("");
const success = ref("");
const busy = ref(false);
const reply = ref("");
const replyFiles = ref<TicketAttachment[]>([]);
const statusFilter = ref("");
const aiBusy = ref("");

async function load() {
  try {
    list.value = await api<TicketRow[]>("/ticket/admin/list");
  } catch (e) {
    error.value = e instanceof Error ? e.message : "加载失败";
    if (list.value === null) list.value = [];
  }
}

onMounted(() => {
  void load();
});

async function openDetail(id: number) {
  error.value = "";
  success.value = "";
  try {
    detail.value = await api<TicketDetail>(`/ticket/${id}`);
  } catch (e) {
    error.value = e instanceof Error ? e.message : "加载失败";
  }
}

function closeDetail() {
  detail.value = null;
  reply.value = "";
  replyFiles.value = [];
}

async function sendReply() {
  const d = detail.value;
  if (!d) return;
  error.value = "";
  if (!reply.value.trim() && replyFiles.value.length === 0) {
    error.value = "请输入回复内容或上传附件";
    return;
  }
  busy.value = true;
  try {
    await api(`/ticket/${d.ticket.id}/reply`, { method: "POST", body: JSON.stringify({ content: reply.value.trim(), attachments: replyFiles.value }) });
    reply.value = "";
    replyFiles.value = [];
    await openDetail(d.ticket.id);
    await load();
  } catch (err) {
    error.value = err instanceof Error ? err.message : "回复失败";
  } finally {
    busy.value = false;
  }
}

async function setStatus(status: "open" | "closed") {
  const d = detail.value;
  if (!d) return;
  error.value = "";
  busy.value = true;
  try {
    await api(`/ticket/admin/${d.ticket.id}/status`, { method: "POST", body: JSON.stringify({ status }) });
    success.value = status === "closed" ? "工单已关闭" : "工单已重新打开";
    await openDetail(d.ticket.id);
    await load();
  } catch (err) {
    error.value = err instanceof Error ? err.message : "操作失败";
  } finally {
    busy.value = false;
  }
}

async function generateSummary() {
  const d = detail.value;
  if (!d) return;
  error.value = "";
  success.value = "";
  aiBusy.value = "summary";
  try {
    const res = await api<{ summary: string }>(`/ticket/admin/${d.ticket.id}/ai-summary`, { method: "POST" });
    if (detail.value) {
      detail.value = { ...detail.value, ticket: { ...detail.value.ticket, ai_summary: res.summary } };
    }
    success.value = "AI 摘要已生成";
  } catch (err) {
    error.value = err instanceof Error ? err.message : "AI 摘要失败";
  } finally {
    aiBusy.value = "";
  }
}

async function generateReply() {
  const d = detail.value;
  if (!d) return;
  error.value = "";
  success.value = "";
  aiBusy.value = "reply";
  try {
    const res = await api<{ draft: string }>(`/ticket/admin/${d.ticket.id}/ai-reply`, { method: "POST" });
    reply.value = res.draft;
    success.value = "AI 草稿已填入，可修改后发送";
  } catch (err) {
    error.value = err instanceof Error ? err.message : "AI 起草失败";
  } finally {
    aiBusy.value = "";
  }
}

const catLabel: Record<string, string> = { general: "综合", apply: "入服", bug: "Bug", payment: "支付" };

const filtered = computed(() => (list.value ?? []).filter((t) => !statusFilter.value || t.status === statusFilter.value));
</script>

<template>
  <div class="px-6 py-6">
    <h1 class="text-[1.35rem] font-bold text-slate-900 mb-1">工单管理</h1>
    <div class="text-[0.82rem] text-slate-400 mb-4">工单频率限制 0 表示不限制</div>

    <Card v-if="detail">
      <div class="flex items-start justify-between gap-3 mb-3">
        <div>
          <h3 class="text-[1.05rem] font-bold text-slate-800">#{{ detail.ticket.id }} {{ detail.ticket.subject }}</h3>
          <div class="flex items-center gap-2 mt-2 flex-wrap">
            <StatusBadge :status="detail.ticket.status" />
            <Badge color="gray">{{ catLabel[detail.ticket.category] || detail.ticket.category }}</Badge>
            <Badge :color="detail.ticket.priority === 'high' ? 'red' : detail.ticket.priority === 'low' ? 'gray' : 'yellow'">
              {{ detail.ticket.priority === "high" ? "高优先级" : detail.ticket.priority === "low" ? "低优先级" : "中优先级" }}
            </Badge>
          </div>
        </div>
        <div class="flex items-center gap-2 flex-wrap">
          <Btn variant="ghost" size="sm" :disabled="aiBusy === 'summary'" @click="generateSummary">
            {{ aiBusy === "summary" ? "生成中..." : detail.ticket.ai_summary ? "重新生成摘要" : "AI 摘要" }}
          </Btn>
          <Btn variant="ghost" @click="closeDetail">← 返回列表</Btn>
        </div>
      </div>

      <div v-if="detail.ticket.ai_summary" class="mt-4 px-4 py-3 rounded-[12px] bg-emerald-50 border border-emerald-200">
        <div class="flex items-center justify-between gap-2 mb-2">
          <span class="text-[0.8rem] font-semibold text-emerald-700">AI 处理摘要</span>
          <span class="text-[0.72rem] text-emerald-600/70">仅供参考，请以原始对话为准</span>
        </div>
        <div class="text-[0.86rem] text-emerald-900 whitespace-pre-wrap leading-relaxed">{{ detail.ticket.ai_summary }}</div>
      </div>

      <div class="flex flex-col gap-3 mt-4 max-h-[380px] overflow-y-auto pr-1">
        <Empty v-if="detail.replies.length === 0" text="暂无回复" />
        <div
          v-for="r in detail.replies"
          :key="r.id"
          class="px-4 py-3 rounded-[12px] text-[0.9rem] leading-relaxed"
          :class="r.is_staff
            ? 'bg-emerald-500/10 border border-emerald-500/25 text-emerald-100 ml-6'
            : 'bg-slate-50 border border-slate-200 text-slate-200 mr-6'"
        >
          <div class="flex items-center gap-2 mb-2 text-[0.75rem] text-slate-500">
            <span :class="r.is_staff ? 'text-emerald-400 font-semibold' : 'text-slate-500 font-semibold'">{{ r.is_staff ? "管理员" : "玩家" }}</span>
            <span>{{ fmtTime(r.created_at) }}</span>
          </div>
          <div class="whitespace-pre-wrap">{{ r.content }}</div>
          <AttachmentList :items="r.attachments" />
        </div>
      </div>

      <ErrorNote :message="error" />
      <SuccessNote :message="success" />

      <form v-if="detail.ticket.status !== 'closed'" class="mt-4 flex flex-col gap-3" @submit.prevent="sendReply">
        <TextArea v-model="reply" placeholder="输入回复内容..." :maxlength="5000" />
        <AttachmentUploader v-model:value="replyFiles" :disabled="busy" />
        <div class="flex gap-2 flex-wrap">
          <Btn type="submit" :disabled="busy">{{ busy ? "发送中..." : "发送回复" }}</Btn>
          <Btn type="button" variant="ghost" :disabled="aiBusy === 'reply'" @click="generateReply">
            {{ aiBusy === "reply" ? "起草中..." : "AI 起草回复" }}
          </Btn>
          <Btn type="button" variant="ghost" :disabled="busy" @click="setStatus('closed')">关闭工单</Btn>
        </div>
      </form>
      <div v-if="detail.ticket.status === 'closed'" class="mt-4">
        <Btn variant="ghost" :disabled="busy" @click="setStatus('open')">重新打开</Btn>
      </div>
    </Card>

    <div v-else class="bg-white border border-slate-200 rounded-[16px] shadow-[0_1px_2px_rgba(0,0,0,0.04)] overflow-hidden">
      <div class="flex flex-wrap items-center gap-3 px-4 py-3 border-b border-slate-100">
        <select
          v-model="statusFilter"
          class="bg-slate-50 border border-slate-200 rounded-[12px] px-3 py-2 text-[0.9rem] text-slate-700 focus:outline-none"
        >
          <option value="">全部工单</option>
          <option value="open">待回复</option>
          <option value="closed">已关闭</option>
        </select>
        <button type="button" class="px-4 py-2 rounded-[12px] bg-[color:var(--green,#10b981)] text-white text-[0.88rem] font-semibold hover:bg-[color:var(--green-dark,#059669)] transition-colors" @click="load">刷新</button>
      </div>
      <ErrorNote :message="error" />
      <Empty v-if="list === null" text="加载中..." />
      <Empty v-else-if="list.length === 0" text="暂无工单" />
      <div v-else class="admin-stagger flex flex-col divide-y divide-white/10">
        <button v-for="t in filtered" :key="t.id" type="button" class="py-4 text-left cursor-pointer group" @click="openDetail(t.id)">
          <div class="flex items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <span class="font-mono text-slate-500 text-[0.82rem]">#{{ t.id }}</span>
              <span class="text-slate-800 font-medium truncate group-hover:text-emerald-600 transition-colors">{{ t.subject }}</span>
            </div>
            <div class="flex items-center gap-2 flex-shrink-0">
              <StatusBadge :status="t.status" />
              <span class="text-[0.75rem] text-slate-500">{{ t.reply_count }} 回复</span>
            </div>
          </div>
          <div class="mt-1 flex items-center gap-3 text-[0.78rem] text-slate-500">
            <span>by {{ t.username }}</span>
            <span>{{ fmtTime(t.created_at) }}</span>
            <span class="text-slate-600">{{ catLabel[t.category] || t.category }}</span>
          </div>
        </button>
      </div>
    </div>
  </div>
</template>
