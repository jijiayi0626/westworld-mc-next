<script setup lang="ts">
import { computed } from "vue";
import type { SiteContent } from "@/lib/content";
import type { Setter } from "@/components/content-editors/index";
import { Row, Txt, LongTxt, Section, ListEditor, ObjectsEditor } from "@/components/content-editors/index";

const props = defineProps<{ content: SiteContent; set: Setter }>();
const s = computed(() => props.content.site);

function upd(patch: Partial<SiteContent["site"]>) {
  props.set("site", { ...s.value, ...patch });
}
</script>

<template>
  <Section title="基本信息">
    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <Row label="站点名（页脚 logo）"><Txt :value="s.name" @update:value="(v) => upd({ name: v })" /></Row>
      <Row label="导航品牌名"><Txt :value="s.nav_brand" @update:value="(v) => upd({ nav_brand: v })" /></Row>
      <Row label="服务器地址（IP:端口）"><Txt :value="s.server_ip" @update:value="(v) => upd({ server_ip: v })" /></Row>
      <Row label="端口"><Txt :value="s.server_port" @update:value="(v) => upd({ server_port: v })" /></Row>
    </div>
    <Row label="站点描述"><LongTxt :value="s.description" @update:value="(v) => upd({ description: v })" /></Row>
    <Row label="SEO 关键词"><LongTxt :value="s.keywords" @update:value="(v) => upd({ keywords: v })" /></Row>
  </Section>
  <Section title="首页 Hero 文案">
    <Row label="徽章文字"><Txt :value="s.hero_badge" @update:value="(v) => upd({ hero_badge: v })" /></Row>
    <Row label="主标题"><Txt :value="s.hero_title" @update:value="(v) => upd({ hero_title: v })" /></Row>
    <Row label="副标题"><LongTxt :value="s.hero_subtitle" @update:value="(v) => upd({ hero_subtitle: v })" /></Row>
    <ListEditor
      label="特性标签（每行一个）"
      :items="s.hero_features"
      @update:items="(items) => upd({ hero_features: items })"
    />
  </Section>
  <Section title="页脚">
    <Row label="页脚描述"><LongTxt :value="s.footer_description" @update:value="(v) => upd({ footer_description: v })" /></Row>
    <Row label="版权行"><Txt :value="s.footer_copyright" @update:value="(v) => upd({ footer_copyright: v })" /></Row>
    <Row label="免责声明（可留空）"><LongTxt :value="s.footer_disclaimer" @update:value="(v) => upd({ footer_disclaimer: v })" /></Row>
    <ObjectsEditor
      label="友情链接"
      :fields="[{ key: 'name', label: '名称' }, { key: 'url', label: 'URL' }]"
      :items="s.friend_links"
      @update:items="(items) => upd({ friend_links: items })"
    />
  </Section>
</template>
