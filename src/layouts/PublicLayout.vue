<script setup lang="ts">
import { computed } from "vue";
import { RouterView, useRoute } from "vue-router";
import { useFrontTheme } from "@/stores/theme";
import { useSiteContent } from "@/stores/site";
import { themeDef } from "@/themes/registry";

const route = useRoute();
const theme = useFrontTheme();
const content = useSiteContent();
const active = computed(() => (theme.slots.includes(theme.theme) ? theme.theme : theme.slots[0] || "v1"));
const layout = computed(() => themeDef(active.value).Layout);
</script>

<template>
  <component :is="layout">
    <!-- 打开页面 / 切换路由时内容从底部浮起；不加 forwards 填充，动画结束后不残留 transform 困住 fixed 子元素 -->
    <div :key="route.path" :class="{ 'front-page-rise': content.mc.motion.page_rise }">
      <RouterView />
    </div>
  </component>
</template>

<style>
.front-page-rise {
  animation: front-page-rise 0.56s cubic-bezier(0.22, 1, 0.36, 1);
}
@keyframes front-page-rise {
  from {
    opacity: 0;
    transform: translate3d(0, 34px, 0);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0);
  }
}
@media (prefers-reduced-motion: reduce) {
  .front-page-rise {
    animation: none;
  }
}
</style>
