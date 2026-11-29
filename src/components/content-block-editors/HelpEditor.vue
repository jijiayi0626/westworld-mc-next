<script setup lang="ts">
import { computed } from "vue";
import type { SiteContent } from "@/lib/content";
import type { Setter } from "@/components/content-editors/index";
import { Row, Txt, LongTxt, ImgTxt, Section, ObjectsEditor } from "@/components/content-editors/index";

const props = defineProps<{ content: SiteContent; set: Setter }>();
const h = computed(() => props.content.help);

function upd(patch: Partial<SiteContent["help"]>) {
  props.set("help", { ...h.value, ...patch });
}
</script>

<template>
  <Section title="区块标题">
    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <Row label="标题"><Txt :value="h.title" @update:value="(v) => upd({ title: v })" /></Row>
      <Row label="背景图 URL"><ImgTxt :value="h.bg_image" @update:value="(v) => upd({ bg_image: v })" /></Row>
    </div>
    <Row label="副标题"><LongTxt :value="h.subtitle" @update:value="(v) => upd({ subtitle: v })" /></Row>
  </Section>
  <Section title="加入步骤">
    <ObjectsEditor
      label="步骤"
      :fields="[
        { key: 'number', label: '编号' },
        { key: 'title', label: '标题' },
        { key: 'desc', label: '描述' },
        { key: 'cta', label: '按钮文字（可空）' },
        { key: 'cta_href', label: '按钮链接（可空）' },
      ]"
      :items="h.steps"
      @update:items="(items) => upd({ steps: items })"
    />
  </Section>
  <Section title="启动器列表">
    <ObjectsEditor
      label="启动器"
      :fields="[
        { key: 'name', label: '名称' },
        { key: 'tag', label: '标签（可空）' },
        { key: 'desc', label: '描述' },
      ]"
      :items="h.launchers"
      @update:items="(items) => upd({ launchers: items })"
    />
  </Section>
</template>
