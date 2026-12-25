<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import { api } from "@/lib/api";
import { useAuth } from "@/stores/auth";
import { useSiteContent } from "@/stores/site";
import CommunityModal from "@/components/community/CommunityModal.vue";
import FeedView from "./FeedView.vue";
import NotificationsView from "./NotificationsView.vue";
import ProfileView from "./ProfileView.vue";
import MessagesView from "./MessagesView.vue";
import SiteMark from "./SiteMark.vue";
import NavGlyph from "./NavGlyph.vue";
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
  { key: "messages", label: "消息", desc: "社区群 · 群聊 · 私信" },
  { key: "notifications", label: "通知", desc: "回复 · 点赞" },
];

const STATUS_OPTIONS: [PresenceStatus, string, string][] = [
  ["online", "在线", "正常接收消息"],
  ["away", "离开", "暂时不在"],
  ["busy", "忙碌", "请勿打扰"],
  ["invisible", "隐身", "显示为离线"],
];


const { state: authState, refresh } = useAuth();
const siteContent = useSiteContent();

const user = computed(() => authState.user);
const loading = computed(() => authState.loading);
const bgImage = computed(() => siteContent.community.bg_image || siteContent.hero.bg_image);
const bgStyle = computed(() => ({ backgroundImage: `url('${bgImage.value}')` }));

const view = ref<CommunityView>("feed");
const messagesTab = ref<"rooms" | "friends">("rooms");
const initialRoomId = ref(0);
const chatOpen = ref(false);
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

const srv = ref<{ status: string; players_online: number; max_players: number; players?: string[] } | null>(null);
let srvTimer: number | undefined;

onMounted(() => {
  const loadSrv = () => {
    api<Array<{ status: string; players_online: number; max_players: number; players?: string[] }>>("/monitor/status")
      .then((list) => {
        srv.value = Array.isArray(list) && list.length ? list[0] : null;
      })
      .catch(() => undefined);
  };
  void loadSrv();
  srvTimer = window.setInterval(loadSrv, 60000);

  api<CommunityLimits>("/chat/limits")
    .then((v) => {
      limits.value = v;
    })
    .catch(() => undefined);

  const sp = new URLSearchParams(window.location.search);
  const v = sp.get("view") || "";
  if (v === "friends") {
    view.value = "messages";
    messagesTab.value = "friends";
  } else if (v === "community" || v === "dms" || v === "groups") {
    view.value = "messages";
  } else if (NAV.some((n) => n.key === v)) {
    view.value = v as CommunityView;
  }
  const room = Number(sp.get("room")) || 0;
  if (room > 0) {
    initialRoomId.value = room;
    view.value = "messages";
  }
  if (sp.get("tab") === "friends") {
    view.value = "messages";
    messagesTab.value = "friends";
  }
  const uid = Number(sp.get("user")) || 0;
  if (uid > 0) profileId.value = uid;
});

onBeforeUnmount(() => {
  window.clearInterval(srvTimer);
});

// 顶栏标题显示未读数，切到其他页面时由路由恢复
watch([unread, notifUnread], () => {
  const n = unread.value.total + notifUnread.value;
  document.title = n > 0 ? `(${n}) 西域社区` : "西域社区";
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
  [user, view, chatOpen],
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
  chatOpen.value = false;
  profileId.value = null;
  if (v !== "messages") messagesTab.value = "rooms";
  try {
    const url = new URL(window.location.href);
    url.searchParams.set("view", v);
    url.searchParams.delete("user");
    url.searchParams.delete("room");
    url.searchParams.delete("tab");
    window.history.replaceState(null, "", url.toString());
  } catch {
    /* 忽略历史记录写入失败 */
  }
}

function openProfile(id: number) {
  profileId.value = id;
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
  chatOpen.value = false;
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

function badgeOf(key: CommunityView) {
  if (key === "notifications") return notifUnread.value;
  if (key === "messages") return unread.value.total;
  return 0;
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
      <div class="relative mx-auto flex h-16 w-full max-w-[1320px] items-center gap-3 px-[clamp(12px,3vw,24px)]">
        <RouterLink to="/" class="flex items-center gap-2">
          <SiteMark :size="36" />
          <div class="leading-tight">
            <p class="text-[15px] font-extrabold tracking-tight text-white">西域社区</p>
            <p class="hidden text-[9px] tracking-[0.22em] text-emerald-300/60 sm:block">WESTWORLD COMMUNITY</p>
          </div>
        </RouterLink>

        <div class="ml-auto flex items-center gap-2">
          <span
            v-if="srv"
            class="hidden items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.05] px-2 py-1 text-[10px] font-semibold tabular-nums text-white/60 min-[360px]:inline-flex"
            :title="srv.status === 'online' ? (srv.players?.length ? `在线：${srv.players.join('、')}` : '服务器在线人数（未开放 query 查询，暂无名单）') : '服务器当前离线'"
          >
            <span :class="`h-1.5 w-1.5 rounded-full ${srv.status === 'online' ? 'bg-emerald-400' : 'bg-white/30'}`" />
            <template v-if="srv.status === 'online'">
              {{ srv.players_online }}{{ srv.max_players ? ` / ${srv.max_players}` : "" }} 在线
            </template>
            <template v-else>离线</template>
          </span>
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

    <div :class="`relative mx-auto flex w-full max-w-[1320px] gap-6 px-[clamp(12px,3vw,24px)] pt-6 lg:pb-6 ${chatOpen ? 'pb-6' : 'pb-24 md:pb-32'}`">
      <aside class="hidden w-[clamp(200px,17vw,240px)] shrink-0 lg:block">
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
              <NavGlyph :name="item.key" :size="18" />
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
            <RouterLink
              to="/user/forum"
              class="flex items-center justify-between rounded-lg border border-white/5 bg-white/[0.03] px-3 py-2 text-[11px] text-white/50 transition hover:bg-white/[0.07] hover:text-white"
            >
              我的帖子
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-white/20" aria-hidden="true">
                <path d="m9 18 6-6-6-6" />
              </svg>
            </RouterLink>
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
          <SiteMark :size="56" />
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

        <MessagesView
          v-else-if="view === 'messages'"
          :me="user"
          :limits="limits"
          :initial-tab="messagesTab"
          :initial-room-id="initialRoomId"
          @chat-open="chatOpen = $event"
        />
      </main>
    </div>

    <nav
      v-if="!chatOpen"
      class="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#0b1220]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:inset-x-4 md:bottom-4 md:rounded-2xl md:border md:pb-0 md:shadow-[0_16px_40px_rgba(0,0,0,0.45)] lg:hidden"
      aria-label="社区导航"
    >
      <div class="mx-auto flex max-w-[1320px] items-stretch">
        <button
          v-for="item in NAV"
          :key="item.key"
          :class="`relative flex flex-1 flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-semibold leading-none transition active:bg-white/5 md:gap-1.5 md:py-3 md:text-[12px] ${
            view === item.key ? 'text-emerald-300' : 'text-white/40'
          }`"
          @click="switchView(item.key)"
        >
          <span class="relative [&>svg]:h-[22px] [&>svg]:w-[22px] md:[&>svg]:h-6 md:[&>svg]:w-6">
            <NavGlyph :name="item.key" :size="20" />
            <span
              v-if="badgeOf(item.key) > 0"
              class="absolute -right-2 -top-1.5 min-w-[15px] rounded-md bg-emerald-500 px-1 text-center text-[9px] font-bold leading-4 text-[#04120c] tabular-nums"
            >
              {{ badgeOf(item.key) > 99 ? "99+" : badgeOf(item.key) }}
            </span>
          </span>
          <span>{{ item.label }}</span>
        </button>
      </div>
    </nav>

    <CommunityModal
      :open="statusOpen"
      :on-close="() => (statusOpen = false)"
      size="lg"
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
    </CommunityModal>
  </div>
</template>
