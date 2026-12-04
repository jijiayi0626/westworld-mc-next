<script setup lang="ts">
import { Spinner as FxSpinner } from "fuxsto-design-pro/spinner";

withDefaults(defineProps<{ text?: string }>(), { text: "加载中..." });
</script>

<template>
  <div class="py-14 text-center text-slate-500 text-sm flex flex-col items-center gap-3">
    <FxSpinner size="sm" tone="current" />
    {{ text }}
  </div>
</template>
