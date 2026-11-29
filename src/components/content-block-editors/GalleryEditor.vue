<script setup lang="ts">
import { computed } from "vue";
import type { SiteContent } from "@/lib/content";
import type { Setter } from "@/components/content-editors/index";
import { Row, Txt, LongTxt, ImgTxt, Section, ObjectsEditor } from "@/components/content-editors/index";

const props = defineProps<{ content: SiteContent; set: Setter }>();
const g = computed(() => props.content.gallery);

function upd(patch: Partial<SiteContent["gallery"]>) {
  props.set("gallery", { ...g.value, ...patch });
}
</script>

<template>
  <Section title="区块标题">
    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <Row label="标题"><Txt :value="g.title" @update:value="(v) => upd({ title: v })" /></Row>
      <Row label="背景图 URL"><ImgTxt :value="g.bg_image" @update:value="(v) => upd({ bg_image: v })" /></Row>
    </div>
    <Row label="副标题"><LongTxt :value="g.subtitle" @update:value="(v) => upd({ subtitle: v })" /></Row>
  </Section>
  <Section title="图片列表">
    <ObjectsEditor
      label="截图"
      :fields="[
        { key: 'src', label: '图片 URL', image: true },
        { key: 'desc', label: '描述' },
      ]"
      :items="g.items"
      @update:items="(items) => upd({ items })"
    />
  </Section>
</template>
