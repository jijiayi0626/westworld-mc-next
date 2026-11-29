<script setup lang="ts">
defineProps<{ switchKey: string | number }>();
</script>

<template>
  <div :key="switchKey" class="hm-enter">
    <slot />
  </div>
</template>
