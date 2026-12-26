<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { prefetchRoute } from "@/router";
import { useAuth } from "@/stores/auth";
import { useSiteContent } from "@/stores/site";
import { defaultContent } from "@/lib/content";
import ServerStatus from "@/components/ServerStatus.vue";

// 顶部栏菜单由后台「内容管理 → 顶部菜单」统一配置（v1/v3 两套主题共用）：
// 桌面直出主菜单 + 「更多」双列下拉；移动端主菜单直出 + 可折叠的「更多页面」分组
const mainItems = computed(() => (content.nav?.main?.length ? content.nav.main : defaultNav.main));
const moreItems = computed(() => content.nav?.more ?? defaultNav.more);

const open = ref(false);
const moreOpen = ref(false);
const accountOpen = ref(false);
const accountRef = ref<HTMLDivElement | null>(null);
const scrolled = ref(false);
const route = useRoute();
const router = useRouter();
const moreRef = ref<HTMLLIElement | null>(null);
const auth = useAuth();
const content = useSiteContent();
const defaultNav = defaultContent.nav;
const mobileMoreOpen = ref(false);

// 路由变化（含 hash 锚点跳转）时关闭抽屉与下拉
watch(
  () => route.fullPath,
  () => {
    open.value = false;
    moreOpen.value = false;
    mobileMoreOpen.value = false;
    accountOpen.value = false;
  },
);

// 抽屉打开时锁定 body 滚动
watch(open, (v) => {
  document.body.classList.toggle("nav-open", v);
});

// 点击外部关闭「更多」下拉
function onDocClick(e: MouseEvent) {
  if (moreRef.value && !moreRef.value.contains(e.target as Node)) moreOpen.value = false;
  if (accountRef.value && !accountRef.value.contains(e.target as Node)) accountOpen.value = false;
}

watch([moreOpen, accountOpen], ([m, a]) => {
  document.removeEventListener("click", onDocClick);
  if (m || a) document.addEventListener("click", onDocClick);
});

// 滚动超过 10px 时强化导航背景
function onScroll() {
  scrolled.value = window.scrollY > 10;
}

onMounted(() => {
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });
});

onBeforeUnmount(() => {
  document.body.classList.remove("nav-open");
  document.removeEventListener("click", onDocClick);
  window.removeEventListener("scroll", onScroll);
});

const isActive = (href: string) => {
  const [rawPath, hash] = href.split("#");
  const p = rawPath.split("?")[0] || "/";
  const pathMatch = p === "/" ? route.path === "/" : route.path === p || route.path.startsWith(`${p}/`);
  if (!pathMatch) return false;
  if (hash) return route.hash === `#${hash}`;
  if (route.hash) {
    const hasHashSibling = [...mainItems.value, ...moreItems.value].some((i) => {
      const [ip, ih] = i.href.split("#");
      return Boolean(ih) && (ip || "/") === p && `#${ih}` === route.hash;
    });
    if (hasHashSibling) return false;
  }
  return true;
};

const linkCls = (href: string) =>
  `text-[0.95rem] font-semibold transition-all duration-300 relative py-1 ${
    isActive(href) ? "text-accent-emerald nav-link-active" : "text-white/80 hover:text-white"
  }`;

async function onLogout() {
  await auth.logout();
  router.push("/");
}

/** 悬停「更多」按钮时预热下拉里的几个页面分包 */
function prefetchMore() {
  for (const item of moreItems.value) prefetchRoute(item.href);
}

function openSearch() {
  window.dispatchEvent(new Event("open-command-palette"));
}
</script>

<template>
  <nav
    :class="['navbar fixed top-0 left-0 w-full h-nav z-[1000] transition-all duration-300', scrolled ? 'navbar-scrolled' : '']"
  >
    <div class="container-mc h-full flex justify-between items-center gap-3">
      <RouterLink
        to="/"
        class="logo flex items-center gap-3 text-xl font-extrabold text-white uppercase tracking-wider"
      >
        <svg
          class="logo-svg text-white flex-shrink-0"
          width="32"
          height="32"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M4 4H20V20H4V4Z" />
          <path d="M4 12H20" />
          <path d="M12 4V20" />
        </svg>
        <span class="logo-text truncate max-w-[56vw] text-base sm:max-w-none sm:text-xl">
          {{ content.site.nav_brand }}
        </span>
      </RouterLink>

      <div class="flex items-center gap-3 sm:gap-4">
        <button
          type="button"
          class="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/60 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
          aria-label="搜索"
          title="搜索（Ctrl K）"
          @click="openSearch"
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <circle cx="11" cy="11" r="6" />
            <path d="m20 20-4.2-4.2" stroke-linecap="round" />
          </svg>
        </button>

        <!-- 桌面端服务器状态 -->
        <ServerStatus v-if="content.nav?.show_status !== false" class="hidden lg:inline-flex" />

        <button
          type="button"
          :class="['hamburger lg:hidden cursor-pointer z-[1001]', open ? 'active' : '']"
          aria-label="切换菜单"
          :aria-expanded="open"
          @click="open = !open"
        >
          <span class="bar block w-6 h-[3px] my-[5px] mx-auto transition-all duration-300 bg-white" />
          <span class="bar block w-6 h-[3px] my-[5px] mx-auto transition-all duration-300 bg-white" />
          <span class="bar block w-6 h-[3px] my-[5px] mx-auto transition-all duration-300 bg-white" />
        </button>

        <ul :class="['nav-links', open ? 'active' : '']">
          <li v-for="item in mainItems" :key="item.href">
            <RouterLink
              :to="item.href"
              :class="linkCls(item.href)"
              @mouseenter="prefetchRoute(item.href)"
              @focus="prefetchRoute(item.href)"
              @touchstart.passive="prefetchRoute(item.href)"
            >
              {{ item.label }}
            </RouterLink>
          </li>

          <!-- 移动端折叠的「更多页面」分组：桌面隐藏 -->
          <li v-if="moreItems.length" class="nav-more-item nav-mobile-more-group">
            <button
              type="button"
              class="w-full flex items-center justify-between px-4 py-3 rounded-lg text-[1rem] font-semibold text-white/85 hover:bg-white/10 bg-transparent border-0 cursor-pointer"
              :aria-expanded="mobileMoreOpen"
              @click="mobileMoreOpen = !mobileMoreOpen"
            >
              <span>更多页面（{{ moreItems.length }}）</span>
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" :class="['transition-transform duration-200', mobileMoreOpen ? 'rotate-180' : '']" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
            </button>
            <div v-if="mobileMoreOpen" class="mt-1 grid grid-cols-1 gap-1">
              <RouterLink
                v-for="item in moreItems"
                :key="item.href"
                :to="item.href"
                :class="linkCls(item.href)"
                @click="open = false"
              >
                {{ item.label }}
              </RouterLink>
            </div>
          </li>

          <!-- 「更多」下拉：仅桌面端显示，双列网格避免细长菜单 -->
          <li v-if="moreItems.length" ref="moreRef" class="nav-more-toggle relative">
            <button
              type="button"
              :aria-expanded="moreOpen"
              @mouseenter="prefetchMore"
              @focus="prefetchMore"
              :class="[
                'text-[0.95rem] font-semibold relative py-1 flex items-center gap-1 cursor-pointer bg-transparent border-0 transition-colors duration-300',
                moreOpen || moreItems.some((i) => isActive(i.href))
                  ? 'text-accent-emerald nav-link-active'
                  : 'text-white/80 hover:text-white',
              ]"
              @click="moreOpen = !moreOpen"
            >
              更多
              <svg
                viewBox="0 0 24 24"
                width="13"
                height="13"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                :class="['transition-transform duration-200', moreOpen ? 'rotate-180' : '']"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>
            <div
              v-if="moreOpen && moreItems.length"
              class="absolute right-0 top-full mt-3 w-64 rounded-2xl overflow-hidden border border-white/10 bg-slate-900 shadow-[0_16px_40px_rgba(0,0,0,0.4)] p-2"
            >
              <div class="grid grid-cols-2 gap-1">
                <RouterLink
                  v-for="item in moreItems"
                  :key="item.href"
                  :to="item.href"
                  @mouseenter="prefetchRoute(item.href)"
                  @focus="prefetchRoute(item.href)"
                  :class="[
                    'block px-3 py-2 rounded-lg text-[0.88rem] font-medium transition-colors',
                    isActive(item.href)
                      ? 'text-emerald-300 bg-emerald-400/10'
                      : 'text-white/75 hover:text-white hover:bg-white/10',
                  ]"
                >
                  {{ item.label }}
                </RouterLink>
              </div>
            </div>
          </li>

          <li class="nav-actions">
            <RouterLink
              v-if="!auth.state.user"
              to="/login"
              class="nav-register-btn hm-press bg-gradient-to-r from-emerald-500 to-green-600 text-white px-4 py-2 rounded-lg text-[0.88rem] font-semibold tracking-wider shadow-[0_2px_8px_rgba(16,185,129,0.3)] transition-all duration-300 hover:from-emerald-600 hover:to-green-700 hover:-translate-y-px"
            >
              登录 / 注册
            </RouterLink>
            <template v-else-if="auth.state.user">
            <!-- 桌面端：收进紧凑的账号下拉，避免顶栏右侧一排按钮挤占导航 -->
            <div ref="accountRef" class="nav-account-desktop relative hidden lg:block">
              <button
                type="button"
                class="flex items-center gap-2 px-3 py-1.5 rounded-lg text-[0.88rem] font-semibold text-white/90 hover:text-white hover:bg-white/10 border border-white/10 bg-transparent cursor-pointer transition-colors duration-150"
                :aria-expanded="accountOpen"
                @click.stop="accountOpen = !accountOpen"
              >
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <circle cx="12" cy="8" r="4" />
                  <path d="M4 21a8 8 0 0 1 16 0" />
                </svg>
                <span class="max-w-[110px] truncate">{{ auth.state.user.username }}</span>
                <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" :class="['transition-transform duration-200', accountOpen ? 'rotate-180' : '']" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
              </button>
              <div
                v-if="accountOpen"
                class="absolute right-0 top-full mt-3 w-48 rounded-2xl border border-white/10 bg-slate-900 shadow-[0_16px_40px_rgba(0,0,0,0.4)] p-2 flex flex-col gap-1"
              >
                <RouterLink to="/user" class="block px-3 py-2 rounded-lg text-[0.88rem] font-medium text-white/80 hover:text-white hover:bg-white/10">用户中心</RouterLink>
                <RouterLink v-if="auth.state.user.role === 'admin'" to="/admin" class="block px-3 py-2 rounded-lg text-[0.88rem] font-medium text-white/80 hover:text-white hover:bg-white/10">管理后台</RouterLink>
                <div class="my-1 border-t border-white/10" />
                <button type="button" class="w-full text-left px-3 py-2 rounded-lg text-[0.88rem] font-medium text-white/60 hover:text-red-300 hover:bg-white/10 bg-transparent border-0 cursor-pointer" @click="onLogout">退出登录</button>
              </div>
            </div>
            <!-- 移动端抽屉内：纵向列表 -->
            <div class="nav-account-mobile flex lg:hidden flex-col gap-2 px-4 py-2">
              <div class="text-[0.85rem] font-semibold text-white/60">当前账号：{{ auth.state.user.username }}</div>
              <RouterLink to="/user" class="block px-3 py-2 rounded-lg text-[0.95rem] font-semibold text-white/90 bg-white/10">用户中心</RouterLink>
              <RouterLink v-if="auth.state.user.role === 'admin'" to="/admin" class="block px-3 py-2 rounded-lg text-[0.95rem] font-semibold text-white/90 bg-white/10">管理后台</RouterLink>
              <button type="button" class="text-left px-3 py-2 rounded-lg text-[0.9rem] text-slate-300 bg-white/5 border-0 cursor-pointer" @click="onLogout">退出登录</button>
            </div>
            </template>
          </li>
        </ul>
      </div>
    </div>
  </nav>

  <div
    :class="['nav-backdrop lg:hidden', open ? 'active' : '']"
    aria-hidden="true"
    @click="open = false"
  />
</template>
