<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { api } from "@/lib/api";
import type { ModalOriginRect } from "@/lib/modal-scrim";
import type { Me } from "@/stores/auth";
import CommunityModal from "@/components/community/CommunityModal.vue";
import {
  Avatar,
  BTN_GHOST,
  BTN_PRIMARY,
  CARD,
  COMPOSE_BOARDS,
  EmptyState,
  INPUT,
  Note,
  Spinner,
  boardMeta,
  fmtTime,
  relTime,
  type ForumPostDetail,
  type ForumPostItem,
  type ForumReply,
} from "./shared";

const props = defineProps<{ me: Me | null }>();
const emit = defineEmits<{
  (e: "need-login"): void;
  (e: "open-user", id: number): void;
}>();

const PAGE_SIZE = 15;
const REPORT_REASONS = ["广告 / 刷屏", "辱骂 / 人身攻击", "色情 / 违法内容", "侵犯隐私", "其他"];

const BOARD_FILTERS = [
  { key: "all", name: "全部" },
  { key: "general", name: "综合讨论" },
  { key: "qa", name: "问答求助" },
  { key: "share", name: "作品分享" },
  { key: "guide", name: "攻略教程" },
];


interface Announcement {
  id: number;
  title: string;
  content: string;
  author_name: string;
  author_avatar?: string;
  pinned: number;
  created_at: string;
}

interface ServerInfo {
  id: number;
  server_name: string;
  status: string;
  players_online: number;
  max_players: number;
  version: string;
  motd: string;
}

interface CheckinStatus {
  checked_in: boolean;
  points: number;
  streak: number;
  next_points: number;
}

const board = ref("all");
const page = ref(1);
const sort = ref<"latest" | "hot">("latest");
const keywordInput = ref("");
const keyword = ref("");
const items = ref<ForumPostItem[] | null>(null);
const total = ref(0);
const error = ref("");
const announcements = ref<Announcement[]>([]);
const servers = ref<ServerInfo[] | null>(null);

const detailId = ref<number | null>(null);
const detailFrom = ref<ModalOriginRect | null>(null);
const detail = ref<{ post: ForumPostDetail; replies: ForumReply[]; liked: boolean; bookmarked: boolean } | null>(null);
const detailLoading = ref(false);
const detailError = ref("");
const bookmarking = ref(false);

// 编辑帖子
const editing = ref(false);
const editTitle = ref("");
const editContent = ref("");
const editImage = ref("");
const editImageRef = ref<HTMLInputElement | null>(null);
const savingEdit = ref(false);

const composing = ref(false);
const newBoard = ref("general");
const newTitle = ref("");
const newContent = ref("");
const submitting = ref(false);
const actionError = ref("");
const replyText = ref("");
const replyTo = ref<{ id: number; name: string } | null>(null);
const copied = ref(false);
const replyBoxRef = ref<HTMLTextAreaElement | null>(null);
const postImageRef = ref<HTMLInputElement | null>(null);
const replyImageRef = ref<HTMLInputElement | null>(null);
const liking = ref(false);
const newImage = ref("");
const replyImage = ref("");
const uploadingImage = ref(false);
const checkin = ref<CheckinStatus | null>(null);
const checkingIn = ref(false);
const reportTarget = ref<{ type: "post" | "reply"; id: number } | null>(null);
const reportReason = ref("广告 / 刷屏");
const reportDetail = ref("");
const reporting = ref(false);
const reportDone = ref(false);

// 发帖草稿：本地自动保存，刷新或误关弹窗后还能接着写
const DRAFT_KEY = "ww:forum:draft";
const savedDraft = ref<{ board: string; title: string; content: string; image: string; at: number } | null>(null);
const draftSavedAt = ref(0);
let draftTimer: number | undefined;

function readDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as { board?: string; title?: string; content?: string; image?: string; at?: number };
    const title = String(data.title || "");
    const content = String(data.content || "");
    if (!title && !content) return null;
    return {
      board: String(data.board || "general"),
      title,
      content,
      image: String(data.image || ""),
      at: Number(data.at) || 0,
    };
  } catch {
    return null;
  }
}

function restoreDraft() {
  if (!savedDraft.value) return;
  newBoard.value = savedDraft.value.board;
  newTitle.value = savedDraft.value.title;
  newContent.value = savedDraft.value.content;
  newImage.value = savedDraft.value.image;
  savedDraft.value = null;
  composing.value = true;
}

function discardDraft() {
  savedDraft.value = null;
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    /* 隐私模式忽略 */
  }
}

watch(
  [newBoard, newTitle, newContent, newImage],
  () => {
    if (draftTimer) window.clearTimeout(draftTimer);
    draftTimer = window.setTimeout(() => {
      const title = newTitle.value.trim();
      const content = newContent.value.trim();
      if (!title && !content && !newImage.value) {
        try {
          localStorage.removeItem(DRAFT_KEY);
        } catch {
          /* 忽略 */
        }
        draftSavedAt.value = 0;
        return;
      }
      try {
        localStorage.setItem(
          DRAFT_KEY,
          JSON.stringify({
            board: newBoard.value,
            title: newTitle.value,
            content: newContent.value,
            image: newImage.value,
            at: Date.now(),
          }),
        );
        draftSavedAt.value = Date.now();
      } catch {
        /* 配额或隐私模式忽略 */
      }
    }, 400);
  },
  { deep: false },
);

async function loadPosts() {
  error.value = "";
  try {
    const qs = new URLSearchParams({ board: board.value, page: String(page.value), sort: sort.value });
    if (keyword.value) qs.set("keyword", keyword.value);
    const data = await api<{ items: ForumPostItem[]; total: number }>(`/forum/posts?${qs.toString()}`);
    items.value = data.items;
    total.value = data.total;
  } catch (e) {
    error.value = e instanceof Error ? e.message : "动态加载失败";
    items.value = [];
  }
}

watch([board, page, keyword, sort], () => void loadPosts(), { immediate: true });

let serverAlive = true;
let serverTimer: number | undefined;

onMounted(() => {
  savedDraft.value = readDraft();

  api<Announcement[]>("/forum/announcements")
    .then((list) => {
      announcements.value = Array.isArray(list) ? list.slice(0, 4) : [];
    })
    .catch(() => undefined);

  // 服务器在线状态：进入社区时加载，之后每分钟刷新一次
  const loadServers = () => {
    api<ServerInfo[]>("/monitor/status")
      .then((list) => {
        if (serverAlive) servers.value = Array.isArray(list) ? list : [];
      })
      .catch(() => {
        if (serverAlive) servers.value = [];
      });
  };
  loadServers();
  serverTimer = window.setInterval(loadServers, 60_000);

  // 支持分享直链 /forum?post=123 直接打开对应帖子
  const pid = Number(new URLSearchParams(window.location.search).get("post")) || 0;
  if (pid > 0) void openDetail(pid);
});

onBeforeUnmount(() => {
  serverAlive = false;
  if (serverTimer) window.clearInterval(serverTimer);
});

async function openDetail(id: number, ev?: MouseEvent) {
  const source = ev?.currentTarget as HTMLElement | null | undefined;
  detailFrom.value = source ? source.getBoundingClientRect() : null;
  detailId.value = id;
  detail.value = null;
  detailError.value = "";
  detailLoading.value = true;
  replyTo.value = null;
  try {
    const url = new URL(window.location.href);
    url.searchParams.set("post", String(id));
    window.history.replaceState(null, "", url.toString());
  } catch {
    /* 静态托管环境下忽略 */
  }
  try {
    const data = await api<{ post: ForumPostDetail; replies: ForumReply[]; liked: boolean; bookmarked?: boolean }>(
      `/forum/posts/${id}`,
    );
    detail.value = { ...data, bookmarked: !!data.bookmarked };
  } catch (e) {
    detailError.value = e instanceof Error ? e.message : "帖子加载失败";
  } finally {
    detailLoading.value = false;
  }
}

function closeDetail() {
  detailId.value = null;
  detailFrom.value = null;
  detail.value = null;
  replyText.value = "";
  replyTo.value = null;
  detailError.value = "";
  editing.value = false;
  actionError.value = "";
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete("post");
    window.history.replaceState(null, "", url.toString());
  } catch {
    /* 忽略 */
  }
}

async function sharePost() {
  if (!detail.value) return;
  const link = `${window.location.origin}/forum?post=${detail.value.post.id}`;
  try {
    await navigator.clipboard.writeText(link);
    copied.value = true;
    window.setTimeout(() => (copied.value = false), 2000);
  } catch {
    window.prompt("复制帖子链接", link);
  }
}

// 每日签到状态
watch(
  () => props.me,
  (me) => {
    if (!me) {
      checkin.value = null;
      return;
    }
    api<CheckinStatus>("/forum/checkin")
      .then((v) => {
        checkin.value = v;
      })
      .catch(() => undefined);
  },
  { immediate: true },
);

async function doCheckin() {
  if (!props.me) return emit("need-login");
  if (checkingIn.value || checkin.value?.checked_in) return;
  checkingIn.value = true;
  try {
    const r = await api<{ checked_in: boolean; gained: number; streak: number; points: number }>("/forum/checkin", {
      method: "POST",
    });
    checkin.value = { checked_in: true, points: r.points, streak: r.streak, next_points: r.gained };
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : "签到失败";
  } finally {
    checkingIn.value = false;
  }
}

async function uploadImage(file: File | undefined, setter: (url: string) => void) {
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    actionError.value = "请选择图片文件";
    return;
  }
  if (file.size > 4 * 1024 * 1024) {
    actionError.value = "图片不能超过 4MB";
    return;
  }
  uploadingImage.value = true;
  actionError.value = "";
  try {
    const fd = new FormData();
    fd.append("file", file);
    const res = await api<{ url: string }>("/upload/image", { method: "POST", body: fd });
    setter(res.url || "");
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : "图片上传失败";
  } finally {
    uploadingImage.value = false;
  }
}

async function submitReport() {
  if (!reportTarget.value) return;
  reporting.value = true;
  try {
    await api("/forum/reports", {
      method: "POST",
      body: JSON.stringify({
        target_type: reportTarget.value.type,
        target_id: reportTarget.value.id,
        reason: reportReason.value,
        detail: reportDetail.value.trim(),
      }),
    });
    reportDone.value = true;
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : "举报失败";
  } finally {
    reporting.value = false;
  }
}

async function submitPost() {
  if (!props.me) {
    emit("need-login");
    return;
  }
  actionError.value = "";
  if (newTitle.value.trim().length < 5) {
    actionError.value = "标题至少需要 5 个字";
    return;
  }
  if (newContent.value.trim().length < 5 && !newImage.value) {
    actionError.value = "正文至少需要 5 个字，或上传一张图片";
    return;
  }
  submitting.value = true;
  try {
    const { id } = await api<{ id: number }>("/forum/posts", {
      method: "POST",
      body: JSON.stringify({
        board: newBoard.value,
        title: newTitle.value.trim(),
        content: newContent.value.trim(),
        image_url: newImage.value,
      }),
    });
    composing.value = false;
    newTitle.value = "";
    newContent.value = "";
    newImage.value = "";
    draftSavedAt.value = 0;
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {
      /* 忽略 */
    }
    board.value = newBoard.value;
    page.value = 1;
    keyword.value = "";
    keywordInput.value = "";
    await loadPosts();
    await openDetail(id);
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : "发布失败";
  } finally {
    submitting.value = false;
  }
}

async function submitReply() {
  if (!detail.value) return;
  if (!props.me) {
    emit("need-login");
    return;
  }
  const content = replyText.value.trim();
  if (content.length < 2 && !replyImage.value) {
    actionError.value = "评论至少需要 2 个字或一张图片";
    return;
  }
  submitting.value = true;
  actionError.value = "";
  try {
    const reply = await api<ForumReply>(`/forum/posts/${detail.value.post.id}/reply`, {
      method: "POST",
      body: JSON.stringify({ content, parent_id: replyTo.value?.id || 0, image_url: replyImage.value }),
    });
    const prev = detail.value;
    if (prev) {
      detail.value = {
        ...prev,
        replies: [...prev.replies, reply],
        post: { ...prev.post, reply_count: prev.post.reply_count + 1 },
      };
    }
    const postId = detail.value?.post.id;
    replyText.value = "";
    replyImage.value = "";
    replyTo.value = null;
    if (postId !== undefined) {
      const list = items.value;
      if (list) {
        items.value = list.map((p) => (p.id === postId ? { ...p, reply_count: p.reply_count + 1 } : p));
      }
    }
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : "评论失败";
  } finally {
    submitting.value = false;
  }
}

async function toggleLike() {
  if (!detail.value) return;
  if (!props.me) {
    emit("need-login");
    return;
  }
  liking.value = true;
  try {
    const r = await api<{ liked: boolean; count: number }>(`/forum/posts/${detail.value.post.id}/like`, { method: "POST" });
    const prev = detail.value;
    if (prev) {
      detail.value = { ...prev, liked: r.liked, post: { ...prev.post, like_count: r.count } };
    }
    const postId = detail.value?.post.id;
    if (postId !== undefined) {
      const list = items.value;
      if (list) {
        items.value = list.map((p) => (p.id === postId ? { ...p, like_count: r.count } : p));
      }
    }
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : "操作失败";
  } finally {
    liking.value = false;
  }
}

async function toggleBookmark() {
  if (!detail.value) return;
  if (!props.me) {
    emit("need-login");
    return;
  }
  bookmarking.value = true;
  try {
    const r = await api<{ bookmarked: boolean }>(`/forum/posts/${detail.value.post.id}/bookmark`, { method: "POST" });
    const prev = detail.value;
    if (prev) detail.value = { ...prev, bookmarked: r.bookmarked };
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : "收藏失败";
  } finally {
    bookmarking.value = false;
  }
}

function openEdit() {
  if (!detail.value) return;
  editTitle.value = detail.value.post.title;
  editContent.value = detail.value.post.content;
  editImage.value = detail.value.post.image_url || "";
  editing.value = true;
  actionError.value = "";
}

async function submitEdit() {
  if (!detail.value) return;
  if (editTitle.value.trim().length < 5) {
    actionError.value = "标题至少需要 5 个字";
    return;
  }
  if (editContent.value.trim().length < 5 && !editImage.value) {
    actionError.value = "正文至少需要 5 个字，或保留一张图片";
    return;
  }
  savingEdit.value = true;
  actionError.value = "";
  try {
    const r = await api<{ title: string; content: string; image_url: string }>(
      `/forum/posts/${detail.value.post.id}`,
      {
        method: "PUT",
        body: JSON.stringify({
          title: editTitle.value.trim(),
          content: editContent.value.trim(),
          image_url: editImage.value,
        }),
      },
    );
    const prev = detail.value;
    if (prev) {
      detail.value = { ...prev, post: { ...prev.post, title: r.title, content: r.content, image_url: r.image_url } };
    }
    const postId = detail.value?.post.id;
    if (postId !== undefined) {
      const list = items.value;
      if (list) {
        items.value = list.map((p) =>
          p.id === postId ? { ...p, title: r.title, content: r.content.slice(0, 160), image_url: r.image_url } : p,
        );
      }
    }
    editing.value = false;
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : "保存失败";
  } finally {
    savingEdit.value = false;
  }
}

function onEditImageChange(e: Event) {
  const input = e.target as HTMLInputElement;
  void uploadImage(input.files?.[0], (url) => (editImage.value = url));
  input.value = "";
}

async function deletePost() {
  if (!detail.value) return;
  if (!window.confirm("确定删除这条帖子吗？")) return;
  try {
    await api(`/forum/posts/${detail.value.post.id}/delete`, { method: "POST" });
    closeDetail();
    await loadPosts();
  } catch (e) {
    detailError.value = e instanceof Error ? e.message : "删除失败";
  }
}

async function deleteReply(replyId: number) {
  if (!detail.value) return;
  if (!window.confirm("确定删除这条评论吗？")) return;
  try {
    await api(`/forum/replies/${replyId}/delete`, { method: "POST" });
    const prev = detail.value;
    if (prev) {
      const removed = prev.replies.filter((r) => r.id === replyId || r.parent_id === replyId).length;
      detail.value = {
        ...prev,
        replies: prev.replies.filter((r) => r.id !== replyId && r.parent_id !== replyId),
        post: { ...prev.post, reply_count: Math.max(0, prev.post.reply_count - removed) },
      };
    }
  } catch (e) {
    detailError.value = e instanceof Error ? e.message : "删除失败";
  }
}

const pageCount = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)));

function canManage(authorId: number | null) {
  return !!props.me && (props.me.id === authorId || props.me.role === "admin");
}

function openUser(id: number | null) {
  if (id) emit("open-user", id);
}

function beginReply(r: ForumReply) {
  if (!props.me) return emit("need-login");
  replyTo.value = { id: r.id, name: r.author_name };
  window.setTimeout(() => replyBoxRef.value?.focus(), 0);
}

function openReportReply(r: ForumReply) {
  actionError.value = "";
  reportTarget.value = { type: "reply", id: r.id };
  reportReason.value = "广告 / 刷屏";
  reportDetail.value = "";
  reportDone.value = false;
}

function openReportPost() {
  if (!detail.value) return;
  actionError.value = "";
  reportTarget.value = { type: "post", id: detail.value.post.id };
  reportReason.value = "广告 / 刷屏";
  reportDetail.value = "";
  reportDone.value = false;
}

function openCompose() {
  if (!props.me) return emit("need-login");
  actionError.value = "";
  if (savedDraft.value && !newTitle.value.trim() && !newContent.value.trim() && !newImage.value) {
    restoreDraft();
    return;
  }
  composing.value = true;
}

const rootReplies = computed(() => (detail.value ? detail.value.replies.filter((r) => !r.parent_id) : []));

function childrenOf(id: number) {
  return detail.value ? detail.value.replies.filter((c) => c.parent_id === id) : [];
}

function onPostImageChange(e: Event) {
  const input = e.target as HTMLInputElement;
  void uploadImage(input.files?.[0], (url) => (newImage.value = url));
  input.value = "";
}

function onReplyImageChange(e: Event) {
  const input = e.target as HTMLInputElement;
  void uploadImage(input.files?.[0], (url) => (replyImage.value = url));
  input.value = "";
}
</script>

<template>
  <div class="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
    <div class="min-w-0">
      <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-xl font-extrabold tracking-tight text-white">社区动态</h2>
          <p class="mt-1 text-xs text-white/40">所有注册玩家都可以发帖、评论与点赞</p>
        </div>
        <button :class="BTN_PRIMARY" @click="openCompose">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="h-4 w-4">
            <path d="M12 5v14M5 12h14" stroke-linecap="round" />
          </svg>
          发布帖子
        </button>
      </div>

      <div v-if="savedDraft && !composing" :class="`${CARD} mb-4 flex flex-wrap items-center justify-between gap-3 px-4 py-3`">
        <div class="min-w-0">
          <p class="text-xs font-semibold text-white/80">有一份未发布的草稿</p>
          <p class="mt-1 truncate text-[11px] text-white/35">
            {{ savedDraft.title || savedDraft.content.slice(0, 40) }}
            ·
            {{ new Date(savedDraft.at || Date.now()).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) }}
          </p>
        </div>
        <div class="flex shrink-0 gap-2">
          <button :class="BTN_GHOST" @click="discardDraft()">删除</button>
          <button :class="BTN_PRIMARY" @click="restoreDraft()">继续编辑</button>
        </div>
      </div>

      <div :class="`${CARD} mb-4 flex flex-wrap items-center gap-2 p-3`">
        <button
          v-for="b in BOARD_FILTERS"
          :key="b.key"
          :class="`rounded-lg px-3 py-2 text-xs font-semibold transition ${
            board === b.key ? 'bg-emerald-500/20 text-emerald-300' : 'text-white/45 hover:bg-white/5 hover:text-white/75'
          }`"
          @click="board = b.key; page = 1"
        >
          {{ b.name }}
        </button>
        <div class="flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] p-1">
          <button
            :class="`rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition ${
              sort === 'latest' ? 'bg-emerald-500/20 text-emerald-300' : 'text-white/40 hover:text-white/70'
            }`"
            @click="sort = 'latest'; page = 1"
          >
            最新
          </button>
          <button
            :class="`rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition ${
              sort === 'hot' ? 'bg-emerald-500/20 text-emerald-300' : 'text-white/40 hover:text-white/70'
            }`"
            @click="sort = 'hot'; page = 1"
          >
            热门
          </button>
        </div>
        <form
          class="ml-auto flex min-w-[180px] flex-1 items-center gap-2 sm:max-w-[260px]"
          @submit.prevent="keyword = keywordInput.trim(); page = 1"
        >
          <input
            v-model="keywordInput"
            placeholder="搜索帖子"
            class="w-full rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-white outline-none placeholder:text-white/30 focus:border-emerald-400/40"
          />
          <button type="submit" class="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs text-white/60 transition hover:bg-white/10">
            搜索
          </button>
        </form>
      </div>

      <Note :text="error" />

      <Spinner v-if="items === null" />
      <EmptyState
        v-else-if="items.length === 0"
        title="这里还没有帖子"
        desc="发一条动态，和社区里的伙伴打个招呼吧。"
      >
        <template #action>
          <button :class="BTN_PRIMARY" @click="openCompose">发布第一条</button>
        </template>
      </EmptyState>
      <div v-else class="flex flex-col gap-3 stagger-list">
        <button
          v-for="post in items"
          :key="post.id"
          :class="`${CARD} group flex w-full gap-3 p-4 text-left transition hover:border-emerald-400/25 hover:bg-white/[0.06]`"
          @click="openDetail(post.id, $event)"
        >
          <Avatar :src="post.author_avatar" :name="post.author_name" :size="42" />
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <span
                v-if="post.pinned"
                class="rounded-lg border border-emerald-400/30 bg-emerald-400/15 px-2 py-1 text-[10px] font-bold text-emerald-300"
              >
                置顶
              </span>
              <span :class="`rounded-lg border px-2 py-1 text-[10px] font-semibold ${boardMeta(post.board).cls}`">{{ boardMeta(post.board).name }}</span>
              <span class="text-xs text-emerald-300/80">{{ post.author_name }}</span>
              <span v-if="post.ip_region" class="text-[10px] text-white/20">IP属地 {{ post.ip_region }}</span>
              <span class="text-xs text-white/25">{{ relTime(post.created_at) }}</span>
            </div>
            <h3 class="mt-2 truncate text-[15px] font-bold text-white group-hover:text-emerald-200">{{ post.title || "无标题" }}</h3>
            <p class="mt-1 line-clamp-2 text-xs leading-relaxed text-white/45">{{ post.content }}</p>
            <img
              v-if="post.image_url"
              :src="post.image_url"
              alt="帖子图片"
              class="mt-2 max-h-40 w-auto rounded-lg border border-white/10 object-cover"
              loading="lazy"
            />
            <div class="mt-3 flex items-center gap-4 text-[11px] text-white/30 tabular-nums">
              <span>{{ post.reply_count }} 评论</span>
              <span>{{ post.like_count }} 点赞</span>
              <span>{{ post.views || 0 }} 浏览</span>
            </div>
          </div>
        </button>
      </div>

      <div v-if="pageCount > 1" class="mt-4 flex items-center justify-center gap-3 text-xs text-white/45">
        <button :class="BTN_GHOST" :disabled="page <= 1" @click="page = Math.max(1, page - 1)">上一页</button>
        <span>{{ page }} / {{ pageCount }}</span>
        <button :class="BTN_GHOST" :disabled="page >= pageCount" @click="page = Math.min(pageCount, page + 1)">下一页</button>
      </div>
    </div>

    <aside class="flex flex-col gap-4">
      <div :class="`${CARD} p-4`">
        <div class="mb-2 flex items-center gap-2">
          <span class="h-2 w-2 rounded-full bg-emerald-400" />
          <h3 class="text-sm font-bold text-white">每日签到</h3>
        </div>
        <template v-if="me">
          <template v-if="checkin">
            <p class="text-[11px] leading-relaxed text-white/40">
              已连续签到 <span class="font-bold text-emerald-300 tabular-nums">{{ checkin.streak }}</span> 天 · 当前积分
              <span class="font-bold text-white/75 tabular-nums">{{ checkin.points }}</span>
            </p>
            <button
              :class="`${BTN_PRIMARY} mt-3 w-full justify-center py-2`"
              :disabled="checkin.checked_in || checkingIn"
              @click="doCheckin()"
            >
              {{ checkin.checked_in ? "今天已签到" : checkingIn ? "签到中…" : `签到 +${checkin.next_points} 积分` }}
            </button>
          </template>
          <p v-else class="text-xs text-white/30">签到状态加载中…</p>
        </template>
        <button v-else :class="`${BTN_GHOST} w-full justify-center`" @click="emit('need-login')">
          登录后每日签到领积分
        </button>
      </div>

      <div :class="`${CARD} p-4`">
        <div class="mb-3 flex items-center gap-2">
          <span class="h-2 w-2 rounded-full bg-emerald-400" />
          <h3 class="text-sm font-bold text-white">服务器状态</h3>
        </div>
        <p v-if="servers === null" class="text-xs text-white/30">获取中…</p>
        <p v-else-if="servers.length === 0" class="text-xs text-white/35">暂无服务器数据</p>
        <div v-else class="flex flex-col gap-3">
          <div v-for="s in servers" :key="s.id" class="rounded-xl border border-white/5 bg-white/[0.03] p-3">
            <div class="flex items-center gap-2">
              <span :class="`h-2 w-2 rounded-full ${s.status === 'online' ? 'bg-emerald-400' : 'bg-white/25'}`" />
              <span class="min-w-0 flex-1 truncate text-xs font-semibold text-white/75">{{ s.server_name }}</span>
              <span
                :class="`rounded-lg px-2 py-1 text-[10px] font-bold ${
                  s.status === 'online' ? 'bg-emerald-400/15 text-emerald-300' : 'bg-white/5 text-white/35'
                }`"
              >
                {{ s.status === "online" ? "在线" : "离线" }}
              </span>
            </div>
            <div class="mt-2 flex items-center gap-3 text-[11px] text-white/40 tabular-nums">
              <span>
                玩家 <span class="font-bold text-emerald-300">{{ s.players_online }}</span>
                {{ s.max_players > 0 ? ` / ${s.max_players}` : "" }}
              </span>
              <span v-if="s.version" class="truncate">{{ s.version }}</span>
            </div>
            <p v-if="s.motd" class="mt-2 line-clamp-2 text-[10px] leading-relaxed text-white/25">{{ s.motd }}</p>
          </div>
        </div>
      </div>

      <div :class="`${CARD} p-4`">
        <div class="mb-3 flex items-center gap-2">
          <span class="h-2 w-2 rounded-full bg-emerald-400" />
          <h3 class="text-sm font-bold text-white">官方公告</h3>
          <a
            href="/api/forum/feed.xml"
            target="_blank"
            rel="noopener"
            class="ml-auto text-[10px] font-semibold text-white/35 transition hover:text-emerald-300"
          >
            RSS
          </a>
        </div>
        <p v-if="announcements.length === 0" class="text-xs text-white/35">暂无公告</p>
        <div v-else class="flex flex-col divide-y divide-white/5">
          <div v-for="a in announcements" :key="a.id" class="py-3 first:pt-0 last:pb-0">
            <p class="line-clamp-1 text-xs font-semibold text-white/75">{{ a.title || "公告" }}</p>
            <p class="mt-1 line-clamp-2 text-[11px] leading-relaxed text-white/35">{{ a.content }}</p>
            <p class="mt-1 text-[10px] text-white/25">{{ fmtTime(a.created_at) }}</p>
          </div>
        </div>
      </div>

      <div :class="`${CARD} p-4`">
        <h3 class="mb-2 text-sm font-bold text-white">社区公约</h3>
        <ul class="flex flex-col gap-2 text-[11px] leading-relaxed text-white/40">
          <li>尊重每一位玩家，友善交流。</li>
          <li>禁止刷屏、广告与人身攻击。</li>
          <li>分享作品与攻略时请注明来源。</li>
          <li>违规内容将由管理员处理。</li>
        </ul>
      </div>
    </aside>

    <!-- 发帖 -->
    <CommunityModal
      :open="composing"
      :on-close="() => (composing = false)"
      size="2xl"
      label="发布社区动态"
    >
      <div class="mb-4 flex items-center justify-between">
        <h3 class="text-base font-bold text-white">发布社区动态</h3>
        <button class="rounded-lg p-2 text-white/40 transition hover:bg-white/10 hover:text-white" @click="composing = false">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="h-4 w-4">
            <path d="M6 6l12 12M18 6L6 18" stroke-linecap="round" />
          </svg>
        </button>
      </div>
      <div class="flex flex-col gap-3">
        <Note :text="actionError" />
        <div class="flex flex-wrap gap-2">
          <button
            v-for="key in COMPOSE_BOARDS"
            :key="key"
            :class="`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
              newBoard === key ? boardMeta(key).cls : 'border-white/10 bg-white/[0.03] text-white/40 hover:text-white/70'
            }`"
            @click="newBoard = key"
          >
            {{ boardMeta(key).name }}
          </button>
        </div>
        <input v-model="newTitle" :class="INPUT" maxlength="120" placeholder="标题（5-120 字）" />
        <textarea
          v-model="newContent"
          :class="`${INPUT} min-h-[180px] resize-y`"
          maxlength="10000"
          placeholder="分享你的想法、作品或问题…"
        />
        <div class="flex flex-wrap items-center gap-2">
          <input ref="postImageRef" type="file" accept="image/*" class="hidden" @change="onPostImageChange" />
          <button :class="BTN_GHOST" :disabled="uploadingImage" @click="postImageRef?.click()">
            {{ uploadingImage ? "上传中…" : newImage ? "更换图片" : "添加图片" }}
          </button>
          <div v-if="newImage" class="relative">
            <img :src="newImage" alt="帖子配图预览" class="h-16 w-auto rounded-lg border border-white/10 object-cover" />
            <button
              class="absolute -right-2 -top-2 inline-flex h-6 w-6 items-center justify-center rounded-lg border border-white/20 bg-[#0b1220] text-white/70 transition hover:bg-white/10 hover:text-white"
              aria-label="移除图片"
              @click="newImage = ''"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
          <span class="text-[11px] text-white/25">支持 JPG / PNG / WebP，单张不超过 4MB</span>
        </div>
        <div class="flex items-center justify-between gap-3">
          <span class="text-[11px] text-white/30">
            {{ newContent.length }} / 10000
            <span v-if="draftSavedAt" class="ml-2 text-emerald-300/60">草稿已自动保存</span>
          </span>
          <div class="flex gap-2">
            <button :class="BTN_GHOST" @click="composing = false">取消</button>
            <button :class="BTN_PRIMARY" :disabled="submitting" @click="submitPost()">
              {{ submitting ? "发布中…" : "发布" }}
            </button>
          </div>
        </div>
      </div>
    </CommunityModal>

    <!-- 帖子详情 -->
    <CommunityModal
      :open="detailId !== null"
      :on-close="closeDetail"
      :from-rect="detailFrom"
      size="2xl"
      label="帖子详情"
    >
      <div class="mb-4 flex items-center justify-between">
        <h3 class="text-base font-bold text-white">帖子详情</h3>
        <button class="rounded-lg p-2 text-white/40 transition hover:bg-white/10 hover:text-white" @click="closeDetail">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="h-4 w-4">
            <path d="M6 6l12 12M18 6L6 18" stroke-linecap="round" />
          </svg>
        </button>
      </div>
      <Spinner v-if="detailLoading" />
      <Note v-else-if="detailError" :text="detailError" />
      <div v-else-if="detail" class="flex max-h-[72vh] flex-col">
        <div class="min-h-0 flex-1 overflow-y-auto pr-1">
          <div class="flex items-center gap-3">
            <button @click="openUser(detail.post.author_id)">
              <Avatar :src="detail.post.author_avatar" :name="detail.post.author_name" :size="40" />
            </button>
            <div>
              <div class="flex items-center gap-2">
                <button class="text-sm font-semibold text-white transition hover:text-emerald-300" @click="openUser(detail.post.author_id)">
                  {{ detail.post.author_name }}
                </button>
                <span :class="`rounded-lg border px-2 py-1 text-[10px] font-semibold ${boardMeta(detail.post.board).cls}`">
                  {{ boardMeta(detail.post.board).name }}
                </span>
              </div>
              <p class="text-[11px] text-white/30">
                {{ fmtTime(detail.post.created_at) }}{{ detail.post.ip_region ? ` · IP属地 ${detail.post.ip_region}` : "" }}
              </p>
            </div>
            <div class="ml-auto flex items-center gap-2">
              <button v-if="me && !canManage(detail.post.author_id)" :class="`${BTN_GHOST} py-2`" @click="openReportPost">
                举报
              </button>
              <button v-if="canManage(detail.post.author_id)" :class="BTN_GHOST" @click="openEdit()">编辑</button>
              <button v-if="canManage(detail.post.author_id)" :class="BTN_GHOST" @click="deletePost()">删除</button>
            </div>
          </div>

          <h3 class="mt-4 text-lg font-bold leading-snug text-white">{{ detail.post.title || "无标题" }}</h3>
          <p class="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-white/65">{{ detail.post.content }}</p>
          <img
            v-if="detail.post.image_url"
            :src="detail.post.image_url"
            alt="帖子图片"
            class="mt-3 max-h-80 w-auto rounded-xl border border-white/10 object-cover"
            loading="lazy"
          />

          <div class="mt-4 flex items-center gap-2">
            <button
              :class="`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                detail.liked
                  ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200'
                  : 'border-white/10 bg-white/[0.04] text-white/50 hover:text-emerald-300'
              }`"
              :disabled="liking"
              @click="toggleLike()"
            >
              {{ detail.liked ? "已点赞" : "点赞" }} · <span class="tabular-nums">{{ detail.post.like_count }}</span>
            </button>
            <span class="text-xs text-white/30 tabular-nums">{{ detail.post.reply_count }} 条评论</span>
            <span class="text-xs text-white/30 tabular-nums">{{ detail.post.views || 0 }} 浏览</span>
            <button
              :class="`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                detail.bookmarked
                  ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200'
                  : 'border-white/10 bg-white/[0.04] text-white/50 hover:text-emerald-300'
              }`"
              :disabled="bookmarking"
              @click="toggleBookmark()"
            >
              {{ detail.bookmarked ? "已收藏" : "收藏" }}
            </button>
            <button :class="`${BTN_GHOST} ml-auto py-2`" @click="sharePost()">{{ copied ? "已复制链接" : "分享" }}</button>
          </div>

          <div class="mt-6 border-t border-white/5 pt-4">
            <h4 class="mb-3 text-xs font-bold tracking-wide text-white/50">全部评论</h4>
            <p v-if="detail.replies.length === 0" class="pb-2 text-xs text-white/30">还没有评论，来说两句吧。</p>
            <div v-else class="flex flex-col gap-3 stagger-list">
              <div v-for="r in rootReplies" :key="r.id" class="flex flex-col gap-2">
                <div class="flex gap-3">
                  <Avatar :src="r.author_avatar" :name="r.author_name" :size="30" />
                  <div class="min-w-0 flex-1 rounded-xl rounded-tl-lg border border-white/5 bg-white/[0.03] px-3 py-2">
                    <div class="flex items-center gap-2">
                      <button class="text-[11px] font-semibold text-white/70 transition hover:text-emerald-300" @click="openUser(r.author_id)">
                        {{ r.author_name }}
                      </button>
                      <span class="text-[10px] text-white/25">
                        {{ relTime(r.created_at) }}{{ r.ip_region ? ` · IP属地 ${r.ip_region}` : "" }}
                      </span>
                      <div class="ml-auto flex items-center gap-2">
                        <button class="text-[10px] text-white/25 transition hover:text-emerald-300" @click="beginReply(r)">回复</button>
                        <button v-if="me && !canManage(r.author_id)" class="text-[10px] text-white/25 transition hover:text-amber-300" @click="openReportReply(r)">
                          举报
                        </button>
                        <button v-if="canManage(r.author_id)" class="text-[10px] text-white/25 transition hover:text-rose-300" @click="deleteReply(r.id)">
                          删除
                        </button>
                      </div>
                    </div>
                    <p class="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-white/55">
                      <span v-if="r.reply_to" class="text-emerald-300/70">回复 @{{ r.reply_to }}：</span>{{ r.content }}
                    </p>
                    <img
                      v-if="r.image_url"
                      :src="r.image_url"
                      alt="评论图片"
                      class="mt-2 max-h-48 rounded-lg border border-white/10 object-cover"
                      loading="lazy"
                    />
                  </div>
                </div>
                <div v-for="c in childrenOf(r.id)" :key="c.id">
                  <div class="flex gap-3 pl-6">
                    <Avatar :src="c.author_avatar" :name="c.author_name" :size="26" />
                    <div class="min-w-0 flex-1 rounded-xl rounded-tl-lg border border-white/5 bg-white/[0.03] px-3 py-2">
                      <div class="flex items-center gap-2">
                        <button class="text-[11px] font-semibold text-white/70 transition hover:text-emerald-300" @click="openUser(c.author_id)">
                          {{ c.author_name }}
                        </button>
                        <span class="text-[10px] text-white/25">
                          {{ relTime(c.created_at) }}{{ c.ip_region ? ` · IP属地 ${c.ip_region}` : "" }}
                        </span>
                        <div class="ml-auto flex items-center gap-2">
                          <button v-if="me && !canManage(c.author_id)" class="text-[10px] text-white/25 transition hover:text-amber-300" @click="openReportReply(c)">
                            举报
                          </button>
                          <button v-if="canManage(c.author_id)" class="text-[10px] text-white/25 transition hover:text-rose-300" @click="deleteReply(c.id)">
                            删除
                          </button>
                        </div>
                      </div>
                      <p class="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-white/55">
                        <span v-if="c.reply_to" class="text-emerald-300/70">回复 @{{ c.reply_to }}：</span>{{ c.content }}
                      </p>
                      <img
                        v-if="c.image_url"
                        :src="c.image_url"
                        alt="评论图片"
                        class="mt-2 max-h-48 rounded-lg border border-white/10 object-cover"
                        loading="lazy"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="mt-4 border-t border-white/5 pt-4">
          <div v-if="replyTo" class="mb-2 flex items-center gap-2 text-[11px] text-white/40">
            正在回复 <span class="font-semibold text-emerald-300">@{{ replyTo.name }}</span>
            <button class="text-white/30 transition hover:text-white/70" @click="replyTo = null">取消</button>
          </div>
          <div v-if="replyImage" class="mb-2 flex items-center gap-2">
            <img :src="replyImage" alt="评论配图预览" class="h-14 w-auto rounded-lg border border-white/10 object-cover" />
            <button class="text-[11px] text-white/35 transition hover:text-rose-300" @click="replyImage = ''">移除图片</button>
          </div>
          <div class="flex gap-2">
            <input ref="replyImageRef" type="file" accept="image/*" class="hidden" @change="onReplyImageChange" />
            <button
              :class="`${BTN_GHOST} px-3`"
              title="添加图片"
              :disabled="uploadingImage"
              @click="replyImageRef?.click()"
            >
              {{ uploadingImage ? "…" : "图片" }}
            </button>
            <textarea
              ref="replyBoxRef"
              v-model="replyText"
              :class="`${INPUT} min-h-[48px] flex-1 resize-none`"
              rows="1"
              :placeholder="
                me
                  ? replyTo
                    ? `回复 @${replyTo.name}…（Enter 发送）`
                    : '写下你的评论…（Enter 发送）'
                  : '登录后参与评论'
              "
              @keydown.enter.exact.prevent="submitReply()"
            />
            <button
              :class="BTN_PRIMARY"
              :disabled="submitting || (!replyText.trim() && !replyImage)"
              @click="submitReply()"
            >
              {{ submitting ? "发送中…" : replyTo ? "回复" : "评论" }}
            </button>
          </div>
        </div>
        <div v-if="actionError" class="mt-2"><Note :text="actionError" /></div>
      </div>
    </CommunityModal>

    <!-- 举报 -->
    <CommunityModal
      :open="!!reportTarget"
      :on-close="() => (reportTarget = null)"
      size="md"
      label="举报内容"
    >
      <div class="mb-4 flex items-center justify-between">
        <h3 class="text-base font-bold text-white">举报内容</h3>
        <button class="rounded-lg p-2 text-white/40 transition hover:bg-white/10 hover:text-white" @click="reportTarget = null">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="h-4 w-4">
            <path d="M6 6l12 12M18 6L6 18" stroke-linecap="round" />
          </svg>
        </button>
      </div>
      <div v-if="reportDone" class="flex flex-col items-center gap-3 py-6 text-center">
        <p class="text-sm font-semibold text-emerald-300">举报已提交</p>
        <p class="text-xs text-white/40">管理员会尽快核实处理，感谢你的反馈。</p>
        <button :class="BTN_GHOST" @click="reportTarget = null">关闭</button>
      </div>
      <div v-else class="flex flex-col gap-3">
        <Note :text="actionError" />
        <div>
          <p class="mb-2 text-xs font-semibold text-white/60">举报原因</p>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="r in REPORT_REASONS"
              :key="r"
              :class="`rounded-lg border px-3 py-2 text-[11px] font-semibold transition ${
                reportReason === r
                  ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200'
                  : 'border-white/10 bg-white/[0.03] text-white/45 hover:text-emerald-300'
              }`"
              @click="reportReason = r"
            >
              {{ r }}
            </button>
          </div>
        </div>
        <textarea
          v-model="reportDetail"
          :class="`${INPUT} min-h-[90px] resize-none`"
          maxlength="300"
          placeholder="补充说明（可选）"
        />
        <div class="flex justify-end gap-2">
          <button :class="BTN_GHOST" @click="reportTarget = null">取消</button>
          <button :class="BTN_PRIMARY" :disabled="reporting" @click="submitReport()">
            {{ reporting ? "提交中…" : "提交举报" }}
          </button>
        </div>
      </div>
    </CommunityModal>

    <!-- 编辑帖子 -->
    <CommunityModal
      :open="editing"
      :on-close="() => (editing = false)"
      size="2xl"
      label="编辑帖子"
    >
      <div class="mb-4 flex items-center justify-between">
        <h3 class="text-base font-bold text-white">编辑帖子</h3>
        <button class="rounded-lg p-2 text-white/40 transition hover:bg-white/10 hover:text-white" @click="editing = false">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="h-4 w-4">
            <path d="M6 6l12 12M18 6L6 18" stroke-linecap="round" />
          </svg>
        </button>
      </div>
      <div class="flex flex-col gap-3">
        <Note :text="actionError" />
        <input v-model="editTitle" :class="INPUT" maxlength="120" placeholder="标题（5-120 字）" />
        <textarea
          v-model="editContent"
          :class="`${INPUT} min-h-[180px] resize-y`"
          maxlength="10000"
          placeholder="正文内容…"
        />
        <div class="flex flex-wrap items-center gap-2">
          <input ref="editImageRef" type="file" accept="image/*" class="hidden" @change="onEditImageChange" />
          <button :class="BTN_GHOST" :disabled="uploadingImage" @click="editImageRef?.click()">
            {{ uploadingImage ? "上传中…" : editImage ? "更换图片" : "添加图片" }}
          </button>
          <div v-if="editImage" class="relative">
            <img :src="editImage" alt="帖子配图预览" class="h-16 w-auto rounded-lg border border-white/10 object-cover" />
            <button
              class="absolute -right-2 -top-2 inline-flex h-6 w-6 items-center justify-center rounded-lg border border-white/20 bg-[#0b1220] text-white/70 transition hover:bg-white/10 hover:text-white"
              aria-label="移除图片"
              @click="editImage = ''"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
        <div class="flex items-center justify-end gap-2">
          <button :class="BTN_GHOST" @click="editing = false">取消</button>
          <button :class="BTN_PRIMARY" :disabled="savingEdit" @click="submitEdit()">
            {{ savingEdit ? "保存中…" : "保存修改" }}
          </button>
        </div>
      </div>
    </CommunityModal>
  </div>
</template>
