<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref, watch, watchEffect } from "vue";
import { useRoute } from "vue-router";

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

const ICONS: Record<string, string[]> = {
  person: ["M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2", "M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8"],
  edit_note: ["M12 20h9", "M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5"],
  confirmation_number: ["M2 9a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v1a2 2 0 0 0 0 4v1a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-1a2 2 0 0 0 0-4V9", "M13 7v10"],
  smart_toy: ["M12 2a4 4 0 0 1 4 4h1a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3h1a4 4 0 0 1 4-4z", "M9 12v.01", "M15 12v.01", "M9.5 16h5"],
  inventory_2: ["M3 9l9-6 9 6v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9z", "M3 9l9 6 9-6", "M12 15v6"],
  notifications: ["M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9", "M13.7 21a2 2 0 0 1-3.4 0"],
  receipt_long: ["M6 2h12a1 1 0 0 1 1 1v19l-3-2-2 2-2-2-2 2-2-2-3 2V3a1 1 0 0 1 1-1z", "M9 7h6", "M9 11h6", "M9 15h4"],
  lock: ["M5 11h14a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1z", "M8 11V7a4 4 0 0 1 8 0v4"],
  home: ["M3 10l9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-9z", "M9 21v-8h6v8"],
  analytics: ["M3 3v18h18", "M7 14l4-4 3 3 5-6"],
  chat: ["M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10z"],
  forum: ["M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10z", "M8 9h8", "M8 12.5h5"],
  campaign: ["M3 11l18-5v12L3 13v-2z", "M11.6 16.8a3 3 0 1 1-5.8-1.6"],
  history: ["M3 12a9 9 0 1 0 3-6.7L3 8", "M3 3v5h5", "M12 7v5l3 3"],
  shield: ["M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"],
  group: ["M17 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2", "M10 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8", "M21 21v-2a4 4 0 0 0-3-3.87", "M16 3.13a4 4 0 0 1 0 7.75"],
  shopping_cart: ["M2 3h3l2.7 12.4a1 1 0 0 0 1 .8h9.7a1 1 0 0 0 1-.8L21 7H6", "M9 21a0.5 0.5 0 1 0 0-1 0.5 0.5 0 0 0 0 1", "M19 21a0.5 0.5 0 1 0 0-1 0.5 0.5 0 0 0 0 1"],
  image: ["M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5z", "M8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3", "M21 15l-5-5-11 11"],
  monitoring: ["M3 3v18h18", "M7 15l4-5 3 2 5-7"],
  cloud: ["M18 10h-1.3A6 6 0 1 0 6 14.5", "M6 10a4 4 0 0 1 7.5-1.9", "M6 19h11a4 4 0 0 0 1-7.9"],
  backup: ["M4 4a2 2 0 0 1 2-2h9l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4z", "M8 2v6h8", "M8 14h8", "M8 18h5"],
  palette: ["M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 0-4h-1a1 1 0 0 1 0-2h4a4 4 0 0 0 4-4 8 8 0 0 0-8-8z", "M7.5 10.5v.01", "M10 7.5v.01", "M14 7.5v.01"],
  description: ["M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6z", "M14 2v6h6", "M9 13h6", "M9 17h6"],
  language: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18", "M3 12h18", "M12 3a14 14 0 0 1 4 9 14 14 0 0 1-4 9 14 14 0 0 1-4-9 14 14 0 0 1 4-9z"],
  tune: ["M4 21v-7", "M4 10V3", "M12 21v-9", "M12 8V3", "M20 21v-5", "M20 12V3", "M1 14h6", "M9 8h6", "M17 16h6"],
  storefront: ["M3 9l1.5-5h15L21 9", "M4 9h16v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V9", "M4 9a2 2 0 0 0 4 0 2 2 0 0 0 4 0 2 2 0 0 0 4 0 2 2 0 0 0 4 0"],
  settings: ["M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z", "M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"],
  info: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18", "M12 16v-4", "M12 8v.01"],
  stars: ["M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3z"],
  report: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18", "M12 8v5", "M12 16.5v.01"],
  mail: ["M3 5h18v14H3V5z", "M3 6l9 7 9-7"],
  payments: ["M2 7h20v12H2V7z", "M2 11h20", "M6 15h4"],
  hub: ["M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8", "M12 2v6", "M12 16v6", "M2 12h6", "M16 12h6"],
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
              <svg v-if="it.icon" class="nav-item-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path v-for="(d, i) in ICONS[it.icon] ?? ICONS.info" :key="i" :d="d" />
              </svg>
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
                <svg v-if="sub.icon" class="nav-item-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path v-for="(d, i) in ICONS[sub.icon] ?? ICONS.info" :key="i" :d="d" />
                </svg>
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
            <svg v-if="it.icon" class="nav-item-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path v-for="(d, i) in ICONS[it.icon] ?? ICONS.info" :key="i" :d="d" />
            </svg>
            <span>{{ it.label }}</span>
            <span v-if="it.badge != null && it.badge > 0" class="nav-item-badge">{{ it.badge > 99 ? "99+" : it.badge }}</span>
          </RouterLink>
        </template>

        <slot name="extra" />

        <div class="sidebar-shortcuts">
          <RouterLink to="/" class="nav-item" :title="collapsed ? '返回首页' : undefined">
            <svg class="nav-item-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path v-for="(d, i) in ICONS.home" :key="i" :d="d" />
            </svg>
            <span>返回首页</span>
          </RouterLink>
          <RouterLink v-if="base !== '/user'" to="/user" class="nav-item" :title="collapsed ? '用户中心' : undefined">
            <svg class="nav-item-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path v-for="(d, i) in ICONS.person" :key="i" :d="d" />
            </svg>
            <span>用户中心</span>
          </RouterLink>
          <RouterLink v-if="userRole === 'admin' && base !== '/admin'" to="/admin" class="nav-item" :title="collapsed ? '管理后台' : undefined">
            <svg class="nav-item-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path v-for="(d, i) in ICONS.shield" :key="i" :d="d" />
            </svg>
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
