<script setup lang="ts">
withDefaults(defineProps<{ text?: string }>(), { text: "加载中..." });
</script>

<template>
  <div class="py-14 text-center text-slate-500 text-sm flex flex-col items-center gap-3">
    <span class="inline-block w-6 h-6 rounded-full border-2 border-slate-200 border-t-slate-900 animate-spin" />
    {{ text }}
  </div>
</template>
