<script setup lang="ts">
import { computed } from "vue";

const props = withDefaults(
  defineProps<{
    src?: string | null;
    name?: string | null;
    size?: number;
  }>(),
  { src: "", name: "", size: 40 },
);

const initial = computed(() => (props.name || "?").trim().slice(0, 1).toUpperCase());
const style = computed(() => ({ width: `${props.size}px`, height: `${props.size}px` }));
</script>

<template>
  <span class="chat-avatar" :style="style">
    <img v-if="src" :src="src" :alt="name || '头像'" loading="lazy" decoding="async" />
    <span v-else class="chat-avatar__text" :style="{ fontSize: `${Math.max(12, Math.round(size * 0.4))}px` }">
      {{ initial }}
    </span>
  </span>
</template>

<style scoped>
.chat-avatar {
  position: relative;
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border-radius: 12px;
  border: 1px solid var(--cr-border, rgba(148, 163, 184, 0.28));
  background: var(--cr-bg-sunken, #f1f5f9);
}
.chat-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.chat-avatar__text {
  font-weight: 600;
  line-height: 1;
  color: var(--cr-text-2, #475569);
}
</style>
