<script setup lang="ts">
import { computed } from "vue";
import { Badge as FxBadge } from "fuxsto-design-pro/badge";

const props = withDefaults(
  defineProps<{ color?: "green" | "red" | "yellow" | "blue" | "gray" }>(),
  { color: "gray" },
);

const map = {
  green: "success",
  red: "destructive",
  yellow: "warning",
  blue: "info",
  gray: "secondary",
} as const;

const variant = computed(() => map[props.color]);
</script>

<template>
  <FxBadge :variant="variant" size="sm"><slot /></FxBadge>
</template>
