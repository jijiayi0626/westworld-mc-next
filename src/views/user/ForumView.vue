<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import { api } from "@/lib/api";
import { Btn, Card, Empty, ErrorNote, PageHeader, fmtTime } from "@/components/ui";

interface MyPost {
  id: number;
  board: string;
  title: string;
  content: string;
  image_url?: string;
  pinned: number;
  views: number;
  reply_count: number;
  like_count: number;
  created_at: string;
  updated_at?: string;
}

const PAGE_SIZE = 15;
const BOARDS: { key: string; name: string }[] = [
  { key: "all", name: "全部分区" },
  { key: "general", name: "综合讨论" },
  { key: "qa", name: "问答求助" },
  { key: "share", name: "作品分享" },
  { key: "guide", name: "攻略教程" },
];

const list = ref<MyPost[] | null>(null);
const total = ref(0);
const page = ref(1);
const board = ref("all");
const error = ref("");
const deleting = ref(0);

const pageCount = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)));

function boardName(key: string): string {
  return BOARDS.find((b) => b.key === key)?.name || key || "其他";
}

async function load() {
  error.value = "";
  try {
    const qs = new URLSearchParams({ mine: "1", page: String(page.value) });
    if (board.value !== "all") qs.set("board", board.value);
    const data = await api<{ items: MyPost[]; total: number }>(`/forum/posts?${qs.toString()}`);
    list.value = Array.isArray(data.items) ? data.items : [];
    total.value = Number(data.total) || 0;
  } catch (e) {
    error.value = e instanceof Error ? e.message : "我的帖子加载失败";
    list.value = [];
  }
}

watch([page, board], () => void load());

onMounted(() => {
  void load();
});

async function removePost(p: MyPost) {
  if (!window.confirm(`确定删除《${p.title}》吗？评论、点赞与收藏会一并清除，且无法恢复。`)) return;
  deleting.value = p.id;
  error.value = "";
  try {
    await api(`/forum/posts/${p.id}/delete`, { method: "POST", body: JSON.stringify({}) });
    await load();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "删除失败";
  } finally {
    deleting.value = 0;
  }
}
</script>

<template>
  <div>
    <PageHeader title="我的帖子" desc="查看、管理与继续编辑你发布的社区帖子">
      <template #right>
        <RouterLink to="/forum?view=feed">
          <Btn>去社区发帖</Btn>
        </RouterLink>
      </template>
    </PageHeader>

    <Card>
      <div class="mb-4 flex flex-wrap items-center gap-2">
        <button
          v-for="b in BOARDS"
          :key="b.key"
          type="button"
          class="rounded-lg px-3 py-1.5 text-[0.82rem] font-medium transition-colors cursor-pointer"
          :class="board === b.key ? 'bg-emerald-50 text-emerald-700' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'"
          @click="board = b.key; page = 1"
        >
          {{ b.name }}
        </button>
        <span class="ml-auto text-[0.8rem] text-slate-400 tabular-nums">共 {{ total }} 篇</span>
      </div>

      <ErrorNote :message="error" />

      <Empty v-if="list === null" text="加载中..." />
      <div v-else-if="list.length === 0" class="flex flex-col items-center gap-3 py-8">
        <Empty :text="board === 'all' ? '还没有发过帖子' : '这个分区还没有你发布的帖子'" />
        <RouterLink to="/forum?view=feed">
          <Btn variant="ghost">去社区看看</Btn>
        </RouterLink>
      </div>
      <ul v-else class="divide-y divide-slate-100">
        <li v-for="p in list" :key="p.id" class="py-4">
          <div class="flex items-start justify-between gap-4">
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="rounded-lg bg-slate-100 px-2 py-0.5 text-[0.72rem] font-medium text-slate-600">{{ boardName(p.board) }}</span>
                <span v-if="p.pinned" class="rounded-lg bg-amber-50 px-2 py-0.5 text-[0.72rem] font-medium text-amber-700">置顶</span>
                <RouterLink
                  :to="{ path: '/forum', query: { view: 'feed', post: String(p.id) } }"
                  class="truncate text-[0.95rem] font-semibold text-slate-800 hover:text-emerald-600 transition-colors"
                >
                  {{ p.title }}
                </RouterLink>
              </div>
              <p v-if="p.content" class="mt-1 line-clamp-2 text-[0.82rem] leading-relaxed text-slate-500">{{ p.content }}</p>
              <div class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.75rem] text-slate-400 tabular-nums">
                <span>{{ fmtTime(p.created_at) }}</span>
                <span>{{ p.views }} 浏览</span>
                <span>{{ p.reply_count }} 回复</span>
                <span>{{ p.like_count }} 赞</span>
              </div>
            </div>
            <div class="flex shrink-0 flex-col gap-2 sm:flex-row">
              <RouterLink :to="{ path: '/forum', query: { view: 'feed', post: String(p.id) } }">
                <Btn variant="ghost" size="sm">查看</Btn>
              </RouterLink>
              <Btn variant="danger" size="sm" :disabled="deleting === p.id" @click="removePost(p)">
                {{ deleting === p.id ? "删除中..." : "删除" }}
              </Btn>
            </div>
          </div>
        </li>
      </ul>

      <div v-if="total > PAGE_SIZE" class="mt-4 flex items-center justify-center gap-3">
        <Btn variant="ghost" size="sm" :disabled="page <= 1" @click="page = Math.max(1, page - 1)">上一页</Btn>
        <span class="text-[0.82rem] text-slate-500 tabular-nums">{{ page }} / {{ pageCount }}</span>
        <Btn variant="ghost" size="sm" :disabled="page >= pageCount" @click="page = Math.min(pageCount, page + 1)">下一页</Btn>
      </div>
    </Card>
  </div>
</template>
