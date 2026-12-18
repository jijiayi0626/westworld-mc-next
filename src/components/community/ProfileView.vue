<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { api } from "@/lib/api";
import type { Me } from "@/stores/auth";
import {
  Avatar,
  BTN_GHOST,
  CARD,
  EmptyState,
  PresenceDot,
  RoleBadge,
  Spinner,
  boardMeta,
  fmtTime,
  presenceLabel,
  type ForumPostItem,
  type Presence,
} from "./shared";

const props = defineProps<{ userId: number; me: Me | null }>();
const emit = defineEmits<{
  (e: "back"): void;
  (e: "open-post", id: number): void;
}>();

interface ProfileData {
  user: {
    id: number;
    username: string;
    avatar: string;
    bio: string;
    role: string;
    points: number;
    created_at: string;
    presence?: Presence | null;
  };
  stats: { posts: number; replies: number; likes: number };
  posts: { id: number; board: string; title: string; content: string; image_url?: string; created_at: string }[];
  replies: { id: number; post_id: number; content: string; parent_id?: number; created_at: string; post_title?: string }[];
}

const data = ref<ProfileData | null>(null);
const error = ref("");
const tab = ref<"posts" | "replies" | "bookmarks">("posts");
const bookmarks = ref<ForumPostItem[] | null>(null);
const bookmarksLoading = ref(false);

watch(
  () => props.userId,
  (userId, _prev, onCleanup) => {
    let alive = true;
    data.value = null;
    error.value = "";
    api<ProfileData>(`/forum/users/${userId}`)
      .then((d) => {
        if (alive) data.value = d;
      })
      .catch((e) => {
        if (alive) error.value = e instanceof Error ? e.message : "用户资料加载失败";
      });
    onCleanup(() => {
      alive = false;
    });
  },
  { immediate: true },
);

const isSelf = computed(() => props.me?.id === data.value?.user.id);

watch(isSelf, (self) => {
  if (!self) {
    bookmarks.value = null;
    if (tab.value === "bookmarks") tab.value = "posts";
  }
});

watch(tab, (t) => {
  if (t !== "bookmarks" || bookmarks.value !== null || bookmarksLoading.value) return;
  bookmarksLoading.value = true;
  api<ForumPostItem[]>("/forum/bookmarks")
    .then((list) => {
      bookmarks.value = Array.isArray(list) ? list : [];
    })
    .catch(() => {
      bookmarks.value = [];
    })
    .finally(() => {
      bookmarksLoading.value = false;
    });
});

const stats = computed(() =>
  data.value
    ? [
        { label: "发帖", value: data.value.stats.posts },
        { label: "评论", value: data.value.stats.replies },
        { label: "获赞", value: data.value.stats.likes },
      ]
    : [],
);

const tabs = computed(() => {
  if (!data.value) return [];
  const list: { key: "posts" | "replies" | "bookmarks"; label: string }[] = [
    { key: "posts", label: `帖子 ${data.value.stats.posts}` },
    { key: "replies", label: `评论 ${data.value.stats.replies}` },
  ];
  if (isSelf.value) list.push({ key: "bookmarks", label: "收藏" });
  return list;
});
</script>

<template>
  <div v-if="error" class="flex flex-col gap-4">
    <button :class="`${BTN_GHOST} self-start`" @click="emit('back')">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="m15 18-6-6 6-6" />
      </svg>
      返回社区
    </button>
    <EmptyState title="无法查看该玩家" :desc="error" />
  </div>

  <div v-else-if="!data" class="flex flex-col gap-4">
    <button :class="`${BTN_GHOST} self-start`" @click="emit('back')">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="m15 18-6-6 6-6" />
      </svg>
      返回社区
    </button>
    <Spinner />
  </div>

  <div v-else class="flex flex-col gap-4">
    <button :class="`${BTN_GHOST} self-start`" @click="emit('back')">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="m15 18-6-6 6-6" />
      </svg>
      返回社区
    </button>

    <div :class="`${CARD} p-6`">
      <div class="flex flex-wrap items-center gap-4">
        <Avatar :src="data.user.avatar" :name="data.user.username" :size="64" rounded="rounded-2xl" />
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-2">
            <h2 class="text-xl font-extrabold tracking-tight text-white">{{ data.user.username }}</h2>
            <RoleBadge v-if="data.user.role === 'admin'" role="admin" />
            <span
              v-if="isSelf"
              class="rounded-lg border border-white/10 bg-white/[0.05] px-2 py-1 text-[10px] font-semibold text-white/45"
            >
              我
            </span>
          </div>
          <p class="mt-1 flex items-center gap-2 text-xs leading-relaxed text-white/45">
            <PresenceDot :presence="data.user.presence" />
            <span class="text-white/35">{{ presenceLabel(data.user.presence) }}</span>
            <span v-if="data.user.presence?.text" class="truncate text-white/45">· {{ data.user.presence.text }}</span>
          </p>
          <p class="mt-1 text-xs leading-relaxed text-white/45">{{ data.user.bio || "这个玩家还没有填写简介。" }}</p>
          <p class="mt-2 text-[11px] text-white/25">
            加入于 {{ fmtTime(data.user.created_at) }} · 积分 <span class="font-bold text-emerald-300">{{ data.user.points }}</span>
          </p>
        </div>
      </div>

      <div class="mt-4 grid grid-cols-3 gap-2">
        <div v-for="s in stats" :key="s.label" class="rounded-xl border border-white/5 bg-white/[0.03] px-3 py-2 text-center">
          <p class="text-lg font-extrabold text-white">{{ s.value }}</p>
          <p class="text-[10px] text-white/35">{{ s.label }}</p>
        </div>
      </div>
    </div>

    <div class="flex gap-2">
      <button
        v-for="t in tabs"
        :key="t.key"
        :class="`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
          tab === t.key
            ? 'border-emerald-400/35 bg-emerald-400/15 text-emerald-300'
            : 'border-white/10 bg-white/[0.03] text-white/45 hover:text-white/75'
        }`"
        @click="tab = t.key"
      >
        {{ t.label }}
      </button>
    </div>

    <template v-if="tab === 'posts'">
      <EmptyState
        v-if="data.posts.length === 0"
        title="还没有发过帖子"
        :desc="isSelf ? '去社区动态发第一帖吧。' : '这位玩家还没有发帖记录。'"
      />
      <div v-else class="flex flex-col gap-3">
        <button
          v-for="p in data.posts"
          :key="p.id"
          :class="`${CARD} p-4 text-left transition hover:border-emerald-400/25 hover:bg-white/[0.06]`"
          @click="emit('open-post', p.id)"
        >
          <div class="flex items-center gap-2">
            <span :class="`rounded-lg border px-2 py-1 text-[10px] font-semibold ${boardMeta(p.board).cls}`">{{ boardMeta(p.board).name }}</span>
            <span class="text-[10px] text-white/25">{{ fmtTime(p.created_at) }}</span>
          </div>
          <p class="mt-1 truncate text-sm font-semibold text-white/80">{{ p.title }}</p>
          <p v-if="p.content" class="mt-1 line-clamp-2 text-xs leading-relaxed text-white/40">{{ p.content }}</p>
          <img
            v-if="p.image_url"
            :src="p.image_url"
            alt="帖子图片"
            class="mt-2 max-h-32 rounded-lg border border-white/10 object-cover"
            loading="lazy"
          />
        </button>
      </div>
    </template>

    <template v-else-if="tab === 'replies'">
      <EmptyState
        v-if="data.replies.length === 0"
        title="还没有评论"
        :desc="isSelf ? '去社区参与讨论吧。' : '这位玩家还没有评论记录。'"
      />
      <div v-else class="flex flex-col gap-3">
        <button
          v-for="r in data.replies"
          :key="r.id"
          :class="`${CARD} p-4 text-left transition hover:border-emerald-400/25 hover:bg-white/[0.06]`"
          @click="emit('open-post', r.post_id)"
        >
          <p class="line-clamp-2 text-xs leading-relaxed text-white/60">
            <span v-if="r.parent_id" class="text-emerald-300/70">楼中楼：</span>{{ r.content }}
          </p>
          <p class="mt-2 truncate text-[10px] text-white/25">来自《{{ r.post_title || "帖子已删除" }}》 · {{ fmtTime(r.created_at) }}</p>
        </button>
      </div>
    </template>

    <template v-else>
      <Spinner v-if="bookmarksLoading || bookmarks === null" />
      <EmptyState
        v-else-if="bookmarks.length === 0"
        title="还没有收藏"
        desc="在帖子详情里点「收藏」，之后可以在这里快速找到。"
      />
      <div v-else class="flex flex-col gap-3">
        <button
          v-for="p in bookmarks"
          :key="p.id"
          :class="`${CARD} p-4 text-left transition hover:border-emerald-400/25 hover:bg-white/[0.06]`"
          @click="emit('open-post', p.id)"
        >
          <div class="flex items-center gap-2">
            <span :class="`rounded-lg border px-2 py-1 text-[10px] font-semibold ${boardMeta(p.board).cls}`">{{ boardMeta(p.board).name }}</span>
            <span class="text-[10px] text-white/25">{{ fmtTime(p.created_at) }}</span>
          </div>
          <p class="mt-1 truncate text-sm font-semibold text-white/80">{{ p.title || "无标题" }}</p>
          <p v-if="p.content" class="mt-1 line-clamp-2 text-xs leading-relaxed text-white/40">{{ p.content }}</p>
        </button>
      </div>
    </template>
  </div>
</template>
