<script setup lang="ts">
import { onBeforeUnmount, watch } from "vue";

const props = withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    theme?: "light" | "dark";
    onClose: () => void;
  }>(),
  { theme: "light" },
);

function onKeydown(e: KeyboardEvent) {
  if (e.key === "Escape") props.onClose();
}

watch(
  () => props.open,
  (open) => {
    if (open) window.addEventListener("keydown", onKeydown);
    else window.removeEventListener("keydown", onKeydown);
  },
  { immediate: true },
);

onBeforeUnmount(() => window.removeEventListener("keydown", onKeydown));
</script>

<template>
  <Teleport to="body">
    <Transition name="cd">
      <div
        v-if="open"
        :class="['cd', theme === 'dark' ? 'cd--dark' : 'cd--light']"
        @click.self="onClose()"
      >
        <div class="cd__panel" role="dialog" aria-modal="true" :aria-label="title">
          <header class="cd__head">
            <h3 class="cd__title">{{ title }}</h3>
            <button type="button" class="cd__close" aria-label="关闭" @click="onClose()">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" stroke-linecap="round" />
              </svg>
            </button>
          </header>
          <div class="cd__body">
            <slot />
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.cd {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(15, 23, 42, 0.45);
}

.cd--light {
  --cd-bg: var(--bg-secondary, #ffffff);
  --cd-text: var(--text-primary, #0f172a);
  --cd-text-2: var(--text-secondary, #475569);
  --cd-soft: var(--bg-input, #f8fafc);
  --cd-border: var(--border, #e2e8f0);
  --cd-green: var(--green, #10b981);
  --cd-green-text: var(--green-text, #047857);
  --cd-danger: var(--red, #ef4444);
}

.cd--dark {
  --cd-bg: #101a2b;
  --cd-text: rgba(255, 255, 255, 0.92);
  --cd-text-2: rgba(255, 255, 255, 0.62);
  --cd-soft: rgba(255, 255, 255, 0.05);
  --cd-border: rgba(255, 255, 255, 0.1);
  --cd-green: #10b981;
  --cd-green-text: #6ee7b7;
  --cd-danger: #f87171;
}

.cd__panel {
  display: flex;
  width: 100%;
  max-width: 520px;
  max-height: 80vh;
  flex-direction: column;
  overflow: hidden;
  border-radius: 16px;
  border: 1px solid var(--cd-border);
  background: var(--cd-bg);
  color: var(--cd-text);
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08), 0 24px 48px rgba(15, 23, 42, 0.2);
}

.cd__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-shrink: 0;
  padding: 16px 16px 8px;
}
.cd__title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--cd-text);
}
.cd__close {
  display: inline-flex;
  width: 28px;
  height: 28px;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--cd-text-2);
  cursor: pointer;
  transition: background-color 120ms ease-out, color 120ms ease-out;
}
.cd__close svg {
  width: 16px;
  height: 16px;
}
.cd__close:hover {
  background: var(--cd-soft);
  color: var(--cd-text);
}

.cd__body {
  min-height: 0;
  overflow-y: auto;
  padding: 8px 16px 16px;
}

.cd-enter-active,
.cd-leave-active {
  transition: opacity 180ms ease-out;
}
.cd-enter-active .cd__panel,
.cd-leave-active .cd__panel {
  transition: transform 180ms ease-out, opacity 180ms ease-out;
}
.cd-enter-from,
.cd-leave-to {
  opacity: 0;
}
.cd-enter-from .cd__panel,
.cd-leave-to .cd__panel {
  transform: translateY(8px) scale(0.98);
  opacity: 0;
}
.cd-leave-active,
.cd-leave-active .cd__panel {
  transition-duration: 140ms;
}

@media (prefers-reduced-motion: reduce) {
  .cd-enter-active,
  .cd-leave-active,
  .cd-enter-active .cd__panel,
  .cd-leave-active .cd__panel {
    transition: none;
  }
  .cd-enter-from .cd__panel,
  .cd-leave-to .cd__panel {
    transform: none;
  }
}
</style>
