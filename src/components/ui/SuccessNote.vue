<script setup lang="ts">
defineProps<{ message: string }>();
</script>

<template>
  <div
    v-if="message"
    class="px-4 py-3 rounded-[12px] bg-emerald-50 border border-emerald-200 text-emerald-700 text-[0.88rem] hm-enter"
  >
    {{ message }}
  </div>
</template>
