<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import { api } from "@/lib/api";
import { useAuth } from "@/stores/auth";
import { useSiteContent } from "@/stores/site";
import Modal from "@/components/Modal.vue";
import FeedView from "./FeedView.vue";
import NotificationsView from "./NotificationsView.vue";
import ProfileView from "./ProfileView.vue";
import RoomChat from "./RoomChat.vue";
import RoomsView from "./RoomsView.vue";
import {
  Avatar,
  BTN_GHOST,
  BTN_PRIMARY,
  CARD,
  INPUT,
  PresenceDot,
  presenceLabel,
  type CommunityLimits,
  type CommunityView,
  type Presence,
  type PresenceStatus,
  type RoomSummary,
} from "./shared";

const NAV: { key: CommunityView; label: string; desc: string }[] = [
  { key: "feed", label: "社区动态", desc: "发帖 · 讨论" },
  { key: "notifications", label: "通知", desc: "回复 · 点赞" },
  { key: "community", label: "社区群", desc: "全员频道" },
  { key: "dms", label: "私信", desc: "好友一对聊" },
  { key: "groups", label: "群聊", desc: "自建群组" },
  { key: "friends", label: "好友", desc: "添加 · 备注" },
];

const STATUS_OPTIONS: [PresenceStatus, string, string][] = [
  ["online", "在线", "正常接收消息"],
  ["away", "离开", "暂时不在"],
  ["busy", "忙碌", "请勿打扰"],
  ["invisible", "隐身", "显示为离线"],
];

const MODAL_PANEL =
  "relative w-full max-w-lg rounded-2xl border border-white/10 bg-[#101a2c] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.3),0_24px_48px_rgba(0,0,0,0.45)]";

const { state: authState, refresh } = useAuth();
const siteContent = useSiteContent();

const user = computed(() => authState.user);
const loading = computed(() => authState.loading);
const bgImage = computed(() => siteContent.community.bg_image || siteContent.hero.bg_image);
const bgStyle = computed(() => ({ backgroundImage: `url('${bgImage.value}')` }));

const view = ref<CommunityView>("feed");
const active = ref<{ view: "dms" | "groups"; id: number; name: string } | null>(null);
const limits = ref<CommunityLimits | null>(null);
const unread = ref({ community: 0, dm: 0, group: 0, total: 0 });
const notifUnread = ref(0);
const profileId = ref<number | null>(null);
const uploading = ref(false);
const presence = ref<Presence | null>(null);
const statusOpen = ref(false);
const statusDraft = ref<PresenceStatus>("online");
const statusText = ref("");
const avatarInput = ref<HTMLInputElement | null>(null);

// 在线心跳：25 秒一次，页面隐藏时暂停；90 秒无心跳即视为离线
watch(
  user,
  (u, _prev, onCleanup) => {
    if (!u) {
      presence.value = null;
      return;
    }
    let alive = true;
    const beat = async () => {
      try {
        const p = await api<Presence>("/presence/heartbeat", { method: "POST" });
        if (alive) presence.value = p;
      } catch {
        /* 心跳失败不打扰 */
      }
    };
    void beat();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void beat();
    }, 25000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void beat();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    onCleanup(() => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    });
  },
  { immediate: true },
);

function openStatus() {
  statusDraft.value = presence.value?.status || "online";
  statusText.value = presence.value?.text || "";
  statusOpen.value = true;
}

async function saveStatus() {
  try {
    const p = await api<Presence>("/presence/status", {
      method: "POST",
      body: JSON.stringify({ status: statusDraft.value, text: statusText.value.trim() }),
    });
    presence.value = p;
    statusOpen.value = false;
  } catch {
    /* 保存失败保持面板，用户可重试 */
  }
}

onMounted(() => {
  api<CommunityLimits>("/chat/limits")
    .then((v) => {
      limits.value = v;
    })
    .catch(() => undefined);

  const sp = new URLSearchParams(window.location.search);
  const v = sp.get("view");
  if (v && NAV.some((n) => n.key === v)) view.value = v as CommunityView;
  const uid = Number(sp.get("user")) || 0;
  if (uid > 0) profileId.value = uid;
});

async function loadUnread() {
  if (!user.value) {
    unread.value = { community: 0, dm: 0, group: 0, total: 0 };
    return;
  }
  try {
    const data = await api<{ rooms: RoomSummary[] }>("/chat/rooms");
    const next = { community: 0, dm: 0, group: 0, total: 0 };
    for (const r of data.rooms) {
      const n = Number(r.unread) || 0;
      if (r.kind === "community") next.community += n;
      else if (r.kind === "group") next.group += n;
      else next.dm += n;
      next.total += n;
    }
    unread.value = next;
  } catch {
    /* 未读统计失败不打扰 */
  }
}

watch(
  [user, view, active],
  (_v, _o, onCleanup) => {
    void loadUnread();
    if (!user.value) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadUnread();
    }, 10000);
    onCleanup(() => window.clearInterval(timer));
  },
  { immediate: true },
);

async function loadNotifUnread() {
  if (!user.value) {
    notifUnread.value = 0;
    return;
  }
  try {
    const data = await api<{ unread: number }>("/forum/notifications/unread");
    notifUnread.value = Number(data.unread) || 0;
  } catch {
    /* 通知统计失败不打扰 */
  }
}

watch(
  user,
  (_u, _o, onCleanup) => {
    void loadNotifUnread();
    if (!user.value) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadNotifUnread();
    }, 20000);
    onCleanup(() => window.clearInterval(timer));
  },
  { immediate: true },
);

function needLogin() {
  window.location.href = "/login";
}

async function changeAvatar(file: File) {
  if (!user.value) return;
  uploading.value = true;
  try {
    const fd = new FormData();
    fd.append("file", file);
    const { url } = await api<{ url: string }>("/upload/avatar", { method: "POST", body: fd });
    const u = user.value;
    await api("/user/profile", {
      method: "POST",
      body: JSON.stringify({
        bio: u.bio || "",
        avatar: url,
        qq: u.qq || "",
        discord: u.discord || "",
        mc_username: u.mc_username || "",
      }),
    });
    await refresh();
  } catch {
    /* 失败时保持原头像 */
  } finally {
    uploading.value = false;
  }
}

function onAvatarChange(e: Event) {
  const input = e.target as HTMLInputElement;
  const f = input.files?.[0];
  if (f) void changeAvatar(f);
  input.value = "";
}

function switchView(v: CommunityView) {
  view.value = v;
  active.value = null;
  profileId.value = null;
  try {
    const url = new URL(window.location.href);
    url.searchParams.set("view", v);
    url.searchParams.delete("user");
    window.history.replaceState(null, "", url.toString());
  } catch {
    /* 忽略历史记录写入失败 */
  }
}

function openProfile(id: number) {
  profileId.value = id;
  active.value = null;
  try {
    const url = new URL(window.location.href);
    url.searchParams.set("user", String(id));
    window.history.replaceState(null, "", url.toString());
  } catch {
    /* 忽略 */
  }
}

function closeProfile() {
  profileId.value = null;
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete("user");
    window.history.replaceState(null, "", url.toString());
  } catch {
    /* 忽略 */
  }
}

function openPost(id: number) {
  profileId.value = null;
  view.value = "feed";
  active.value = null;
  try {
    const url = new URL(window.location.href);
    url.searchParams.set("view", "feed");
    url.searchParams.set("post", String(id));
    url.searchParams.delete("user");
    window.history.replaceState(null, "", url.toString());
  } catch {
    /* 忽略 */
  }
}

function openRoom(id: number, name: string) {
  if (view.value === "dms" || view.value === "groups") active.value = { view: view.value, id, name };
}

function badgeOf(key: CommunityView) {
  if (key === "notifications") return notifUnread.value;
  if (key === "community") return unread.value.community;
  if (key === "dms") return unread.value.dm;
  if (key === "groups") return unread.value.group;
  return 0;
}

function closeActiveRoom() {
  active.value = null;
  void loadUnread();
}
</script>

<template>
  <div v-if="loading && !user" class="flex min-h-screen items-center justify-center bg-[#0b1220] text-sm text-white/40">
    <span class="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-emerald-400" />
    正在进入社区…
  </div>

  <div v-else class="relative min-h-screen bg-[#0b1220] text-white">
    <div v-if="bgImage" class="pointer-events-none fixed inset-0 bg-cover bg-center bg-no-repeat opacity-90" :style="bgStyle" aria-hidden="true" />
    <div class="pointer-events-none fixed inset-0 bg-[#0b1220]/75" aria-hidden="true" />

    <header class="sticky top-0 z-40 border-b border-white/10 bg-[#0b1220]/95">
      <div class="relative mx-auto flex h-16 w-full max-w-[1320px] items-center gap-3 px-4 md:px-6">
        <RouterLink to="/" class="flex items-center gap-2">
          <div class="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-sm font-black text-[#04120c]">
            西
          </div>
          <div class="leading-tight">
            <p class="text-[15px] font-extrabold tracking-tight text-white">西域社区</p>
            <p class="hidden text-[9px] tracking-[0.22em] text-emerald-300/60 sm:block">WESTWORLD COMMUNITY</p>
          </div>
        </RouterLink>

        <div class="ml-auto flex items-center gap-2">
          <RouterLink to="/" :class="`${BTN_GHOST} hidden !px-3 !py-2 !text-xs sm:inline-flex`">返回官网</RouterLink>
          <RouterLink
            v-if="user"
            to="/user"
            class="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.05] px-2 py-2 transition hover:bg-white/10"
          >
            <Avatar :src="user.avatar" :name="user.username" :size="26" />
            <span class="hidden max-w-[110px] truncate text-xs font-semibold text-white/75 sm:block">{{ user.username }}</span>
          </RouterLink>
          <RouterLink v-else to="/login" :class="BTN_PRIMARY">登录 / 注册</RouterLink>
        </div>
      </div>
    </header>

    <div class="relative mx-auto flex w-full max-w-[1320px] gap-6 px-4 py-6 md:px-6">
      <aside class="hidden w-[230px] shrink-0 lg:block">
        <nav :class="`${CARD} flex flex-col gap-1 p-2`">
          <button
            v-for="item in NAV"
            :key="item.key"
            :class="`flex items-center gap-3 rounded-xl px-3 py-3 text-left transition ${
              view === item.key ? 'bg-emerald-500/15 text-emerald-300' : 'text-white/50 hover:bg-white/[0.05] hover:text-white/80'
            }`"
            @click="switchView(item.key)"
          >
            <span :class="view === item.key ? 'text-emerald-300' : 'text-white/35'">
              <svg v-if="item.key === 'feed'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="h-[18px] w-[18px]">
                <rect x="4" y="4" width="16" height="16" rx="2" />
                <path d="M8 9h8M8 13h8M8 17h5" stroke-linecap="round" />
              </svg>
              <svg v-else-if="item.key === 'notifications'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="h-[18px] w-[18px]">
                <path d="M6 9a6 6 0 1112 0c0 4 1.5 5.5 2 6H4c.5-.5 2-2 2-6z" stroke-linejoin="round" />
                <path d="M10 19a2 2 0 004 0" stroke-linecap="round" />
              </svg>
              <svg v-else-if="item.key === 'community'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="h-[18px] w-[18px]">
                <circle cx="9" cy="8" r="3" />
                <path d="M3.5 19a5.5 5.5 0 0111 0" stroke-linecap="round" />
                <circle cx="17" cy="9" r="2.2" />
                <path d="M15.5 13.5A4.5 4.5 0 0121 18" stroke-linecap="round" />
              </svg>
              <svg v-else-if="item.key === 'dms'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="h-[18px] w-[18px]">
                <path d="M5 6h14a1 1 0 011 1v9a1 1 0 01-1 1h-8l-4 3v-3H5a1 1 0 01-1-1V7a1 1 0 011-1z" stroke-linejoin="round" />
                <path d="M8 10h8M8 13h5" stroke-linecap="round" />
              </svg>
              <svg v-else-if="item.key === 'groups'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="h-[18px] w-[18px]">
                <rect x="4" y="6" width="16" height="13" rx="2" />
                <path d="M9 6V4M15 6V4" stroke-linecap="round" />
                <path d="M8 11h3v3H8zM14 11h2M14 15h2" stroke-linecap="round" />
              </svg>
              <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="h-[18px] w-[18px]">
                <circle cx="10" cy="8" r="3.2" />
                <path d="M4 19a6 6 0 0112 0" stroke-linecap="round" />
                <path d="M18 8v6M15 11h6" stroke-linecap="round" />
              </svg>
            </span>
            <span class="flex-1">
              <span class="block text-sm font-semibold">{{ item.label }}</span>
              <span class="block text-[10px] text-white/25">{{ item.desc }}</span>
            </span>
            <span
              v-if="badgeOf(item.key) > 0"
              class="rounded-lg bg-emerald-500 px-2 py-1 text-[10px] font-bold text-[#04120c] tabular-nums"
            >
              {{ badgeOf(item.key) > 99 ? "99+" : badgeOf(item.key) }}
            </span>
          </button>
        </nav>

        <div v-if="user" :class="`${CARD} mt-4 p-4`">
          <div class="flex items-center gap-3">
            <button
              class="group relative overflow-hidden rounded-xl"
              title="点击更换头像"
              @click="avatarInput?.click()"
            >
              <Avatar :src="user.avatar" :name="user.username" :size="46" />
              <span class="absolute inset-0 flex items-center justify-center bg-black/55 text-[10px] font-semibold text-white opacity-0 transition group-hover:opacity-100">
                {{ uploading ? "上传中" : "更换" }}
              </span>
            </button>
            <input
              ref="avatarInput"
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              class="hidden"
              @change="onAvatarChange"
            />
            <div class="min-w-0">
              <p class="truncate text-sm font-bold text-white/85">{{ user.username }}</p>
              <p class="text-[10px] text-white/30">{{ user.role === "admin" ? "社区管理员" : "社区成员" }}</p>
              <button
                class="mt-1 flex max-w-full items-center gap-2 text-[10px] text-white/35 transition hover:text-white/70"
                title="设置在线状态"
                @click="openStatus"
              >
                <PresenceDot :presence="presence" :size="6" />
                <span class="truncate">
                  {{ presenceLabel(presence) }}
                  {{ presence?.text ? ` · ${presence.text}` : " · 设置状态" }}
                </span>
              </button>
            </div>
          </div>
          <div class="mt-3 flex flex-col gap-2">
            <RouterLink
              to="/user"
              class="flex items-center justify-between rounded-lg border border-white/5 bg-white/[0.03] px-3 py-2 text-[11px] text-white/50 transition hover:bg-white/[0.07] hover:text-white"
            >
              个人中心
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-white/20" aria-hidden="true">
                <path d="m9 18 6-6-6-6" />
              </svg>
            </RouterLink>
            <button
              class="flex items-center justify-between rounded-lg border border-white/5 bg-white/[0.03] px-3 py-2 text-[11px] text-white/50 transition hover:bg-white/[0.07] hover:text-white"
              @click="openProfile(user.id)"
            >
              我的主页
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-white/20" aria-hidden="true">
                <path d="m9 18 6-6-6-6" />
              </svg>
            </button>
            <button
              class="flex items-center justify-between rounded-lg border border-white/5 bg-white/[0.03] px-3 py-2 text-[11px] text-white/50 transition hover:bg-white/[0.07] hover:text-white"
              @click="avatarInput?.click()"
            >
              更换头像
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-white/20" aria-hidden="true">
                <path d="m9 18 6-6-6-6" />
              </svg>
            </button>
          </div>
        </div>
        <div v-else :class="`${CARD} mt-4 p-4`">
          <p class="text-xs font-semibold text-white/70">游客模式</p>
          <p class="mt-1 text-[11px] leading-relaxed text-white/35">登录后可发帖、加入社区群与好友私信。</p>
          <RouterLink to="/login" :class="`${BTN_PRIMARY} mt-3 w-full`">登录 / 注册</RouterLink>
        </div>

        <div :class="`${CARD} mt-4 p-4`">
          <p class="text-[11px] font-semibold text-white/50">社区提示</p>
          <p class="mt-1 text-[10px] leading-relaxed text-white/25">文明交流，禁止刷屏与广告。违规内容会被管理员撤回或删除。</p>
        </div>
      </aside>

      <main class="min-w-0 flex-1">
        <div class="mb-4 flex gap-2 overflow-x-auto pb-1 lg:hidden">
          <button
            v-for="item in NAV"
            :key="item.key"
            :class="`relative shrink-0 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              view === item.key
                ? 'border-emerald-400/30 bg-emerald-500/15 text-emerald-300'
                : 'border-white/10 bg-white/[0.04] text-white/45'
            }`"
            @click="switchView(item.key)"
          >
            {{ item.label }}
            <span
              v-if="badgeOf(item.key) > 0"
              class="ml-1 rounded-lg bg-emerald-500 px-1 py-1 text-[9px] font-bold text-[#04120c] tabular-nums"
            >
              {{ badgeOf(item.key) > 99 ? "99+" : badgeOf(item.key) }}
            </span>
          </button>
        </div>

        <ProfileView
          v-if="profileId"
          :user-id="profileId"
          :me="user"
          @back="closeProfile"
          @open-post="openPost"
        />

        <FeedView
          v-else-if="view === 'feed'"
          :me="user"
          @need-login="needLogin"
          @open-user="openProfile"
        />

        <div v-else-if="!user" :class="`${CARD} flex flex-col items-center justify-center gap-3 px-6 py-16 text-center`">
          <div class="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-xl font-black text-[#04120c]">
            西
          </div>
          <h2 class="text-lg font-extrabold text-white">加入西域社区</h2>
          <p class="max-w-sm text-xs leading-relaxed text-white/40">登录后即可发布动态、加入社区群、添加好友、创建群聊并互发私信。</p>
          <div class="mt-1 flex gap-2">
            <RouterLink to="/login" :class="BTN_PRIMARY">登录</RouterLink>
            <RouterLink to="/login" :class="BTN_GHOST">注册账号</RouterLink>
          </div>
        </div>

        <NotificationsView
          v-else-if="view === 'notifications'"
          @open-post="openPost"
          @read="notifUnread = 0"
        />

        <RoomChat
          v-else-if="view === 'community'"
          :room-id="1"
          :me="user"
          fallback-name="社区群"
        />

        <RoomsView
          v-else-if="view === 'friends'"
          mode="friends"
          :me="user"
          :limits="limits"
          @open-room="openRoom"
          @go-friends="switchView('dms')"
        />

        <RoomChat
          v-else-if="active && active.view === view"
          :room-id="active.id"
          :me="user"
          :fallback-name="active.name"
          :on-back="closeActiveRoom"
        />

        <RoomsView
          v-else
          :mode="view"
          :me="user"
          :limits="limits"
          @open-room="openRoom"
          @go-friends="switchView('friends')"
        />
      </main>
    </div>

    <Modal
      :open="statusOpen"
      :on-close="() => (statusOpen = false)"
      overlay-class-name="z-[70] bg-black/65"
      :panel-class-name="MODAL_PANEL"
      label="设置在线状态"
    >
      <div class="mb-4 flex items-center justify-between">
        <h3 class="text-base font-bold text-white">设置在线状态</h3>
        <button
          class="rounded-lg p-2 text-white/40 transition hover:bg-white/10 hover:text-white"
          @click="statusOpen = false"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="h-4 w-4">
            <path d="M6 6l12 12M18 6L6 18" stroke-linecap="round" />
          </svg>
        </button>
      </div>
      <div class="flex flex-col gap-3">
        <div class="grid grid-cols-2 gap-2">
          <button
            v-for="[key, label, desc] in STATUS_OPTIONS"
            :key="key"
            :class="`rounded-xl border px-3 py-2 text-left transition ${
              statusDraft === key
                ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                : 'border-white/10 bg-white/[0.03] text-white/55 hover:bg-white/[0.06]'
            }`"
            @click="statusDraft = key"
          >
            <span class="block text-xs font-semibold">{{ label }}</span>
            <span class="block text-[10px] text-white/30">{{ desc }}</span>
          </button>
        </div>
        <div>
          <p class="mb-2 text-[11px] text-white/40">状态文案（好友与群成员可见）</p>
          <input
            v-model="statusText"
            :class="INPUT"
            maxlength="30"
            placeholder="例如：在肝建筑 / 挂机中 / 晚上开黑"
          />
        </div>
        <p class="text-[10px] text-white/25">在线状态每 25 秒自动刷新；连续 90 秒没有心跳会显示为离线。</p>
        <div class="flex justify-end gap-2">
          <button :class="BTN_GHOST" @click="statusOpen = false">取消</button>
          <button :class="BTN_PRIMARY" @click="saveStatus()">保存</button>
        </div>
      </div>
    </Modal>
  </div>
</template>
