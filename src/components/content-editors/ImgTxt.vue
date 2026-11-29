<script setup lang="ts">
import { ref } from "vue";
import { Input } from "@/components/ui";
import Modal from "@/components/Modal.vue";
import { api } from "@/lib/api";

withDefaults(defineProps<{ value?: string; placeholder?: string }>(), {
  value: "",
  placeholder: "",
});
const emit = defineEmits<{ (e: "update:value", v: string): void }>();

const open = ref(false);
const items = ref<{ url: string; key: string }[] | null>(null);
const libError = ref("");

async function openLib() {
  open.value = true;
  libError.value = "";
  try {
    items.value = await api<{ url: string; key: string }[]>("/upload/admin/library");
  } catch (e) {
    libError.value = e instanceof Error ? e.message : "图库加载失败";
    items.value = [];
  }
}

function close() {
  open.value = false;
}

function pick(url: string) {
  emit("update:value", url);
  close();
}
</script>

<template>
  <div class="flex items-center gap-2">
    <Input
      :model-value="value ?? ''"
      :placeholder="placeholder"
      @update:model-value="(v) => $emit('update:value', v)"
    />
    <button
      type="button"
      class="flex-shrink-0 px-3 py-2 rounded-lg bg-slate-100 border border-slate-200 text-slate-600 text-[0.82rem] font-semibold hover:bg-slate-200 cursor-pointer"
      @click="openLib"
    >
      图库
    </button>
  </div>
  <Modal
    :open="open"
    :on-close="close"
    overlay-class-name="z-50 bg-black/40"
    panel-class-name="bg-white rounded-2xl w-full max-w-2xl max-h-[80vh] overflow-hidden shadow-xl flex flex-col"
    label="从图库选择图片"
  >
    <div class="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
      <h3 class="font-bold text-slate-800">从图库选择图片</h3>
      <button type="button" class="text-slate-400 hover:text-slate-600 cursor-pointer text-xl leading-none" @click="close">×</button>
    </div>
    <div class="p-4 overflow-y-auto flex-1">
      <p v-if="libError" class="text-red-500 text-[0.85rem] mb-3">{{ libError }}</p>
      <p v-if="items === null" class="text-slate-400 text-sm text-center py-10">加载中...</p>
      <p v-else-if="items.length === 0" class="text-slate-400 text-sm text-center py-10">图库为空，请先到「图片管理」上传图片</p>
      <div v-else class="grid grid-cols-3 sm:grid-cols-4 gap-3">
        <button
          v-for="i in items"
          :key="i.key"
          type="button"
          class="rounded-lg overflow-hidden border border-slate-200 hover:border-emerald-400 hover:shadow-md transition-all cursor-pointer bg-slate-50"
          @click="pick(i.url)"
        >
          <img :src="i.url" :alt="i.key" class="w-full h-20 object-cover" loading="lazy" />
        </button>
      </div>
    </div>
  </Modal>
</template>
