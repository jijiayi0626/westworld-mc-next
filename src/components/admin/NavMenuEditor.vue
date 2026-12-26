<script setup lang="ts">
/**
 * NavMenuEditor — 前台顶部菜单编辑器
 * 层级：分组标题 + 菜单项行（字段在上、操作在下，删除独立靠右）；数据随「保存全部」写入 site_content。
 * 令牌：中性色边框与文字、品牌绿仅用于主操作，间距 4/8/12/16/24，圆角 8/12。
 */
import { Btn, Field, Input } from "@/components/ui";
import { Section, Row } from "@/components/content-editors";
import { defaultContent, type NavLinkItem, type SiteNavContent } from "@/lib/content";
import SettingRow from "./SettingRow.vue";

const props = defineProps<{ nav: SiteNavContent }>();

function cloneDefaultNav(): SiteNavContent {
  return structuredClone(defaultContent.nav);
}

function move(list: NavLinkItem[], i: number, delta: number) {
  const j = i + delta;
  if (j < 0 || j >= list.length) return;
  const next = list.slice();
  const [it] = next.splice(i, 1);
  next.splice(j, 0, it);
  list.splice(0, list.length, ...next);
}

function removeFrom(list: NavLinkItem[], i: number) {
  list.splice(i, 1);
}

function transfer(from: NavLinkItem[], to: NavLinkItem[], i: number) {
  const [it] = from.splice(i, 1);
  if (it) to.push(it);
}

function addItem(list: NavLinkItem[]) {
  list.push({ label: "新页面", href: "/" });
}

function resetNav() {
  if (!confirm("确定恢复为代码默认的精简顶部菜单？当前菜单自定义改动将被替换（点击右上角「保存全部」后生效）。")) return;
  const d = cloneDefaultNav();
  props.nav.main.splice(0, props.nav.main.length, ...d.main);
  props.nav.more.splice(0, props.nav.more.length, ...d.more);
  props.nav.show_status = d.show_status;
}
</script>

<template>
  <div>
    <Section title="顶栏显示设置">
      <SettingRow
        label="顶栏在线人数胶囊"
        hint="开启后在顶部菜单栏显示实时在线人数徽标（用户菜单左侧）。"
        toggle
        :model-value="nav.show_status"
        @update:model-value="(v) => (nav.show_status = v)"
      />
      <Row label="菜单维护提示">
        <p class="text-[0.85rem] text-slate-500 leading-relaxed m-0">
          主菜单建议保留 4–6 个核心入口，其余页面放入「更多」下拉，避免顶栏拥挤。链接支持站内路径（如 <code>/status</code>、<code>/help#launchers</code>）或完整外链（<code>https://…</code>）。
          桌面端主菜单直接横排展示，「更多」收进双列下拉；移动端抽屉中「更多」自动折叠为「更多页面（N）」分组。此处修改对全站所有主题包同时生效。
        </p>
      </Row>
    </Section>

    <Section :title="`主菜单（顶栏直接显示 · ${nav.main.length} 项）`">
      <div v-if="!nav.main.length" class="text-sm text-slate-400 py-2">暂无主菜单项，可在下方添加。</div>
      <div
        v-for="(item, i) in nav.main"
        :key="i"
        class="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col gap-3"
      >
        <div class="grid grid-cols-1 md:grid-cols-[1fr_2fr] gap-3">
          <Field label="菜单名称">
            <Input v-model="item.label" placeholder="如：首页" />
          </Field>
          <Field label="链接地址">
            <Input v-model="item.href" placeholder="如：/status 或 https://…" />
          </Field>
        </div>
        <div class="flex items-center justify-between gap-2 flex-wrap pt-2 border-t border-slate-200">
          <div class="flex items-center gap-2 flex-wrap">
            <Btn size="sm" variant="ghost" :disabled="i === 0" @click="move(nav.main, i, -1)">上移</Btn>
            <Btn size="sm" variant="ghost" :disabled="i === nav.main.length - 1" @click="move(nav.main, i, 1)">下移</Btn>
            <Btn size="sm" variant="subtle" @click="transfer(nav.main, nav.more, i)">移到「更多」</Btn>
          </div>
          <Btn size="sm" variant="danger" @click="removeFrom(nav.main, i)">删除</Btn>
        </div>
      </div>
      <div>
        <Btn size="sm" variant="ghost" @click="addItem(nav.main)">+ 添加主菜单项</Btn>
      </div>
    </Section>

    <Section :title="`「更多」下拉菜单（${nav.more.length} 项）`">
      <div v-if="!nav.more.length" class="text-sm text-slate-400 py-2">「更多」菜单为空时，前台会自动隐藏「更多」入口。</div>
      <div
        v-for="(item, i) in nav.more"
        :key="i"
        class="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col gap-3"
      >
        <div class="grid grid-cols-1 md:grid-cols-[1fr_2fr] gap-3">
          <Field label="菜单名称">
            <Input v-model="item.label" placeholder="如：游戏截图" />
          </Field>
          <Field label="链接地址">
            <Input v-model="item.href" placeholder="如：/gallery" />
          </Field>
        </div>
        <div class="flex items-center justify-between gap-2 flex-wrap pt-2 border-t border-slate-200">
          <div class="flex items-center gap-2 flex-wrap">
            <Btn size="sm" variant="ghost" :disabled="i === 0" @click="move(nav.more, i, -1)">上移</Btn>
            <Btn size="sm" variant="ghost" :disabled="i === nav.more.length - 1" @click="move(nav.more, i, 1)">下移</Btn>
            <Btn size="sm" variant="subtle" @click="transfer(nav.more, nav.main, i)">移到主菜单</Btn>
          </div>
          <Btn size="sm" variant="danger" @click="removeFrom(nav.more, i)">删除</Btn>
        </div>
      </div>
      <div>
        <Btn size="sm" variant="ghost" @click="addItem(nav.more)">+ 添加「更多」菜单项</Btn>
      </div>
    </Section>

    <Section title="菜单重置">
      <div class="flex items-center justify-between gap-4 flex-wrap">
        <p class="text-sm text-slate-500 m-0">恢复为默认精简菜单（主菜单 4 项 +「更多」9 项）。此操作只改草稿，保存后生效。</p>
        <Btn size="sm" variant="danger" @click="resetNav">恢复默认菜单</Btn>
      </div>
    </Section>
  </div>
</template>
