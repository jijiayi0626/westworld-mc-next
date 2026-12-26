<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from "vue";
import {
  acquireModalScrim,
  clearModalScrimOverride,
  releaseModalScrim,
  setModalScrimProgress,
  type ModalOriginRect,
} from "@/lib/modal-scrim";

const props = withDefaults(
  defineProps<{
    open: boolean;
    onClose: () => void;
    size?: "md" | "lg" | "2xl";
    label?: string;
    /** 触发弹层的元素位置：传入时以共享元素方式从该位置展开到面板 */
    fromRect?: ModalOriginRect | null;
  }>(),
  { size: "lg", label: "", fromRect: null },
);

const WIDTH: Record<string, string> = {
  md: "max-w-md",
  lg: "max-w-lg",
  "2xl": "max-w-2xl",
};

const panelEl = ref<HTMLElement | null>(null);

const FLIP_MS = 320;
const EASE_OUT = "cubic-bezier(0.16, 1, 0.3, 1)";

let scrimHeld = false;
let flipTimer = 0;
let dragging = false;
let dragPointerId: number | null = null;
let dragStartY = 0;
let dragLastY = 0;
let dragLastT = 0;
let dragVelocity = 0;

function holdScrim() {
  if (scrimHeld) return;
  scrimHeld = true;
  acquireModalScrim();
}

function dropScrim() {
  if (!scrimHeld) return;
  scrimHeld = false;
  releaseModalScrim();
}

function reducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function clearFlip(panel?: HTMLElement | null) {
  if (flipTimer) {
    window.clearTimeout(flipTimer);
    flipTimer = 0;
  }
  const el = panel ?? panelEl.value;
  if (!el) return;
  el.style.transition = "";
  el.style.transform = "";
  el.style.transformOrigin = "";
  el.style.opacity = "";
}

/** 共享元素转场：从被点击卡片的位置展开到弹层面板的最终位置 */
function playFlip() {
  const from = props.fromRect;
  if (!from || reducedMotion()) return;
  const panel = panelEl.value;
  if (!panel) return;
  clearFlip(panel);
  const to = panel.getBoundingClientRect();
  if (!to.width || !to.height) return;
  const sx = Math.max(0.08, from.width / to.width);
  const sy = Math.max(0.08, from.height / to.height);
  const dx = from.left - to.left;
  const dy = from.top - to.top;

  // 先落位到变换后的起点（同一帧内完成，不会闪现）
  panel.style.transition = "none";
  panel.style.transformOrigin = "top left";
  panel.style.transform = `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`;
  panel.style.opacity = "0";
  void panel.offsetWidth;
  panel.style.transition = `transform ${FLIP_MS}ms ${EASE_OUT}, opacity 200ms ease-out 40ms`;
  panel.style.transform = "none";
  panel.style.opacity = "1";

  flipTimer = window.setTimeout(() => {
    flipTimer = 0;
    if (panelEl.value === panel) clearFlip(panel);
  }, FLIP_MS + 100);
}

function onHandleDown(e: PointerEvent) {
  if (e.pointerType === "mouse" || dragging) return;
  const panel = panelEl.value;
  if (!panel) return;
  dragging = true;
  dragPointerId = e.pointerId;
  dragStartY = e.clientY;
  dragLastY = e.clientY;
  dragLastT = performance.now();
  dragVelocity = 0;
  clearFlip(panel);
  panel.style.transition = "none";
  document.documentElement.classList.add("cm-dragging");
  try {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  } catch {
    /* 忽略 */
  }
}

function onHandleMove(e: PointerEvent) {
  if (!dragging || dragPointerId !== e.pointerId) return;
  const panel = panelEl.value;
  if (!panel) return;
  const dy = Math.max(0, e.clientY - dragStartY);
  const now = performance.now();
  const dt = now - dragLastT;
  if (dt > 0) dragVelocity = (e.clientY - dragLastY) / dt;
  dragLastY = e.clientY;
  dragLastT = now;
  const h = panel.offsetHeight || 1;
  panel.style.transform = `translateY(${dy}px)`;
  setModalScrimProgress(Math.min(1, dy / h));
}

function endDrag(e: PointerEvent, cancelled = false) {
  if (!dragging || dragPointerId !== e.pointerId) return;
  dragging = false;
  dragPointerId = null;
  const panel = panelEl.value;
  document.documentElement.classList.remove("cm-dragging");
  try {
    (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
  } catch {
    /* 忽略 */
  }
  if (!panel) {
    clearModalScrimOverride();
    return;
  }
  const dy = Math.max(0, e.clientY - dragStartY);
  const h = panel.offsetHeight || 1;
  const idle = performance.now() - dragLastT > 100;
  const closeDistance = Math.min(200, Math.max(120, h * 0.25));
  const shouldClose = !cancelled && (dy > closeDistance || (!idle && dragVelocity > 0.6));
  if (shouldClose) {
    panel.style.transition = "transform 180ms cubic-bezier(0.4, 0, 1, 1)";
    panel.style.transform = `translateY(${Math.max(h, dy)}px)`;
    window.setTimeout(() => {
      // 面板已移出视口，交给 leave 过渡收尾
      if (panelEl.value === null) clearModalScrimOverride();
      props.onClose();
    }, 170);
  } else {
    panel.style.transition = `transform 220ms ${EASE_OUT}`;
    panel.style.transform = "";
    clearModalScrimOverride();
    window.setTimeout(() => {
      if (panelEl.value === panel && !dragging) panel.style.transition = "";
    }, 240);
  }
}

function onHandleUp(e: PointerEvent) {
  endDrag(e, false);
}

function onHandleCancel(e: PointerEvent) {
  endDrag(e, true);
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === "Escape") props.onClose();
}

watch(
  () => props.open,
  async (open) => {
    if (open) {
      window.addEventListener("keydown", onKeydown);
      holdScrim();
      await nextTick();
      if (!props.open) return;
      if (props.fromRect && !reducedMotion()) playFlip();
    } else {
      window.removeEventListener("keydown", onKeydown);
      clearFlip();
      clearModalScrimOverride();
    }
  },
  { immediate: true },
);

function onAfterLeave() {
  const panel = panelEl.value;
  if (panel) clearFlip(panel);
  document.documentElement.classList.remove("cm-dragging");
  dragging = false;
  dragPointerId = null;
  dropScrim();
}

onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKeydown);
  if (flipTimer) window.clearTimeout(flipTimer);
  document.documentElement.classList.remove("cm-dragging");
  dropScrim();
});
</script>

<template>
  <Teleport to="body">
    <Transition name="cm" @after-leave="onAfterLeave">
      <div v-if="open" class="cm" @click.self="onClose()">
        <div
          ref="panelEl"
          :class="['cm__panel', WIDTH[size]]"
          role="dialog"
          aria-modal="true"
          :aria-label="label || undefined"
        >
          <div
            class="cm__handle"
            aria-hidden="true"
            @pointerdown="onHandleDown"
            @pointermove="onHandleMove"
            @pointerup="onHandleUp"
            @pointercancel="onHandleCancel"
          >
            <span class="cm__handle-bar" />
          </div>
          <slot />
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.cm {
  position: fixed;
  inset: 0;
  z-index: 70;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  overflow-y: auto;
  padding: 32px 16px;
  background: rgba(0, 0, 0, 0.65);
}
@media (min-width: 640px) {
  .cm {
    align-items: center;
  }
}
.cm__panel {
  position: relative;
  width: 100%;
  max-height: calc(100vh - 64px);
  overflow-y: auto;
  padding: 24px;
  border-radius: 16px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #101a2c;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.3), 0 24px 48px rgba(0, 0, 0, 0.45);
  overscroll-behavior: contain;
}
.cm__handle {
  display: none;
}
.cm-enter-active,
.cm-leave-active {
  transition: opacity 180ms ease-out;
}
.cm-enter-active .cm__panel,
.cm-leave-active .cm__panel {
  transition: transform 180ms ease-out, opacity 180ms ease-out;
}
.cm-enter-from,
.cm-leave-to {
  opacity: 0;
}
.cm-enter-from .cm__panel,
.cm-leave-to .cm__panel {
  transform: translateY(8px) scale(0.98);
  opacity: 0;
}
.cm-leave-active,
.cm-leave-active .cm__panel {
  transition-duration: 140ms;
}

/* 移动端：从底部升起的弹层，顶部可下拽关闭，背景同步还原 */
@media (max-width: 639px) {
  .cm {
    align-items: flex-end;
    padding: 0;
    overflow: hidden;
  }
  .cm__panel {
    width: 100%;
    max-height: min(86vh, 760px);
    padding: 6px 20px calc(20px + env(safe-area-inset-bottom, 0px));
    border-radius: 20px 20px 0 0;
    border-bottom: 0;
    box-shadow: 0 -1px 2px rgba(0, 0, 0, 0.3), 0 -24px 48px rgba(0, 0, 0, 0.5);
  }
  .cm__handle {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 28px;
    margin-bottom: 4px;
    touch-action: none;
    cursor: grab;
  }
  .cm__handle-bar {
    width: 40px;
    height: 4px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.22);
    transition: background-color 120ms ease;
  }
  .cm__handle:active .cm__handle-bar {
    background: rgba(255, 255, 255, 0.42);
  }
  .cm-enter-from .cm__panel,
  .cm-leave-to .cm__panel {
    transform: translateY(28px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .cm-enter-active,
  .cm-leave-active,
  .cm-enter-active .cm__panel,
  .cm-leave-active .cm__panel {
    transition: none;
  }
  .cm-enter-from .cm__panel,
  .cm-leave-to .cm__panel {
    transform: none;
  }
}
</style>
