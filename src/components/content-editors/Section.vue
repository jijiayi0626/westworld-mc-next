<script setup lang="ts">
import { Card } from "@/components/ui";

defineProps<{ title: string }>();
</script>

<template>
  <Card class="mb-5">
    <h3 class="text-[1.05rem] font-bold text-slate-800 mb-4 border-b border-slate-200 pb-3">{{ title }}</h3>
    <div class="flex flex-col gap-4">
      <slot />
    </div>
  </Card>
</template>
