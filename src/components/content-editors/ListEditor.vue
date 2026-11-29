<script setup lang="ts">
import { Input, Btn } from "@/components/ui";

const props = defineProps<{ label: string; items: string[] }>();
const emit = defineEmits<{ (e: "update:items", v: string[]): void }>();

function update(i: number, v: string) {
  emit("update:items", props.items.map((x, idx) => (idx === i ? v : x)));
}
function remove(i: number) {
  emit("update:items", props.items.filter((_, idx) => idx !== i));
}
function add() {
  emit("update:items", [...props.items, ""]);
}
</script>

<template>
  <div class="flex flex-col gap-2">
    <span class="text-slate-500 text-[0.85rem] font-medium ml-1">{{ label }}</span>
    <div v-for="(item, i) in items" :key="i" class="flex items-center gap-2">
      <Input :model-value="item" @update:model-value="(v) => update(i, v)" />
      <Btn size="sm" variant="danger" @click="remove(i)">删</Btn>
    </div>
    <div>
      <Btn size="sm" variant="ghost" @click="add">+ 添加</Btn>
    </div>
  </div>
</template>
