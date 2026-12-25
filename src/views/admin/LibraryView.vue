<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { api } from "@/lib/api";
import { Empty, ErrorNote, SuccessNote } from "@/components/ui";
import Modal from "@/components/Modal.vue";

interface LibItem {
  key: string;
  url: string;
  size: number;
  uploaded: string | null;
  system?: boolean;
  in_use?: boolean;
  name?: string;
}

const items = ref<LibItem[] | null>(null);
const error = ref("");
const success = ref("");
const uploading = ref(false);
const cleaning = ref(false);
const keyword = ref("");
const copied = ref("");
const tab = ref<"mine" | "system">("mine");
const preview = ref<LibItem | null>(null);
const fileRef = ref<HTMLInputElement | null>(null);

async function load(which: "mine" | "system" = "mine") {
  try {
    items.value = null;
    items.value = await api<LibItem[]>(`/upload/admin/library?tab=${which}`);
  } catch (e) {
    error.value = e instanceof Error ? e.message : "加载失败";
    if (items.value === null) items.value = [];
  }
}

watch(tab, (t) => void load(t), { immediate: true });

const libTabs = [
  { key: "mine", label: "我上传的图片" },
  { key: "system", label: "系统默认图片" },
] as const;

function setTab(k: "mine" | "system") {
  tab.value = k;
}

async function upload(file: File) {
  error.value = "";
  success.value = "";
  uploading.value = true;
  try {
    const fd = new FormData();
    fd.append("file", file);
    await api<{ url: string }>("/upload/image", { method: "POST", body: fd });
    success.value = "图片已上传";
    if (fileRef.value) fileRef.value.value = "";
    await load("mine");
  } catch (e) {
    error.value = e instanceof Error ? e.message : "上传失败";
  } finally {
    uploading.value = false;
  }
}

function onFileChange(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0];
  if (f) void upload(f);
}

async function remove(item: LibItem) {
  if (item.system) {
    error.value = "系统默认图片不可删除（页面引用它，删除会导致显示异常）";
    return;
  }
  if (item.in_use && !confirm("这张图片似乎正在被页面引用，删除后可能导致显示异常。仍要删除？")) return;
  if (!confirm("确定删除这张图片？此操作不可撤销。")) return;
  error.value = "";
  success.value = "";
  try {
    await api("/upload/admin/library/delete", { method: "POST", body: JSON.stringify({ key: item.key }) });
    await load();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "删除失败";
  }
}

// 扫描并清理未被任何页面/内容引用的孤儿图片
async function cleanupOrphans() {
  error.value = "";
  success.value = "";
  cleaning.value = true;
  try {
    const r = await api<{ orphans: LibItem[]; total: number; scanned: number }>("/upload/admin/library/orphans");
    if (r.total === 0) {
      success.value = `已扫描 ${r.scanned} 张图片，没有发现未使用的图片`;
      return;
    }
    const previewText = r.orphans.slice(0, 6).map((o) => `· ${o.key}`).join("\n");
    if (!confirm(`发现 ${r.total} 张未被引用的图片（共扫描 ${r.scanned} 张），清理后将永久删除：\n\n${previewText}${r.total > 6 ? `\n… 其余 ${r.total - 6} 张` : ""}\n\n确认清理？`)) {
      success.value = `发现 ${r.total} 张未使用图片，已取消清理`;
      return;
    }
    const done = await api<{ total: number; skipped: { key: string; reason: string }[] }>("/upload/admin/library/cleanup", {
      method: "POST",
      body: JSON.stringify({}),
    });
    success.value = `已清理 ${done.total} 张未使用图片${done.skipped.length ? `，${done.skipped.length} 张被跳过（仍被引用或删除失败）` : ""}`;
    await load(tab.value);
  } catch (e) {
    error.value = e instanceof Error ? e.message : "清理失败";
  } finally {
    cleaning.value = false;
  }
}

async function copy(url: string) {
  try {
    await navigator.clipboard.writeText(url);
  } catch {
    // ignore
  }
  copied.value = url;
  setTimeout(() => (copied.value = ""), 1500);
}

// 重命名（image_meta 存储，不影响文件本身；回车保存，Esc 取消）
async function rename(item: LibItem, name: string) {
  error.value = "";
  success.value = "";
  try {
    await api("/upload/admin/library/rename", { method: "POST", body: JSON.stringify({ key: item.key, name }) });
    success.value = name ? `已命名为「${name}」` : "已清除名称";
    await load();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "重命名失败";
  }
}

function startRename(item: LibItem) {
  const input = window.prompt("设置图片名称（留空清除）", item.name || "");
  if (input === null) return;
  void rename(item, input.trim());
}

function openPreview(i: LibItem) {
  preview.value = i;
}

function previewRename() {
  const current = preview.value;
  preview.value = null;
  if (current) startRename(current);
}

const filtered = computed(() => (items.value ?? []).filter((i) => !keyword.value || i.key.toLowerCase().includes(keyword.value.toLowerCase())));
</script>

<template>
  <div class="px-6 py-6">
    <div class="flex items-center justify-between mb-6">
      <h1 class="text-[1.35rem] font-bold text-slate-900">图片管理</h1>
      <div class="flex items-center gap-2">
        <button
          type="button"
          @click="cleanupOrphans()"
          :disabled="cleaning || uploading"
          class="inline-flex items-center gap-2 px-4 py-2 rounded-[12px] bg-white border border-slate-200 text-slate-600 text-[0.86rem] font-semibold hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-60"
        >
          {{ cleaning ? "扫描中..." : "清理未使用图片" }}
        </button>
        <label class="cursor-pointer">
          <input
            ref="fileRef"
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            class="hidden"
            :disabled="uploading"
            @change="onFileChange"
          />
          <span class="inline-flex items-center gap-2 px-4 py-2 rounded-[12px] bg-[color:var(--green,#10b981)] text-white text-[0.88rem] font-semibold hover:bg-[color:var(--green-dark,#059669)] transition-colors">
            {{ uploading ? "上传中..." : "+ 上传图片" }}
          </span>
        </label>
      </div>
    </div>

    <!-- 分类 Tab + 检索区 -->
    <div class="bg-white border border-slate-200 rounded-[16px] p-4 mb-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      <div class="flex flex-wrap items-center gap-2 mb-3">
        <button
          v-for="t in libTabs"
          :key="t.key"
          type="button"
          @click="setTab(t.key)"
          class="px-4 py-2 rounded-full text-[0.85rem] font-medium transition-colors cursor-pointer"
          :class="tab === t.key ? 'bg-[color:var(--green,#10b981)] text-white' : 'bg-slate-50 border border-slate-200 text-slate-600 hover:bg-slate-100'"
        >
          {{ t.label }}
        </button>
      </div>
      <input
        v-model="keyword"
        placeholder="搜索文件名..."
        class="w-full sm:w-[300px] bg-slate-50 border border-slate-200 rounded-[12px] px-4 py-2 text-[0.9rem] text-slate-800 focus:outline-none focus:border-[#3b82f6] placeholder:text-slate-400"
      />
    </div>

    <ErrorNote :message="error" />
    <div v-if="success" class="mb-4"><SuccessNote :message="success" /></div>

    <Empty v-if="items === null" text="加载中..." class="bg-white border border-slate-200 rounded-[16px]" />
    <Empty v-else-if="filtered.length === 0" text="暂无图片，点击右上角上传" class="bg-white border border-slate-200 rounded-[16px]" />
    <div v-else class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
      <div v-for="i in filtered" :key="i.key" class="relative bg-white border border-slate-200 rounded-[12px] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        <img
          :src="i.url"
          :alt="i.name || i.key"
          class="w-full h-32 object-cover cursor-zoom-in"
          loading="lazy"
          @click="openPreview(i)"
        />
        <div class="absolute top-1.5 left-1.5 flex gap-1">
          <span v-if="i.system" class="px-2 py-1 rounded-full bg-emerald-600/85 text-white text-[0.62rem] font-medium backdrop-blur-sm">系统</span>
          <span v-if="i.in_use" class="px-2 py-1 rounded-full bg-emerald-500/85 text-white text-[0.62rem] font-medium">使用中</span>
          <span v-if="!i.system && i.in_use === false" class="px-2 py-1 rounded-full bg-amber-500/85 text-white text-[0.62rem] font-medium" title="未检测到引用，可清理">未使用</span>
        </div>
        <div class="p-3">
          <div class="text-[0.78rem] text-slate-800 font-medium truncate" :title="i.name || i.key">{{ i.name || "未命名" }}</div>
          <div class="font-mono text-[0.64rem] text-slate-400 truncate" :title="i.key">{{ i.key.split("/").pop() }}</div>
          <div class="flex items-center justify-between gap-2 mt-2">
            <button
              type="button"
              @click="copy(i.url)"
              class="px-2 py-1 rounded-[8px] bg-slate-50 border border-slate-200 text-[0.7rem] text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              {{ copied === i.url ? "已复制" : "链接" }}
            </button>
            <button
              type="button"
              @click="startRename(i)"
              class="px-2 py-1 rounded-[8px] bg-slate-50 border border-slate-200 text-[0.7rem] text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              命名
            </button>
            <span
              v-if="i.system"
              class="px-2 py-1 rounded-[8px] bg-slate-50 border border-slate-200 text-[0.7rem] text-slate-300 select-none"
              title="系统默认图片不可删除"
            >
              受保护
            </span>
            <button
              v-else
              type="button"
              @click="remove(i)"
              class="px-2 py-1 rounded-[8px] bg-red-50 border border-red-200 text-[0.7rem] text-red-600 hover:bg-red-100 cursor-pointer"
            >
              删除
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- 大图预览 -->
    <Modal
      :open="!!preview"
      :on-close="() => (preview = null)"
      overlay-class-name="z-[999] bg-black/80 cursor-zoom-out"
      panel-class-name="max-w-[92vw] max-h-[88vh] flex flex-col gap-3"
    >
      <template v-if="preview">
        <img
          :src="preview.url"
          :alt="preview.name || preview.key"
          class="max-w-[92vw] max-h-[76vh] object-contain rounded-[12px] shadow-2xl"
        />
        <div class="flex items-center justify-between gap-3 text-white/85 text-[0.82rem] flex-wrap">
          <span class="truncate">{{ preview.name || "未命名" }} · {{ preview.key }}</span>
          <div class="flex gap-2">
            <button type="button" @click="copy(preview.url)" class="px-3 py-2 rounded-[8px] bg-white/15 hover:bg-white/25 cursor-pointer">
              {{ copied === preview.url ? "已复制" : "复制链接" }}
            </button>
            <button
              type="button"
              @click="previewRename"
              class="px-3 py-2 rounded-[8px] bg-white/15 hover:bg-white/25 cursor-pointer"
            >
              命名
            </button>
            <button type="button" @click="preview = null" class="px-3 py-2 rounded-[8px] bg-white/15 hover:bg-white/25 cursor-pointer">
              关闭
            </button>
          </div>
        </div>
      </template>
    </Modal>
  </div>
</template>
