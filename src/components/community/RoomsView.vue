<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { api } from "@/lib/api";
import type { Me } from "@/stores/auth";
import Modal from "@/components/Modal.vue";
import {
  Avatar,
  BTN_GHOST,
  BTN_PRIMARY,
  CARD,
  EmptyState,
  INPUT,
  Note,
  PresenceDot,
  Spinner,
  fmtTime,
  presenceLabel,
  relTime,
  type CommunityLimits,
  type Contact,
  type FriendRequest,
  type RoomSummary,
  type SearchUser,
} from "./shared";

const props = defineProps<{ mode: "dms" | "groups" | "friends"; me: Me; limits: CommunityLimits | null }>();
const emit = defineEmits<{
  (e: "open-room", roomId: number, name: string): void;
  (e: "go-friends"): void;
}>();

const MODAL_PANEL =
  "relative w-full max-w-lg rounded-2xl border border-white/10 bg-[#101a2c] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.3),0_24px_48px_rgba(0,0,0,0.45)]";

const rooms = ref<RoomSummary[] | null>(null);
const roomsError = ref("");

const groupOpen = ref(false);
const groupName = ref("");
const groupNotice = ref("");
const groupBusy = ref(false);
const groupError = ref("");

const contacts = ref<Contact[] | null>(null);
const requests = ref<{ incoming: FriendRequest[]; outgoing: FriendRequest[] } | null>(null);
const friendsError = ref("");
const q = ref("");
const results = ref<SearchUser[] | null>(null);
const searching = ref(false);
const busy = ref(0);
const aliasTarget = ref<Contact | null>(null);
const aliasDraft = ref("");

async function loadRooms() {
  try {
    const data = await api<{ rooms: RoomSummary[] }>("/chat/rooms");
    rooms.value = data.rooms;
  } catch (e) {
    roomsError.value = e instanceof Error ? e.message : "会话加载失败";
    rooms.value = [];
  }
}

async function loadFriends() {
  try {
    const [contactData, requestData] = await Promise.all([
      api<{ contacts: Contact[] }>("/chat/contacts"),
      api<{ incoming: FriendRequest[]; outgoing: FriendRequest[] }>("/chat/contacts/requests"),
    ]);
    contacts.value = contactData.contacts;
    requests.value = requestData;
  } catch (e) {
    friendsError.value = e instanceof Error ? e.message : "好友列表加载失败";
    contacts.value = [];
    requests.value = { incoming: [], outgoing: [] };
  }
}

watch(
  () => props.mode,
  (mode, _prev, onCleanup) => {
    if (mode === "friends") {
      groupOpen.value = false;
      groupError.value = "";
      groupBusy.value = false;
      contacts.value = null;
      requests.value = null;
      friendsError.value = "";
      searching.value = false;
      busy.value = 0;
      void loadFriends();
      return;
    }
    groupName.value = "";
    groupNotice.value = "";
    groupBusy.value = false;
    groupError.value = "";
    aliasTarget.value = null;
    q.value = "";
    results.value = null;
    void loadRooms();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadRooms();
    }, 8000);
    onCleanup(() => window.clearInterval(timer));
  },
  { immediate: true },
);

const groups = computed(() => (rooms.value || []).filter((r) => r.kind === "group"));
const dms = computed(() => (rooms.value || []).filter((r) => r.kind === "dm"));
const blocked = computed(() => props.limits?.group_create === "admin" && props.me.role !== "admin");

async function createGroup() {
  groupError.value = "";
  if (groupName.value.trim().length < 2) {
    groupError.value = "群名称至少 2 个字";
    return;
  }
  groupBusy.value = true;
  const createdName = groupName.value.trim();
  try {
    const { id } = await api<{ id: number }>("/chat/rooms", {
      method: "POST",
      body: JSON.stringify({ name: createdName, notice: groupNotice.value.trim() }),
    });
    groupOpen.value = false;
    groupName.value = "";
    groupNotice.value = "";
    await loadRooms();
    emit("open-room", id, createdName);
  } catch (e) {
    groupError.value = e instanceof Error ? e.message : "创建失败";
  } finally {
    groupBusy.value = false;
  }
}

async function search() {
  const keyword = q.value.trim();
  if (!keyword) {
    results.value = null;
    return;
  }
  searching.value = true;
  friendsError.value = "";
  try {
    const data = await api<{ users: SearchUser[] }>(`/chat/users/search?q=${encodeURIComponent(keyword)}`);
    results.value = data.users;
  } catch (e) {
    friendsError.value = e instanceof Error ? e.message : "搜索失败";
    results.value = [];
  } finally {
    searching.value = false;
  }
}

async function addFriend(uid: number) {
  busy.value = uid;
  friendsError.value = "";
  try {
    const res = await api<{ requested?: boolean; added?: boolean }>("/chat/contacts", {
      method: "POST",
      body: JSON.stringify({ user_id: uid }),
    });
    const prev = results.value;
    if (prev) {
      results.value = prev.map((u) =>
        u.id === uid
          ? { ...u, friend_status: res.requested ? "outgoing" : "accepted", is_contact: res.requested ? 0 : 1 }
          : u,
      );
    }
    await loadFriends();
  } catch (e) {
    friendsError.value = e instanceof Error ? e.message : "好友申请发送失败";
  } finally {
    busy.value = 0;
  }
}

async function handleRequest(uid: number, action: "accept" | "reject") {
  busy.value = uid;
  friendsError.value = "";
  try {
    await api(`/chat/contacts/requests/${uid}`, {
      method: "POST",
      body: JSON.stringify({ action }),
    });
    const prev = results.value;
    if (prev) {
      results.value = prev.map((u) =>
        u.id === uid
          ? {
              ...u,
              friend_status: action === "accept" ? "accepted" : "none",
              is_contact: action === "accept" ? 1 : 0,
            }
          : u,
      );
    }
    await loadFriends();
  } catch (e) {
    friendsError.value = e instanceof Error ? e.message : "好友申请处理失败";
  } finally {
    busy.value = 0;
  }
}

async function cancelRequest(uid: number) {
  busy.value = uid;
  friendsError.value = "";
  try {
    await api(`/chat/contacts/${uid}`, { method: "DELETE" });
    const prev = results.value;
    if (prev) {
      results.value = prev.map((u) => (u.id === uid ? { ...u, friend_status: "none", is_contact: 0 } : u));
    }
    await loadFriends();
  } catch (e) {
    friendsError.value = e instanceof Error ? e.message : "撤回申请失败";
  } finally {
    busy.value = 0;
  }
}

async function startDm(uid: number, name: string) {
  busy.value = uid;
  try {
    const { id } = await api<{ id: number }>("/chat/dm", {
      method: "POST",
      body: JSON.stringify({ user_id: uid }),
    });
    emit("open-room", id, name);
  } catch (e) {
    friendsError.value = e instanceof Error ? e.message : "私信发起失败";
  } finally {
    busy.value = 0;
  }
}

async function saveAlias() {
  if (!aliasTarget.value) return;
  try {
    await api(`/chat/contacts/${aliasTarget.value.user_id}`, {
      method: "PATCH",
      body: JSON.stringify({ alias: aliasDraft.value.trim() }),
    });
    aliasTarget.value = null;
    await loadFriends();
  } catch (e) {
    friendsError.value = e instanceof Error ? e.message : "备注保存失败";
  }
}

async function removeFriend(c: Contact) {
  if (!window.confirm(`确定删除好友「${c.alias || c.username}」吗？`)) return;
  try {
    await api(`/chat/contacts/${c.user_id}`, { method: "DELETE" });
    await loadFriends();
  } catch (e) {
    friendsError.value = e instanceof Error ? e.message : "删除失败";
  }
}

function openAlias(c: Contact) {
  aliasTarget.value = c;
  aliasDraft.value = c.alias || "";
}
</script>

<template>
  <div v-if="mode === 'friends'" class="flex flex-col gap-4">
    <div>
      <h2 class="text-xl font-extrabold tracking-tight text-white">好友</h2>
      <p class="mt-1 text-xs text-white/40">添加好友、设置备注，对方同意后即可私信</p>
    </div>

    <Note :text="friendsError" />

    <div v-if="requests && (requests.incoming.length > 0 || requests.outgoing.length > 0)" :class="`${CARD} overflow-hidden`">
      <p class="px-4 pt-4 text-xs font-semibold text-white/60">好友申请</p>
      <div class="mt-2 divide-y divide-white/5">
        <div v-for="r in requests.incoming" :key="`in-${r.user_id}`" class="flex items-center gap-3 px-4 py-3">
          <Avatar :src="r.avatar" :name="r.username" :size="38" />
          <div class="min-w-0 flex-1">
            <p class="truncate text-xs font-semibold text-white/80">{{ r.username }}</p>
            <p class="text-[10px] text-white/30">请求加你为好友</p>
          </div>
          <button
            class="rounded-lg bg-emerald-500/15 px-3 py-2 text-[11px] font-semibold text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-40"
            :disabled="busy === r.user_id"
            @click="handleRequest(r.user_id, 'accept')"
          >
            同意
          </button>
          <button
            class="rounded-lg border border-white/10 px-3 py-2 text-[11px] text-white/45 transition hover:bg-white/10 hover:text-white disabled:opacity-40"
            :disabled="busy === r.user_id"
            @click="handleRequest(r.user_id, 'reject')"
          >
            拒绝
          </button>
        </div>
        <div v-for="r in requests.outgoing" :key="`out-${r.user_id}`" class="flex items-center gap-3 px-4 py-3">
          <Avatar :src="r.avatar" :name="r.username" :size="38" />
          <div class="min-w-0 flex-1">
            <p class="truncate text-xs font-semibold text-white/80">{{ r.username }}</p>
            <p class="text-[10px] text-white/30">已发送申请，等待对方同意</p>
          </div>
          <button
            class="rounded-lg px-2 py-2 text-[11px] text-white/25 transition hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-40"
            :disabled="busy === r.user_id"
            @click="cancelRequest(r.user_id)"
          >
            取消
          </button>
        </div>
      </div>
    </div>

    <div :class="`${CARD} p-4`">
      <div class="flex gap-2">
        <input v-model="q" :class="INPUT" placeholder="搜索玩家名称 / 游戏名" @keydown.enter="search()" />
        <button :class="BTN_GHOST" :disabled="searching" @click="search()">
          {{ searching ? "搜索中" : "搜索" }}
        </button>
      </div>

      <div v-if="results" class="mt-3 flex flex-col gap-1">
        <p v-if="results.length === 0" class="py-2 text-center text-xs text-white/30">没有找到匹配的玩家</p>
        <template v-else>
          <div
            v-for="u in results"
            :key="u.id"
            class="flex items-center gap-3 rounded-xl px-2 py-2 transition hover:bg-white/[0.04]"
          >
            <Avatar :src="u.avatar" :name="u.username" :size="34" />
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2">
                <p class="truncate text-xs font-semibold text-white/75">{{ u.username }}</p>
                <PresenceDot :presence="u.presence" :size="6" />
              </div>
              <p v-if="u.mc_username" class="truncate text-[10px] text-white/25">游戏名 {{ u.mc_username }}</p>
            </div>
            <template v-if="(u.friend_status || (u.is_contact ? 'accepted' : 'none')) === 'accepted'">
              <span class="text-[10px] text-white/25">已是好友</span>
            </template>
            <template v-else-if="(u.friend_status || (u.is_contact ? 'accepted' : 'none')) === 'outgoing'">
              <span class="text-[10px] text-white/25">已申请</span>
            </template>
            <button
              v-else-if="(u.friend_status || 'none') === 'incoming'"
              class="rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-2 py-1 text-[10px] text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-40"
              :disabled="busy === u.id"
              @click="handleRequest(u.id, 'accept')"
            >
              同意申请
            </button>
            <button
              v-else
              class="rounded-lg border border-white/10 px-2 py-1 text-[10px] text-white/50 transition hover:bg-white/10 hover:text-white disabled:opacity-40"
              :disabled="busy === u.id"
              @click="addFriend(u.id)"
            >
              加好友
            </button>
            <button
              class="rounded-lg bg-emerald-500/15 px-2 py-1 text-[10px] font-semibold text-emerald-300 disabled:opacity-40"
              :disabled="busy === u.id || (u.friend_status || (u.is_contact ? 'accepted' : 'none')) !== 'accepted'"
              :title="(u.friend_status || (u.is_contact ? 'accepted' : 'none')) === 'accepted' ? '发私信' : '对方同意好友申请后才能发私信'"
              @click="startDm(u.id, u.username)"
            >
              发私信
            </button>
          </div>
        </template>
      </div>
    </div>

    <Spinner v-if="contacts === null" />
    <EmptyState
      v-else-if="contacts.length === 0"
      title="还没有好友"
      desc="搜索玩家名称发送好友申请，对方同意后就能互相发私信、设置专属备注。"
    />
    <div v-else :class="`${CARD} divide-y divide-white/5 overflow-hidden stagger-list`">
      <div v-for="c in contacts" :key="c.user_id" class="flex items-center gap-3 px-4 py-3">
        <Avatar :src="c.avatar" :name="c.alias || c.username" :size="42" />
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2">
            <span class="truncate text-sm font-semibold text-white/85">{{ c.alias || c.username }}</span>
            <PresenceDot :presence="c.presence" />
            <span v-if="c.alias" class="truncate text-[10px] text-white/25">原名 {{ c.username }}</span>
          </div>
          <p class="text-[10px] text-white/25">{{ presenceLabel(c.presence) }} · 好友 · {{ fmtTime(c.created_at) }}</p>
        </div>
        <button
          class="rounded-lg bg-emerald-500/15 px-3 py-2 text-[11px] font-semibold text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-40"
          :disabled="busy === c.user_id"
          @click="startDm(c.user_id, c.alias || c.username)"
        >
          发私信
        </button>
        <button
          class="rounded-lg border border-white/10 px-3 py-2 text-[11px] text-white/45 transition hover:bg-white/10 hover:text-white"
          @click="openAlias(c)"
        >
          备注
        </button>
        <button
          class="rounded-lg px-2 py-2 text-[11px] text-white/25 transition hover:bg-rose-500/10 hover:text-rose-300"
          @click="removeFriend(c)"
        >
          删除
        </button>
      </div>
    </div>

    <Modal
      :open="aliasTarget !== null"
      :on-close="() => (aliasTarget = null)"
      overlay-class-name="z-[70] bg-black/65"
      :panel-class-name="MODAL_PANEL"
      label="设置好友备注"
    >
      <div class="mb-4 flex items-center justify-between">
        <h3 class="text-base font-bold text-white">设置好友备注</h3>
        <button class="rounded-lg p-2 text-white/40 transition hover:bg-white/10 hover:text-white" @click="aliasTarget = null">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="h-4 w-4">
            <path d="M6 6l12 12M18 6L6 18" stroke-linecap="round" />
          </svg>
        </button>
      </div>
      <div class="flex flex-col gap-3">
        <p class="text-xs text-white/40">给「{{ aliasTarget?.username }}」设置一个只对你显示的备注名。</p>
        <input v-model="aliasDraft" :class="INPUT" maxlength="20" placeholder="最多 20 个字，留空恢复原名" />
        <div class="flex justify-end gap-2">
          <button :class="BTN_GHOST" @click="aliasTarget = null">取消</button>
          <button :class="BTN_PRIMARY" @click="saveAlias()">保存</button>
        </div>
      </div>
    </Modal>
  </div>

  <div v-else-if="mode === 'groups'" class="flex flex-col gap-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-xl font-extrabold tracking-tight text-white">群聊</h2>
        <p class="mt-1 text-xs text-white/40">
          {{ blocked ? "当前仅管理员可创建群聊，你可以加入已有的群" : "创建自己的群聊，邀请好友一起交流" }}
        </p>
      </div>
      <button
        :class="BTN_PRIMARY"
        :disabled="blocked"
        :title="blocked ? '管理员已关闭普通玩家创建群聊' : undefined"
        @click="groupError = ''; groupOpen = true"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="h-4 w-4">
          <path d="M12 5v14M5 12h14" stroke-linecap="round" />
        </svg>
        创建群聊
      </button>
    </div>

    <Note :text="roomsError" />

    <Spinner v-if="rooms === null" />
    <EmptyState
      v-else-if="groups.length === 0"
      title="还没有群聊"
      :desc="blocked ? '等待管理员创建群聊，或先加入社区群。' : '创建一个群聊，把志同道合的伙伴聚在一起。'"
    >
      <template v-if="!blocked" #action>
        <button :class="BTN_PRIMARY" @click="groupOpen = true">创建第一个群</button>
      </template>
    </EmptyState>
    <div v-else class="grid grid-cols-1 gap-3 md:grid-cols-2 stagger-list">
      <button
        v-for="room in groups"
        :key="room.id"
        :class="`${CARD} flex items-start gap-3 p-4 text-left transition hover:border-emerald-400/25 hover:bg-white/[0.06]`"
        @click="emit('open-room', room.id, room.display_name)"
      >
        <Avatar :src="room.display_avatar" :name="room.display_name" :size="46" />
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2">
            <span class="truncate text-sm font-bold text-white/85">{{ room.display_name }}</span>
            <span v-if="room.my_role === 'owner'" class="rounded-lg border border-emerald-400/25 px-1 text-[9px] text-emerald-300">群主</span>
            <span
              v-if="room.unread > 0"
              class="rounded-lg bg-emerald-500 px-2 py-1 text-[10px] font-bold text-[#04120c]"
            >
              {{ room.unread > 99 ? "99+" : room.unread }}
            </span>
          </div>
          <p class="mt-1 line-clamp-1 text-[11px] text-white/35">{{ room.notice || `${room.member_count} 位成员` }}</p>
          <p class="mt-2 truncate text-[11px] text-white/30">
            {{ room.last_text ? `${room.last_user || ""}：${room.last_text}` : room.last_image ? "[图片]" : "还没有消息" }}
          </p>
          <p class="mt-1 text-[10px] text-white/20">{{ relTime(room.last_at || room.created_at) }}</p>
        </div>
      </button>
    </div>

    <Modal
      :open="groupOpen"
      :on-close="() => (groupOpen = false)"
      overlay-class-name="z-[70] bg-black/65"
      :panel-class-name="MODAL_PANEL"
      label="创建群聊"
    >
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
        <textarea v-model="groupNotice" :class="`${INPUT} min-h-[90px] resize-none`" maxlength="200" placeholder="群公告（选填，最多 200 字）" />
        <p class="text-[11px] text-white/30">创建后可在群成员面板中邀请好友加入。</p>
        <div class="flex justify-end gap-2">
          <button :class="BTN_GHOST" @click="groupOpen = false">取消</button>
          <button :class="BTN_PRIMARY" :disabled="groupBusy" @click="createGroup()">
            {{ groupBusy ? "创建中…" : "创建" }}
          </button>
        </div>
      </div>
    </Modal>
  </div>

  <div v-else class="flex flex-col gap-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-xl font-extrabold tracking-tight text-white">私信</h2>
        <p class="mt-1 text-xs text-white/40">和好友一对一聊天，消息仅双方可见</p>
      </div>
      <button :class="BTN_GHOST" @click="emit('go-friends')">找好友聊天</button>
    </div>

    <Note :text="roomsError" />

    <Spinner v-if="rooms === null" />
    <EmptyState
      v-else-if="dms.length === 0"
      title="还没有私信"
      desc="在好友列表里找到玩家，点一下「发私信」就能开始聊天。"
    >
      <template #action>
        <button :class="BTN_PRIMARY" @click="emit('go-friends')">去好友列表</button>
      </template>
    </EmptyState>
    <div v-else :class="`${CARD} divide-y divide-white/5 overflow-hidden stagger-list`">
      <button
        v-for="room in dms"
        :key="room.id"
        class="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-white/[0.04]"
        @click="emit('open-room', room.id, room.display_name)"
      >
        <Avatar :src="room.display_avatar" :name="room.display_name" :size="44" />
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2">
            <span class="truncate text-sm font-semibold text-white/85">{{ room.display_name }}</span>
            <PresenceDot :presence="room.peer_presence" />
            <span class="shrink-0 text-[10px] text-white/30">{{ presenceLabel(room.peer_presence) }}</span>
            <span
              v-if="room.unread > 0"
              class="rounded-lg bg-emerald-500 px-2 py-1 text-[10px] font-bold text-[#04120c]"
            >
              {{ room.unread > 99 ? "99+" : room.unread }}
            </span>
            <span class="ml-auto shrink-0 text-[10px] text-white/25">{{ relTime(room.last_at || "") }}</span>
          </div>
          <p class="mt-1 truncate text-xs text-white/35">
            {{ room.last_text ? `${room.last_user || ""}：${room.last_text}` : room.last_image ? "[图片]" : "还没有消息" }}
          </p>
        </div>
      </button>
    </div>
  </div>
</template>
