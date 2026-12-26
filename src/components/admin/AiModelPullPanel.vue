<script setup lang="ts">
import { computed, ref, watch } from "vue";

const props = withDefaults(
  defineProps<{
    models: string[];
    loading?: boolean;
    error?: string;
    templateUsed?: string;
    saving?: boolean;
  }>(),
  { loading: false, error: "", templateUsed: "", saving: false },
);

const emit = defineEmits<{
  apply: [selected: string[]];
  close: [];
  reload: [];
}>();

const keyword = ref("");
const selected = ref<string[]>([]);

watch(
  () => props.models,
  (list) => {
    selected.value = [...list];
  },
  { immediate: true },
);

const filtered = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  if (!kw) return props.models;
  return props.models.filter((m) => m.toLowerCase().includes(kw));
});

function toggle(m: string) {
  selected.value = selected.value.includes(m)
    ? selected.value.filter((x) => x !== m)
    : [...selected.value, m];
}

function selectFiltered(all: boolean) {
  const set = new Set(selected.value);
  for (const m of filtered.value) {
    if (all) set.add(m);
    else set.delete(m);
  }
  selected.value = [...set];
}
</script>

<template>
  <div class="mt-3 border border-emerald-200 bg-emerald-50/40 rounded-[12px] p-3">
    <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
      <div class="text-[0.84rem] font-semibold text-slate-700">
        上游可用模型
        <span class="ml-1 font-normal text-slate-500">
          <template v-if="loading">正在拉取...</template>
          <template v-else>共 {{ models.length }} 个，已勾选 {{ selected.length }} 个</template>
        </span>
        <span v-if="templateUsed" class="ml-2 text-[0.72rem] font-mono text-emerald-700">接口：{{ templateUsed }}</span>
      </div>
      <div class="flex items-center gap-2">
        <button type="button" :disabled="loading" @click="emit('reload')" class="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[0.76rem] text-slate-600 hover:bg-slate-50 cursor-pointer disabled:opacity-50">重新拉取</button>
        <button type="button" @click="emit('close')" class="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[0.76rem] text-slate-500 hover:bg-slate-50 cursor-pointer">收起</button>
      </div>
    </div>

    <p v-if="error" class="text-[0.8rem] text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2 my-2">{{ error }}</p>
    <template v-else>
      <div class="flex flex-wrap items-center gap-2 mb-2">
        <input
          v-model="keyword"
          class="flex-1 min-w-[180px] bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-[0.82rem] focus:outline-none focus:border-emerald-500"
          placeholder="搜索过滤模型名，如 flash / deepseek / claude..."
        />
        <button type="button" @click="selectFiltered(true)" class="text-[0.76rem] text-emerald-700 hover:underline cursor-pointer bg-transparent border-none">全选筛选结果</button>
        <button type="button" @click="selectFiltered(false)" class="text-[0.76rem] text-slate-500 hover:underline cursor-pointer bg-transparent border-none">取消筛选结果</button>
      </div>
      <div v-if="loading" class="text-[0.8rem] text-slate-400 py-4 text-center">正在从上游拉取模型列表...</div>
      <div v-else class="max-h-48 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 bg-white rounded-lg border border-slate-100 p-2">
        <label
          v-for="m in filtered"
          :key="m"
          class="flex items-center gap-2 px-2 py-1 rounded-md hover:bg-emerald-50 cursor-pointer text-[0.78rem] font-mono text-slate-700 truncate"
          :title="m"
        >
          <input type="checkbox" :checked="selected.includes(m)" @change="toggle(m)" class="accent-emerald-600 flex-shrink-0" />
          <span class="truncate">{{ m }}</span>
        </label>
        <p v-if="!filtered.length" class="col-span-full text-center text-slate-400 text-[0.8rem] py-3 m-0">没有匹配的模型</p>
      </div>
      <div class="mt-2.5 flex items-center gap-3">
        <button
          type="button"
          :disabled="!selected.length || saving || loading"
          @click="emit('apply', selected)"
          class="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[0.8rem] font-semibold disabled:opacity-50 cursor-pointer border-none"
        >{{ saving ? "保存中..." : `添加所选模型 (${selected.length})` }}</button>
        <span class="text-[0.74rem] text-slate-500">点选/勾选模型后一键加入，也可只挑常用的几个填入</span>
      </div>
    </template>
  </div>
</template>
