<script setup lang="ts">
import type { McItem } from "@/lib/mc-items";

const props = withDefaults(
  defineProps<{
    item?: McItem | null;
    label?: string;
    size?: number;
  }>(),
  { item: null, label: "材料", size: 52 },
);

const emit = defineEmits<{
  (e: "enter", el: HTMLElement, item: McItem): void;
  (e: "leave"): void;
  (e: "pick", item: McItem): void;
}>();

function onEnter(ev: Event) {
  if (!props.item) return;
  emit("enter", ev.currentTarget as HTMLElement, props.item);
}
</script>

<template>
  <button
    v-if="item"
    type="button"
    class="mc-slot"
    :style="{ width: size + 'px', height: size + 'px' }"
    :aria-label="`${label}，${item.name}`"
    @mouseenter="onEnter"
    @mouseleave="emit('leave')"
    @focus="onEnter"
    @blur="emit('leave')"
    @click="emit('pick', item)"
  >
    <img :src="item.icon" :alt="item.name" loading="lazy" decoding="async" draggable="false" />
  </button>
  <span
    v-else
    class="mc-slot mc-slot--empty"
    :style="{ width: size + 'px', height: size + 'px' }"
    aria-hidden="true"
  />
</template>

<style scoped>
.mc-slot {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  background: linear-gradient(145deg, rgba(30, 27, 40, 0.95), rgba(48, 43, 62, 0.92));
  box-shadow: inset 2px 2px 0 rgba(0, 0, 0, 0.55), inset -2px -2px 0 rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.08);
  cursor: pointer;
  padding: 5px;
  transition: transform 0.14s ease, box-shadow 0.14s ease, background 0.14s ease;
}
.mc-slot:hover, .mc-slot:focus-visible {
  transform: translateY(-2px);
  background: linear-gradient(145deg, rgba(58, 42, 82, 0.98), rgba(74, 54, 102, 0.95));
  box-shadow: inset 1px 1px 0 rgba(0, 0, 0, 0.4), 0 0 0 2px rgba(167, 139, 250, 0.65);
  outline: none;
}
.mc-slot img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  image-rendering: pixelated;
}
.mc-slot--empty {
  cursor: default;
  background: rgba(15, 23, 42, 0.45);
  box-shadow: inset 1px 1px 2px rgba(0, 0, 0, 0.45);
}
.mc-slot--empty:hover { transform: none; box-shadow: inset 1px 1px 2px rgba(0, 0, 0, 0.45); }
</style>
