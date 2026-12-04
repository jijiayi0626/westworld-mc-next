<script setup lang="ts">
import { computed } from "vue";
import { Button as FxButton } from "fuxsto-design-pro/button";

type BtnVariant = "primary" | "danger" | "ghost" | "subtle";
type BtnSize = "sm" | "md";

const props = withDefaults(
  defineProps<{
    variant?: BtnVariant;
    size?: BtnSize;
    type?: "button" | "submit" | "reset";
    disabled?: boolean;
    loading?: boolean;
  }>(),
  { variant: "primary", size: "md", type: "button", disabled: false, loading: false },
);

const variantMap = {
  primary: "primary",
  danger: "destructive",
  ghost: "ghost",
  subtle: "secondary",
} as const;

const fxVariant = computed(() => variantMap[props.variant]);
const fxSize = computed(() => (props.size === "sm" ? "sm" : "md"));
</script>

<template>
  <FxButton :variant="fxVariant" :size="fxSize" :type="type" :disabled="disabled" :loading="loading">
    <slot />
  </FxButton>
</template>
