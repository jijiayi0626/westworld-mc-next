<script setup lang="ts">
import { computed } from "vue";
import type { SiteContent } from "@/lib/content";
import type { Setter } from "@/components/content-editors/index";
import { Row, Txt, LongTxt, ImgTxt, Section, ObjectsEditor } from "@/components/content-editors/index";

const props = defineProps<{ content: SiteContent; set: Setter }>();
const t = computed(() => props.content.team);

function upd(patch: Partial<SiteContent["team"]>) {
  props.set("team", { ...t.value, ...patch });
}
</script>

<template>
  <Section title="区块标题">
    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <Row label="标题"><Txt :value="t.title" @update:value="(v) => upd({ title: v })" /></Row>
      <Row label="背景图 URL"><ImgTxt :value="t.bg_image" @update:value="(v) => upd({ bg_image: v })" /></Row>
    </div>
    <Row label="副标题"><LongTxt :value="t.subtitle" @update:value="(v) => upd({ subtitle: v })" /></Row>
  </Section>
  <Section title="团队成员">
    <ObjectsEditor
      label="成员"
      :fields="[
        { key: 'name', label: '名称' },
        { key: 'role', label: '职位' },
        { key: 'desc', label: '描述' },
        { key: 'avatar', label: '头像 URL', image: true },
        { key: 'contact_href', label: '联系方式链接' },
      ]"
      :items="t.members"
      @update:items="(items) => upd({ members: items })"
    />
  </Section>
</template>
