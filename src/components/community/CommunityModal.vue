<script setup lang="ts">
import { onBeforeUnmount, watch } from "vue";

const props = withDefaults(
  defineProps<{
    open: boolean;
    onClose: () => void;
    size?: "md" | "lg" | "2xl";
    label?: string;
  }>(),
  { size: "lg", label: "" },
);

const WIDTH: Record<string, string> = {
  md: "max-w-md",
  lg: "max-w-lg",
  "2xl": "max-w-2xl",
};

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
    <Transition name="cm">
      <div v-if="open" class="cm" @click.self="onClose()">
        <div
          :class="['cm__panel', WIDTH[size]]"
          role="dialog"
          aria-modal="true"
          :aria-label="label || undefined"
        >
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
  transform: translateY(8px);
  opacity: 0;
}
.cm-leave-active,
.cm-leave-active .cm__panel {
  transition-duration: 140ms;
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
