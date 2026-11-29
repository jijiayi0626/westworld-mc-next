<script setup lang="ts">
import { computed, defineComponent, h, ref, watch, type PropType } from "vue";
import { api } from "@/lib/api";
import type { Me } from "@/stores/auth";
import Modal from "@/components/Modal.vue";
import {
  Avatar,
  BTN_DANGER,
  BTN_GHOST,
  BTN_PRIMARY,
  CARD,
  INPUT,
  Note,
  PresenceDot,
  RoleBadge,
  Spinner,
  fmtTime,
  presenceLabel,
  type ChatMessage,
  type RoomDetail,
  type RoomMember,
  type SearchUser,
} from "./shared";

const props = defineProps<{
  roomId: number;
  me: Me;
  onBack?: () => void;
  fallbackName?: string;
}>();

const EMOJIS = ["😀", "😂", "👍", "🎉", "❤️", "🔥", "😭", "😮", "🤔", "👀", "🚀", "🌙"];

const MODAL_PANEL =
  "relative w-full max-w-lg rounded-2xl border border-white/10 bg-[#101a2c] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.3),0_24px_48px_rgba(0,0,0,0.45)]";

function ts(s: string): number {
  const d = new Date(s.replace(" ", "T") + "Z");
  return Number.isNaN(d.getTime()) ? 0 : d.getTime();
}

/** 把 @昵称 渲染成高亮；仅对群内成员昵称生效，避免误伤普通文本 */
const MentionText = defineComponent({
  name: "RoomMentionText",
  props: {
    content: { type: String, required: true },
    names: { type: Object as PropType<Set<string>>, required: true },
    mentionedMe: { type: Boolean, default: false },
  },
  setup(p) {
    return () => {
      const parts = p.content.split(/(@[^\s@，。,.!?！？]{1,20})/g);
      return parts.map((part, i) => {
        if (part.startsWith("@") && p.names.has(part.slice(1))) {
          return h(
            "span",
            {
              key: i,
              class: `rounded-lg px-1 font-semibold ${
                p.mentionedMe ? "bg-emerald-400/30 text-emerald-100" : "bg-emerald-400/15 text-emerald-300"
              }`,
            },
            part,
          );
        }
        return h("span", { key: i }, part);
      });
    };
  },
});

const MenuItem = defineComponent({
  name: "RoomMenuItem",
  props: {
    label: { type: String, required: true },
    onClick: { type: Function as PropType<() => void>, required: true },
    danger: { type: Boolean, default: false },
    disabled: { type: Boolean, default: false },
  },
  setup(p) {
    return () =>
      h(
        "button",
        {
          type: "button",
          disabled: p.disabled,
          onClick: p.onClick,
          class: `block w-full px-4 py-2 text-left text-[12px] transition hover:bg-white/[0.07] disabled:opacity-40 ${
            p.danger ? "text-rose-300" : "text-white/75"
          }`,
        },
        p.label,
      );
  },
});

const detail = ref<RoomDetail | null>(null);
const messages = ref<ChatMessage[]>([]);
const loaded = ref(false);
const error = ref("");
const text = ref("");
const sending = ref(false);
const uploading = ref(false);
const panelOpen = ref(false);
const aliasOpen = ref(false);
const aliasDraft = ref("");
const remarkDraft = ref("");
const settingsOpen = ref(false);
const nameDraft = ref("");
const noticeDraft = ref("");
const qqGroup = ref("");
const replyTarget = ref<ChatMessage | null>(null);
const mentionIds = ref<number[]>([]);
const mentionOpen = ref(false);
const menuOpen = ref(false);
const searchQ = ref("");
const searchResults = ref<SearchUser[]>([]);
const searching = ref(false);
const memberBusy = ref(0);

const lastIdRef = ref(0);
const stickRef = ref(true);
const listRef = ref<HTMLDivElement | null>(null);
const bottomRef = ref<HTMLDivElement | null>(null);
const fileRef = ref<HTMLInputElement | null>(null);
const avatarRef = ref<HTMLInputElement | null>(null);
const readRef = ref(0);
const roomRef = ref(props.roomId);

function scrollToBottom(smooth = false) {
  bottomRef.value?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "end" });
}

function onScroll() {
  const el = listRef.value;
  if (!el) return;
  stickRef.value = el.scrollHeight - el.scrollTop - el.clientHeight < 90;
}

async function markRead(id: number, rid = props.roomId) {
  if (!id || id <= readRef.value) return;
  readRef.value = id;
  try {
    await api(`/chat/rooms/${rid}/read`, {
      method: "POST",
      body: JSON.stringify({ last_id: id }),
    });
  } catch {
    /* 已读上报失败不打扰用户 */
  }
}

async function loadDetail() {
  try {
    const data = await api<RoomDetail>(`/chat/rooms/${props.roomId}`);
    detail.value = data;
    aliasDraft.value = aliasDraft.value || data.me.alias || "";
    remarkDraft.value = remarkDraft.value || data.me.remark || "";
  } catch (e) {
    error.value = e instanceof Error ? e.message : "会话加载失败";
  }
}

async function poll() {
  const rid = props.roomId;
  try {
    const data = await api<{ messages: ChatMessage[] }>(`/chat/rooms/${rid}/messages?after_id=${lastIdRef.value}`);
    // 切换会话后旧请求可能才返回，丢弃非当前会话的结果
    if (roomRef.value !== rid) return;
    if (data.messages.length > 0) {
      const seen = new Set(messages.value.map((m) => m.id));
      const fresh = data.messages.filter((m) => !seen.has(m.id));
      if (fresh.length) messages.value = [...messages.value, ...fresh].slice(-400);
      const maxId = data.messages[data.messages.length - 1].id;
      lastIdRef.value = Math.max(lastIdRef.value, maxId);
      if (stickRef.value) window.setTimeout(() => scrollToBottom(true), 40);
      if (document.visibilityState === "visible") void markRead(lastIdRef.value, rid);
    }
  } catch {
    /* 轮询失败静默，下一轮重试 */
  }
}

watch(
  () => props.roomId,
  (roomId, _prev, onCleanup) => {
    let alive = true;
    let timer: number | undefined;
    let detailTimer: number | undefined;
    roomRef.value = roomId;
    lastIdRef.value = 0;
    readRef.value = 0;
    messages.value = [];
    loaded.value = false;
    detail.value = null;
    error.value = "";
    aliasDraft.value = "";
    remarkDraft.value = "";
    replyTarget.value = null;
    mentionIds.value = [];
    mentionOpen.value = false;
    menuOpen.value = false;
    text.value = "";

    const onVisible = () => {
      if (document.visibilityState === "visible") void poll();
    };

    onCleanup(() => {
      alive = false;
      if (timer) window.clearTimeout(timer);
      if (detailTimer) window.clearInterval(detailTimer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    });

    (async () => {
      try {
        const [data] = await Promise.all([
          api<{ messages: ChatMessage[] }>(`/chat/rooms/${roomId}/messages`),
          loadDetail(),
        ]);
        if (!alive || roomRef.value !== roomId) return;
        messages.value = data.messages;
        if (data.messages.length) lastIdRef.value = data.messages[data.messages.length - 1].id;
        loaded.value = true;
        window.setTimeout(() => scrollToBottom(), 50);
        void markRead(lastIdRef.value, roomId);
      } catch (e) {
        if (!alive) return;
        loaded.value = true;
        error.value = e instanceof Error ? e.message : "会话加载失败";
      }

      const loop = () => {
        if (!alive) return;
        const delay = document.visibilityState === "hidden" ? 15000 : document.hasFocus() ? 1200 : 4000;
        timer = window.setTimeout(async () => {
          await poll();
          loop();
        }, delay);
      };
      loop();
    })();

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    detailTimer = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadDetail();
    }, 20000);
  },
  { immediate: true },
);

async function sendText() {
  const content = text.value.trim();
  if (!content || sending.value) return;
  sending.value = true;
  error.value = "";
  try {
    const msg = await api<ChatMessage>(`/chat/rooms/${props.roomId}/send`, {
      method: "POST",
      body: JSON.stringify({
        content,
        reply_to: replyTarget.value?.id || 0,
        mentions: mentionIds.value,
      }),
    });
    text.value = "";
    replyTarget.value = null;
    mentionIds.value = [];
    mentionOpen.value = false;
    if (!messages.value.some((m) => m.id === msg.id)) messages.value = [...messages.value, msg];
    lastIdRef.value = Math.max(lastIdRef.value, msg.id);
    stickRef.value = true;
    window.setTimeout(() => scrollToBottom(true), 30);
    void markRead(msg.id, props.roomId);
    void poll();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "发送失败";
  } finally {
    sending.value = false;
  }
}

async function sendImage(file: File) {
  uploading.value = true;
  error.value = "";
  try {
    const fd = new FormData();
    fd.append("file", file);
    const msg = await api<ChatMessage>(`/chat/rooms/${props.roomId}/image`, { method: "POST", body: fd });
    if (!messages.value.some((m) => m.id === msg.id)) messages.value = [...messages.value, msg];
    lastIdRef.value = Math.max(lastIdRef.value, msg.id);
    stickRef.value = true;
    window.setTimeout(() => scrollToBottom(true), 30);
    void poll();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "图片发送失败";
  } finally {
    uploading.value = false;
  }
}

async function recall(id: number) {
  try {
    await api(`/chat/messages/${id}/recall`, { method: "POST" });
    messages.value = messages.value.map((m) => (m.id === id ? { ...m, recalled: true, content: "", image_url: "" } : m));
  } catch (e) {
    error.value = e instanceof Error ? e.message : "撤回失败";
  }
}

async function saveAlias() {
  try {
    await api(`/chat/rooms/${props.roomId}/alias`, {
      method: "POST",
      body: JSON.stringify({ alias: aliasDraft.value.trim() }),
    });
    if (detail.value?.room.kind !== "dm") {
      await api(`/chat/rooms/${props.roomId}/remark`, {
        method: "POST",
        body: JSON.stringify({ remark: remarkDraft.value.trim() }),
      });
    }
    aliasOpen.value = false;
    await loadDetail();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "备注保存失败";
  }
}

function openSettings() {
  nameDraft.value = detail.value?.room.name || "";
  noticeDraft.value = detail.value?.room.notice || "";
  const matched = (detail.value?.room.avatar || "").match(/p\.qlogo\.cn\/gh\/(\d+)/);
  qqGroup.value = matched?.[1] || "";
  settingsOpen.value = true;
}

/** 用 QQ 群号直接取群头像（640px 高清） */
async function applyQqGroupAvatar() {
  const g = qqGroup.value.replace(/\D/g, "");
  if (!/^\d{5,12}$/.test(g)) {
    error.value = "请输入 5-12 位 QQ 群号";
    return;
  }
  uploading.value = true;
  error.value = "";
  try {
    await api(`/chat/rooms/${props.roomId}`, {
      method: "PATCH",
      body: JSON.stringify({ avatar: `https://p.qlogo.cn/gh/${g}/${g}/640/` }),
    });
    await loadDetail();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "群头像设置失败";
  } finally {
    uploading.value = false;
  }
}

async function saveSettings() {
  try {
    await api(`/chat/rooms/${props.roomId}`, {
      method: "PATCH",
      body: JSON.stringify({ name: nameDraft.value.trim(), notice: noticeDraft.value.trim() }),
    });
    settingsOpen.value = false;
    await loadDetail();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "群资料保存失败";
  }
}

async function dissolveRoom() {
  if (!window.confirm("确定解散该群聊吗？群消息与成员关系将全部删除，且无法恢复。")) return;
  try {
    await api(`/chat/rooms/${props.roomId}`, { method: "DELETE" });
    settingsOpen.value = false;
    props.onBack?.();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "解散失败";
  }
}

async function changeAvatar(file: File) {
  uploading.value = true;
  error.value = "";
  try {
    const fd = new FormData();
    fd.append("file", file);
    const { url } = await api<{ url: string }>("/upload/avatar", { method: "POST", body: fd });
    await api(`/chat/rooms/${props.roomId}`, {
      method: "PATCH",
      body: JSON.stringify({ avatar: url }),
    });
    await loadDetail();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "头像更换失败";
  } finally {
    uploading.value = false;
  }
}

async function leaveRoom() {
  if (!window.confirm("确定退出这个会话吗？")) return;
  try {
    await api(`/chat/rooms/${props.roomId}/leave`, { method: "POST" });
    props.onBack?.();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "退出失败";
  }
}

async function setRole(uid: number, role: "admin" | "member") {
  memberBusy.value = uid;
  try {
    await api(`/chat/rooms/${props.roomId}/members/${uid}/role`, {
      method: "POST",
      body: JSON.stringify({ role }),
    });
    await loadDetail();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "操作失败";
  } finally {
    memberBusy.value = 0;
  }
}

async function removeMember(uid: number) {
  if (!window.confirm("确定将该成员移出会话吗？")) return;
  memberBusy.value = uid;
  try {
    await api(`/chat/rooms/${props.roomId}/members/${uid}`, { method: "DELETE" });
    await loadDetail();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "移除失败";
  } finally {
    memberBusy.value = 0;
  }
}

async function searchUsers() {
  const q = searchQ.value.trim();
  if (!q) return;
  searching.value = true;
  try {
    const data = await api<{ users: SearchUser[] }>(`/chat/users/search?q=${encodeURIComponent(q)}`);
    searchResults.value = data.users;
  } catch {
    searchResults.value = [];
  } finally {
    searching.value = false;
  }
}

async function addMember(uid: number) {
  memberBusy.value = uid;
  try {
    await api(`/chat/rooms/${props.roomId}/members`, {
      method: "POST",
      body: JSON.stringify({ user_ids: [uid] }),
    });
    searchResults.value = searchResults.value.filter((u) => u.id !== uid);
    await loadDetail();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "邀请失败";
  } finally {
    memberBusy.value = 0;
  }
}

const room = computed(() => detail.value?.room);
const kind = computed(() => room.value?.kind || "group");
const myRole = computed(() => detail.value?.me.role || "member");
const privileged = computed(() => props.me.role === "admin" || myRole.value === "owner" || myRole.value === "admin");
const canEditRoom = computed(() =>
  kind.value === "group" ? privileged.value : kind.value === "community" ? props.me.role === "admin" : false,
);

function canRecall(m: ChatMessage) {
  if (m.recalled) return false;
  if (privileged.value) return true;
  return m.user_id === props.me.id && Date.now() - ts(m.created_at) < 10 * 60 * 1000;
}

const title = computed(() => room.value?.display_name || props.fallbackName || "会话");
const members = computed(() => detail.value?.members ?? []);
const mentionNames = computed(() => {
  const names = new Set<string>();
  for (const m of members.value) {
    if (m.username) names.add(m.username);
    if (m.alias) names.add(m.alias);
  }
  return names;
});
const mentionCandidates = computed(() => members.value.filter((m) => m.user_id !== props.me.id));
const subtitle = computed(() => {
  if (kind.value === "dm") {
    return `私信 · ${presenceLabel(room.value?.peer_presence)}${
      room.value?.peer_presence?.text ? ` · ${room.value.peer_presence.text}` : ""
    }`;
  }
  if (kind.value === "community") return `${room.value?.member_count || 0} 位成员 · 社区公共频道`;
  return `${room.value?.member_count || 0} 位成员`;
});

function canChangeRole(m: RoomMember) {
  return (
    m.role !== "owner" &&
    m.user_id !== props.me.id &&
    (kind.value === "community" || (kind.value === "group" && privileged.value))
  );
}

function canRemove(m: RoomMember) {
  return kind.value === "group" && privileged.value && m.role !== "owner" && m.user_id !== props.me.id;
}

function canInvite(u: SearchUser) {
  return (u.friend_status || (u.is_contact ? "accepted" : "none")) === "accepted";
}

function scrollToMessage(id?: number) {
  if (!id) return;
  const el = listRef.value?.querySelector(`[data-mid="${id}"]`);
  (el as HTMLElement | null)?.scrollIntoView({ behavior: "smooth", block: "center" });
}

function beginQuote(m: ChatMessage) {
  replyTarget.value = m;
  if (!mentionIds.value.includes(m.user_id)) mentionIds.value = [...mentionIds.value, m.user_id].slice(0, 10);
}

function insertMention(m: RoomMember) {
  const name = m.alias || m.username;
  const prev = text.value;
  text.value = `${prev}${prev && !prev.endsWith(" ") ? " " : ""}@${name} `;
  if (!mentionIds.value.includes(m.user_id)) mentionIds.value = [...mentionIds.value, m.user_id].slice(0, 10);
  mentionOpen.value = false;
}

function onAvatarChange(e: Event) {
  const input = e.target as HTMLInputElement;
  const f = input.files?.[0];
  if (f) void changeAvatar(f);
  input.value = "";
}

function onFileChange(e: Event) {
  const input = e.target as HTMLInputElement;
  const f = input.files?.[0];
  if (f) void sendImage(f);
  input.value = "";
}

function onQqInput(e: Event) {
  qqGroup.value = (e.target as HTMLInputElement).value.replace(/\D/g, "").slice(0, 12);
}

function openImage(url: string) {
  window.open(url, "_blank");
}
</script>

<template>
  <div :class="`${CARD} flex h-[calc(100vh-190px)] min-h-[520px] flex-col overflow-hidden`">
    <!-- 头部 -->
    <div class="flex items-center gap-3 border-b border-white/10 px-3 py-3 sm:px-4">
      <button
        v-if="onBack"
        class="rounded-lg p-2 text-white/45 transition hover:bg-white/10 hover:text-white"
        aria-label="返回"
        @click="onBack()"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="h-4 w-4">
          <path d="M15 18l-6-6 6-6" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
      <Avatar :src="room?.display_avatar" :name="title" :size="38" />
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-2">
          <h2 class="truncate text-sm font-bold text-white">{{ title }}</h2>
          <span
            v-if="kind === 'community'"
            class="rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-2 py-1 text-[10px] font-semibold text-emerald-300"
          >
            社区
          </span>
          <RoleBadge v-if="myRole !== 'member'" :role="myRole" />
        </div>
        <p class="truncate text-[11px] text-white/35">{{ subtitle }}</p>
      </div>

      <div class="relative flex items-center gap-2">
        <input
          ref="avatarRef"
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          class="hidden"
          @change="onAvatarChange"
        />
        <button
          :class="`${BTN_GHOST} !px-3 !py-2 !text-xs`"
          aria-label="更多操作"
          :aria-expanded="menuOpen"
          @click="menuOpen = !menuOpen"
        >
          <svg viewBox="0 0 24 24" fill="currentColor" class="h-4 w-4">
            <circle cx="5" cy="12" r="1.7" />
            <circle cx="12" cy="12" r="1.7" />
            <circle cx="19" cy="12" r="1.7" />
          </svg>
        </button>
        <template v-if="menuOpen">
          <div class="fixed inset-0 z-30" @click="menuOpen = false" />
          <div class="absolute right-0 top-full z-40 mt-2 w-44 overflow-hidden rounded-xl border border-white/10 bg-[#101a2b] py-1 shadow-[0_1px_2px_rgba(0,0,0,0.3),0_16px_32px_rgba(0,0,0,0.4)]">
            <MenuItem
              v-if="kind !== 'dm'"
              label="查看群成员"
              :on-click="() => { menuOpen = false; panelOpen = true; }"
            />
            <MenuItem
              :label="kind === 'dm' ? '设置对方备注' : '我的群昵称 / 群备注'"
              :on-click="() => { menuOpen = false; aliasOpen = true; }"
            />
            <MenuItem
              v-if="canEditRoom"
              label="修改群名称"
              :on-click="() => { menuOpen = false; openSettings(); }"
            />
            <MenuItem
              v-if="canEditRoom"
              label="编辑群公告"
              :on-click="() => { menuOpen = false; openSettings(); }"
            />
            <MenuItem
              v-if="canEditRoom"
              label="更换群头像"
              :disabled="uploading"
              :on-click="() => { menuOpen = false; avatarRef?.click(); }"
            />
            <MenuItem
              v-if="kind !== 'dm' && kind !== 'community' && myRole !== 'owner'"
              label="退出群聊"
              danger
              :on-click="() => { menuOpen = false; leaveRoom(); }"
            />
            <MenuItem
              v-if="kind === 'group' && myRole === 'owner'"
              label="解散群聊"
              danger
              :on-click="() => { menuOpen = false; dissolveRoom(); }"
            />
          </div>
        </template>
      </div>
    </div>

    <!-- 公告 -->
    <div
      v-if="room?.notice"
      class="border-b border-white/5 bg-emerald-400/[0.06] px-4 py-2 text-[11px] leading-relaxed text-emerald-200/80"
    >
      {{ room.notice }}
    </div>

    <Note :text="error" />

    <!-- 消息区 -->
    <div ref="listRef" class="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-4" @scroll="onScroll">
      <Spinner v-if="!loaded" />
      <div v-else-if="messages.length === 0" class="flex h-full flex-col items-center justify-center gap-2 text-center">
        <Avatar :src="room?.display_avatar" :name="title" :size="52" />
        <p class="text-sm font-semibold text-white/70">{{ title }}</p>
        <p class="max-w-xs text-xs leading-relaxed text-white/35">
          {{ kind === "dm" ? "打个招呼，开始你们的私信吧。" : "还没有消息，来聊第一句吧。" }}
        </p>
      </div>
      <div v-else class="flex flex-col gap-4 stagger-chat">
        <template v-for="m in messages" :key="m.id">
          <div v-if="m.recalled" class="flex justify-center">
            <span class="rounded-lg bg-white/[0.04] px-3 py-1 text-[10px] text-white/30 tabular-nums">
              {{ m.user_id === me.id ? "你" : m.username }} 撤回了一条消息
            </span>
          </div>
          <div v-else :data-mid="m.id" :class="`chat-pop group flex gap-3 ${m.user_id === me.id ? 'flex-row-reverse' : ''}`">
            <Avatar :src="m.avatar_url" :name="m.username" :size="32" />
            <div :class="`flex min-w-0 max-w-[78%] flex-col ${m.user_id === me.id ? 'items-end' : 'items-start'}`">
              <div :class="`mb-1 flex items-center gap-2 ${m.user_id === me.id ? 'flex-row-reverse' : ''}`">
                <span class="text-[11px] font-semibold text-white/55">{{ m.username }}</span>
                <span v-if="m.role === 'admin'" class="rounded border border-emerald-400/25 px-1 text-[9px] text-emerald-300/80">管理</span>
                <span class="text-[10px] text-white/25">{{ fmtTime(m.created_at) }}</span>
              </div>
              <div
                :class="`relative rounded-2xl px-4 py-2 text-sm leading-relaxed ${
                  m.user_id === me.id
                    ? 'rounded-tr-lg bg-emerald-500/15 text-emerald-50'
                    : 'rounded-tl-lg border border-white/5 bg-white/[0.06] text-white/75'
                }`"
              >
                <div
                  v-if="m.reply_to_id"
                  class="mb-2 rounded-lg border-l border-emerald-400/50 bg-black/20 px-2 py-1 text-[11px] leading-snug text-white/45"
                  @click="scrollToMessage(m.reply_to_id)"
                >
                  <span class="font-semibold text-emerald-300/80">{{ m.reply_to_name }}</span>
                  <span class="ml-1 line-clamp-2 break-words">{{ m.reply_to_text || "[消息]" }}</span>
                </div>
                <img
                  v-if="m.image_url"
                  :src="m.image_url"
                  alt="聊天图片"
                  class="max-h-64 max-w-full cursor-zoom-in rounded-lg object-contain"
                  @click="openImage(m.image_url)"
                />
                <p v-else class="whitespace-pre-wrap break-words">
                  <MentionText
                    :content="m.content"
                    :names="mentionNames"
                    :mentioned-me="(m.mentions ?? []).includes(me.id)"
                  />
                </p>
              </div>
              <div :class="`mt-1 flex items-center gap-2 opacity-0 transition group-hover:opacity-100 ${m.user_id === me.id ? 'flex-row-reverse' : ''}`">
                <button class="text-[10px] text-white/20 transition hover:text-white/90" @click="beginQuote(m)">引用</button>
                <button
                  v-if="canRecall(m)"
                  class="text-[10px] text-white/20 transition hover:text-rose-300"
                  @click="recall(m.id)"
                >
                  撤回
                </button>
              </div>
            </div>
          </div>
        </template>
        <div ref="bottomRef" />
      </div>
    </div>

    <!-- 输入区 -->
    <div class="border-t border-white/10 p-3">
      <div v-if="replyTarget" class="mb-2 flex items-start gap-2 rounded-lg border-l border-emerald-400/60 bg-white/[0.04] px-3 py-2">
        <div class="min-w-0 flex-1 text-[11px] leading-snug text-white/45">
          正在回复 <span class="font-semibold text-emerald-300/80">{{ replyTarget.username }}</span>
          <p class="mt-1 line-clamp-1 break-words">{{ replyTarget.content || "[图片]" }}</p>
        </div>
        <button
          class="rounded-lg p-2 text-white/40 transition hover:bg-white/10 hover:text-white"
          aria-label="取消引用"
          @click="replyTarget = null"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </div>
      <div v-if="mentionOpen" class="mb-2 max-h-40 overflow-y-auto rounded-xl border border-white/10 bg-[#101a2b] p-2">
        <p class="px-2 py-1 text-[10px] text-white/30">选择要 @ 的成员</p>
        <p v-if="mentionCandidates.length === 0" class="px-2 py-2 text-[11px] text-white/30">暂无可提及的成员</p>
        <template v-else>
          <button
            v-for="m in mentionCandidates"
            :key="m.user_id"
            class="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-[12px] text-white/70 transition hover:bg-white/[0.07]"
            @click="insertMention(m)"
          >
            <Avatar :src="m.avatar" :name="m.username" :size="22" />
            <span class="truncate">{{ m.alias || m.username }}</span>
          </button>
        </template>
      </div>
      <div class="mb-2 flex flex-wrap gap-1">
        <button
          v-for="e in EMOJIS"
          :key="e"
          class="rounded-lg px-1 py-1 text-base transition hover:bg-white/10"
          @click="text = (text + e).slice(0, 400)"
        >
          {{ e }}
        </button>
      </div>
      <div class="flex items-end gap-2">
        <input
          ref="fileRef"
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          class="hidden"
          @change="onFileChange"
        />
        <button
          class="mb-1 rounded-xl border border-white/10 bg-white/[0.04] p-2 text-white/45 transition hover:bg-white/10 hover:text-white disabled:opacity-40"
          :disabled="uploading"
          aria-label="发送图片"
          @click="fileRef?.click()"
        >
          <span v-if="uploading" class="block h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-emerald-400" />
          <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="h-4 w-4">
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <circle cx="8.5" cy="9.5" r="1.5" />
            <path d="M21 15l-5-5L5 21" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
        <button
          :class="`mb-1 rounded-xl border p-2 transition disabled:opacity-40 ${
            mentionOpen
              ? 'border-emerald-400/40 bg-emerald-400/10 text-emerald-300'
              : 'border-white/10 bg-white/[0.04] text-white/45 hover:bg-white/10 hover:text-white'
          }`"
          aria-label="@ 成员"
          @click="mentionOpen = !mentionOpen"
        >
          <span class="block h-4 w-4 text-center text-[13px] font-bold leading-4">@</span>
        </button>
        <textarea
          v-model="text"
          :class="`${INPUT} max-h-28 min-h-[42px] flex-1 resize-none`"
          rows="1"
          placeholder="说点什么…（Enter 发送，Shift+Enter 换行）"
          maxlength="400"
          @keydown.enter.exact.prevent="sendText()"
        />
        <button :class="BTN_PRIMARY" :disabled="sending || !text.trim()" @click="sendText()">
          {{ sending ? "发送中" : "发送" }}
        </button>
      </div>
    </div>

    <!-- 备注 -->
    <Modal
      :open="aliasOpen"
      :on-close="() => (aliasOpen = false)"
      overlay-class-name="z-[70] bg-black/65"
      :panel-class-name="MODAL_PANEL"
      :label="kind === 'dm' ? '设置对方备注' : '群昵称与群备注'"
    >
      <div class="mb-4 flex items-center justify-between">
        <h3 class="text-base font-bold text-white">{{ kind === "dm" ? "设置对方备注" : "群昵称与群备注" }}</h3>
        <button class="rounded-lg p-2 text-white/40 transition hover:bg-white/10 hover:text-white" @click="aliasOpen = false">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="h-4 w-4">
            <path d="M6 6l12 12M18 6L6 18" stroke-linecap="round" />
          </svg>
        </button>
      </div>
      <div class="flex flex-col gap-3">
        <div>
          <p class="mb-2 text-[11px] text-white/40">
            {{ kind === "dm" ? "只对你显示的对方备注名。" : "群昵称：群里其他成员看到的昵称。" }}
          </p>
          <input v-model="aliasDraft" :class="INPUT" maxlength="20" placeholder="最多 20 个字，留空则显示原名" />
        </div>
        <div v-if="kind !== 'dm'">
          <p class="mb-2 text-[11px] text-white/40">群备注：只对你显示的群名称，类似 QQ 群备注，不影响其他成员。</p>
          <input v-model="remarkDraft" :class="INPUT" maxlength="20" placeholder="给自己看的群名，留空显示原群名" />
        </div>
        <div class="flex justify-end gap-2">
          <button :class="BTN_GHOST" @click="aliasOpen = false">取消</button>
          <button :class="BTN_PRIMARY" @click="saveAlias()">保存</button>
        </div>
      </div>
    </Modal>

    <!-- 群设置（群主 / 管理员） -->
    <Modal
      :open="settingsOpen"
      :on-close="() => (settingsOpen = false)"
      overlay-class-name="z-[70] bg-black/65"
      :panel-class-name="MODAL_PANEL"
      label="群设置"
    >
      <div class="mb-4 flex items-center justify-between">
        <h3 class="text-base font-bold text-white">群设置</h3>
        <button class="rounded-lg p-2 text-white/40 transition hover:bg-white/10 hover:text-white" @click="settingsOpen = false">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="h-4 w-4">
            <path d="M6 6l12 12M18 6L6 18" stroke-linecap="round" />
          </svg>
        </button>
      </div>
      <div class="flex flex-col gap-3">
        <div>
          <p class="mb-2 text-[11px] text-white/40">群名称</p>
          <input v-model="nameDraft" :class="INPUT" maxlength="30" placeholder="2-30 个字" />
        </div>
        <div>
          <p class="mb-2 text-[11px] text-white/40">群公告（所有成员可见）</p>
          <textarea v-model="noticeDraft" :class="`${INPUT} min-h-[100px] resize-none`" maxlength="200" placeholder="填写群公告，例如群规、活动通知…" />
        </div>
        <div>
          <p class="mb-2 text-[11px] text-white/40">QQ 群号（自动使用群头像）</p>
          <div class="flex gap-2">
            <input :class="INPUT" :value="qqGroup" placeholder="例如 838177210" inputmode="numeric" @input="onQqInput" />
            <button
              type="button"
              :class="`${BTN_GHOST} flex-shrink-0`"
              :disabled="uploading"
              @click="applyQqGroupAvatar()"
            >
              {{ uploading ? "设置中..." : "使用群头像" }}
            </button>
          </div>
          <p class="mt-1 text-[10px] text-white/30">填写后会拉取该 QQ 群的高清群头像作为当前群聊头像。</p>
        </div>
        <div class="flex justify-end gap-2">
          <button :class="BTN_GHOST" @click="settingsOpen = false">取消</button>
          <button :class="BTN_PRIMARY" @click="saveSettings()">保存</button>
        </div>
        <div v-if="kind === 'group' && (myRole === 'owner' || me.role === 'admin')" class="mt-1 border-t border-white/10 pt-3">
          <p class="mb-2 text-[11px] text-white/35">解散后群消息与成员关系会被删除，且无法恢复。</p>
          <button :class="`${BTN_DANGER} w-full`" @click="dissolveRoom()">解散群聊</button>
        </div>
      </div>
    </Modal>

    <!-- 成员 -->
    <Modal
      :open="panelOpen"
      :on-close="() => (panelOpen = false)"
      overlay-class-name="z-[70] bg-black/65"
      :panel-class-name="MODAL_PANEL"
      :label="`成员（${detail?.members.length || 0}）`"
    >
      <div class="mb-4 flex items-center justify-between">
        <h3 class="text-base font-bold text-white">成员（{{ detail?.members.length || 0 }}）</h3>
        <button class="rounded-lg p-2 text-white/40 transition hover:bg-white/10 hover:text-white" @click="panelOpen = false">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="h-4 w-4">
            <path d="M6 6l12 12M18 6L6 18" stroke-linecap="round" />
          </svg>
        </button>
      </div>
      <div v-if="kind === 'group' && privileged" class="mb-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
        <p class="mb-2 text-[11px] font-semibold text-white/45">邀请好友加入群聊</p>
        <div class="flex gap-2">
          <input v-model="searchQ" :class="INPUT" placeholder="搜索玩家名称" @keydown.enter="searchUsers()" />
          <button :class="BTN_GHOST" :disabled="searching" @click="searchUsers()">
            {{ searching ? "搜索中" : "搜索" }}
          </button>
        </div>
        <div v-if="searchResults.length > 0" class="mt-2 flex max-h-40 flex-col gap-1 overflow-y-auto">
          <div v-for="u in searchResults" :key="u.id" class="flex items-center gap-2 rounded-lg px-2 py-1 hover:bg-white/5">
            <Avatar :src="u.avatar" :name="u.username" :size="26" />
            <div class="flex min-w-0 flex-1 items-center gap-2">
              <span class="truncate text-xs text-white/70">{{ u.username }}</span>
              <PresenceDot :presence="u.presence" :size="6" />
            </div>
            <button
              class="rounded-lg bg-emerald-500/15 px-2 py-1 text-[10px] font-semibold text-emerald-300 disabled:opacity-40"
              :disabled="memberBusy === u.id || !canInvite(u)"
              :title="canInvite(u) ? undefined : '只能邀请已成为好友的玩家'"
              @click="addMember(u.id)"
            >
              {{ canInvite(u) ? "邀请" : "仅好友" }}
            </button>
          </div>
        </div>
        <p class="mt-2 text-[10px] text-white/25">只能邀请已通过好友申请的玩家。</p>
      </div>

      <div class="flex max-h-[45vh] flex-col gap-1 overflow-y-auto">
        <div
          v-for="m in members"
          :key="m.user_id"
          class="flex items-center gap-3 rounded-xl px-2 py-2 transition hover:bg-white/[0.04]"
        >
          <Avatar :src="m.avatar" :name="m.alias || m.username" :size="32" />
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-2">
              <span class="truncate text-xs font-semibold text-white/75">{{ m.alias || m.username }}</span>
              <PresenceDot :presence="m.presence" :size="6" />
              <RoleBadge :role="m.role" />
              <span v-if="m.user_id === me.id" class="text-[10px] text-white/25">我</span>
            </div>
            <p class="truncate text-[10px] text-white/25">
              {{ presenceLabel(m.presence) }}{{ m.alias ? ` · 原名 ${m.username}` : "" }}{{ m.presence?.text ? ` · ${m.presence.text}` : "" }}
            </p>
          </div>
          <button
            v-if="canChangeRole(m)"
            class="rounded-lg border border-white/10 px-2 py-1 text-[10px] text-white/45 transition hover:bg-white/10 hover:text-white"
            :disabled="memberBusy === m.user_id"
            @click="setRole(m.user_id, m.role === 'admin' ? 'member' : 'admin')"
          >
            {{ m.role === "admin" ? "取消管理" : "设为管理员" }}
          </button>
          <button
            v-if="canRemove(m)"
            class="rounded-lg px-2 py-1 text-[10px] text-white/25 transition hover:bg-rose-500/10 hover:text-rose-300"
            :disabled="memberBusy === m.user_id"
            @click="removeMember(m.user_id)"
          >
            移除
          </button>
        </div>
      </div>
    </Modal>
  </div>
</template>
