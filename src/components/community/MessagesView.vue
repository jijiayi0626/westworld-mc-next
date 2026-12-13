<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { api } from "@/lib/api";
import type { Me } from "@/stores/auth";
import CommunityModal from "@/components/community/CommunityModal.vue";
import ChatPanel from "@/components/chat/ChatPanel.vue";
import RoomList from "@/components/chat/RoomList.vue";
import RoomsView from "./RoomsView.vue";
import {
  Avatar,
  BTN_GHOST,
  BTN_PRIMARY,
  INPUT,
  Note,
  PresenceDot,
  presenceLabel,
  type CommunityLimits,
  type Contact,
  type RoomSummary,
} from "./shared";

const props = withDefaults(
  defineProps<{
    me: Me;
    limits: CommunityLimits | null;
    initialTab?: "rooms" | "friends";
    initialRoomId?: number;
  }>(),
  { initialTab: "rooms", initialRoomId: 0 },
);

const emit = defineEmits<{ (e: "chat-open", open: boolean): void }>();

const rooms = ref<RoomSummary[] | null>(null);
const contacts = ref<Contact[] | null>(null);
const active = ref<RoomSummary | null>(null);
const tab = ref<"rooms" | "friends">(props.initialTab);
const manageOpen = ref(false);
const error = ref("");
const q = ref("");
const isNarrow = ref(false);
const mobilePane = ref<"list" | "chat">("list");

const groupOpen = ref(false);
const groupName = ref("");
const groupNotice = ref("");
const groupBusy = ref(false);
const groupError = ref("");

const canCreateGroup = computed(
  () => props.limits?.group_create !== "admin" || props.me.role === "admin",
);

const filteredContacts = computed(() => {
  const keyword = q.value.trim().toLowerCase();
  const list = contacts.value || [];
  if (!keyword) return list;
  return list.filter(
    (c) => c.username.toLowerCase().includes(keyword) || (c.alias || "").toLowerCase().includes(keyword),
  );
});

const pendingRequests = ref(0);

async function loadRooms() {
  try {
    const data = await api<{ rooms: RoomSummary[] }>("/chat/rooms");
    rooms.value = data.rooms;
    error.value = "";
    if (active.value) {
      const matched = data.rooms.find((r) => r.id === active.value?.id);
      if (matched) active.value = matched;
      else {
        active.value = null;
        mobilePane.value = "list";
      }
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : "会话加载失败";
    if (rooms.value === null) rooms.value = [];
  }
}

async function loadContacts() {
  try {
    const [contactData, requestData] = await Promise.all([
      api<{ contacts: Contact[] }>("/chat/contacts"),
      api<{ incoming: unknown[]; outgoing: unknown[] }>("/chat/contacts/requests"),
    ]);
    contacts.value = contactData.contacts;
    pendingRequests.value = requestData.incoming.length;
  } catch {
    contacts.value = [];
    pendingRequests.value = 0;
  }
}

function syncUrl() {
  try {
    const url = new URL(window.location.href);
    url.searchParams.set("view", "messages");
    if (active.value) url.searchParams.set("room", String(active.value.id));
    else url.searchParams.delete("room");
    if (tab.value === "friends") url.searchParams.set("tab", "friends");
    else url.searchParams.delete("tab");
    window.history.replaceState(null, "", url.toString());
  } catch {
    /* 忽略历史记录写入失败 */
  }
}

function selectRoom(room: RoomSummary) {
  active.value = room;
  manageOpen.value = false;
  mobilePane.value = "chat";
  syncUrl();
}

function closeRoom() {
  active.value = null;
  mobilePane.value = "list";
  syncUrl();
}

function selectFriend(c: Contact) {
  void startDm(c.user_id, c.alias || c.username);
}

async function startDm(uid: number, name: string) {
  try {
    const { id } = await api<{ id: number }>("/chat/dm", {
      method: "POST",
      body: JSON.stringify({ user_id: uid }),
    });
    await loadRooms();
    const matched = (rooms.value || []).find((r) => r.id === id);
    if (matched) {
      selectRoom(matched);
      return;
    }
    active.value = { id, display_name: name } as RoomSummary;
    manageOpen.value = false;
    mobilePane.value = "chat";
    syncUrl();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "私信发起失败";
  }
}

async function openRoomFromManage(id: number, name: string) {
  await loadRooms();
  const matched = (rooms.value || []).find((r) => r.id === id);
  if (matched) {
    selectRoom(matched);
    return;
  }
  active.value = { id, display_name: name } as RoomSummary;
  manageOpen.value = false;
  mobilePane.value = "chat";
  syncUrl();
}

async function createGroup() {
  groupError.value = "";
  const name = groupName.value.trim();
  if (name.length < 2) {
    groupError.value = "群名称至少 2 个字";
    return;
  }
  groupBusy.value = true;
  try {
    const { id } = await api<{ id: number }>("/chat/rooms", {
      method: "POST",
      body: JSON.stringify({ name, notice: groupNotice.value.trim() }),
    });
    groupOpen.value = false;
    groupName.value = "";
    groupNotice.value = "";
    await loadRooms();
    const matched = (rooms.value || []).find((r) => r.id === id);
    if (matched) selectRoom(matched);
  } catch (e) {
    groupError.value = e instanceof Error ? e.message : "创建失败";
  } finally {
    groupBusy.value = false;
  }
}

function switchTab(next: "rooms" | "friends") {
  tab.value = next;
  manageOpen.value = false;
  mobilePane.value = "list";
  if (next === "friends") void loadContacts();
  syncUrl();
}

function openManage() {
  active.value = null;
  manageOpen.value = true;
  mobilePane.value = "chat";
  syncUrl();
}

function closeManage() {
  manageOpen.value = false;
  mobilePane.value = "list";
  void loadContacts();
  void loadRooms();
}

watch(
  () => [active.value, manageOpen.value, isNarrow.value] as const,
  ([room, manage, narrow]) => {
    emit("chat-open", narrow && (!!room || manage));
  },
  { immediate: true },
);

let timer: number | undefined;
let mql: MediaQueryList | undefined;
const onMql = (e: MediaQueryListEvent) => {
  isNarrow.value = e.matches;
};

onMounted(() => {
  mql = window.matchMedia("(max-width: 1023px)");
  isNarrow.value = mql.matches;
  mql.addEventListener("change", onMql);
  void loadRooms();
  void loadContacts();
  timer = window.setInterval(() => {
    if (document.visibilityState === "visible") void loadRooms();
  }, 10000);
});

onBeforeUnmount(() => {
  if (timer) window.clearInterval(timer);
  mql?.removeEventListener("change", onMql);
});

watch(
  rooms,
  (list) => {
    if (!list || active.value) return;
    const wanted =
      props.initialRoomId ||
      Number(new URLSearchParams(window.location.search).get("room")) ||
      0;
    if (wanted) {
      const matched = list.find((r) => r.id === wanted);
      if (matched) {
        active.value = matched;
        if (isNarrow.value) mobilePane.value = "chat";
        return;
      }
    }
    if (isNarrow.value) return;
    const preferred = list.find((r) => r.kind === "community") || list[0];
    if (preferred) active.value = preferred;
  },
  { immediate: true },
);
</script>

<template>
  <div
    :class="[
      'msgs',
      isNarrow ? 'msgs--narrow' : '',
      isNarrow && (active || manageOpen) ? 'msgs--full' : '',
    ]"
  >
    <aside :class="['msgs__side', isNarrow && mobilePane === 'chat' && (active || manageOpen) ? 'msgs__side--hide' : '']">
      <div class="msgs__head">
        <div class="msgs__tabs" role="tablist" aria-label="消息分类">
          <button
            type="button"
            role="tab"
            :aria-selected="tab === 'rooms'"
            :class="['msgs__tab', tab === 'rooms' ? 'is-on' : '']"
            @click="switchTab('rooms')"
          >
            会话
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="tab === 'friends'"
            :class="['msgs__tab', tab === 'friends' ? 'is-on' : '']"
            @click="switchTab('friends')"
          >
            好友
            <span v-if="pendingRequests > 0" class="msgs__dot" />
          </button>
        </div>

        <button
          type="button"
          class="msgs__icon"
          title="新建群聊"
          aria-label="新建群聊"
          :disabled="!canCreateGroup"
          @click="groupOpen = true"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <path d="M12 5v14M5 12h14" stroke-linecap="round" />
          </svg>
        </button>
      </div>

      <template v-if="tab === 'rooms'">
        <div class="msgs__rooms">
          <RoomList
            :rooms="rooms"
            :active-id="active?.id || 0"
            :show-head="false"
            :action-href="null"
            @select="selectRoom"
          />
        </div>
      </template>

      <template v-else>
        <div class="msgs__search">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <circle cx="11" cy="11" r="6" />
            <path d="m20 20-4.2-4.2" stroke-linecap="round" />
          </svg>
          <input v-model="q" type="search" placeholder="搜索好友" aria-label="搜索好友" />
        </div>

        <div class="msgs__managed">
          <button type="button" @click="openManage">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
              <circle cx="10" cy="8" r="3.2" />
              <path d="M4 19a6 6 0 0 1 12 0" stroke-linecap="round" />
              <path d="M18 8v6M15 11h6" stroke-linecap="round" />
            </svg>
            <span>添加好友与申请管理</span>
            <span v-if="pendingRequests > 0" class="msgs__badge">{{ pendingRequests }}</span>
            <svg class="msgs__chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
              <path d="m9 18 6-6-6-6" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>
        </div>

        <div class="msgs__friends">
          <p v-if="contacts === null" class="msgs__hint">正在加载好友…</p>
          <p v-else-if="!filteredContacts.length" class="msgs__hint">
            {{ q.trim() ? "没有匹配的好友" : "还没有好友，先添加好友再私信。" }}
          </p>
          <button
            v-for="c in filteredContacts"
            :key="c.user_id"
            type="button"
            class="msgs__friend"
            @click="selectFriend(c)"
          >
            <Avatar :src="c.avatar" :name="c.alias || c.username" :size="38" />
            <span class="msgs__friend-main">
              <span class="msgs__friend-name">{{ c.alias || c.username }}</span>
              <span class="msgs__friend-sub">{{ presenceLabel(c.presence) }}</span>
            </span>
            <PresenceDot :presence="c.presence" :size="6" />
          </button>
        </div>
      </template>

      <div v-if="error" class="msgs__note">
        <Note :text="error" />
      </div>
    </aside>

    <main :class="['msgs__main', isNarrow && mobilePane === 'list' ? 'msgs__main--hide' : '']">
      <ChatPanel
        v-if="active"
        :key="active.id"
        theme="dark"
        :room-id="active.id"
        :me="me"
        :fallback-name="active.display_name"
        :on-back="isNarrow ? closeRoom : undefined"
        @room-exit="closeRoom(); loadRooms()"
      />

      <div v-else-if="manageOpen" class="msgs__manage">
        <button type="button" class="msgs__back" @click="closeManage()">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <path d="m15 18-6-6 6-6" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          返回
        </button>
        <div class="msgs__manage-body">
          <RoomsView
            mode="friends"
            :me="me"
            :limits="limits"
            @open-room="openRoomFromManage"
            @go-friends="tab = 'friends'"
          />
        </div>
      </div>

      <div v-else class="msgs__empty">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <path d="M4 5.5h16v11H9l-4 3.5V16.5H4z" stroke-linejoin="round" />
        </svg>
        <p class="msgs__empty-title">选择一个会话</p>
        <p class="msgs__empty-desc">社区群、群聊与好友私信都在这里，点左侧任意一条开始聊天。</p>
      </div>
    </main>

    <CommunityModal :open="groupOpen" :on-close="() => (groupOpen = false)" size="lg" label="创建群聊">
      <div class="mb-4 flex items-center justify-between">
        <h3 class="text-base font-bold text-white">创建群聊</h3>
        <button class="rounded-lg p-2 text-white/40 transition hover:bg-white/10 hover:text-white" @click="groupOpen = false">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="h-4 w-4">
            <path d="M6 6l12 12M18 6L6 18" stroke-linecap="round" />
          </svg>
        </button>
      </div>
      <div class="flex flex-col gap-3">
        <Note :text="groupError" />
        <input v-model="groupName" :class="INPUT" maxlength="30" placeholder="群名称（2-30 字）" />
        <textarea
          v-model="groupNotice"
          :class="`${INPUT} min-h-[90px] resize-none`"
          maxlength="200"
          placeholder="群公告（选填，最多 200 字）"
        />
        <p class="text-[11px] text-white/30">创建后可在群成员面板中邀请好友加入。</p>
        <div class="flex justify-end gap-2">
          <button :class="BTN_GHOST" @click="groupOpen = false">取消</button>
          <button :class="BTN_PRIMARY" :disabled="groupBusy" @click="createGroup()">
            {{ groupBusy ? "创建中…" : "创建" }}
          </button>
        </div>
      </div>
    </CommunityModal>
  </div>
</template>

<style scoped>
.msgs {
  display: flex;
  height: calc(100dvh - 112px);
  min-height: 480px;
  overflow: hidden;
  border-radius: 16px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(255, 255, 255, 0.04);
  backdrop-filter: blur(14px) saturate(120%);
  -webkit-backdrop-filter: blur(14px) saturate(120%);
}

.msgs__side {
  display: flex;
  width: clamp(280px, 26vw, 340px);
  flex-shrink: 0;
  flex-direction: column;
  min-height: 0;
  border-right: 1px solid rgba(255, 255, 255, 0.1);
}

.msgs__rooms {
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  --bg-secondary: transparent;
  --bg-primary: rgba(255, 255, 255, 0.05);
  --bg-input: rgba(255, 255, 255, 0.05);
  --bg-card-hover: rgba(255, 255, 255, 0.06);
  --border: rgba(255, 255, 255, 0.1);
  --text-primary: rgba(255, 255, 255, 0.9);
  --text-secondary: rgba(255, 255, 255, 0.55);
  --text-muted: rgba(255, 255, 255, 0.35);
  --green: #10b981;
}
.msgs__rooms > :first-child {
  min-height: 0;
  flex: 1;
  border-right: 0;
}

.msgs__head {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 8px;
  height: 64px;
  padding: 0 12px 0 16px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}

.msgs__tabs {
  display: flex;
  gap: 4px;
  padding: 4px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.05);
}

.msgs__tab {
  position: relative;
  padding: 6px 14px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: rgba(255, 255, 255, 0.5);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 140ms ease-out, color 140ms ease-out;
}

.msgs__tab.is-on {
  background: rgba(16, 185, 129, 0.16);
  color: #6ee7b7;
}

.msgs__dot {
  position: absolute;
  top: 4px;
  right: 6px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #10b981;
}

.msgs__icon {
  display: inline-flex;
  width: 32px;
  height: 32px;
  margin-left: auto;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: rgba(255, 255, 255, 0.45);
  cursor: pointer;
  transition: background-color 140ms ease-out, color 140ms ease-out;
}
.msgs__icon svg {
  width: 18px;
  height: 18px;
}
.msgs__icon:hover {
  background: rgba(255, 255, 255, 0.06);
  color: #fff;
}
.msgs__icon:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.msgs__search {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 8px;
  height: 32px;
  margin: 8px 12px;
  padding: 0 8px;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.05);
  color: rgba(255, 255, 255, 0.35);
}
.msgs__search svg {
  width: 15px;
  height: 15px;
  flex-shrink: 0;
}
.msgs__search input {
  width: 100%;
  min-width: 0;
  border: 0;
  background: transparent;
  color: rgba(255, 255, 255, 0.9);
  font-size: 13px;
  outline: none;
}
.msgs__search input::placeholder {
  color: rgba(255, 255, 255, 0.3);
}

.msgs__managed {
  flex-shrink: 0;
  padding: 0 12px 8px;
}
.msgs__managed button {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: rgba(255, 255, 255, 0.55);
  font-size: 12px;
  text-align: left;
  cursor: pointer;
  transition: background-color 120ms ease-out, color 120ms ease-out;
}
.msgs__managed button:hover {
  background: rgba(255, 255, 255, 0.06);
  color: #fff;
}
.msgs__managed svg {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
}
.msgs__chevron {
  margin-left: auto;
  opacity: 0.5;
}
.msgs__badge {
  min-width: 18px;
  padding: 0 4px;
  border-radius: 8px;
  background: #10b981;
  color: #04120c;
  font-size: 10px;
  font-weight: 700;
  line-height: 18px;
  text-align: center;
  font-variant-numeric: tabular-nums;
}

.msgs__friends {
  min-height: 0;
  flex: 1;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 4px 8px 12px;
}
.msgs__friend {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 12px;
  padding: 8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  text-align: left;
  cursor: pointer;
  transition: background-color 120ms ease-out;
}
.msgs__friend:hover {
  background: rgba(255, 255, 255, 0.06);
}
.msgs__friend-main {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 2px;
}
.msgs__friend-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.88);
}
.msgs__friend-sub {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.35);
}
.msgs__hint {
  margin: 0;
  padding: 32px 16px;
  color: rgba(255, 255, 255, 0.35);
  font-size: 12px;
  line-height: 1.6;
  text-align: center;
  text-wrap: balance;
}
.msgs__note {
  flex-shrink: 0;
  padding: 8px 12px 12px;
}

.msgs__main {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex: 1;
  flex-direction: column;
}
.msgs__main > * {
  flex: 1;
  min-height: 0;
}

.msgs__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 48px 24px;
  text-align: center;
  color: rgba(255, 255, 255, 0.3);
}
.msgs__empty svg {
  width: 32px;
  height: 32px;
  opacity: 0.6;
}
.msgs__empty-title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.6);
}
.msgs__empty-desc {
  margin: 0;
  max-width: 280px;
  font-size: 12px;
  line-height: 1.6;
  text-wrap: balance;
}

.msgs__manage {
  display: flex;
  min-height: 0;
  flex-direction: column;
}
.msgs__back {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 4px;
  height: 44px;
  padding: 0 16px;
  border: 0;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  background: transparent;
  color: rgba(255, 255, 255, 0.55);
  font-size: 13px;
  cursor: pointer;
}
.msgs__back svg {
  width: 16px;
  height: 16px;
}
.msgs__back:hover {
  color: #fff;
}
.msgs__manage-body {
  min-height: 0;
  flex: 1;
  overflow-y: auto;
  padding: 16px;
}

@media (max-width: 1023px) {
  .msgs {
    height: calc(100dvh - 168px);
    min-height: 0;
    border-radius: 12px;
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }
  .msgs--full {
    height: calc(100dvh - 112px);
  }
  .msgs__side {
    width: 100%;
    border-right: 0;
  }
  .msgs__side--hide,
  .msgs__main--hide {
    display: none;
  }
}

@media (max-height: 720px) {
  .msgs {
    min-height: 0;
  }
}

@media (max-width: 480px) {
  .msgs__head {
    height: 56px;
    padding: 0 8px 0 12px;
  }
  .msgs__tab {
    padding: 6px 12px;
  }
  .msgs__manage-body {
    padding: 12px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .msgs__tab,
  .msgs__icon,
  .msgs__friend,
  .msgs__managed button {
    transition: none;
  }
}
</style>
