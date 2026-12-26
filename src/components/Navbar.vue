<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { prefetchRoute } from "@/router";
import { useAuth } from "@/stores/auth";
import { useSiteContent } from "@/stores/site";
import ServerStatus from "@/components/ServerStatus.vue";

// 顶部栏精简：常用页面直出，低频页面收进「更多」下拉（桌面）；移动端抽屉平铺全部
// 聊天室入口已移至用户中心（/user/chat）
const mainItems = [
  { label: "首页", href: "/" },
  { label: "社区", href: "/forum" },
  { label: "状态", href: "/status" },
  { label: "配置", href: "/specs" },
  { label: "下载", href: "/help#launchers" },
];

const moreItems = [
  { label: "相册", href: "/gallery" },
  { label: "特色", href: "/features" },
  { label: "团队", href: "/team" },
  { label: "规则", href: "/rules" },
  { label: "FAQ", href: "/faq" },
  { label: "社区介绍", href: "/community" },
  { label: "联系", href: "/contact" },
];

const open = ref(false);
const moreOpen = ref(false);
const scrolled = ref(false);
const route = useRoute();
const router = useRouter();
const moreRef = ref<HTMLLIElement | null>(null);
const auth = useAuth();
const content = useSiteContent();

// 路由变化时关闭抽屉与下拉
watch(
  () => route.path,
  () => {
    open.value = false;
    moreOpen.value = false;
  },
);

// 抽屉打开时锁定 body 滚动
watch(open, (v) => {
  document.body.classList.toggle("nav-open", v);
});

// 点击外部关闭「更多」下拉
function onDocClick(e: MouseEvent) {
  if (moreRef.value && !moreRef.value.contains(e.target as Node)) moreOpen.value = false;
}

watch(moreOpen, (v) => {
  if (v) document.addEventListener("click", onDocClick);
  else document.removeEventListener("click", onDocClick);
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

const isActive = (href: string) =>
  href === "/" ? route.path === "/" : route.path.startsWith(href);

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
  for (const item of moreItems) prefetchRoute(item.href);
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
        <ServerStatus class="hidden lg:inline-flex" />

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

          <!-- 低频页面：桌面端隐藏（收进下方「更多」），移动端抽屉平铺 -->
          <li v-for="item in moreItems" :key="item.href" class="nav-more-item">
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

          <!-- 「更多」下拉：仅桌面端显示 -->
          <li ref="moreRef" class="nav-more-toggle relative">
            <button
              type="button"
              :aria-expanded="moreOpen"
              @mouseenter="prefetchMore"
              @focus="prefetchMore"
              :class="[
                'text-[0.95rem] font-semibold relative py-1 flex items-center gap-1 cursor-pointer transition-colors duration-300',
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
                stroke-width="2.5"
                stroke-linecap="round"
                stroke-linejoin="round"
                :class="['transition-transform duration-200', moreOpen ? 'rotate-180' : '']"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>
            <div
              v-if="moreOpen"
              class="absolute right-0 top-full mt-3 w-40 rounded-2xl overflow-hidden border border-white/12 bg-slate-900/95 backdrop-blur-xl shadow-[0_12px_36px_rgba(0,0,0,0.45)] py-2"
            >
              <RouterLink
                v-for="item in moreItems"
                :key="item.href"
                :to="item.href"
                @mouseenter="prefetchRoute(item.href)"
                @focus="prefetchRoute(item.href)"
                :class="[
                  'block px-4 py-2 text-[0.9rem] font-medium transition-colors',
                  isActive(item.href)
                    ? 'text-accent-emerald bg-emerald-400/10'
                    : 'text-white/75 hover:text-white hover:bg-white/10',
                ]"
              >
                {{ item.label }}
              </RouterLink>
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
            <div v-else class="nav-account flex items-center gap-2 flex-wrap">
              <span class="nav-username text-[0.88rem] font-semibold text-white/90 px-1">
                {{ auth.state.user.username }}
              </span>
              <RouterLink
                to="/user"
                class="px-4 py-1 rounded-lg text-[0.85rem] font-semibold bg-white/10 border border-white/15 text-white/90 hover:bg-white/20 transition-all duration-300"
              >
                用户中心
              </RouterLink>
              <RouterLink
                v-if="auth.state.user.role === 'admin'"
                to="/admin"
                class="px-4 py-1 rounded-lg text-[0.85rem] font-semibold bg-white/10 border border-white/15 text-white/90 hover:bg-white/20 transition-all duration-300"
              >
                管理后台
              </RouterLink>
              <button
                type="button"
                class="cursor-pointer text-[0.8rem] text-slate-400 hover:text-red-300 transition-colors"
                @click="onLogout"
              >
                退出
              </button>
            </div>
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
