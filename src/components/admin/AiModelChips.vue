<script setup lang="ts">
import { ref } from "vue";

const props = withDefaults(
  defineProps<{
    models: string[];
    model: string;
    /** 可选：模型名 -> 测速标签（如 "68.4 t/s"） */
    speedLabels?: Record<string, string>;
    compact?: boolean;
  }>(),
  { speedLabels: () => ({}), compact: false },
);

const emit = defineEmits<{
  "update:models": [value: string[]];
  "update:model": [value: string];
}>();

const draft = ref("");
const tip = ref("");

function addModels() {
  const raw = draft.value.trim();
  if (!raw) return;
  const parts = raw.split(/[\s,，、;；]+/).map((s) => s.trim()).filter(Boolean).slice(0, 60);
  const next = [...props.models];
  let added = 0;
  for (const m of parts) {
    if (m.length > 120 || next.includes(m)) continue;
    next.push(m);
    added++;
    if (next.length >= 30) break;
  }
  emit("update:models", next);
  if (!props.model && next[0]) emit("update:model", next[0]);
  tip.value = added ? `已添加 ${added} 个模型` : "这些模型已在列表中";
  draft.value = "";
  setTimeout(() => (tip.value = ""), 2000);
}

function removeModel(m: string) {
  const next = props.models.filter((x) => x !== m);
  emit("update:models", next);
  if (props.model === m) emit("update:model", next[0] || "");
}

function setDefault(m: string) {
  emit("update:model", m);
}
</script>

<template>
  <div>
    <div v-if="models.length" class="flex flex-wrap gap-1.5 mb-2" :class="compact ? 'gap-1' : ''">
      <span
        v-for="m in models"
        :key="m"
        class="inline-flex items-center rounded-lg border text-[0.78rem] transition-colors"
        :class="m === model
          ? 'bg-emerald-50 border-emerald-300 text-emerald-800 font-semibold'
          : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-300'"
      >
        <button
          type="button"
          class="px-2.5 py-1 cursor-pointer font-mono bg-transparent border-none text-inherit"
          :title="m === model ? '当前默认模型' : '点击设为默认模型'"
          @click="setDefault(m)"
        >
          <span v-if="m === model" class="mr-1 text-emerald-600">★</span>{{ m }}
        </button>
        <span v-if="speedLabels[m]" class="pr-1.5 text-[0.7rem] font-mono text-sky-700 font-semibold">{{ speedLabels[m] }}</span>
        <button
          type="button"
          class="pr-2 pl-0.5 py-1 text-slate-400 hover:text-red-500 cursor-pointer bg-transparent border-none"
          aria-label="移除模型"
          @click="removeModel(m)"
        >×</button>
      </span>
    </div>
    <div class="flex gap-2">
      <input
        v-model="draft"
        class="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-[10px] px-3 py-2 text-slate-800 text-[0.84rem] font-mono focus:outline-none focus:border-emerald-500"
        placeholder="输入模型名回车添加，也可粘贴多个（逗号/空格分隔）"
        @keydown.enter.prevent="addModels"
      />
      <button
        type="button"
        @click="addModels"
        class="px-3 py-2 rounded-[10px] bg-slate-100 hover:bg-slate-200 text-slate-700 text-[0.8rem] font-medium whitespace-nowrap cursor-pointer border-none"
      >添加模型</button>
    </div>
    <p v-if="tip" class="text-[0.75rem] text-emerald-600 mt-1 mb-0">{{ tip }}</p>
  </div>
</template>
