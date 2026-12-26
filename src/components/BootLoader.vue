<script setup lang="ts">
defineProps<{ label: string }>();
</script>

<template>
  <div
    style="
      position: fixed;
      inset: 0;
      z-index: 9999;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 14px;
      background: #f8fafc;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans SC', sans-serif;
    "
  >
    <span
      class="ww-boot-spinner"
      style="
        width: 34px;
        height: 34px;
        border-radius: 50%;
        border: 3px solid #d1fae5;
        border-top-color: #10b981;
        animation: ww-boot-spin 0.8s linear infinite;
      "
    />
    <span style="font-size: 13px; color: #64748b">{{ label }}</span>
  </div>
</template>

<style scoped>
@keyframes ww-boot-spin {
  to {
    transform: rotate(360deg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .ww-boot-spinner {
    animation: none !important;
  }
}
</style>
