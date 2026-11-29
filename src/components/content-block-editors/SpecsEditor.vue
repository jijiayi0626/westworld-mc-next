<script setup lang="ts">
import { computed } from "vue";
import type { SiteContent } from "@/lib/content";
import type { Setter } from "@/components/content-editors/index";
import { Row, Txt, LongTxt, ImgTxt, Section, ObjectsEditor } from "@/components/content-editors/index";

const props = defineProps<{ content: SiteContent; set: Setter }>();
const s = computed(() => props.content.specs);

function upd(patch: Partial<SiteContent["specs"]>) {
  props.set("specs", { ...s.value, ...patch });
}

const cpuOptions = computed(() => [
  { key: "amd" as const, label: "AMD", src: "/png/cpu-amd.svg" },
  { key: "intel" as const, label: "Intel", src: "/png/cpu-intel.svg" },
  { key: "" as const, label: "自定义", src: s.value.items[0]?.icon || "" },
]);
</script>

<template>
  <Section title="区块标题">
    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <Row label="标题"><Txt :value="s.title" @update:value="(v) => upd({ title: v })" /></Row>
      <Row label="背景图 URL"><ImgTxt :value="s.bg_image" @update:value="(v) => upd({ bg_image: v })" /></Row>
    </div>
    <Row label="副标题"><LongTxt :value="s.subtitle" @update:value="(v) => upd({ subtitle: v })" /></Row>
  </Section>
  <Section title="处理器图片">
    <p class="text-[0.82rem] text-slate-500 mb-3">
      首页「高性能处理器」卡片使用的芯片图标，可一键切换 AMD / Intel；选择「自定义」后使用下方配置项中填写的图标 URL。
    </p>
    <div class="flex flex-wrap gap-3">
      <button
        v-for="opt in cpuOptions"
        :key="opt.label"
        type="button"
        :class="[
          'flex items-center gap-3 px-4 py-3 rounded-xl border transition-all cursor-pointer',
          (s.cpu_brand ?? '') === opt.key ? 'border-accent-emerald bg-emerald-50/60' : 'border-slate-200 hover:border-slate-300',
        ]"
        @click="upd({ cpu_brand: opt.key })"
      >
        <img :src="opt.src" :alt="opt.label" class="w-10 h-10 object-contain" />
        <span class="text-[0.88rem] font-semibold text-slate-700">{{ opt.label }}</span>
      </button>
    </div>
  </Section>
  <Section title="配置项">
    <ObjectsEditor
      label="配置项"
      :fields="[
        { key: 'icon', label: '图标 URL', image: true },
        { key: 'title', label: '名称' },
        { key: 'value', label: '值' },
        { key: 'desc', label: '描述' },
      ]"
      :items="s.items"
      @update:items="(items) => upd({ items })"
    />
  </Section>
</template>
