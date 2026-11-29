<script setup lang="ts">
import { ref } from "vue";
import { api } from "@/lib/api";
import { isImageAttachment, type TicketAttachment } from "./ticket-attachments";

const props = withDefaults(
  defineProps<{ value: TicketAttachment[]; max?: number; disabled?: boolean }>(),
  { max: 5, disabled: false },
);
const emit = defineEmits<{ (e: "update:value", next: TicketAttachment[]): void }>();

const inputRef = ref<HTMLInputElement | null>(null);
const uploading = ref(false);
const progress = ref("");
const error = ref("");

async function pick(files: FileList | null) {
  if (!files || files.length === 0) return;
  error.value = "";
  const remain = props.max - props.value.length;
  if (remain <= 0) {
    error.value = `最多上传 ${props.max} 个附件`;
    return;
  }
  const chosen = Array.from(files).slice(0, remain);
  uploading.value = true;
  const uploaded: TicketAttachment[] = [];
  try {
    for (let i = 0; i < chosen.length; i++) {
      progress.value = `上传中 ${i + 1}/${chosen.length}...`;
      const fd = new FormData();
      fd.append("file", chosen[i]);
      const r = await api<TicketAttachment>("/upload/ticket-file", { method: "POST", body: fd });
      uploaded.push(r);
    }
    emit("update:value", [...props.value, ...uploaded]);
  } catch (e) {
    error.value = e instanceof Error ? e.message : "上传失败";
  } finally {
    uploading.value = false;
    progress.value = "";
    if (inputRef.value) inputRef.value.value = "";
  }
}

function removeAt(key: string) {
  emit("update:value", props.value.filter((a) => a.key !== key));
}

function onFileChange(e: Event) {
  void pick((e.target as HTMLInputElement).files);
}
</script>

<template>
  <div class="flex flex-col gap-2">
    <div class="flex flex-wrap items-center gap-2">
      <label
        class="inline-flex items-center gap-2 px-3 py-2 rounded-[8px] border border-slate-200 bg-white text-[0.82rem] font-medium text-slate-600 hover:bg-slate-50 transition-colors"
        :class="uploading || disabled || value.length >= max ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'"
      >
        <input
          ref="inputRef"
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,application/zip"
          class="hidden"
          :disabled="uploading || disabled || value.length >= max"
          @change="onFileChange"
        />
        {{ uploading ? progress || "上传中..." : "添加附件" }}
      </label>
      <span class="text-[0.72rem] text-slate-400">
        图片 / PDF / ZIP，单个 ≤ 10MB，最多 {{ max }} 个（{{ value.length }}/{{ max }}）
      </span>
    </div>
    <div v-if="error" class="text-[0.78rem] text-red-500">{{ error }}</div>
    <div v-if="value.length > 0" class="flex flex-wrap gap-2">
      <div v-for="a in value" :key="a.key" class="relative border border-slate-200 rounded-[8px] overflow-hidden bg-white">
        <img v-if="isImageAttachment(a)" :src="a.url" :alt="a.name" class="w-20 h-20 object-cover" />
        <span v-else class="flex flex-col items-center justify-center w-20 h-20 px-1 text-center">
          <span class="text-[0.66rem] font-bold text-slate-500">{{ a.key.toLowerCase().endsWith(".zip") ? "ZIP" : "PDF" }}</span>
          <span class="text-[0.62rem] text-slate-600 line-clamp-2 break-all">{{ a.name }}</span>
        </span>
        <button
          type="button"
          class="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/55 text-white text-[0.7rem] leading-none flex items-center justify-center cursor-pointer hover:bg-black/75"
          title="移除附件"
          @click="removeAt(a.key)"
        >
          ×
        </button>
      </div>
    </div>
  </div>
</template>
