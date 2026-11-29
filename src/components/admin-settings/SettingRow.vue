<script setup lang="ts">
defineProps<{ label: string; hint?: string; wide?: boolean }>();
</script>

<template>
  <div class="settings-row">
    <div class="settings-row__label">
      <div class="settings-row__name">{{ label }}</div>
      <div v-if="hint" class="settings-row__hint">{{ hint }}</div>
    </div>
    <div :class="['settings-row__control', { 'settings-row__control--wide': wide }]">
      <slot />
    </div>
  </div>
</template>
