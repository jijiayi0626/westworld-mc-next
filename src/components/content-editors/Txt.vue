<script setup lang="ts">
import { Input } from "@/components/ui";

withDefaults(defineProps<{ value?: string; placeholder?: string }>(), {
  value: "",
  placeholder: "",
});
defineEmits<{ (e: "update:value", v: string): void }>();
</script>

<template>
  <Input
    :model-value="value ?? ''"
    :placeholder="placeholder"
    @update:model-value="(v) => $emit('update:value', v)"
  />
</template>
