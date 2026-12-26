<script setup lang="ts">
/**
 * 物品与配方百科：移植 Lorely-Wiki 的物品提示框 + 合成表 + 「物品来源/用途」自动汇总思路（MIT License）。
 * 鼠标悬停/键盘聚焦物品时显示 Lorely 风格的物品提示框；点击任意物品可跳转到它的词条详情。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useSiteContent } from "@/stores/site";
import {
  CATEGORY_LABELS,
  MC_ITEMS,
  getGatherNote,
  getItemRelations,
  normalizeRecipe,
  type McItem,
} from "@/lib/mc-items";
import McCraftingView from "./McCraftingView.vue";
import McItemTooltip from "./McItemTooltip.vue";

const content = useSiteContent();
const wikiCfg = computed(() => content.mc.wiki);
const keyword = ref("");
const category = ref<"all" | McItem["category"]>("all");
const selectedId = ref(content.mc.wiki.initial_item || "diamond-sword");

watch(
  () => [MC_ITEMS.length, wikiCfg.value.initial_item] as const,
  () => {
    if (!MC_ITEMS.some((i) => i.id === selectedId.value)) {
      selectedId.value = wikiCfg.value.initial_item && MC_ITEMS.some((i) => i.id === wikiCfg.value.initial_item)
        ? wikiCfg.value.initial_item
        : MC_ITEMS[0]?.id || "";
    }
  },
);
const detailRef = ref<HTMLElement | null>(null);

const filtered = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  return MC_ITEMS.filter((it) => {
    if (category.value !== "all" && it.category !== category.value) return false;
    if (!kw) return true;
    return (
      it.name.toLowerCase().includes(kw) ||
      it.id.toLowerCase().includes(kw) ||
      it.tags.some((t) => t.toLowerCase().includes(kw))
    );
  });
});

const selected = computed(() => MC_ITEMS.find((i) => i.id === selectedId.value) ?? MC_ITEMS[0]!);
const gatherNote = computed(() => getGatherNote(selected.value));
const relations = computed(() => getItemRelations(selected.value.id));

function selectItem(id: string) {
  selectedId.value = id;
  closeTooltip();
  // 若该物品不在当前筛选结果里，清空筛选以便左侧高亮可见
  const inFiltered = filtered.value.some((i) => i.id === id);
  if (!inFiltered) {
    keyword.value = "";
    category.value = "all";
  }
}

// ---- 悬浮物品提示框（参考 Lorely item-tooltip.js 的定位与延迟关闭策略） ----
const tooltipItem = ref<McItem | null>(null);
const tooltipEl = ref<HTMLElement | null>(null);
const tooltipPos = ref<{ left: number; top: number; maxHeight: number } | null>(null);
const activeEl = ref<HTMLElement | null>(null);
let closeTimer = 0;

function placeTooltip() {
  const el = tooltipEl.value;
  const anchor = activeEl.value;
  if (!el || !anchor) return;
  const cw = document.documentElement.clientWidth;
  const ch = document.documentElement.clientHeight;
  const rect = anchor.getBoundingClientRect();
  const margin = 12;
  const gap = 8;
  const above = rect.top - margin - gap;
  const below = ch - rect.bottom - margin - gap;
  const maxH = Math.max(above, below);
  const w = el.offsetWidth;
  const h = Math.min(el.offsetHeight, maxH);
  const left = Math.round(Math.max(margin, Math.min(rect.left + (rect.width - w) / 2, cw - margin - w)));
  const top = above >= h ? rect.top - gap - h : rect.bottom + gap;
  tooltipPos.value = { left, top, maxHeight: Math.max(maxH, 120) };
}

async function showTooltip(item: McItem, el: HTMLElement) {
  window.clearTimeout(closeTimer);
  if (typeof window !== "undefined" && window.matchMedia("(hover: none)").matches) return;
  tooltipItem.value = item;
  activeEl.value = el;
  tooltipPos.value = null;
  await nextTick();
  placeTooltip();
}

function closeTooltip() {
  window.clearTimeout(closeTimer);
  tooltipItem.value = null;
  tooltipPos.value = null;
  activeEl.value = null;
}

function scheduleClose() {
  window.clearTimeout(closeTimer);
  closeTimer = window.setTimeout(closeTooltip, 140);
}

function cancelClose() {
  window.clearTimeout(closeTimer);
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === "Escape") closeTooltip();
}
function onScroll() {
  if (tooltipItem.value) closeTooltip();
}

onMounted(() => {
  document.addEventListener("keydown", onKeydown);
  window.addEventListener("scroll", onScroll, true);
  window.addEventListener("resize", closeTooltip);
});
onBeforeUnmount(() => {
  window.clearTimeout(closeTimer);
  document.removeEventListener("keydown", onKeydown);
  window.removeEventListener("scroll", onScroll, true);
  window.removeEventListener("resize", closeTooltip);
});

function methodLabel(recipe: McItem["recipes"][number], hostId: string): string {
  return normalizeRecipe(recipe, hostId).kind;
}
</script>

<template>
  <section v-if="wikiCfg.enabled" id="mc-wiki" class="relative py-20 px-4 bg-[#0d1424] text-white overflow-hidden">
    <div class="container-mc relative z-10 max-w-[1120px] mx-auto">
      <div class="text-center mb-10">
        <p v-if="wikiCfg.tag" class="text-xs font-bold tracking-widest text-emerald-400/85 mb-2">{{ wikiCfg.tag }}</p>
        <h2 class="text-[clamp(1.7rem,3.6vw,2.4rem)] font-extrabold mb-3 text-balance">{{ wikiCfg.title }}</h2>
        <p class="text-white/70 max-w-[680px] mx-auto text-sm md:text-base leading-relaxed">
          {{ wikiCfg.subtitle }}
        </p>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-[380px_minmax(0,1fr)] gap-6 items-start">
        <!-- 左侧：物品索引 -->
        <div class="rounded-2xl border border-white/10 bg-white/[0.04] p-4 md:p-5 backdrop-blur-sm">
          <input
            v-model="keyword"
            type="search"
            placeholder="搜索物品名称或标签…"
            aria-label="搜索物品"
            class="w-full rounded-xl bg-slate-950/60 border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-emerald-400/60 mb-3"
          />
          <div class="flex flex-wrap gap-1.5 mb-4">
            <button
              v-for="(label, key) in CATEGORY_LABELS"
              :key="key"
              type="button"
              :class="[
                'px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer',
                category === key ? 'bg-emerald-500 text-slate-950' : 'bg-white/5 text-white/70 hover:bg-white/10',
              ]"
              :aria-pressed="category === key"
              @click="category = key"
            >{{ label }}</button>
          </div>

          <div class="grid grid-cols-4 gap-2 max-h-[460px] overflow-y-auto pr-1">
            <button
              v-for="it in filtered"
              :key="it.id"
              type="button"
              :class="[
                'mc-index-card',
                selected.id === it.id ? 'is-selected' : '',
              ]"
              :aria-pressed="selected.id === it.id"
              @click="selectItem(it.id)"
              @mouseenter="(e) => showTooltip(it, e.currentTarget as HTMLElement)"
              @mouseleave="scheduleClose"
              @focus="(e) => showTooltip(it, e.currentTarget as HTMLElement)"
              @blur="scheduleClose"
            >
              <img :src="it.icon" alt="" loading="lazy" decoding="async" />
              <span>{{ it.name }}</span>
            </button>
          </div>
          <p v-if="!filtered.length" class="text-center text-sm text-white/50 py-8">没有找到匹配的物品，换个关键词试试。</p>
          <p class="mt-4 mb-0 text-xs text-white/45">共 {{ filtered.length }} 个物品词条</p>
        </div>

        <!-- 右侧：选中物品详情、配方、来源与用途 -->
        <div ref="detailRef" class="rounded-2xl border border-white/10 bg-white/[0.04] p-4 md:p-6 backdrop-blur-sm space-y-5">
          <div class="flex flex-col sm:flex-row gap-5 items-start">
            <div class="w-20 h-20 rounded-2xl bg-slate-950/60 border border-white/10 grid place-items-center shrink-0">
              <img :src="selected.icon" :alt="selected.name" class="w-14 h-14 object-contain" style="image-rendering: pixelated" />
            </div>
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2 mb-1.5">
                <h3 class="m-0 text-xl font-extrabold">{{ selected.name }}</h3>
                <span v-if="selected.rarity" class="text-xs px-2 py-0.5 rounded-md bg-purple-500/20 text-purple-200 border border-purple-400/25">{{ selected.rarity }}</span>
                <span v-for="tag in selected.tags" :key="tag" class="text-[11px] px-2 py-0.5 rounded-md bg-white/5 text-white/60">{{ tag }}</span>
              </div>
              <p v-if="selected.summary" class="m-0 text-sm text-white/72 leading-relaxed">{{ selected.summary }}</p>
            </div>
          </div>

          <McItemTooltip :item="selected" static class="mx-auto sm:mx-0" />

          <!-- 配方 -->
          <div>
            <h4 class="text-sm font-bold text-white/90 mb-3 flex items-center gap-2">
              <span class="w-1.5 h-4 rounded-full bg-emerald-400" /> 合成与加工配方
            </h4>
            <div v-if="selected.recipes.length" class="space-y-3">
              <McCraftingView
                v-for="(rec, i) in selected.recipes"
                :key="i"
                :recipe="rec"
                :fallback-result="selected.id"
                @enter="(el, item) => showTooltip(item, el)"
                @leave="scheduleClose"
                @pick="(item) => selectItem(item.id)"
              />
            </div>
            <p v-else class="m-0 text-sm text-white/55 rounded-xl border border-dashed border-white/15 p-4">该物品没有固定工作台配方，获取方式见下方「物品来源」。</p>
          </div>

          <!-- 物品来源 -->
          <div>
            <h4 class="text-sm font-bold text-white/90 mb-3 flex items-center gap-2">
              <span class="w-1.5 h-4 rounded-full bg-sky-400" /> 物品来源
              <span class="text-xs font-normal text-white/45">（{{ relations.sources.length + (gatherNote ? 1 : 0) }}）</span>
            </h4>
            <p v-if="gatherNote" class="m-0 mb-2.5 text-xs text-sky-100/75 bg-sky-500/10 border border-sky-400/15 rounded-xl px-3.5 py-2.5 leading-relaxed">{{ gatherNote }}</p>
            <ul v-if="relations.sources.length" class="space-y-2 list-none p-0 m-0">
              <li v-for="(src, i) in relations.sources" :key="i" class="flex flex-wrap items-center gap-2 text-xs rounded-xl bg-white/[0.03] border border-white/8 px-3 py-2">
                <span class="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-semibold">{{ methodLabel(src.recipe, src.host.id) }}</span>
                <button type="button" class="text-white/80 hover:text-emerald-300 underline-offset-2 hover:underline cursor-pointer bg-transparent border-0 p-0" @click="selectItem(src.host.id)">查看《{{ src.host.name }}》词条</button>
                <span class="text-white/45 ml-auto">产出 ×{{ src.count }}</span>
              </li>
            </ul>
          </div>

          <!-- 物品用途 -->
          <div v-if="relations.uses.length">
            <h4 class="text-sm font-bold text-white/90 mb-3 flex items-center gap-2">
              <span class="w-1.5 h-4 rounded-full bg-purple-400" /> 物品用途
              <span class="text-xs font-normal text-white/45">（{{ relations.uses.length }}）</span>
            </h4>
            <ul class="space-y-2 list-none p-0 m-0">
              <li v-for="(use, i) in relations.uses" :key="i" class="flex flex-wrap items-center gap-2 text-xs rounded-xl bg-white/[0.03] border border-white/8 px-3 py-2">
                <span class="px-2 py-0.5 rounded bg-purple-500/15 text-purple-200 font-semibold">{{ methodLabel(use.recipe, use.host.id) }}</span>
                <button type="button" class="text-white/85 hover:text-purple-200 cursor-pointer bg-white/5 border border-white/10 rounded-md px-2 py-1 inline-flex items-center gap-1.5" @click="selectItem(use.host.id)">
                  <img :src="use.host.icon" alt="" class="w-4 h-4 object-contain" style="image-rendering: pixelated" />
                  用于制作「{{ use.host.name }}」
                </button>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>

    <!-- 跟随鼠标的悬浮提示框（单例） -->
    <Teleport to="body">
      <div
        v-show="tooltipItem"
        ref="tooltipEl"
        :style="tooltipPos
          ? { left: tooltipPos.left + 'px', top: tooltipPos.top + 'px', maxHeight: tooltipPos.maxHeight + 'px', visibility: 'visible' }
          : { left: '0px', top: '0px', visibility: 'hidden' }"
        class="mc-floating-wrap"
        @mouseenter="cancelClose"
        @mouseleave="scheduleClose"
      >
        <McItemTooltip v-if="tooltipItem" :item="tooltipItem" />
      </div>
    </Teleport>
  </section>
</template>

<style scoped>
.mc-index-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 10px 4px 8px;
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.55);
  border: 1px solid rgba(255, 255, 255, 0.08);
  cursor: pointer;
  transition: transform 0.15s ease, border-color 0.15s ease, background 0.15s ease;
}
.mc-index-card img {
  width: 36px;
  height: 36px;
  object-fit: contain;
  image-rendering: pixelated;
}
.mc-index-card span {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.8);
  line-height: 1.25;
  text-align: center;
}
.mc-index-card:hover, .mc-index-card:focus-visible {
  transform: translateY(-2px);
  border-color: rgba(167, 139, 250, 0.6);
  background: rgba(76, 29, 149, 0.25);
  outline: none;
}
.mc-index-card.is-selected {
  border-color: rgba(52, 211, 153, 0.7);
  background: rgba(16, 185, 129, 0.14);
}
.mc-floating-wrap {
  position: fixed;
  z-index: 3000;
  overflow: auto;
  max-width: calc(100vw - 24px);
}
.mc-floating-wrap :deep(.mc-item-tooltip) {
  position: static;
  pointer-events: auto;
}
</style>
