<script setup lang="ts">
import { computed } from "vue";

type BtnVariant = "primary" | "danger" | "ghost" | "subtle";
type BtnSize = "sm" | "md";

const props = withDefaults(
  defineProps<{
    variant?: BtnVariant;
    size?: BtnSize;
    type?: "button" | "submit" | "reset";
    disabled?: boolean;
  }>(),
  { variant: "primary", size: "md", type: "button", disabled: false },
);

const styles: Record<BtnVariant, string> = {
  primary:
    "bg-gradient-to-r from-emerald-500 to-green-600 text-white hover:from-emerald-600 hover:to-green-700 shadow-sm",
  danger: "bg-[#ef4444] text-white hover:bg-[#dc2626]",
  ghost: "bg-white text-slate-600 hover:bg-emerald-50 hover:text-accent-emerald",
  subtle: "bg-emerald-50 text-emerald-700 hover:bg-emerald-100",
};
const sizes: Record<BtnSize, string> = {
  sm: "px-3 py-1.5 text-[0.82rem] rounded-[8px]",
  md: "px-4 py-2 text-[0.9rem] rounded-[12px]",
};

const cls = computed(
  () =>
    `inline-flex items-center justify-center gap-2 font-semibold cursor-pointer transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed hm-press ${styles[props.variant]} ${sizes[props.size]}`,
);
</script>

<template>
  <button :type="type" :disabled="disabled" :class="cls">
    <slot />
  </button>
</template>
