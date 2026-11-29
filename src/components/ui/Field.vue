<script setup lang="ts">
defineProps<{ label: string; hint?: string }>();
</script>

<template>
  <label class="flex flex-col gap-1.5 text-left">
    <span class="text-slate-600 text-[0.85rem] font-medium ml-1">{{ label }}</span>
    <slot />
    <span v-if="hint" class="text-slate-400 text-[0.78rem] ml-1">{{ hint }}</span>
  </label>
</template>
