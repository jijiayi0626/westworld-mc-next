<script setup lang="ts">
import { computed } from "vue";
import type { SiteContent } from "@/lib/content";
import type { Setter } from "@/components/content-editors/index";
import { Row, Txt, LongTxt, ImgTxt, Section } from "@/components/content-editors/index";

const props = defineProps<{ content: SiteContent; set: Setter }>();
const c = computed(() => props.content.contact);
</script>

<template>
  <Section title="联系我们区块">
    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <Row label="标题"><Txt :value="c.title" @update:value="(v) => set('contact', { ...c, title: v })" /></Row>
      <Row label="背景图 URL"><ImgTxt :value="c.bg_image" @update:value="(v) => set('contact', { ...c, bg_image: v })" /></Row>
    </div>
    <Row label="副标题"><LongTxt :value="c.subtitle" @update:value="(v) => set('contact', { ...c, subtitle: v })" /></Row>
  </Section>
</template>
