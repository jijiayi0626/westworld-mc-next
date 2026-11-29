<script setup lang="ts">
import { computed } from "vue";
import Badge from "./Badge.vue";
import { statusBadge } from "./format";

const props = defineProps<{ status: string }>();
const info = computed(() => statusBadge(props.status));
</script>

<template>
  <Badge :color="info.color">{{ info.label }}</Badge>
</template>
