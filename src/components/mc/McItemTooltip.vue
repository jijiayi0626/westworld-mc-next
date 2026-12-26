<script setup lang="ts">
/**
 * 物品提示框：参考 Lorely-Wiki 的 item-tooltip（MIT License）配色与字段结构。
 * static 模式用于物品百科详情面板内嵌展示，默认 fixed 模式用于跟随鼠标的悬浮提示。
 */
import type { McItem } from "@/lib/mc-items";
import McRichText from "./McRichText.vue";

withDefaults(
  defineProps<{
    item: McItem;
    static?: boolean;
  }>(),
  { static: false },
);
</script>

<template>
  <div class="mc-item-tooltip" :class="{ 'is-static': static }" :role="static ? undefined : 'tooltip'">
    <div class="tt-title">
      <img :src="item.icon" alt="" class="tt-icon" />
      <strong>{{ item.name }}</strong>
      <span v-if="item.rarity" class="tt-rarity">{{ item.rarity }}</span>
    </div>
    <p v-if="item.enchantments.length" class="tt-enchant">
      <span v-for="(line, i) in item.enchantments" :key="i" class="block">
        <McRichText :text="line" mini />
      </span>
    </p>
    <p v-if="item.lore.length" class="tt-lore">
      <span v-for="(line, i) in item.lore" :key="i" class="block">
        <McRichText :text="line" mini />
      </span>
    </p>
    <p v-else-if="!static && item.summary" class="tt-summary">{{ item.summary }}</p>
    <dl v-if="Object.keys(item.stats).length" class="tt-stats">
      <div v-for="(val, key) in item.stats" :key="key">
        <dt>{{ key }}</dt>
        <dd>{{ val }}</dd>
      </div>
    </dl>
  </div>
</template>

<style scoped>
.mc-item-tooltip {
  position: fixed;
  z-index: 3000;
  width: min(280px, calc(100vw - 24px));
  padding: 14px 16px;
  border-radius: 10px;
  color: #ccc7d8;
  background: linear-gradient(135deg, #1b0c1b, #291229);
  border: 1px solid #5b3199;
  box-shadow: 0 0 0 2px #14101df0, 0 8px 28px rgba(16, 8, 31, 0.4);
  font-size: 13px;
  line-height: 1.6;
  overflow: auto;
  overscroll-behavior: contain;
  color-scheme: dark;
  pointer-events: none;
}
.mc-item-tooltip.is-static {
  position: static;
  width: 100%;
  max-width: 380px;
  pointer-events: auto;
  box-shadow: none;
}
.tt-title { display: flex; align-items: center; gap: 10px; color: #fff; }
.tt-icon { width: 26px; height: 26px; object-fit: contain; image-rendering: pixelated; }
.tt-title strong { font-size: 16px; font-weight: 600; }
.tt-rarity {
  margin-left: auto; color: #ddc6ff; background: rgba(183, 136, 255, 0.13);
  border-radius: 5px; padding: 1px 7px; font-size: 12px;
}
.tt-enchant { margin: 9px 0 0; color: #86e9ee; }
.tt-lore { margin: 9px 0 0; color: #d8aaff; font-style: italic; }
.tt-summary { margin: 9px 0 0; color: #ccc7d8; font-size: 12.5px; }
.tt-stats { margin: 10px 0 0; border-top: 1px solid rgba(255, 255, 255, 0.14); padding-top: 8px; }
.tt-stats > div { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; }
.tt-stats > div + div { margin-top: 3px; }
.tt-stats dt { color: #b3a9c6; }
.tt-stats dd { margin: 0; color: #f2ecff; text-align: right; }
</style>
