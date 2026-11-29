<script setup lang="ts">
defineProps<{ message: string }>();
</script>

<template>
  <div
    v-if="message"
    class="px-4 py-3 rounded-[12px] bg-red-50 border border-red-200 text-red-600 text-[0.88rem] hm-enter"
  >
    {{ message }}
  </div>
</template>
