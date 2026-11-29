<script setup lang="ts" generic="T extends Record<string, unknown>">
import { Input, Btn } from "@/components/ui";
import ImgTxt from "./ImgTxt.vue";

const props = defineProps<{
  label: string;
  fields: { key: string; label: string; image?: boolean }[];
  items: T[];
}>();
const emit = defineEmits<{ (e: "update:items", v: T[]): void }>();

function update(i: number, key: string, v: string) {
  emit("update:items", props.items.map((x, idx) => (idx === i ? ({ ...x, [key]: v } as T) : x)));
}
function remove(i: number) {
  emit("update:items", props.items.filter((_, idx) => idx !== i));
}
function add() {
  emit("update:items", [...props.items, Object.fromEntries(props.fields.map((f) => [f.key, ""])) as T]);
}
function text(item: T, key: string): string {
  return String(item[key] ?? "");
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <span class="text-slate-500 text-[0.85rem] font-medium ml-1">{{ label }}</span>
    <div v-for="(item, i) in items" :key="i" class="bg-slate-50 border border-slate-200 rounded-lg p-3 flex flex-col gap-2">
      <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
        <template v-for="f in fields" :key="f.key">
          <ImgTxt
            v-if="f.image"
            :value="text(item, f.key)"
            :placeholder="f.label"
            @update:value="(v) => update(i, f.key, v)"
          />
          <Input
            v-else
            :placeholder="f.label"
            :model-value="text(item, f.key)"
            @update:model-value="(v) => update(i, f.key, v)"
          />
        </template>
      </div>
      <div class="flex justify-end">
        <Btn size="sm" variant="danger" @click="remove(i)">删除</Btn>
      </div>
    </div>
    <div>
      <Btn size="sm" variant="ghost" @click="add">+ 添加{{ label }}</Btn>
    </div>
  </div>
</template>
