<script setup lang="ts">
import { computed } from "vue";
import { Dialog as FxDialog } from "fuxsto-design-pro/dialog";

const props = withDefaults(
  defineProps<{
    open: boolean;
    onClose: () => void;
    overlayClassName?: string;
    panelClassName?: string;
    label?: string;
  }>(),
  { overlayClassName: "", panelClassName: "", label: "" },
);

// 页面普遍自带头部与关闭按钮，这里不再重复渲染组件库的关闭键
const size = computed<"sm" | "md" | "lg" | "xl" | "full">(() => {
  const cls = props.panelClassName;
  if (/max-w-(3xl|4xl|5xl|6xl)|w-screen/.test(cls)) return "xl";
  if (/max-w-(xl|2xl)/.test(cls)) return "lg";
  if (/max-w-(xs|sm)/.test(cls)) return "sm";
  if (/max-w-full/.test(cls)) return "full";
  return "md";
});
</script>

<template>
  <FxDialog
    :open="open"
    :size="size"
    :show-confirm="false"
    :show-cancel="false"
    :closable="false"
    :mask-closable="true"
    :esc-closable="true"
    :animate="false"
    @update:open="(v: boolean) => { if (!v) onClose(); }"
  >
    <slot />
  </FxDialog>
</template>
