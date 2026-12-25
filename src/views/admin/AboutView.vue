<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Card, Empty, ErrorNote } from "@/components/ui";
import { mdToHtml } from "@/lib/md";
import { APP_VERSION_LABEL } from "@/lib/version";

const PROJECT = {
  name: "westworld-mc-next",
  title: "Westworld 西域之光 · 官方网站",
  repo: "https://github.com/jijiayi0626/westworld-mc-next",
  author: "jijiayi0626",
  email: "mr_jijiayi@outlook.com",
  stack: "Vue 3 + Vite + Tailwind CSS · Cloudflare Workers (Hono) · D1 ×2 · R2",
  version: APP_VERSION_LABEL,
  desc: "本网站为全新重构项目，与旧版 PHP 项目（mc-original）无任何关系。内容由后台「内容管理」「可视化编辑」动态配置，前台刷新即时生效。",
};

type Tab = "info" | "readme" | "changelog";

const tabs: { key: Tab; label: string }[] = [
  { key: "info", label: "项目信息" },
  { key: "readme", label: "README" },
  { key: "changelog", label: "更新日志" },
];

const tab = ref<Tab>("info");
const md = ref<{ readme: string; changelog: string } | null>(null);
const error = ref("");

async function load() {
  try {
    const [readme, changelog] = await Promise.all([
      fetch("/docs/README.md").then((r) => (r.ok ? r.text() : Promise.reject(new Error("README 加载失败")))),
      fetch("/docs/CHANGELOG.md").then((r) => (r.ok ? r.text() : Promise.reject(new Error("更新日志加载失败")))),
    ]);
    md.value = { readme, changelog };
  } catch (e) {
    error.value = e instanceof Error ? e.message : "文档加载失败";
  }
}

watch(
  [tab, md],
  () => {
    if (tab.value !== "info" && !md.value) void load();
  },
  { immediate: true },
);

const infoRows = computed(() => [
  { label: "项目仓库", value: PROJECT.repo, link: true },
  { label: "开发者", value: PROJECT.author, link: false },
  { label: "联系邮箱", value: PROJECT.email, link: false },
  { label: "技术栈", value: PROJECT.stack, link: false },
  { label: "版本", value: PROJECT.version, link: false },
]);

const mdHtml = computed(() =>
  mdToHtml(tab.value === "readme" ? md.value?.readme ?? "" : md.value?.changelog ?? ""),
);
</script>

<template>
  <div class="px-6 py-6">
    <h1 class="text-[1.35rem] font-bold text-slate-900 mb-6">关于本站</h1>

    <!-- Tab 导航 -->
    <div class="flex gap-1 mb-6 bg-slate-100 rounded-[12px] p-1 w-fit max-w-full overflow-x-auto">
      <button
        v-for="t in tabs"
        :key="t.key"
        type="button"
        :class="[
          'px-4 py-2 rounded-[8px] text-[0.88rem] font-medium whitespace-nowrap transition-colors cursor-pointer',
          tab === t.key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800',
        ]"
        @click="tab = t.key"
      >
        {{ t.label }}
      </button>
    </div>

    <Card v-if="tab === 'info'" class="max-w-xl mb-6">
      <div class="flex items-center gap-4 mb-6">
        <div class="w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-400 to-green-600 flex items-center justify-center text-white text-2xl font-extrabold shadow-md flex-shrink-0">
          {{ PROJECT.name.slice(0, 1).toUpperCase() }}
        </div>
        <div class="min-w-0">
          <div class="text-[1.15rem] font-extrabold text-slate-900 truncate">{{ PROJECT.name }}</div>
          <div class="text-slate-500 text-[0.9rem] truncate">{{ PROJECT.title }}</div>
        </div>
      </div>

      <div class="flex flex-col divide-y divide-slate-100 text-[0.95rem]">
        <div v-for="row in infoRows" :key="row.label" class="py-3 flex items-center justify-between gap-4">
          <span class="text-slate-400 flex-shrink-0">{{ row.label }}</span>
          <a
            v-if="row.link"
            :href="row.value"
            target="_blank"
            rel="noopener noreferrer"
            class="text-emerald-600 hover:underline truncate text-right"
          >
            {{ row.value }}
          </a>
          <span v-else class="text-slate-800 font-medium truncate text-right">{{ row.value }}</span>
        </div>
      </div>

      <div class="mt-6 pt-4 border-t border-slate-100 text-slate-500 text-[0.88rem] leading-relaxed">{{ PROJECT.desc }}</div>
    </Card>

    <Card v-else>
      <ErrorNote :message="error" />
      <Empty v-if="!md && !error" text="文档加载中..." />
      <div v-else class="md-view text-[0.9rem] text-slate-700 leading-relaxed max-w-[860px]" v-html="mdHtml" />
    </Card>
  </div>
</template>
