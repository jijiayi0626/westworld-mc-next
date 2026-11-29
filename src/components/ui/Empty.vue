<script setup lang="ts">
withDefaults(defineProps<{ text?: string }>(), { text: "暂无数据" });
</script>

<template>
  <div class="py-14 text-center text-slate-400 text-sm">{{ text }}</div>
</template>
