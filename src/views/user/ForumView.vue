<script setup lang="ts">
import { onMounted } from "vue";

/** 社区已统一到 /forum；保留此路由仅做跳转（兼容旧书签） */
onMounted(() => {
  window.location.replace("/forum");
});
</script>

<template>
  <div class="flex min-h-[60vh] items-center justify-center font-mono text-[0.8rem] uppercase tracking-[0.2em] text-slate-400">
    Redirecting to /forum…
  </div>
</template>
