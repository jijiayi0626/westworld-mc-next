<script setup lang="ts">
import { computed } from "vue";

const props = withDefaults(
  defineProps<{ color?: "green" | "red" | "yellow" | "blue" | "gray" }>(),
  { color: "gray" },
);

const map = {
  green: "bg-emerald-50 text-emerald-700 border-emerald-200",
  red: "bg-red-50 text-red-700 border-red-200",
  yellow: "bg-amber-50 text-amber-700 border-amber-200",
  blue: "bg-blue-50 text-blue-700 border-blue-200",
  gray: "bg-slate-100 text-slate-600 border-slate-200",
};

const cls = computed(
  () => `inline-block px-2 py-0.5 rounded-[8px] text-[0.75rem] font-semibold border ${map[props.color]}`,
);
</script>

<template>
  <span :class="cls"><slot /></span>
</template>
