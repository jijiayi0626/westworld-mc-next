<script setup lang="ts">
import { onMounted, ref, watch } from "vue";
import { api } from "@/lib/api";
import { Badge, Btn, Card, Empty, ErrorNote, PageHeader, Spinner, SuccessNote, fmtTime } from "@/components/ui";

interface ReportItem {
  id: number;
  target_type: "post" | "reply";
  target_id: number;
  post_id: number;
  reporter_id: number;
  reporter_name: string;
  reason: string;
  detail: string;
  status: "pending" | "resolved" | "rejected";
  created_at: string;
  target: {
    id: number;
    title?: string;
    content?: string;
    author_name?: string;
    post_title?: string;
  } | null;
}

const items = ref<ReportItem[] | null>(null);
const scope = ref<"pending" | "all">("pending");
const error = ref("");
const success = ref("");
const busy = ref(0);

async function load() {
  items.value = null;
  error.value = "";
  try {
    items.value = await api<ReportItem[]>(`/forum/admin/reports?status=${scope.value}`);
  } catch (e) {
    items.value = [];
    error.value = e instanceof Error ? e.message : "举报列表加载失败";
  }
}

onMounted(() => {
  void load();
});

watch(scope, () => {
  void load();
});

async function handle(id: number, action: "delete" | "reject") {
  if (action === "delete" && !window.confirm("确定删除被举报的内容吗？删除后不可恢复。")) return;
  busy.value = id;
  error.value = "";
  success.value = "";
  try {
    await api(`/forum/admin/reports/${id}`, {
      method: "POST",
      body: JSON.stringify({ action }),
    });
    success.value = action === "delete" ? "已删除内容并标记处理" : "已驳回该举报";
    await load();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "操作失败";
  } finally {
    busy.value = 0;
  }
}
</script>

<template>
  <PageHeader
    title="社区举报"
    desc="处理玩家提交的帖子与评论举报，删除违规内容或驳回误报。"
  >
    <template #right>
      <div class="flex gap-2">
        <Btn :variant="scope === 'pending' ? 'primary' : 'ghost'" size="sm" @click="scope = 'pending'">
          待处理
        </Btn>
        <Btn :variant="scope === 'all' ? 'primary' : 'ghost'" size="sm" @click="scope = 'all'">
          全部
        </Btn>
      </div>
    </template>
  </PageHeader>

  <div class="flex flex-col gap-3">
    <ErrorNote :message="error" />
    <SuccessNote :message="success" />
  </div>

  <Spinner v-if="items === null" text="加载举报…" />
  <Empty v-else-if="items.length === 0" :text="scope === 'pending' ? '当前没有待处理的举报，社区很和谐。' : '还没有任何举报记录。'" />
  <div v-else class="admin-stagger flex flex-col gap-3">
    <Card v-for="r in items" :key="r.id" class="flex flex-col gap-3">
      <div class="flex flex-wrap items-center gap-2">
        <Badge :color="r.target_type === 'post' ? 'blue' : 'yellow'">
          {{ r.target_type === "post" ? "帖子" : "评论" }}
        </Badge>
        <Badge :color="r.status === 'pending' ? 'red' : r.status === 'resolved' ? 'green' : 'gray'">
          {{ r.status === "pending" ? "待处理" : r.status === "resolved" ? "已处理" : "已驳回" }}
        </Badge>
        <span class="text-sm font-semibold text-slate-800">{{ r.reason }}</span>
        <span class="ml-auto text-xs text-slate-400">
          {{ r.reporter_name }} 举报于 {{ fmtTime(r.created_at) }}
        </span>
      </div>

      <div class="rounded-[12px] border border-slate-200 bg-slate-50 px-4 py-3">
        <template v-if="r.target">
          <p class="text-xs text-slate-500">
            {{ r.target_type === "post"
              ? `帖子：《${r.target.title || "无标题"}》 · 作者 ${r.target.author_name || "未知"}`
              : `评论 · 作者 ${r.target.author_name || "未知"} · 来自《${r.target.post_title || "帖子已删除"}》` }}
          </p>
          <p class="mt-1 whitespace-pre-wrap break-words text-sm text-slate-700">
            {{ r.target.content || "（无文字内容）" }}
          </p>
        </template>
        <p v-else class="text-sm text-slate-400">内容已被删除</p>
        <p v-if="r.detail" class="mt-2 text-xs text-slate-500">补充说明：{{ r.detail }}</p>
      </div>

      <div v-if="r.status === 'pending'" class="flex justify-end gap-2">
        <Btn variant="ghost" size="sm" :disabled="busy === r.id" @click="handle(r.id, 'reject')">
          忽略
        </Btn>
        <Btn variant="danger" size="sm" :disabled="busy === r.id" @click="handle(r.id, 'delete')">
          {{ busy === r.id ? "处理中…" : "删除内容" }}
        </Btn>
      </div>
    </Card>
  </div>
</template>
