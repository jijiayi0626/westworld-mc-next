<script setup lang="ts">
import { Field } from "@/components/ui";

defineProps<{ label: string; hint?: string }>();
</script>

<template>
  <Field :label="label" :hint="hint">
    <slot />
  </Field>
</template>
