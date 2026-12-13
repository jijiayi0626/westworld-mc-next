<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import { api } from "@/lib/api";
import { useAuth } from "@/stores/auth";
import type { RoomSummary } from "@/components/community/shared";
import ChatPanel from "@/components/chat/ChatPanel.vue";
import RoomList from "@/components/chat/RoomList.vue";

const auth = useAuth();
const user = computed(() => auth.state.user);

const rooms = ref<RoomSummary[] | null>(null);
const active = ref<RoomSummary | null>(null);
const error = ref("");
const isNarrow = ref(false);

function parseRoomId(): number {
  try {
    return Number(new URLSearchParams(window.location.search).get("room")) || 0;
  } catch {
    return 0;
  }
}

function syncUrl(id: number) {
  try {
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("room", String(id));
    else url.searchParams.delete("room");
    window.history.replaceState(null, "", url.toString());
  } catch {
    /* 忽略历史记录写入失败 */
  }
}

async function loadRooms() {
  if (!user.value) return;
  try {
    const data = await api<{ rooms: RoomSummary[] }>("/chat/rooms");
    rooms.value = data.rooms;
    error.value = "";
    const wanted = active.value?.id || parseRoomId();
    if (wanted) {
      const matched = data.rooms.find((r) => r.id === wanted);
      if (matched) active.value = matched;
      else if (active.value) closeRoom();
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : "会话加载失败";
    if (rooms.value === null) rooms.value = [];
  }
}

function selectRoom(room: RoomSummary) {
  active.value = room;
  syncUrl(room.id);
}

function closeRoom() {
  active.value = null;
  syncUrl(0);
}

watch(user, (u) => {
  if (u) void loadRooms();
}, { immediate: true });

let timer: number | undefined;
let mql: MediaQueryList | undefined;
const onMql = (e: MediaQueryListEvent) => {
  isNarrow.value = e.matches;
};

onMounted(() => {
  mql = window.matchMedia("(max-width: 900px)");
  isNarrow.value = mql.matches;
  mql.addEventListener("change", onMql);
  timer = window.setInterval(() => {
    if (document.visibilityState === "visible") void loadRooms();
  }, 10000);
});

onBeforeUnmount(() => {
  if (timer) window.clearInterval(timer);
  mql?.removeEventListener("change", onMql);
});

/** 首次拿到列表：桌面默认进社区群，窄屏先停在列表；带 ?room= 时窄屏也直接进会话 */
watch(
  rooms,
  (list) => {
    if (!list || active.value) return;
    const wanted = parseRoomId();
    if (isNarrow.value && !wanted) return;
    const preferred = list.find((r) => r.id === wanted) || list.find((r) => r.kind === "community") || list[0];
    if (preferred) {
      active.value = preferred;
      syncUrl(preferred.id);
    }
  },
  { immediate: true },
);
</script>

<template>
  <div :class="['chat-page', active ? 'chat-page--open' : '']">
    <aside class="chat-page__list">
      <RoomList :rooms="rooms" :active-id="active?.id || 0" @select="selectRoom" />
      <div class="chat-page__foot">
        <p v-if="error" class="chat-page__error">{{ error }}</p>
        <RouterLink to="/forum?view=friends" class="chat-page__link">去社区添加好友</RouterLink>
      </div>
    </aside>

    <main class="chat-page__main">
      <ChatPanel
        v-if="active && user"
        :key="active.id"
        :room-id="active.id"
        :me="user"
        :fallback-name="active.display_name"
        :on-back="isNarrow ? closeRoom : undefined"
        @room-exit="closeRoom(); loadRooms()"
      />

      <div v-else class="chat-page__placeholder">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <path d="M4 5.5h16v11H9l-4 3.5V16.5H4z" stroke-linejoin="round" />
        </svg>
        <p class="chat-page__placeholder-title">选择一个会话</p>
        <p class="chat-page__placeholder-desc">从左侧选择社区群、群聊或私信，消息会实时同步。</p>
      </div>
    </main>
  </div>
</template>

<style scoped>
.chat-page {
  position: relative;
  display: flex;
  height: calc(100vh - var(--sb-h, 60px) - 48px);
  min-height: 520px;
  overflow: hidden;
  border-radius: 16px;
  border: 1px solid var(--border, #e2e8f0);
  background: var(--bg-secondary, #fff);
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04), 0 12px 32px rgba(15, 23, 42, 0.06);
}

.chat-page__list {
  display: flex;
  width: 300px;
  flex-shrink: 0;
  flex-direction: column;
  min-height: 0;
}
.chat-page__list > :first-child {
  flex: 1;
  min-height: 0;
  border-right: 0;
}

.chat-page__foot {
  flex-shrink: 0;
  padding: 12px 16px;
  border-top: 1px solid var(--border, #e2e8f0);
}
.chat-page__error {
  margin: 0 0 8px;
  font-size: 12px;
  color: var(--red, #ef4444);
}
.chat-page__link {
  display: inline-flex;
  align-items: center;
  font-size: 12px;
  color: var(--text-muted, #94a3b8);
  transition: color 120ms ease-out;
}
.chat-page__link:hover {
  color: var(--green-text, #047857);
}

.chat-page__main {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  border-left: 1px solid var(--border, #e2e8f0);
}
.chat-page__main > * {
  flex: 1;
  min-height: 0;
}

.chat-page__placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 48px 24px;
  text-align: center;
  color: var(--text-muted, #94a3b8);
}
.chat-page__placeholder svg {
  width: 32px;
  height: 32px;
  margin-bottom: 4px;
  opacity: 0.6;
}
.chat-page__placeholder-title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--text-secondary, #475569);
}
.chat-page__placeholder-desc {
  margin: 0;
  max-width: 280px;
  font-size: 12px;
  line-height: 1.6;
  text-wrap: balance;
}

@media (max-width: 900px) {
  .chat-page {
    height: calc(100vh - var(--sb-h, 60px) - 48px);
    border-radius: 12px;
  }
  .chat-page__list {
    width: 100%;
  }
  .chat-page__main {
    display: none;
    border-left: 0;
  }
  .chat-page--open .chat-page__list {
    display: none;
  }
  .chat-page--open .chat-page__main {
    display: flex;
  }
}

/* 横屏手机/矮窗口：去掉最小高度，让聊天区贴合可视高度 */
@media (max-height: 600px) {
  .chat-page {
    min-height: 0;
    height: calc(100dvh - var(--sb-h, 60px) - 48px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .chat-page__link {
    transition: none;
  }
}
</style>
