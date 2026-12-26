<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { useAuth } from "@/stores/auth";
import { useSiteContent } from "@/stores/site";

const route = useRoute();
const auth = useAuth();
const content = useSiteContent();
const open = ref(false);
const mobileMoreOpen = ref(false);

const mainLinks = computed(() => content.nav.main);
const moreLinks = computed(() => content.nav.more);

watch(
  () => route.fullPath,
  () => {
    open.value = false;
    mobileMoreOpen.value = false;
  },
);

const isActive = (href: string) => {
  const [rawPath, hash] = href.split("#");
  const p = rawPath.split("?")[0] || "/";
  const pathMatch = p === "/" ? route.path === "/" : route.path === p || route.path.startsWith(`${p}/`);
  if (!pathMatch) return false;
  if (hash) return route.hash === `#${hash}`;
  if (route.hash) {
    const hasHashSibling = [...mainLinks.value, ...moreLinks.value].some((l) => {
      const [ip, ih] = l.href.split("#");
      return Boolean(ih) && (ip || "/") === p && `#${ih}` === route.hash;
    });
    if (hasHashSibling) return false;
  }
  return true;
};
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
          v-for="l in mainLinks"
          :key="l.href"
          :to="l.href"
          class="m3-link"
          :class="{ 'is-active': isActive(l.href) }"
        >
          {{ l.label }}
        </RouterLink>
        <div v-if="moreLinks.length" class="m3-more">
          <button type="button" class="m3-link m3-more-btn" aria-haspopup="true">
            更多
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
              <path d="m6 9 6 6 6-6" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>
          <div class="m3-more-menu">
            <RouterLink v-for="l in moreLinks" :key="l.href" :to="l.href" :class="{ 'is-active': isActive(l.href) }">{{ l.label }}</RouterLink>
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
      <RouterLink v-for="l in mainLinks" :key="l.href" :to="l.href" :class="{ 'is-active': isActive(l.href) }" @click="open = false">
        {{ l.label }}
      </RouterLink>
      <button
        v-if="moreLinks.length"
        type="button"
        class="m3-mobile-more-btn"
        :aria-expanded="mobileMoreOpen"
        @click="mobileMoreOpen = !mobileMoreOpen"
      >
        <span>更多页面（{{ moreLinks.length }}）</span>
        <span aria-hidden="true">{{ mobileMoreOpen ? "−" : "+" }}</span>
      </button>
      <template v-if="mobileMoreOpen">
        <RouterLink v-for="l in moreLinks" :key="l.href" :to="l.href" class="m3-mobile-sub" :class="{ 'is-active': isActive(l.href) }" @click="open = false">
          {{ l.label }}
        </RouterLink>
      </template>
    </div>
  </header>
</template>

<style scoped>
.m3-mobile-more-btn {
  grid-column: 1 / -1;
  width: 100%;
  padding: 12px;
  border-radius: 8px;
  color: var(--m3-muted);
  font-size: 13.5px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: transparent;
  border: 0;
  cursor: pointer;
  font: inherit;
  text-align: left;
}
.m3-mobile-sub { opacity: 0.88; }
</style>
