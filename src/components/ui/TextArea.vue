<script setup lang="ts">
import { Textarea as FxTextarea } from "fuxsto-design-pro/textarea";

defineProps<{ modelValue?: string | number | null }>();
const emit = defineEmits<{ (e: "update:modelValue", v: string): void }>();
</script>

<template>
  <FxTextarea
    class="w-full"
    :model-value="String(modelValue ?? '')"
    @update:model-value="emit('update:modelValue', String($event))"
  />
</template>
