<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { api } from "@/lib/api";
import { Btn, ErrorNote, PageHeader, SuccessNote } from "@/components/ui";
import { defaultContent, type SiteContent } from "@/lib/content";
import { useSiteContent } from "@/stores/site";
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

import Hero from "@/components/Hero.vue";
import SpecsSection from "@/components/SpecsSection.vue";
import HelpSteps from "@/components/HelpSteps.vue";
import FeaturesSection from "@/components/FeaturesSection.vue";
import GalleryCarousel from "@/components/GalleryCarousel.vue";
import TeamCarousel from "@/components/TeamCarousel.vue";
import ContactForm from "@/components/ContactForm.vue";
import CommunitySection from "@/components/CommunitySection.vue";

const blocks: { key: string; label: string }[] = [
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

const content = ref<SiteContent>(JSON.parse(JSON.stringify(defaultContent)) as SiteContent);
const loading = ref(true);
const saving = ref(false);
const error = ref("");
const success = ref("");
const tab = ref("site");

// 实时预览：预览区组件统一读取全局 siteContent，编辑期间用本地内容就地覆盖，
// 离开页面时恢复打开前的快照。
const preview = useSiteContent();
const snapshot = JSON.parse(JSON.stringify(preview)) as SiteContent;

watch(
  content,
  (c) => {
    Object.assign(preview, JSON.parse(JSON.stringify(c)));
  },
  { deep: true, immediate: true },
);

onBeforeUnmount(() => {
  Object.assign(preview, snapshot);
});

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
    success.value = "已保存，前台刷新即生效";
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
</script>

<template>
  <div>
    <PageHeader
      title="可视化编辑"
      desc="左侧选择区块，中间实时预览，右侧编辑字段；保存后前台刷新即生效"
    >
      <template #right>
        <div class="flex gap-2">
          <Btn variant="ghost" @click="reset">恢复默认</Btn>
          <Btn :disabled="saving" @click="save">{{ saving ? "保存中..." : "保存全部" }}</Btn>
        </div>
      </template>
    </PageHeader>

    <ErrorNote :message="error" />
    <div v-if="success" class="mb-4"><SuccessNote :message="success" /></div>

    <div v-if="loading" class="rounded-xl border border-slate-200 p-8 text-center text-slate-400 text-sm bg-white">
      加载内容中...
    </div>
    <div v-else class="flex flex-col lg:flex-row gap-4 lg:h-[calc(100vh-190px)]">
      <!-- 左：区块列表 -->
      <aside class="lg:w-44 flex-shrink-0">
        <div class="flex lg:flex-col gap-2 overflow-x-auto lg:overflow-visible pb-2 lg:pb-0">
          <button
            v-for="b in blocks"
            :key="b.key"
            type="button"
            :class="[
              'flex-shrink-0 px-4 py-3 rounded-[12px] text-left text-[0.85rem] font-semibold cursor-pointer border transition-all duration-200 whitespace-nowrap lg:whitespace-normal',
              tab === b.key
                ? 'bg-accent-emerald text-white border-accent-emerald shadow-sm'
                : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/50',
            ]"
            @click="tab = b.key"
          >
            {{ b.label }}
          </button>
        </div>
      </aside>

      <!-- 中：实时预览 -->
      <div class="flex-1 min-w-0 flex flex-col">
        <div class="flex items-center justify-between px-3 py-2 rounded-t-[16px] bg-[#0b1220] border border-b-0 border-white/10 text-[0.8rem] text-slate-400">
          <span>实时预览（仅示意，完整页面请访问前台）</span>
          <span class="text-emerald-400">已同步编辑内容</span>
        </div>
        <div class="visual-preview flex-1 min-h-[420px] lg:min-h-0 bg-[#0f172a] rounded-b-[16px] border border-white/10 overflow-y-auto">
          <Hero />
          <SpecsSection />
          <HelpSteps />
          <FeaturesSection />
          <GalleryCarousel />
          <TeamCarousel />
          <ContactForm />
          <CommunitySection />
        </div>
      </div>

      <!-- 右：字段表单 -->
      <aside class="lg:w-[360px] flex-shrink-0 lg:overflow-y-auto lg:max-h-[calc(100vh-190px)]">
        <div class="rounded-[16px] bg-white border border-slate-200 p-4">
          <h3 class="text-[0.95rem] font-bold text-slate-800 mb-3 flex items-center gap-2">
            编辑「{{ blocks.find((b) => b.key === tab)?.label }}」
          </h3>
          <SiteEditor v-if="tab === 'site'" :content="content" :set="set" />
          <HeroEditor v-else-if="tab === 'hero'" :content="content" :set="set" />
          <SpecsEditor v-else-if="tab === 'specs'" :content="content" :set="set" />
          <HelpEditor v-else-if="tab === 'help'" :content="content" :set="set" />
          <FeaturesEditor v-else-if="tab === 'features'" :content="content" :set="set" />
          <GalleryEditor v-else-if="tab === 'gallery'" :content="content" :set="set" />
          <TeamEditor v-else-if="tab === 'team'" :content="content" :set="set" />
          <ContactEditor v-else-if="tab === 'contact'" :content="content" :set="set" />
          <CommunityEditor v-else-if="tab === 'community'" :content="content" :set="set" />
          <div class="mt-4 pt-3 border-t border-slate-100">
            <Btn :disabled="saving" class="w-full" @click="save">
              {{ saving ? "保存中..." : "保存全部修改" }}
            </Btn>
          </div>
        </div>
      </aside>
    </div>
  </div>
</template>
