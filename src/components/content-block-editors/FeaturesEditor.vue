<script setup lang="ts">
import { computed } from "vue";
import type { SiteContent } from "@/lib/content";
import type { Setter } from "@/components/content-editors/index";
import { Row, Txt, LongTxt, ImgTxt, Section, ObjectsEditor } from "@/components/content-editors/index";

const props = defineProps<{ content: SiteContent; set: Setter }>();
const f = computed(() => props.content.features);

function upd(patch: Partial<SiteContent["features"]>) {
  props.set("features", { ...f.value, ...patch });
}
</script>

<template>
  <Section title="区块标题">
    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <Row label="标题"><Txt :value="f.title" @update:value="(v) => upd({ title: v })" /></Row>
      <Row label="背景图 URL"><ImgTxt :value="f.bg_image" @update:value="(v) => upd({ bg_image: v })" /></Row>
    </div>
    <Row label="副标题"><LongTxt :value="f.subtitle" @update:value="(v) => upd({ subtitle: v })" /></Row>
  </Section>
  <Section title="特色项">
    <ObjectsEditor
      label="特色项"
      :fields="[
        { key: 'icon', label: '图标 URL', image: true },
        { key: 'title', label: '名称' },
        { key: 'desc', label: '描述' },
      ]"
      :items="f.items"
      @update:items="(items) => upd({ items })"
    />
  </Section>
</template>
