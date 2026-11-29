<script setup lang="ts">
import { onMounted } from "vue";

/** 社区群已并入 /forum：/user/chat → /forum?view=community */
onMounted(() => {
  window.location.replace("/forum?view=community");
});
</script>

<template>
  <div class="flex min-h-[60vh] items-center justify-center font-mono text-[0.8rem] uppercase tracking-[0.2em] text-slate-400">
    Redirecting to chat…
  </div>
</template>
