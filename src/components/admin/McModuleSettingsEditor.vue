<script setup lang="ts">
/**
 * McModuleSettingsEditor — 前台功能模块与动效配置
 * 包含：页面/首页动效开关、服务器状态实时卡、3D 皮肤预览、物品百科文案与显隐。
 * 规范：开关类「名称左、控件右」，顺序文本表单「名称上、控件下」，列表项删除靠右独立。
 */
import { Btn, Field, Input, Select } from "@/components/ui";
import { Section, Row, Txt, LongTxt, ImgTxt } from "@/components/content-editors";
import type { McModuleSettings } from "@/lib/content";
import { getMcItems, CATEGORY_LABELS } from "@/lib/mc-items";
import SettingRow from "./SettingRow.vue";

const props = defineProps<{ mc: McModuleSettings }>();

function addQuickLink() {
  props.mc.server.quick_links.push({ name: "备用线路", address: "", edition: "java" });
}
function removeQuickLink(i: number) {
  props.mc.server.quick_links.splice(i, 1);
}
function addPreset() {
  props.mc.skin.presets.push({ label: "新皮肤", desc: "自定义示例", src: "/mc-skins/fern.png" });
}
function removePreset(i: number) {
  props.mc.skin.presets.splice(i, 1);
}
</script>

<template>
  <div>
    <Section title="页面与首页动效">
      <SettingRow
        label="页面切换上浮进入动画"
        hint="开启后前台切换路由时主内容区带轻微上浮入场；关闭后页面直接呈现。"
        toggle
        :model-value="mc.motion.page_rise"
        @update:model-value="(v) => (mc.motion.page_rise = v)"
      />
      <SettingRow
        label="首页 Hero 浮动方块装饰"
        hint="关闭后首页背景不再渲染漂浮的立体方块装饰。"
        toggle
        :model-value="mc.motion.hero_cubes"
        @update:model-value="(v) => (mc.motion.hero_cubes = v)"
      />
    </Section>

    <Section title="服务器状态实时卡（/status 页面）">
      <SettingRow
        label="开放自定义地址查询"
        hint="关闭后访客只能查看默认服务器状态，不显示地址输入框。"
        toggle
        :model-value="mc.server.allow_custom"
        @update:model-value="(v) => (mc.server.allow_custom = v)"
      />
      <SettingRow
        label="显示「本站主服」快捷按钮"
        toggle
        :model-value="mc.server.show_quick_links"
        @update:model-value="(v) => (mc.server.show_quick_links = v)"
      />
      <SettingRow
        label="显示公共演示服按钮"
        hint="控制 mcstatus.io 等演示服务器的快捷查询按钮。"
        toggle
        :model-value="mc.server.show_demo_links"
        @update:model-value="(v) => (mc.server.show_demo_links = v)"
      />
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
        <Row label="卡片标签（小字角标）"><Txt :value="mc.server.tag" @update:value="(v) => (mc.server.tag = v)" /></Row>
        <Row label="卡片标题"><Txt :value="mc.server.title" @update:value="(v) => (mc.server.title = v)" /></Row>
      </div>
      <Row label="卡片副标题">
        <LongTxt :value="mc.server.subtitle" @update:value="(v) => (mc.server.subtitle = v)" />
      </Row>
      <div class="grid grid-cols-1 md:grid-cols-[2fr_1fr] gap-4">
        <Row label="默认查询地址" hint="留空时自动读取「服务器监控」中配置的第一个主服地址。">
          <Txt :value="mc.server.default_address" placeholder="留空自动取监控主服，如 play.example.com:25565" @update:value="(v) => (mc.server.default_address = v)" />
        </Row>
        <Field label="默认服务器类型">
          <Select :model-value="mc.server.default_edition" @update:model-value="(v) => (mc.server.default_edition = v === 'bedrock' ? 'bedrock' : 'java')">
            <option value="java">Java 版</option>
            <option value="bedrock">基岩版</option>
          </Select>
        </Field>
      </div>
      <div class="flex flex-col gap-3 pt-2 border-t border-slate-200">
        <span class="text-slate-500 text-[0.85rem] font-medium">自定义快捷服务器列表</span>
        <div v-if="!mc.server.quick_links.length" class="text-[0.85rem] text-slate-400">未添加自定义快捷服务器（不影响「本站主服」按钮）。</div>
        <div
          v-for="(q, i) in mc.server.quick_links"
          :key="i"
          class="bg-slate-50 border border-slate-200 rounded-lg p-3 flex flex-col gap-3"
        >
          <div class="grid grid-cols-1 md:grid-cols-[1fr_2fr_140px] gap-3">
            <Field label="按钮名称"><Input v-model="q.name" placeholder="如：生存二服" /></Field>
            <Field label="服务器地址"><Input v-model="q.address" placeholder="如：mc2.example.com" /></Field>
            <Field label="类型">
              <Select v-model="q.edition">
                <option value="java">Java</option>
                <option value="bedrock">基岩</option>
              </Select>
            </Field>
          </div>
          <div class="flex justify-end">
            <Btn size="sm" variant="danger" @click="removeQuickLink(i)">删除</Btn>
          </div>
        </div>
        <div>
          <Btn size="sm" variant="ghost" @click="addQuickLink">+ 添加快捷服务器</Btn>
        </div>
      </div>
    </Section>

    <Section title="3D 皮肤预览（/team 管理团队页面）">
      <SettingRow
        label="启用 3D 皮肤预览模块"
        toggle
        :model-value="mc.skin.enabled"
        @update:model-value="(v) => (mc.skin.enabled = v)"
      />
      <SettingRow
        label="显示管理员皮肤区"
        toggle
        :model-value="mc.skin.show_member_skins"
        @update:model-value="(v) => (mc.skin.show_member_skins = v)"
      />
      <SettingRow
        label="显示「上传本地皮肤 PNG」入口"
        hint="游戏 ID 查询与手臂型号切换始终保留在控制面板中。"
        toggle
        :model-value="mc.skin.show_upload"
        @update:model-value="(v) => (mc.skin.show_upload = v)"
      />
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
        <Row label="模块标签"><Txt :value="mc.skin.tag" @update:value="(v) => (mc.skin.tag = v)" /></Row>
        <Row label="模块标题"><Txt :value="mc.skin.title" @update:value="(v) => (mc.skin.title = v)" /></Row>
      </div>
      <Row label="模块副标题">
        <LongTxt :value="mc.skin.subtitle" @update:value="(v) => (mc.skin.subtitle = v)" />
      </Row>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Row label="示例皮肤区标题"><Txt :value="mc.skin.presets_title" @update:value="(v) => (mc.skin.presets_title = v)" /></Row>
        <Row label="管理员皮肤区标题"><Txt :value="mc.skin.members_title" @update:value="(v) => (mc.skin.members_title = v)" /></Row>
      </div>
      <div class="flex flex-col gap-3 pt-2 border-t border-slate-200">
        <span class="text-slate-500 text-[0.85rem] font-medium">示例皮肤预设</span>
        <div
          v-for="(p, i) in mc.skin.presets"
          :key="i"
          class="bg-slate-50 border border-slate-200 rounded-lg p-3 flex flex-col gap-3"
        >
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Field label="名称"><Input v-model="p.label" /></Field>
            <Field label="简介"><Input v-model="p.desc" /></Field>
          </div>
          <Row label="皮肤图片（64×64 PNG，支持图库选择）">
            <ImgTxt :value="p.src" placeholder="/mc-skins/fern.png" @update:value="(v) => (p.src = v)" />
          </Row>
          <div class="flex items-center justify-between">
            <img v-if="p.src" :src="p.src" alt="" class="w-10 h-10 rounded-lg object-contain bg-white border border-slate-200" style="image-rendering: pixelated" />
            <span v-else />
            <Btn size="sm" variant="danger" @click="removePreset(i)">删除该预设</Btn>
          </div>
        </div>
        <div>
          <Btn size="sm" variant="ghost" @click="addPreset">+ 添加示例皮肤</Btn>
        </div>
      </div>
    </Section>

    <Section title="物品与配方百科（/help 新手与百科页面）">
      <SettingRow
        label="启用百科模块"
        hint="物品基础库、配方与获取说明请到「物品与配方」页签编辑。"
        toggle
        :model-value="mc.wiki.enabled"
        @update:model-value="(v) => (mc.wiki.enabled = v)"
      />
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
        <Row label="模块标签"><Txt :value="mc.wiki.tag" @update:value="(v) => (mc.wiki.tag = v)" /></Row>
        <Row label="模块标题"><Txt :value="mc.wiki.title" @update:value="(v) => (mc.wiki.title = v)" /></Row>
      </div>
      <Row label="模块副标题">
        <LongTxt :value="mc.wiki.subtitle" @update:value="(v) => (mc.wiki.subtitle = v)" />
      </Row>
      <Row label="默认选中的物品" hint="访客打开百科时默认展示该物品的详情；若物品被删除则自动回退到列表第一个。">
        <Select :model-value="mc.wiki.initial_item" @update:model-value="(v) => (mc.wiki.initial_item = v)">
          <option v-for="it in getMcItems()" :key="it.id" :value="it.id">{{ it.name }}（{{ it.id }} · {{ CATEGORY_LABELS[it.category] }}）</option>
        </Select>
      </Row>
    </Section>
  </div>
</template>
