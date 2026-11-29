<script setup lang="ts">
import { computed } from "vue";
import type { SiteContent } from "@/lib/content";
import type { Setter } from "@/components/content-editors/index";
import { Row, ImgTxt, Section } from "@/components/content-editors/index";

const props = defineProps<{ content: SiteContent; set: Setter }>();
const h = computed(() => props.content.hero);
</script>

<template>
  <Section title="Hero 背景图">
    <Row label="背景图 URL" hint="支持 /static/...（R2）或外链">
      <ImgTxt :value="h.bg_image" @update:value="(v) => set('hero', { ...h, bg_image: v })" />
    </Row>
  </Section>
</template>
