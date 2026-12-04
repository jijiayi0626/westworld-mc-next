<script setup lang="ts">
import { ref, type Component } from "vue";

defineProps<{ icon: Component; size?: number }>();

const comp = ref<{ startAnimation?: () => void } | null>(null);

/** 供父级在点击导航时主动播放一次图标动画 */
function play() {
  comp.value?.startAnimation?.();
}

defineExpose({ play });
</script>

<template>
  <component :is="icon" ref="comp" class="nav-item-icon" :size="size ?? 18" aria-hidden="true" />
</template>
