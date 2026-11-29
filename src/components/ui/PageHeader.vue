<script setup lang="ts">
defineProps<{ title: string; desc?: string }>();
</script>

<template>
  <div class="flex flex-wrap items-center justify-between gap-3 mb-6 pt-6">
    <div>
      <h1 class="text-[1.35rem] md:text-[1.5rem] font-extrabold text-slate-900">{{ title }}</h1>
      <p v-if="desc" class="text-slate-500 text-[0.9rem] mt-1">{{ desc }}</p>
    </div>
    <div v-if="$slots.right" class="flex items-center gap-2">
      <slot name="right" />
    </div>
  </div>
</template>
