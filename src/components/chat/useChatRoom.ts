import { computed, ref, watch } from "vue";
import { api } from "@/lib/api";
import type { Me } from "@/stores/auth";
import type { ChatMessage, RoomDetail, RoomMember, SearchUser } from "@/components/community/shared";
import { presenceLabel } from "@/components/community/shared";

function ts(s: string): number {
  const d = new Date(s.replace(" ", "T") + "Z");
  return Number.isNaN(d.getTime()) ? 0 : d.getTime();
}

/**
 * 会话内时间分隔（口径对齐微信 / AuroraChat）：
 * 首条必显示；跨自然日必显示；同日间隔 >= 5 分钟才显示，否则完全隐藏。
 */
const GAP_MS = 5 * 60 * 1000;

/** 会话草稿：切换会话时不丢已输入内容（仅当前页面会话内有效） */
const DRAFTS = new Map<number, string>();
const WEEK_CN = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];

function dayIndex(d: Date): number {
  return d.getFullYear() * 366 + Math.floor((d.getTime() - new Date(d.getFullYear(), 0, 1).getTime()) / 86400000);
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function dividerLabel(raw: string): string {
  const d = new Date(raw.replace(" ", "T") + "Z");
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const hm = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  const diff = dayIndex(now) - dayIndex(d);
  if (diff <= 0) return hm;
  if (diff === 1) return `昨天 ${hm}`;
  if (diff <= 6) return `${WEEK_CN[d.getDay()]} ${hm}`;
  if (d.getFullYear() === now.getFullYear()) return `${d.getMonth() + 1}月${d.getDate()}日 ${hm}`;
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${hm}`;
}

/** 扁平化的消息条目：模板只读固定字段，避免在事件回调里做类型收窄 */
export interface ChatTimelineItem {
  key: string;
  divider?: string;
  unread?: boolean;
  recalled?: string;
  id?: number;
  mine?: boolean;
  content?: string;
  imageUrl?: string;
  username?: string;
  avatar?: string;
  role?: string;
  mentionedMe?: boolean;
  replyToId?: number;
  replyToName?: string;
  replyToText?: string;
  canRecall?: boolean;
}

export function useChatRoom(opts: {
  roomId: () => number;
  me: () => Me;
  fallbackName?: () => string;
}) {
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
  const unreadAfter = ref(0);
  let firstDetail = true;
  const stickRef = ref(true);
  const listRef = ref<HTMLDivElement | null>(null);
  const readRef = ref(0);
  const roomRef = ref(opts.roomId());

  function isNearBottom(): boolean {
    const el = listRef.value;
    if (!el) return true;
    return el.scrollHeight - el.scrollTop - el.clientHeight < 90;
  }

  function scrollToBottom(smooth = false) {
    const el = listRef.value;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  }

  function onScroll() {
    stickRef.value = isNearBottom();
  }

  async function markRead(id: number, rid = opts.roomId()) {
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
      const data = await api<RoomDetail>(`/chat/rooms/${opts.roomId()}`);
      detail.value = data;
      if (firstDetail) {
        firstDetail = false;
        unreadAfter.value = Number(data.me.last_read_id) || 0;
      }
      aliasDraft.value = aliasDraft.value || data.me.alias || "";
      remarkDraft.value = remarkDraft.value || data.me.remark || "";
    } catch (e) {
      error.value = e instanceof Error ? e.message : "会话加载失败";
    }
  }

  async function poll() {
    const rid = opts.roomId();
    try {
      const data = await api<{ messages: ChatMessage[] }>(`/chat/rooms/${rid}/messages?after_id=${lastIdRef.value}`);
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
    () => opts.roomId(),
    (roomId, prev, onCleanup) => {
      let alive = true;
      let timer: number | undefined;
      let detailTimer: number | undefined;
      if (prev && text.value.trim()) DRAFTS.set(prev, text.value);
      roomRef.value = roomId;
      lastIdRef.value = 0;
      readRef.value = 0;
      unreadAfter.value = 0;
      firstDetail = true;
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
      text.value = DRAFTS.get(roomId) || "";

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
          window.setTimeout(() => scrollToBottom(), 40);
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
      const msg = await api<ChatMessage>(`/chat/rooms/${opts.roomId()}/send`, {
        method: "POST",
        body: JSON.stringify({
          content,
          reply_to: replyTarget.value?.id || 0,
          mentions: mentionIds.value,
        }),
      });
      text.value = "";
      DRAFTS.delete(opts.roomId());
      replyTarget.value = null;
      mentionIds.value = [];
      mentionOpen.value = false;
      if (!messages.value.some((m) => m.id === msg.id)) messages.value = [...messages.value, msg];
      lastIdRef.value = Math.max(lastIdRef.value, msg.id);
      stickRef.value = true;
      window.setTimeout(() => scrollToBottom(true), 30);
      void markRead(msg.id, opts.roomId());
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
      const msg = await api<ChatMessage>(`/chat/rooms/${opts.roomId()}/image`, { method: "POST", body: fd });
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

  async function recall(id?: number) {
    if (!id) return;
    try {
      await api(`/chat/messages/${id}/recall`, { method: "POST" });
      messages.value = messages.value.map((m) => (m.id === id ? { ...m, recalled: true, content: "", image_url: "" } : m));
    } catch (e) {
      error.value = e instanceof Error ? e.message : "撤回失败";
    }
  }

  async function saveAlias() {
    try {
      await api(`/chat/rooms/${opts.roomId()}/alias`, {
        method: "POST",
        body: JSON.stringify({ alias: aliasDraft.value.trim() }),
      });
      if (detail.value?.room.kind !== "dm") {
        await api(`/chat/rooms/${opts.roomId()}/remark`, {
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
      await api(`/chat/rooms/${opts.roomId()}`, {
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
      await api(`/chat/rooms/${opts.roomId()}`, {
        method: "PATCH",
        body: JSON.stringify({ name: nameDraft.value.trim(), notice: noticeDraft.value.trim() }),
      });
      settingsOpen.value = false;
      await loadDetail();
    } catch (e) {
      error.value = e instanceof Error ? e.message : "群资料保存失败";
    }
  }

  async function dissolveRoom(): Promise<boolean> {
    if (!window.confirm("确定解散该群聊吗？群消息与成员关系将全部删除，且无法恢复。")) return false;
    try {
      await api(`/chat/rooms/${opts.roomId()}`, { method: "DELETE" });
      settingsOpen.value = false;
      return true;
    } catch (e) {
      error.value = e instanceof Error ? e.message : "解散失败";
      return false;
    }
  }

  async function changeAvatar(file: File) {
    uploading.value = true;
    error.value = "";
    try {
      const fd = new FormData();
      fd.append("file", file);
      const { url } = await api<{ url: string }>("/upload/avatar", { method: "POST", body: fd });
      await api(`/chat/rooms/${opts.roomId()}`, {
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

  async function leaveRoom(): Promise<boolean> {
    if (!window.confirm("确定退出这个会话吗？")) return false;
    try {
      await api(`/chat/rooms/${opts.roomId()}/leave`, { method: "POST" });
      return true;
    } catch (e) {
      error.value = e instanceof Error ? e.message : "退出失败";
      return false;
    }
  }

  async function setRole(uid: number, role: "admin" | "member") {
    memberBusy.value = uid;
    try {
      await api(`/chat/rooms/${opts.roomId()}/members/${uid}/role`, {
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
      await api(`/chat/rooms/${opts.roomId()}/members/${uid}`, { method: "DELETE" });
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
      await api(`/chat/rooms/${opts.roomId()}/members`, {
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
  const privileged = computed(
    () => opts.me().role === "admin" || myRole.value === "owner" || myRole.value === "admin",
  );
  const canEditRoom = computed(() =>
    kind.value === "group" ? privileged.value : kind.value === "community" ? opts.me().role === "admin" : false,
  );
  const title = computed(() => room.value?.display_name || opts.fallbackName?.() || "会话");
  const members = computed(() => detail.value?.members ?? []);
  const mentionNames = computed(() => {
    const names = new Set<string>();
    for (const m of members.value) {
      if (m.username) names.add(m.username);
      if (m.alias) names.add(m.alias);
    }
    return names;
  });
  const mentionCandidates = computed(() => members.value.filter((m) => m.user_id !== opts.me().id));
  const subtitle = computed(() => {
    if (kind.value === "dm") {
      const p = room.value?.peer_presence;
      return `私信 · ${presenceLabel(p)}${p?.text ? ` · ${p.text}` : ""}`;
    }
    if (kind.value === "community") return `${room.value?.member_count || 0} 位成员 · 社区公共频道`;
    return `${room.value?.member_count || 0} 位成员`;
  });

  /** 消息流 + 时间分隔：不在每条消息上重复贴时间，只在需要时插一条居中时间 */
  const timeline = computed<ChatTimelineItem[]>(() => {
    const items: ChatTimelineItem[] = [];
    let prev = 0;
    let unreadShown = unreadAfter.value <= 0;
    for (const m of messages.value) {
      if (!unreadShown && m.id > unreadAfter.value) {
        items.push({ key: `u-${m.id}`, unread: true });
        unreadShown = true;
      }
      const cur = m.created_at ? ts(m.created_at) : 0;
      const showDivider =
        !prev || !cur || new Date(cur).toDateString() !== new Date(prev).toDateString() || cur - prev >= GAP_MS;
      if (showDivider && m.created_at) {
        items.push({ key: `t-${m.id}`, divider: dividerLabel(m.created_at) });
      }
      if (m.recalled) {
        items.push({
          key: `m-${m.id}`,
          recalled: `${m.user_id === opts.me().id ? "你" : m.username} 撤回了一条消息`,
        });
      } else {
        items.push({
          key: `m-${m.id}`,
          id: m.id,
          mine: m.user_id === opts.me().id,
          content: m.content,
          imageUrl: m.image_url,
          username: m.username,
          avatar: m.avatar_url,
          role: m.role,
          mentionedMe: (m.mentions ?? []).includes(opts.me().id),
          replyToId: m.reply_to_id,
          replyToName: m.reply_to_name,
          replyToText: m.reply_to_text,
          canRecall: canRecall(m),
        });
      }
      prev = cur || prev;
    }
    return items;
  });

  function canRecall(m: ChatMessage) {
    if (m.recalled) return false;
    if (privileged.value) return true;
    return m.user_id === opts.me().id && Date.now() - ts(m.created_at) < 10 * 60 * 1000;
  }

  function canChangeRole(m: RoomMember) {
    return (
      m.role !== "owner" &&
      m.user_id !== opts.me().id &&
      (kind.value === "community" || (kind.value === "group" && privileged.value))
    );
  }

  function canRemove(m: RoomMember) {
    return kind.value === "group" && privileged.value && m.role !== "owner" && m.user_id !== opts.me().id;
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

  function openImage(url: string) {
    window.open(url, "_blank");
  }

  return {
    detail,
    messages,
    loaded,
    error,
    text,
    sending,
    uploading,
    panelOpen,
    aliasOpen,
    aliasDraft,
    remarkDraft,
    settingsOpen,
    nameDraft,
    noticeDraft,
    qqGroup,
    replyTarget,
    mentionIds,
    mentionOpen,
    menuOpen,
    searchQ,
    searchResults,
    searching,
    memberBusy,
    listRef,
    room,
    kind,
    myRole,
    privileged,
    canEditRoom,
    title,
    members,
    mentionNames,
    mentionCandidates,
    subtitle,
    timeline,
    canRecall,
    canChangeRole,
    canRemove,
    canInvite,
    markRead,
    loadDetail,
    poll,
    sendText,
    sendImage,
    recall,
    saveAlias,
    openSettings,
    applyQqGroupAvatar,
    saveSettings,
    dissolveRoom,
    changeAvatar,
    leaveRoom,
    setRole,
    removeMember,
    searchUsers,
    addMember,
    scrollToMessage,
    beginQuote,
    insertMention,
    openImage,
    onScroll,
    scrollToBottom,
    isNearBottom,
  };
}
