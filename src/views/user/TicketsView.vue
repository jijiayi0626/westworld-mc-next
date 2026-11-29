<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { api } from "@/lib/api";
import { Badge, Btn, Card, ErrorNote, Field, Input, Select, SuccessNote, TextArea, Empty, StatusBadge, fmtTime } from "@/components/ui";
import AttachmentList from "@/components/AttachmentList.vue";
import AttachmentUploader from "@/components/AttachmentUploader.vue";
import type { TicketAttachment } from "@/components/ticket-attachments";

interface Ticket {
  id: number;
  subject: string;
  category: string;
  priority: string;
  status: string;
  created_at: string;
  updated_at: string;
  reply_count: number;
}

interface TicketDetail {
  ticket: {
    id: number;
    subject: string;
    category: string;
    priority: string;
    status: string;
    created_at: string;
    updated_at: string;
  };
  replies: Array<{
    id: number;
    user_id: number;
    content: string;
    attachments: TicketAttachment[];
    is_staff: number;
    created_at: string;
  }>;
}

const list = ref<Ticket[] | null>(null);
const detail = ref<TicketDetail | null>(null);
const error = ref("");
const success = ref("");
const busy = ref(false);

const showCreate = ref(false);
const subject = ref("");
const category = ref("general");
const priority = ref("normal");
const content = ref("");
const createFiles = ref<TicketAttachment[]>([]);
const reply = ref("");
const replyFiles = ref<TicketAttachment[]>([]);

async function load() {
  try {
    list.value = await api<Ticket[]>("/ticket/mine");
  } catch (e) {
    error.value = e instanceof Error ? e.message : "加载失败";
    list.value = [];
  }
}

onMounted(() => {
  void load();
});

async function openDetail(id: number) {
  error.value = "";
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

async function create() {
  error.value = "";
  success.value = "";
  if (!content.value.trim() && createFiles.value.length === 0) {
    error.value = "请填写详细描述或上传附件";
    return;
  }
  busy.value = true;
  try {
    await api("/ticket/create", {
      method: "POST",
      body: JSON.stringify({ subject: subject.value.trim(), category: category.value, priority: priority.value, content: content.value.trim(), attachments: createFiles.value }),
    });
    success.value = "工单已创建";
    subject.value = "";
    content.value = "";
    createFiles.value = [];
    showCreate.value = false;
    await load();
  } catch (err) {
    error.value = err instanceof Error ? err.message : "创建失败";
  } finally {
    busy.value = false;
  }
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
    await api(`/ticket/${d.ticket.id}/reply`, {
      method: "POST",
      body: JSON.stringify({ content: reply.value.trim(), attachments: replyFiles.value }),
    });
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

const passwordNote = computed(() => (detail.value?.ticket.status === "closed" ? "工单已关闭，无法回复。" : ""));

function statusBadgeLabel(cat: string): string {
  const map: Record<string, string> = {
    general: "综合",
    apply: "入服",
    bug: "Bug",
    payment: "支付",
  };
  return map[cat] || cat;
}
</script>

<template>
  <div>
    <PageHeader title="我的工单" desc="提交、跟进问题与反馈">
      <template #right>
        <Btn :variant="showCreate ? 'ghost' : 'primary'" @click="showCreate = !showCreate">
          {{ showCreate ? "收起" : "新建工单" }}
        </Btn>
      </template>
    </PageHeader>

    <SuccessNote v-if="success" :message="success" />

    <Card v-if="showCreate" class="mb-6">
      <h3 class="text-[1.05rem] font-bold text-slate-800 mb-4">新建工单</h3>
      <form class="flex flex-col gap-4" @submit.prevent="create">
        <Field label="标题">
          <Input v-model="subject" placeholder="简要描述问题" :maxlength="100" required />
        </Field>
        <div class="grid grid-cols-2 gap-4">
          <Field label="分类">
            <Select v-model="category">
              <option value="general">综合咨询</option>
              <option value="apply">入服申请</option>
              <option value="bug">Bug 反馈</option>
              <option value="payment">支付问题</option>
            </Select>
          </Field>
          <Field label="优先级">
            <Select v-model="priority">
              <option value="low">低</option>
              <option value="normal">中</option>
              <option value="high">高</option>
            </Select>
          </Field>
        </div>
        <Field label="详细描述">
          <TextArea v-model="content" placeholder="请详细描述遇到的问题，包括时间、坐标、复现步骤等" :maxlength="5000" />
        </Field>
        <Field label="附件（可选）">
          <AttachmentUploader v-model:value="createFiles" :disabled="busy" />
        </Field>
        <ErrorNote :message="error" />
        <div>
          <Btn type="submit" :disabled="busy">{{ busy ? "提交中..." : "创建工单" }}</Btn>
        </div>
      </form>
    </Card>

    <Card v-if="detail">
      <div class="flex items-start justify-between gap-3 mb-3">
        <div>
          <h3 class="text-[1.05rem] font-bold text-slate-800">#{{ detail.ticket.id }} {{ detail.ticket.subject }}</h3>
          <div class="flex items-center gap-2 mt-2 flex-wrap">
            <StatusBadge :status="detail.ticket.status" />
            <Badge color="gray">{{ statusBadgeLabel(detail.ticket.category) }}</Badge>
            <Badge :color="detail.ticket.priority === 'high' ? 'red' : detail.ticket.priority === 'low' ? 'gray' : 'yellow'">
              {{ detail.ticket.priority === "high" ? "高优先级" : detail.ticket.priority === "low" ? "低优先级" : "中优先级" }}
            </Badge>
          </div>
        </div>
        <Btn variant="ghost" @click="closeDetail">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="m15 18-6-6 6-6" />
          </svg>
          返回列表
        </Btn>
      </div>

      <div class="flex flex-col gap-3 mt-4 max-h-[420px] overflow-y-auto pr-1">
        <Empty v-if="detail.replies.length === 0" text="暂无回复" />
        <div
          v-for="r in detail.replies"
          :key="r.id"
          class="px-4 py-3 rounded-[12px] text-[0.9rem] leading-relaxed"
          :class="r.is_staff
            ? 'bg-emerald-50 border border-emerald-200 text-emerald-700 ml-6'
            : 'bg-slate-50 border border-slate-200 text-slate-600 mr-6'"
        >
          <div class="flex items-center gap-2 mb-2 text-[0.75rem] text-slate-500">
            <span :class="r.is_staff ? 'text-emerald-600 font-semibold' : 'text-slate-500 font-semibold'">
              {{ r.is_staff ? "管理员" : "我" }}
            </span>
            <span>{{ fmtTime(r.created_at) }}</span>
          </div>
          <div class="whitespace-pre-wrap">{{ r.content }}</div>
          <AttachmentList :items="r.attachments" />
        </div>
      </div>

      <form v-if="detail.ticket.status !== 'closed'" class="mt-4 flex flex-col gap-3" @submit.prevent="sendReply">
        <TextArea v-model="reply" placeholder="输入回复内容..." :maxlength="5000" />
        <AttachmentUploader v-model:value="replyFiles" :disabled="busy" />
        <ErrorNote :message="error" />
        <div>
          <Btn type="submit" :disabled="busy">{{ busy ? "发送中..." : "发送回复" }}</Btn>
        </div>
      </form>
      <SuccessNote v-else-if="passwordNote" :message="passwordNote" />
    </Card>

    <Card v-else>
      <h3 class="text-[1.05rem] font-bold text-slate-800 mb-4">工单列表</h3>
      <ErrorNote :message="error" />
      <Empty v-if="list === null" text="加载中..." />
      <Empty v-else-if="list.length === 0" text="还没有工单，点击右上角新建" />
      <div v-else class="flex flex-col divide-y divide-slate-100">
        <button
          v-for="t in list"
          :key="t.id"
          type="button"
          class="py-4 text-left cursor-pointer group"
          @click="openDetail(t.id)"
        >
          <div class="flex items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <span class="font-mono text-slate-500 text-[0.82rem] tabular-nums">#{{ t.id }}</span>
              <span class="text-slate-800 font-medium truncate group-hover:text-emerald-600 transition-colors">{{ t.subject }}</span>
            </div>
            <div class="flex items-center gap-2 flex-shrink-0">
              <StatusBadge :status="t.status" />
              <span class="text-[0.75rem] text-slate-500">{{ t.reply_count }} 回复</span>
            </div>
          </div>
          <div class="mt-1 text-[0.78rem] text-slate-500">{{ fmtTime(t.created_at) }}</div>
        </button>
      </div>
    </Card>
  </div>
</template>
