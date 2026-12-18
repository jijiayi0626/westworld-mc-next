<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";

const offline = ref(false);

function update() {
  offline.value = typeof navigator !== "undefined" && navigator.onLine === false;
}

onMounted(() => {
  update();
  window.addEventListener("online", update);
  window.addEventListener("offline", update);
});

onBeforeUnmount(() => {
  window.removeEventListener("online", update);
  window.removeEventListener("offline", update);
});
</script>

<template>
  <Transition name="offline-fade">
    <div v-if="offline" class="offline-banner" role="status" aria-live="polite">
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
        <path d="M2 8.8a16 16 0 0 1 20 0" stroke-linecap="round" />
        <path d="M5.5 12.5a11 11 0 0 1 13 0" stroke-linecap="round" />
        <path d="M9 16.2a6 6 0 0 1 6 0" stroke-linecap="round" />
        <circle cx="12" cy="19.5" r="0.8" fill="currentColor" stroke="none" />
        <path d="m3 3 18 18" stroke-linecap="round" />
      </svg>
      <span>当前网络已断开，部分内容可能无法加载</span>
    </div>
  </Transition>
</template>

<style scoped>
.offline-banner {
  position: fixed;
  left: 50%;
  bottom: clamp(16px, 2.4vw, 32px);
  z-index: 70;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  max-width: calc(100vw - 32px);
  padding: 8px 16px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.92);
  color: rgba(255, 255, 255, 0.78);
  font-size: 12px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.32);
  backdrop-filter: blur(12px);
  transform: translateX(-50%);
}

.offline-fade-enter-active,
.offline-fade-leave-active {
  transition: opacity 180ms ease-out, transform 180ms ease-out;
}

.offline-fade-enter-from,
.offline-fade-leave-to {
  opacity: 0;
  transform: translate(-50%, 8px);
}

@media (prefers-reduced-motion: reduce) {
  .offline-fade-enter-active,
  .offline-fade-leave-active {
    transition: none;
  }
  .offline-fade-enter-from,
  .offline-fade-leave-to {
    transform: translateX(-50%);
  }
}
</style>
