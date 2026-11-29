<script setup lang="ts">
import { onBeforeUnmount, onMounted, watch } from "vue";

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

let prevOverflow = "";

function onKey(e: KeyboardEvent) {
  if (e.key === "Escape") props.onClose();
}

watch(
  () => props.open,
  (open) => {
    if (open) {
      prevOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = prevOverflow;
    }
  },
  { immediate: true },
);

onMounted(() => window.addEventListener("keydown", onKey));
onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKey);
  document.body.style.overflow = prevOverflow;
});
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      :class="`fixed inset-0 flex items-center justify-center p-4 ${overlayClassName}`"
      role="dialog"
      aria-modal="true"
      :aria-label="label"
      @click="onClose"
    >
      <div :class="panelClassName" class="hm-enter" @click.stop>
        <slot />
      </div>
    </div>
  </Teleport>
</template>
