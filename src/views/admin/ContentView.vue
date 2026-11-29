<script setup lang="ts">
import { onMounted, ref } from "vue";
import { api } from "@/lib/api";
import { Btn, Card, ErrorNote, PageHeader, SuccessNote } from "@/components/ui";
import { defaultContent, type SiteContent } from "@/lib/content";
import type { Setter } from "@/components/content-editors/index";
import {
  SiteEditor,
  HeroEditor,
  SpecsEditor,
  HelpEditor,
  FeaturesEditor,
  GalleryEditor,
  TeamEditor,
  ContactEditor,
  CommunityEditor,
} from "@/components/content-block-editors/index";

const content = ref<SiteContent>(JSON.parse(JSON.stringify(defaultContent)) as SiteContent);
const loading = ref(true);
const saving = ref(false);
const error = ref("");
const success = ref("");
const tab = ref("site");

async function load() {
  try {
    const data = await api<SiteContent | null>("/content/site");
    if (data) content.value = { ...defaultContent, ...data };
  } catch (e) {
    error.value = e instanceof Error ? e.message : "加载失败";
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  void load();
});

const set: Setter = (key, value) => {
  content.value = { ...content.value, [key]: value } as SiteContent;
};

async function save() {
  error.value = "";
  success.value = "";
  saving.value = true;
  try {
    await api("/content/admin/site", { method: "POST", body: JSON.stringify({ content: content.value }) });
    success.value = "已保存，刷新页面即可生效";
  } catch (e) {
    error.value = e instanceof Error ? e.message : "保存失败";
  } finally {
    saving.value = false;
  }
}

function reset() {
  if (!confirm("确定恢复为代码内置默认内容？当前所有自定义改动将丢失。")) return;
  content.value = structuredClone(defaultContent);
  success.value = "";
  error.value = "";
}

const tabs: { key: string; label: string }[] = [
  { key: "site", label: "站点信息" },
  { key: "hero", label: "首页 Hero" },
  { key: "specs", label: "服务器配置" },
  { key: "help", label: "下载帮助" },
  { key: "features", label: "游戏特色" },
  { key: "gallery", label: "游戏截图" },
  { key: "team", label: "管理团队" },
  { key: "contact", label: "联系我们" },
  { key: "community", label: "社区" },
];
</script>

<template>
  <div>
    <PageHeader title="内容管理" desc="编辑站点各区块文案与图片，保存后前台刷新即生效">
      <template #right>
        <div class="flex gap-2">
          <Btn variant="ghost" @click="reset">恢复默认</Btn>
          <Btn :disabled="saving" @click="save">{{ saving ? "保存中..." : "保存全部" }}</Btn>
        </div>
      </template>
    </PageHeader>

    <div class="flex flex-wrap gap-2 mb-6">
      <button
        v-for="t in tabs"
        :key="t.key"
        type="button"
        :class="[
          'px-4 py-2 rounded-full text-[0.88rem] font-semibold cursor-pointer border transition-all duration-300',
          tab === t.key
            ? 'bg-accent-emerald text-white border-accent-emerald shadow-sm'
            : 'bg-slate-50 text-slate-800/70 border-slate-200 hover:bg-white/15 hover:text-slate-800',
        ]"
        @click="tab = t.key"
      >
        {{ t.label }}
      </button>
    </div>

    <ErrorNote :message="error" />
    <div v-if="success" class="mb-4"><SuccessNote :message="success" /></div>

    <Card v-if="loading"><p class="text-slate-500 text-sm">加载中...</p></Card>
    <div v-else class="flex flex-col gap-0">
      <SiteEditor v-if="tab === 'site'" :content="content" :set="set" />
      <HeroEditor v-else-if="tab === 'hero'" :content="content" :set="set" />
      <SpecsEditor v-else-if="tab === 'specs'" :content="content" :set="set" />
      <HelpEditor v-else-if="tab === 'help'" :content="content" :set="set" />
      <FeaturesEditor v-else-if="tab === 'features'" :content="content" :set="set" />
      <GalleryEditor v-else-if="tab === 'gallery'" :content="content" :set="set" />
      <TeamEditor v-else-if="tab === 'team'" :content="content" :set="set" />
      <ContactEditor v-else-if="tab === 'contact'" :content="content" :set="set" />
      <CommunityEditor v-else-if="tab === 'community'" :content="content" :set="set" />
    </div>
  </div>
</template>
