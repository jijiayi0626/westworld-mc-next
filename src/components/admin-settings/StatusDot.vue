<script setup lang="ts">
defineProps<{ ok: boolean; label: string }>();
</script>

<template>
  <span class="inline-flex items-center gap-2 text-[0.85rem]">
    <span :class="['w-2 h-2 rounded-full', ok ? 'bg-emerald-500' : 'bg-slate-300']" />
    <span :class="ok ? 'text-emerald-600' : 'text-slate-500'">{{ label }}</span>
  </span>
</template>
