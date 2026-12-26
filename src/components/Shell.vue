<script setup lang="ts">
/**
 * Shell — 管理后台 / 用户中心统一侧栏外壳
 * 层级：主内容为主；侧栏为次级导航（中性色面板、绿色仅用于当前选中项）。
 * 折叠规范：桌面折叠为固定 64px 图标栏，所有文字节点通过 v-if 不渲染；分组点击弹出右侧悬浮子菜单。
 * 展开规范：手风琴分组（同一时刻仅展开一个分组，当前页所在组可自由收起）；底部为紧凑工具行。
 * 设计令牌：间距 4/8/12/16/24/32；圆角 8/12/16；动效仅 transform / opacity，180–220ms ease-out，尊重 reduced-motion。
 */
import { onBeforeUnmount, onMounted, reactive, ref, watch, watchEffect, type Component } from "vue";
import { useRoute } from "vue-router";
import { prefetchRoute } from "@/router";
import NavIcon from "@/components/NavIcon.vue";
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
import { MenuIcon } from "@animateicons/vue/lucide/menu";
import { SunIcon } from "@animateicons/vue/lucide/sun";
import { MoonIcon } from "@animateicons/vue/lucide/moon";
import { MonitorIcon } from "@animateicons/vue/lucide/monitor";

interface ShellChild {
  href: string;
  label: string;
  icon?: string;
  badge?: number;
}

interface ShellLinkItem extends ShellChild {}

interface ShellGroupItem {
  label: string;
  icon?: string;
  children: ShellChild[];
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
  const cleanup = applyAppearance(prefs, style.theme);
  if (style.accent) {
    document.documentElement.style.setProperty("--green", style.accent);
  } else {
    document.documentElement.style.removeProperty("--green");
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
  menu: MenuIcon,
  sun: SunIcon,
  moon: MoonIcon,
  monitor: MonitorIcon,
};

const route = useRoute();

function prefetchHref(href?: string) {
  if (href && href.startsWith("/")) prefetchRoute(href);
}

function prefetchGroup(item: { children?: { href: string }[] }) {
  prefetchHref(item.children?.[0]?.href);
}

const navIcons = new Map<string, InstanceType<typeof NavIcon>>();

function setNavIcon(key: string, el: unknown) {
  if (el) navIcons.set(key, el as InstanceType<typeof NavIcon>);
  else navIcons.delete(key);
}

function playIcon(key?: string) {
  if (key) navIcons.get(key)?.play();
}

const open = ref(false);
const collapsed = ref(false);
const booted = ref(false);
const prefs = reactive<AppearancePrefs>({ ...readAppearance() });
const adminStyle = ref<AdminStyle>({});
/** 手风琴当前展开的分组 label；null 表示全部收起（允许用户把当前页所在组也收起） */
const openGroup = ref<string | null>(null);

function isDesktop(): boolean {
  return typeof window !== "undefined" && window.innerWidth > 768;
}

function findGroupForPath(path: string): string | null {
  for (const it of props.items) {
    if ("children" in it && it.children.some((s) => isActive(s.href))) return it.label;
  }
  return null;
}

openGroup.value = findGroupForPath(route.path);

if (isDesktop()) {
  const storedCollapsed = readCollapsed();
  if (storedCollapsed !== null) collapsed.value = storedCollapsed;
}

watch(
  () => route.path,
  (path) => {
    open.value = false;
    flyout.value = null;
    const label = findGroupForPath(path);
    if (label) openGroup.value = label;
  },
);

watch(open, (v) => {
  document.body.classList.toggle("sidebar-open", v);
});

watchEffect(() => {
  applyFullAppearance({ ...readAppearance(), ...prefs }, adminStyle.value);
});

let bootTimer = 0;

onMounted(() => {
  bootTimer = window.setTimeout(() => (booted.value = true), 320);
  try {
    const cached = localStorage.getItem("admin_style_v1");
    if (cached) {
      const parsed = JSON.parse(cached) as AdminStyle;
      adminStyle.value = parsed;
      if (readCollapsed() === null && typeof parsed.sidebarCollapsed === "boolean" && isDesktop()) {
        collapsed.value = parsed.sidebarCollapsed;
      }
    }
  } catch {
    /* 缓存损坏，忽略 */
  }
  if (props.userRole === "admin") {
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
        if (readCollapsed() === null && typeof parsed.sidebarCollapsed === "boolean" && isDesktop()) {
          collapsed.value = parsed.sidebarCollapsed;
        }
      } catch {
        /* 读取失败时保持缓存值 */
      }
    })();
  }
  window.addEventListener("resize", onResize);
  document.addEventListener("keydown", onKeydown);
});

onBeforeUnmount(() => {
  window.clearTimeout(bootTimer);
  window.removeEventListener("resize", onResize);
  document.removeEventListener("keydown", onKeydown);
  document.body.classList.remove("sidebar-open");
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.style.removeProperty("--green");
});

function onKeydown(e: KeyboardEvent) {
  if (e.key === "Escape") {
    flyout.value = null;
    open.value = false;
  }
}

function onResize() {
  if (!isDesktop()) {
    collapsed.value = false;
    flyout.value = null;
  } else {
    const stored = readCollapsed();
    if (stored !== null) collapsed.value = stored;
    else if (typeof adminStyle.value.sidebarCollapsed === "boolean") collapsed.value = adminStyle.value.sidebarCollapsed;
  }
}

function toggleCollapsed() {
  if (!isDesktop()) return;
  collapsed.value = !collapsed.value;
  saveCollapsed(collapsed.value);
  flyout.value = null;
  if (!collapsed.value) {
    const label = findGroupForPath(route.path);
    if (label) openGroup.value = label;
  }
}

function toggleGroup(label: string) {
  openGroup.value = openGroup.value === label ? null : label;
}

/** 折叠态悬浮子菜单（Teleport 到 body，避免被侧栏 overflow 裁切） */
interface FlyoutState {
  label: string;
  children: ShellChild[];
  left: number;
  top: number;
}
const flyout = ref<FlyoutState | null>(null);

function onGroupClick(it: ShellGroupItem, e: MouseEvent) {
  playIcon(it.label);
  prefetchGroup(it);
  if (isDesktop() && collapsed.value) {
    toggleFlyout(it, e);
    return;
  }
  toggleGroup(it.label);
}

function toggleFlyout(it: ShellGroupItem, e: MouseEvent) {
  if (flyout.value?.label === it.label) {
    flyout.value = null;
    return;
  }
  const btn = (e.currentTarget as HTMLElement).getBoundingClientRect();
  const sb = (e.currentTarget as HTMLElement).closest<HTMLElement>(".sidebar, .user-sidebar");
  const railRight = sb ? sb.getBoundingClientRect().right : btn.right;
  const estH = Math.min(420, it.children.length * 44 + 56);
  const maxTop = window.innerHeight - estH - 16;
  flyout.value = {
    label: it.label,
    children: it.children,
    left: Math.round(railRight + 12),
    top: Math.max(12, Math.min(Math.round(btn.top - 4), maxTop)),
  };
  prefetchGroup(it);
}

function groupHasActive(children: { href: string }[]): boolean {
  return children.some((s) => isActive(s.href));
}

function groupBadgeSum(children: ShellChild[]): number {
  return children.reduce((acc, c) => acc + (c.badge && c.badge > 0 ? c.badge : 0), 0);
}

function isActive(href: string) {
  const p = href.split("#")[0].split("?")[0] || "/";
  if (p === props.base) return route.path === props.base;
  // 精确或子路径匹配，避免 /admin/shop 误匹配其他前缀相近路径
  return route.path === p || route.path.startsWith(`${p}/`);
}

function updatePrefs(patch: Partial<AppearancePrefs>) {
  Object.assign(prefs, patch);
  saveAppearance({ ...prefs });
}

const currentTheme = () => prefs.theme ?? "system";
const themeCycleLabel = () => {
  const t = currentTheme();
  return t === "light" ? "当前浅色，点击切换为深色" : t === "dark" ? "当前深色，点击切换为跟随系统" : "当前跟随系统，点击切换为浅色";
};
const themeIconName = () => {
  const t = currentTheme();
  return t === "light" ? "sun" : t === "dark" ? "moon" : "monitor";
};

function cycleTheme() {
  const next = currentTheme() === "light" ? "dark" : currentTheme() === "dark" ? "system" : "light";
  updatePrefs({ theme: next });
}

function onMenuButton() {
  open.value = !open.value;
}

function itemKey(it: ShellItem) {
  return "children" in it ? `group:${it.label}` : `link:${it.href}`;
}

const isUser = props.base === "/user";
</script>

<template>
  <div
    :class="[isUser ? 'user-container' : 'admin-shell', { 'sidebar-collapsed': collapsed, 'shell-init': !booted }]"
  >
    <div class="mobile-topbar">
      <button type="button" class="mobile-menu-btn" aria-label="打开导航菜单" @click="onMenuButton">
        <component :is="ANIMATED_ICONS.menu" :size="20" aria-hidden="true" />
      </button>
      <span class="mobile-topbar-title">{{ homeTitle }}</span>

      <div class="topbar-quick">
        <RouterLink to="/" class="topbar-quick-btn" title="返回首页" aria-label="返回首页">
          <component :is="ANIMATED_ICONS.home" :size="16" aria-hidden="true" />
          <span>首页</span>
        </RouterLink>
        <RouterLink v-if="base !== '/user'" to="/user" class="topbar-quick-btn" title="进入用户中心" aria-label="进入用户中心">
          <component :is="ANIMATED_ICONS.person" :size="16" aria-hidden="true" />
          <span>用户中心</span>
        </RouterLink>
      </div>
    </div>

    <div v-if="open" :class="isUser ? 'sidebar-overlay show' : 'admin-sidebar-overlay show'" @click="open = false" />

    <aside
      id="sidebar"
      :class="[isUser ? 'user-sidebar' : 'sidebar', { collapsed, open, active: open }]"
      :aria-label="homeTitle"
    >
      <!-- 顶部品牌区：折叠态只保留居中 logo，不挤放按钮 -->
      <div class="sidebar-header">
        <div class="sidebar-logo">
          <svg class="sidebar-logo-mark" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <rect x="3" y="3" width="18" height="18" rx="3.5" fill="var(--sb-accent, #10b981)" />
            <rect x="3" y="3" width="18" height="6.5" rx="3.5" fill="#34d399" />
            <rect x="6.5" y="12.5" width="3.5" height="3.5" rx="0.8" fill="rgba(255,255,255,0.85)" />
            <rect x="12" y="12.5" width="3.5" height="3.5" rx="0.8" fill="rgba(255,255,255,0.55)" />
            <rect x="9" y="17" width="3.5" height="3.5" rx="0.8" fill="rgba(255,255,255,0.35)" />
          </svg>
          <span v-if="!collapsed" class="sidebar-title">{{ homeTitle }}</span>
        </div>
      </div>

      <!-- 独立的侧栏顶部折叠控制条：展开显示图标+文字，折叠只渲染纯图标 -->
      <div class="sidebar-fold-bar">
        <button
          type="button"
          class="sidebar-fold-btn"
          :class="{ 'is-collapsed': collapsed }"
          :title="collapsed ? '展开导航栏' : '收起导航栏'"
          :aria-label="collapsed ? '展开导航栏' : '收起导航栏'"
          :aria-expanded="!collapsed"
          @click="toggleCollapsed"
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect width="18" height="18" x="3" y="3" rx="2" />
            <path d="M9 3v18" />
            <path v-if="!collapsed" d="m16 15-3-3 3-3" />
            <path v-else d="m14 9 3 3-3 3" />
          </svg>
          <span v-if="!collapsed" class="sidebar-fold-text">收起导航</span>
          <span v-if="!collapsed" class="sidebar-fold-hint" aria-hidden="true">折叠</span>
        </button>
      </div>

      <!-- 主导航滚动区：只放功能菜单 -->
      <nav class="sidebar-nav">
        <template v-for="it in items" :key="itemKey(it)">
          <div
            v-if="'children' in it"
            :class="[
              'nav-group',
              { open: !collapsed && openGroup === it.label, 'has-active': groupHasActive(it.children) },
            ]"
          >
            <button
              type="button"
              class="nav-group-toggle nav-item"
              :class="{ 'is-flyout-active': flyout?.label === it.label }"
              :aria-expanded="collapsed ? flyout?.label === it.label : openGroup === it.label"
              :title="collapsed ? it.label : undefined"
              @click="onGroupClick(it, $event)"
              @mouseenter="prefetchGroup(it)"
              @focus="prefetchGroup(it)"
            >
              <NavIcon
                v-if="it.icon"
                :ref="(el) => setNavIcon(it.label, el)"
                :icon="ANIMATED_ICONS[it.icon] ?? ANIMATED_ICONS.info"
              />
              <span v-if="!collapsed" class="nav-label">{{ it.label }}</span>
              <span v-if="collapsed && groupBadgeSum(it.children) > 0" class="nav-dot" aria-hidden="true" />
              <svg
                v-if="!collapsed"
                class="nav-group-arrow"
                viewBox="0 0 24 24"
                width="14"
                height="14"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>
            <div v-if="!collapsed" v-show="openGroup === it.label" class="nav-submenu">
              <RouterLink
                v-for="sub in it.children"
                :key="sub.href"
                :to="sub.href"
                :class="['nav-subitem', { active: isActive(sub.href) }]"
                @mouseenter="prefetchHref(sub.href)"
                @focus="prefetchHref(sub.href)"
                @pointerdown="prefetchHref(sub.href)"
                @click="playIcon(sub.href)"
              >
                <NavIcon
                  v-if="sub.icon"
                  :ref="(el) => setNavIcon(sub.href, el)"
                  :icon="ANIMATED_ICONS[sub.icon] ?? ANIMATED_ICONS.info"
                />
                <span v-if="!collapsed" class="nav-subitem-label">{{ sub.label }}</span>
                <span v-if="!collapsed && sub.badge != null && sub.badge > 0" class="nav-item-badge">{{ sub.badge > 99 ? "99+" : sub.badge }}</span>
              </RouterLink>
            </div>
          </div>
          <RouterLink
            v-else
            :to="it.href"
            :class="['nav-item', { active: isActive(it.href) }]"
            :title="collapsed ? it.label : undefined"
            @mouseenter="prefetchHref(it.href)"
            @focus="prefetchHref(it.href)"
            @pointerdown="prefetchHref(it.href)"
            @click="playIcon(it.href)"
          >
            <NavIcon
              v-if="it.icon"
              :ref="(el) => setNavIcon(it.href, el)"
              :icon="ANIMATED_ICONS[it.icon] ?? ANIMATED_ICONS.info"
            />
            <span v-if="!collapsed" class="nav-label">{{ it.label }}</span>
            <span v-if="!collapsed && it.badge != null && it.badge > 0" class="nav-item-badge">{{ it.badge > 99 ? "99+" : it.badge }}</span>
          </RouterLink>
        </template>

        <slot name="extra" />
      </nav>

      <!-- 底部紧凑工具行：展开为轻量按钮，折叠仅图标 -->
      <div class="sidebar-footer">
        <div class="sidebar-footer-links" :class="{ compact: collapsed }">
          <RouterLink to="/" class="footer-tool-btn" :title="collapsed ? '返回首页' : undefined" @mouseenter="prefetchHref('/')" @click="playIcon('/')">
            <NavIcon :ref="(el) => setNavIcon('/', el)" :icon="ANIMATED_ICONS.home" />
            <span v-if="!collapsed">返回首页</span>
          </RouterLink>
          <RouterLink v-if="base !== '/user'" to="/user" class="footer-tool-btn" :title="collapsed ? '用户中心' : undefined" @mouseenter="prefetchHref('/user')" @click="playIcon('/user')">
            <NavIcon :ref="(el) => setNavIcon('/user', el)" :icon="ANIMATED_ICONS.person" />
            <span v-if="!collapsed">用户中心</span>
          </RouterLink>
          <RouterLink v-if="userRole === 'admin' && base !== '/admin'" to="/admin" class="footer-tool-btn" :title="collapsed ? '管理后台' : undefined" @mouseenter="prefetchHref('/admin')" @click="playIcon('/admin')">
            <NavIcon :ref="(el) => setNavIcon('/admin', el)" :icon="ANIMATED_ICONS.shield" />
            <span v-if="!collapsed">管理后台</span>
          </RouterLink>
        </div>

        <div v-if="!collapsed" class="sidebar-theme-row" role="group" aria-label="主题模式">
          <button
            type="button"
            :class="['theme-pill', { active: currentTheme() === 'light' }]"
            title="浅色主题"
            :aria-pressed="currentTheme() === 'light'"
            @click="updatePrefs({ theme: 'light' })"
          >
            <component :is="ANIMATED_ICONS.sun" :size="14" aria-hidden="true" />
            <span>浅色</span>
          </button>
          <button
            type="button"
            :class="['theme-pill', { active: currentTheme() === 'dark' }]"
            title="深色主题"
            :aria-pressed="currentTheme() === 'dark'"
            @click="updatePrefs({ theme: 'dark' })"
          >
            <component :is="ANIMATED_ICONS.moon" :size="14" aria-hidden="true" />
            <span>深色</span>
          </button>
          <button
            type="button"
            :class="['theme-pill', { active: currentTheme() === 'system' }]"
            title="跟随系统主题"
            :aria-pressed="currentTheme() === 'system'"
            @click="updatePrefs({ theme: 'system' })"
          >
            <component :is="ANIMATED_ICONS.monitor" :size="14" aria-hidden="true" />
            <span>自动</span>
          </button>
        </div>
        <button
          v-else
          type="button"
          class="footer-theme-cycle"
          :title="themeCycleLabel()"
          :aria-label="themeCycleLabel()"
          @click="cycleTheme"
        >
          <component :is="ANIMATED_ICONS[themeIconName()]" :size="18" aria-hidden="true" />
        </button>
      </div>
    </aside>

    <!-- 折叠态分组悬浮子菜单 -->
    <Teleport to="body">
      <template v-if="flyout">
        <div class="sidebar-flyout-backdrop" @click="flyout = null" />
        <div
          class="sidebar-flyout-panel"
          :class="{ 'is-dark': false }"
          :style="{ left: `${flyout.left}px`, top: `${flyout.top}px` }"
          role="menu"
          :aria-label="flyout.label"
        >
          <div class="sidebar-flyout-title">{{ flyout.label }}</div>
          <RouterLink
            v-for="sub in flyout.children"
            :key="sub.href"
            :to="sub.href"
            role="menuitem"
            :class="['sidebar-flyout-link', { active: isActive(sub.href) }]"
            @mouseenter="prefetchHref(sub.href)"
            @click="playIcon(sub.href); flyout = null"
          >
            <NavIcon
              v-if="sub.icon"
              :icon="ANIMATED_ICONS[sub.icon] ?? ANIMATED_ICONS.info"
            />
            <span>{{ sub.label }}</span>
            <span v-if="sub.badge != null && sub.badge > 0" class="nav-item-badge">{{ sub.badge > 99 ? "99+" : sub.badge }}</span>
          </RouterLink>
        </div>
      </template>
    </Teleport>

    <div :class="isUser ? 'user-main' : 'main-content'">
      <slot />
    </div>
  </div>
</template>
