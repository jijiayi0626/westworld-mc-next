<script setup lang="ts">
import { Empty as FxEmpty } from "fuxsto-design-pro/empty";

withDefaults(defineProps<{ text?: string }>(), { text: "暂无数据" });
</script>

<template>
  <FxEmpty :title="text" size="sm" variant="default" />
</template>
