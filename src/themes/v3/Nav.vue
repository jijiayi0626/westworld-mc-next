<script setup lang="ts">
import { ref } from "vue";
import { useRoute } from "vue-router";
import { useAuth } from "@/stores/auth";
import { useSiteContent } from "@/stores/site";

const NAV_LINKS = [
  { href: "/", label: "首页" },
  { href: "/features", label: "玩法" },
  { href: "/specs", label: "配置" },
  { href: "/gallery", label: "画廊" },
  { href: "/rules", label: "规则" },
  { href: "/community", label: "社区" },
];

const MORE_LINKS = [
  { href: "/faq", label: "常见问题" },
  { href: "/help", label: "新手指引" },
  { href: "/about", label: "关于我们" },
  { href: "/team", label: "管理团队" },
  { href: "/contact", label: "联系我们" },
];

const route = useRoute();
const auth = useAuth();
const content = useSiteContent();
const open = ref(false);

const isActive = (href: string) => (href === "/" ? route.path === "/" : route.path.startsWith(href));
</script>

<template>
  <header class="m3-header">
    <nav class="m3-nav" aria-label="主导航">
      <RouterLink to="/" class="m3-brand">
        <span class="m3-logo" aria-hidden="true">W</span>
        <span class="m3-brand-text">
          <strong>{{ content.site.nav_brand || content.site.name }}</strong>
          <small>MINECRAFT SERVER</small>
        </span>
      </RouterLink>

      <div class="m3-links">
        <RouterLink
          v-for="l in NAV_LINKS"
          :key="l.href"
          :to="l.href"
          class="m3-link"
          :class="{ 'is-active': isActive(l.href) }"
        >
          {{ l.label }}
        </RouterLink>
        <div class="m3-more">
          <button type="button" class="m3-link m3-more-btn" aria-haspopup="true">
            更多
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
              <path d="m6 9 6 6 6-6" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>
          <div class="m3-more-menu">
            <RouterLink v-for="l in MORE_LINKS" :key="l.href" :to="l.href">{{ l.label }}</RouterLink>
          </div>
        </div>
      </div>

      <div class="m3-actions">
        <RouterLink :to="auth.state.user ? '/user' : '/login'" class="m3-ghost">
          {{ auth.state.user ? "用户中心" : "登录" }}
        </RouterLink>
        <RouterLink to="/help" class="m3-cta">开始游玩</RouterLink>
        <button
          type="button"
          class="m3-burger"
          aria-label="打开菜单"
          :aria-expanded="open"
          @click="open = !open"
        >
          <span />
          <span />
        </button>
      </div>
    </nav>

    <div v-if="open" class="m3-mobile">
      <RouterLink
        v-for="l in [...NAV_LINKS, ...MORE_LINKS]"
        :key="l.href"
        :to="l.href"
        @click="open = false"
      >
        {{ l.label }}
      </RouterLink>
    </div>
  </header>
</template>
