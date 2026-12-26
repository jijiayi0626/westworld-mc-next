<script setup lang="ts">
import { computed, onBeforeUnmount, watch } from "vue";
import { Dialog as FxDialog } from "fuxsto-design-pro/dialog";

const props = withDefaults(
  defineProps<{
    open: boolean;
    onClose: () => void;
    overlayClassName?: string;
    panelClassName?: string;
    label?: string;
    /**
     * 不依赖组件库样式（公开页面没有加载 fuxsto.css）：
     * 用浏览器原生 <dialog> 的 showModal() 实现居中遮罩层，自带顶层渲染与 ESC 关闭。
     */
    native?: boolean;
  }>(),
  { overlayClassName: "", panelClassName: "", label: "", native: false },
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

// ---- 原生 <dialog> 分支 ----
let dialogEl: HTMLDialogElement | null = null;

function setDialogRef(el: unknown) {
  dialogEl = (el as HTMLDialogElement | null) ?? null;
}

function onDialogCancel(e: Event) {
  e.preventDefault();
  props.onClose();
}

function onDialogClick(e: MouseEvent) {
  // 点击遮罩（事件目标是 dialog 本身，而不是里面的面板）时关闭
  if (e.target === dialogEl) props.onClose();
}

watch(
  () => [props.open, props.native] as const,
  ([open, native]) => {
    if (!native || !dialogEl) return;
    if (open && !dialogEl.open) dialogEl.showModal();
    else if (!open && dialogEl.open) dialogEl.close();
  },
  { flush: "post" },
);

onBeforeUnmount(() => {
  if (dialogEl?.open) dialogEl.close();
});
</script>

<template>
  <dialog
    v-if="native"
    :ref="setDialogRef"
    class="wm-native-dialog"
    :aria-label="label || undefined"
    @cancel="onDialogCancel"
    @click="onDialogClick"
  >
    <slot />
  </dialog>
  <FxDialog
    v-else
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

<style>
/* 原生 dialog 遮罩：靠 ::backdrop 铺满视口，防止组件库样式缺失时退化成文档流块 */
.wm-native-dialog {
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100vh;
  max-width: none;
  max-height: none;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  overflow: visible;
}
.wm-native-dialog::backdrop {
  background: rgba(0, 0, 0, 0.9);
  backdrop-filter: blur(4px);
}
.wm-native-dialog[open] {
  display: flex;
  align-items: center;
  justify-content: center;
  /* 安全边距：移动端图片不贴屏幕边缘，也为右上角绝对定位的关闭键留出空间 */
  padding: 16px;
  box-sizing: border-box;
}
@media (min-width: 768px) {
  .wm-native-dialog[open] {
    padding: 40px;
  }
}
</style>
