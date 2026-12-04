<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref, watch, watchEffect, type Component } from "vue";
import { useRoute } from "vue-router";
import { ChartLineIcon } from "@animateicons/vue/lucide/chart-line";
import { DatabaseBackupIcon } from "@animateicons/vue/lucide/database-backup";
import { MegaphoneIcon } from "@animateicons/vue/lucide/megaphone";
import { MessageCircleIcon } from "@animateicons/vue/lucide/message-circle";
import { CloudIcon } from "@animateicons/vue/lucide/cloud";
import { TicketIcon } from "@animateicons/vue/lucide/ticket";
import { FileTextIcon } from "@animateicons/vue/lucide/file-text";
import { SquarePenIcon } from "@animateicons/vue/lucide/square-pen";
import { MessagesSquareIcon } from "@animateicons/vue/lucide/messages-square";
import { UsersIcon } from "@animateicons/vue/lucide/users";
import { HistoryIcon } from "@animateicons/vue/lucide/history";
import { HouseIcon } from "@animateicons/vue/lucide/house";
import { NetworkIcon } from "@animateicons/vue/lucide/network";
import { ImageIcon } from "@animateicons/vue/lucide/image";
import { InfoIcon } from "@animateicons/vue/lucide/info";
import { LanguagesIcon } from "@animateicons/vue/lucide/languages";
import { MailIcon } from "@animateicons/vue/lucide/mail";
import { ActivityIcon } from "@animateicons/vue/lucide/activity";
import { PaletteIcon } from "@animateicons/vue/lucide/palette";
import { CreditCardIcon } from "@animateicons/vue/lucide/credit-card";
import { UserIcon } from "@animateicons/vue/lucide/user";
import { FlagIcon } from "@animateicons/vue/lucide/flag";
import { SettingsIcon } from "@animateicons/vue/lucide/settings";
import { ShieldIcon } from "@animateicons/vue/lucide/shield";
import { ShoppingCartIcon } from "@animateicons/vue/lucide/shopping-cart";
import { BotIcon } from "@animateicons/vue/lucide/bot";
import { SparklesIcon } from "@animateicons/vue/lucide/sparkles";
import { StoreIcon } from "@animateicons/vue/lucide/store";
import { SlidersHorizontalIcon } from "@animateicons/vue/lucide/sliders-horizontal";
import { PackageIcon } from "@animateicons/vue/lucide/package";
import { LockIcon } from "@animateicons/vue/lucide/lock";
import { BellIcon } from "@animateicons/vue/lucide/bell";
import { ReceiptTextIcon } from "@animateicons/vue/lucide/receipt-text";

interface ShellLinkItem {
  label: string;
  icon?: string;
  href: string;
  badge?: number;
}

interface ShellGroupItem {
  label: string;
  icon?: string;
  children: { href: string; label: string; icon?: string; badge?: number }[];
}

type ShellItem = ShellLinkItem | ShellGroupItem;

interface AdminStyle {
  sidebarCollapsed?: boolean;
  theme?: "light" | "dark" | "system";
  accent?: string;
}

interface AppearancePrefs {
  theme?: "light" | "dark" | "system";
}

const props = defineProps<{
  items: ShellItem[];
  base: string;
  homeTitle: string;
  userRole?: string;
}>();

const APPEARANCE_KEY = "site_appearance_v1";
const SIDEBAR_KEY = "sidebar_collapsed_v1";

function readAppearance(): AppearancePrefs {
  try {
    return (JSON.parse(localStorage.getItem(APPEARANCE_KEY) || "null") as AppearancePrefs | null) ?? {};
  } catch {
    return {};
  }
}

function saveAppearance(p: AppearancePrefs) {
  try {
    localStorage.setItem(APPEARANCE_KEY, JSON.stringify(p));
  } catch {
    /* 忽略 */
  }
}

function readCollapsed(): boolean | null {
  try {
    const v = localStorage.getItem(SIDEBAR_KEY);
    return v === "1" ? true : v === "0" ? false : null;
  } catch {
    return null;
  }
}

function saveCollapsed(v: boolean) {
  try {
    localStorage.setItem(SIDEBAR_KEY, v ? "1" : "0");
  } catch {
    /* 忽略 */
  }
}

function systemDark(): boolean {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function applyAppearance(prefs: AppearancePrefs, adminTheme?: string): () => void {
  const root = document.documentElement;
  const theme = prefs.theme ?? adminTheme;
  root.setAttribute("data-theme", theme === "dark" || theme === "light" ? theme : systemDark() ? "dark" : "light");

  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const onChange = () => {
    if (!theme || theme === "system") {
      root.setAttribute("data-theme", systemDark() ? "dark" : "light");
    }
  };
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function applyFullAppearance(prefs: AppearancePrefs, style: AdminStyle): (() => void) | undefined {
  const root = document.documentElement;
  const cleanup = applyAppearance(prefs, style.theme);
  if (style.accent) {
    root.style.setProperty("--green", style.accent);
  } else {
    root.style.removeProperty("--green");
  }
  return cleanup;
}


const ANIMATED_ICONS: Record<string, Component> = {
  analytics: ChartLineIcon,
  backup: DatabaseBackupIcon,
  campaign: MegaphoneIcon,
  chat: MessageCircleIcon,
  cloud: CloudIcon,
  confirmation_number: TicketIcon,
  description: FileTextIcon,
  edit_note: SquarePenIcon,
  forum: MessagesSquareIcon,
  group: UsersIcon,
  history: HistoryIcon,
  home: HouseIcon,
  hub: NetworkIcon,
  image: ImageIcon,
  info: InfoIcon,
  language: LanguagesIcon,
  mail: MailIcon,
  monitoring: ActivityIcon,
  palette: PaletteIcon,
  payments: CreditCardIcon,
  person: UserIcon,
  report: FlagIcon,
  settings: SettingsIcon,
  shield: ShieldIcon,
  shopping_cart: ShoppingCartIcon,
  smart_toy: BotIcon,
  stars: SparklesIcon,
  storefront: StoreIcon,
  tune: SlidersHorizontalIcon,
  inventory_2: PackageIcon,
  lock: LockIcon,
  notifications: BellIcon,
  receipt_long: ReceiptTextIcon,
};

const route = useRoute();
const open = ref(false);
const collapsed = ref(false);
const booted = ref(false);
const prefs = reactive<AppearancePrefs>({ ...readAppearance() });
const adminStyle = ref<AdminStyle>({});
const groups = reactive<Record<string, boolean>>({});

if (window.innerWidth > 768) {
  const storedCollapsed = readCollapsed();
  if (storedCollapsed !== null) collapsed.value = storedCollapsed;
}

watch(
  () => route.path,
  () => {
    open.value = false;
  },
);

watch(open, (v) => {
  document.body.classList.toggle("sidebar-open", v);
});

watchEffect(() => {
  applyFullAppearance({ ...readAppearance(), ...prefs }, adminStyle.value);
});

let bootTimer = 0;
let adminStyleCached = false;

onMounted(() => {
  bootTimer = window.setTimeout(() => (booted.value = true), 320);
  try {
    const cached = localStorage.getItem("admin_style_v1");
    if (cached) {
      const parsed = JSON.parse(cached) as AdminStyle;
      adminStyle.value = parsed;
      adminStyleCached = true;
      if (readCollapsed() === null && typeof parsed.sidebarCollapsed === "boolean" && window.innerWidth > 768) {
        collapsed.value = parsed.sidebarCollapsed;
      }
    }
  } catch {
    /* 缓存损坏，忽略 */
  }
  void (async () => {
    try {
      const res = await fetch("/api/admin/settings");
      const body = (await res.json()) as { code: number; data?: { key: string; value: string }[] };
      if (body.code !== 0 || !Array.isArray(body.data)) return;
      const row = body.data.find((s) => s.key === "admin_style");
      if (!row?.value) return;
      const parsed = JSON.parse(row.value) as AdminStyle;
      adminStyle.value = parsed;
      try {
        localStorage.setItem("admin_style_v1", row.value);
      } catch {
        /* 忽略 */
      }
      if (readCollapsed() === null && typeof parsed.sidebarCollapsed === "boolean" && window.innerWidth > 768) {
        collapsed.value = parsed.sidebarCollapsed;
      }
    } catch {
      /* 读取失败时保持缓存值 */
    }
  })();
  window.addEventListener("resize", onResize);
});

onBeforeUnmount(() => {
  window.clearTimeout(bootTimer);
  window.removeEventListener("resize", onResize);
  document.body.classList.remove("sidebar-open");
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.style.removeProperty("--green");
});

function onResize() {
  if (window.innerWidth <= 768) {
    collapsed.value = false;
  } else {
    const stored = readCollapsed();
    if (stored !== null) collapsed.value = stored;
    else if (typeof adminStyle.value.sidebarCollapsed === "boolean") collapsed.value = adminStyle.value.sidebarCollapsed;
  }
}

function toggleCollapsed() {
  if (window.innerWidth <= 768) return;
  collapsed.value = !collapsed.value;
  saveCollapsed(collapsed.value);
}

function toggleGroup(label: string) {
  if (collapsed.value && window.innerWidth > 768) {
    collapsed.value = false;
    saveCollapsed(false);
    groups[label] = true;
    return;
  }
  groups[label] = !groups[label];
}

function groupOpen(label: string, children: { href: string }[]) {
  return !!groups[label] || children.some((s) => isActive(s.href));
}

function isActive(href: string) {
  return href === props.base ? route.path === props.base : route.path.startsWith(href);
}

function updatePrefs(patch: Partial<AppearancePrefs>) {
  Object.assign(prefs, patch);
  saveAppearance({ ...prefs });
}

function onMenuButton() {
  if (window.innerWidth <= 768) open.value = !open.value;
  else toggleCollapsed();
}

function itemKey(it: ShellItem) {
  return "children" in it ? `group:${it.label}` : `link:${it.href}`;
}

const isUser = props.base === "/user";
void adminStyleCached;
</script>

<template>
  <div
    :class="[isUser ? 'user-container' : 'admin-shell', { 'sidebar-collapsed': collapsed, 'shell-init': !booted }]"
  >
    <div class="mobile-topbar">
      <button type="button" class="mobile-menu-btn" aria-label="菜单" @click="onMenuButton">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
          <path d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>
      <span class="mobile-topbar-title">{{ homeTitle }}</span>

      <div class="topbar-quick">
        <RouterLink to="/" class="topbar-quick-btn" title="返回首页">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M3 10l9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-9z" />
            <path d="M9 21v-8h6v8" />
          </svg>
          <span>首页</span>
        </RouterLink>
        <RouterLink v-if="base !== '/user'" to="/user" class="topbar-quick-btn" title="进入用户中心">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
            <circle cx="12" cy="7" r="4" />
          </svg>
          <span>用户中心</span>
        </RouterLink>
        <RouterLink v-if="userRole === 'admin' && base !== '/admin'" to="/admin" class="topbar-quick-btn" title="进入管理后台">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          </svg>
          <span>管理后台</span>
        </RouterLink>
      </div>
    </div>

    <div v-if="open" :class="isUser ? 'sidebar-overlay show' : 'admin-sidebar-overlay show'" @click="open = false" />

    <aside :id="'sidebar'" :class="[isUser ? 'user-sidebar' : 'sidebar', { collapsed, open: open && isUser, active: open && !isUser }]">
      <div class="sidebar-header">
        <div class="sidebar-logo">
          <svg class="sidebar-logo-mark" viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
            <rect x="3" y="3" width="18" height="18" rx="3.5" fill="var(--sb-accent, #10b981)" />
            <rect x="3" y="3" width="18" height="6.5" rx="3.5" fill="#34d399" />
            <rect x="6.5" y="12.5" width="3.5" height="3.5" rx="0.8" fill="rgba(255,255,255,0.85)" />
            <rect x="12" y="12.5" width="3.5" height="3.5" rx="0.8" fill="rgba(255,255,255,0.55)" />
            <rect x="9" y="17" width="3.5" height="3.5" rx="0.8" fill="rgba(255,255,255,0.35)" />
          </svg>
          <span class="sidebar-title">{{ homeTitle }}</span>
        </div>
        <button type="button" class="sidebar-collapse-btn" aria-label="收起/展开侧栏" @click="toggleCollapsed">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M9 18l6-6-6-6" />
          </svg>
        </button>
      </div>
      <nav class="sidebar-nav">
        <template v-for="it in items" :key="itemKey(it)">
          <div v-if="'children' in it" :class="['nav-group', { open: groupOpen(it.label, it.children) }]">
            <button
              type="button"
              class="nav-group-toggle nav-item"
              :aria-expanded="!!groups[it.label]"
              :title="collapsed ? it.label : undefined"
              @click="toggleGroup(it.label)"
            >
              <component
                v-if="it.icon"
                :is="ANIMATED_ICONS[it.icon] ?? ANIMATED_ICONS.info"
                class="nav-item-icon"
                :size="18"
                aria-hidden="true"
              />
              <span>{{ it.label }}</span>
              <span class="nav-group-arrow" aria-hidden="true">▾</span>
            </button>
            <div class="nav-submenu">
              <RouterLink
                v-for="sub in it.children"
                :key="sub.href"
                :to="sub.href"
                :class="['nav-subitem', { active: isActive(sub.href) }]"
              >
                <component
                  v-if="sub.icon"
                  :is="ANIMATED_ICONS[sub.icon] ?? ANIMATED_ICONS.info"
                  class="nav-item-icon"
                  :size="18"
                  aria-hidden="true"
                />
                <span>{{ sub.label }}</span>
                <span v-if="sub.badge != null && sub.badge > 0" class="nav-item-badge">{{ sub.badge > 99 ? "99+" : sub.badge }}</span>
              </RouterLink>
            </div>
          </div>
          <RouterLink
            v-else
            :to="it.href"
            :class="['nav-item', { active: isActive(it.href) }]"
            :title="collapsed ? it.label : undefined"
          >
            <component
              v-if="it.icon"
              :is="ANIMATED_ICONS[it.icon] ?? ANIMATED_ICONS.info"
              class="nav-item-icon"
              :size="18"
              aria-hidden="true"
            />
            <span>{{ it.label }}</span>
            <span v-if="it.badge != null && it.badge > 0" class="nav-item-badge">{{ it.badge > 99 ? "99+" : it.badge }}</span>
          </RouterLink>
        </template>

        <slot name="extra" />

        <div class="sidebar-shortcuts">
          <RouterLink to="/" class="nav-item" :title="collapsed ? '返回首页' : undefined">
            <component :is="ANIMATED_ICONS.home" class="nav-item-icon" :size="18" aria-hidden="true" />
            <span>返回首页</span>
          </RouterLink>
          <RouterLink v-if="base !== '/user'" to="/user" class="nav-item" :title="collapsed ? '用户中心' : undefined">
            <component :is="ANIMATED_ICONS.person" class="nav-item-icon" :size="18" aria-hidden="true" />
            <span>用户中心</span>
          </RouterLink>
          <RouterLink v-if="userRole === 'admin' && base !== '/admin'" to="/admin" class="nav-item" :title="collapsed ? '管理后台' : undefined">
            <component :is="ANIMATED_ICONS.shield" class="nav-item-icon" :size="18" aria-hidden="true" />
            <span>管理后台</span>
          </RouterLink>
        </div>

        <div class="appearance-block">
          <div class="appearance-title">外观设置</div>
          <div class="appearance-row" role="group" aria-label="主题模式">
            <button
              type="button"
              :class="['appearance-btn', { active: (prefs.theme ?? 'system') === 'light' }]"
              title="浅色"
              :aria-pressed="(prefs.theme ?? 'system') === 'light'"
              @click="updatePrefs({ theme: 'light' })"
            >
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
              </svg>
              <span>浅色</span>
            </button>
            <button
              type="button"
              :class="['appearance-btn', { active: (prefs.theme ?? 'system') === 'dark' }]"
              title="深色"
              :aria-pressed="(prefs.theme ?? 'system') === 'dark'"
              @click="updatePrefs({ theme: 'dark' })"
            >
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
              </svg>
              <span>深色</span>
            </button>
            <button
              type="button"
              :class="['appearance-btn', { active: (prefs.theme ?? 'system') === 'system' }]"
              title="跟随系统"
              :aria-pressed="(prefs.theme ?? 'system') === 'system'"
              @click="updatePrefs({ theme: 'system' })"
            >
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5zM8 21h8" />
              </svg>
              <span>跟随系统</span>
            </button>
          </div>
        </div>
      </nav>
    </aside>

    <div :class="isUser ? 'user-main' : 'main-content'">
      <slot />
    </div>
  </div>
</template>
