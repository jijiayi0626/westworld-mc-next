<script setup lang="ts">
import { Input as FxInput } from "fuxsto-design-pro/input";

defineProps<{ modelValue?: string | number | null }>();
const emit = defineEmits<{ (e: "update:modelValue", v: string): void }>();
</script>

<template>
  <FxInput
    class="w-full"
    :model-value="modelValue ?? ''"
    @update:model-value="emit('update:modelValue', String($event))"
  />
</template>
