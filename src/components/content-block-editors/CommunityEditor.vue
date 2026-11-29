<script setup lang="ts">
import { computed } from "vue";
import type { SiteContent } from "@/lib/content";
import type { Setter } from "@/components/content-editors/index";
import { Row, Txt, LongTxt, ImgTxt, Section, ObjectsEditor } from "@/components/content-editors/index";

const props = defineProps<{ content: SiteContent; set: Setter }>();
const c = computed(() => props.content.community);

function upd(patch: Partial<SiteContent["community"]>) {
  props.set("community", { ...c.value, ...patch });
}
</script>

<template>
  <Section title="区块标题">
    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <Row label="标题"><Txt :value="c.title" @update:value="(v) => upd({ title: v })" /></Row>
      <Row label="背景图 URL"><ImgTxt :value="c.bg_image" @update:value="(v) => upd({ bg_image: v })" /></Row>
    </div>
    <Row label="副标题"><LongTxt :value="c.subtitle" @update:value="(v) => upd({ subtitle: v })" /></Row>
    <Row label="二维码图片 URL"><ImgTxt :value="c.qr_image" @update:value="(v) => upd({ qr_image: v })" /></Row>
  </Section>
  <Section title="社区群">
    <ObjectsEditor
      label="群组"
      :fields="[
        { key: 'icon', label: '图标 URL', image: true },
        { key: 'title', label: '名称' },
        { key: 'desc', label: '描述' },
        { key: 'btn_text', label: '按钮文字' },
        { key: 'btn_class', label: '按钮样式类（qq-btn 或其他）' },
        { key: 'btn_href', label: '按钮链接' },
      ]"
      :items="c.groups"
      @update:items="(items) => upd({ groups: items })"
    />
  </Section>
</template>
