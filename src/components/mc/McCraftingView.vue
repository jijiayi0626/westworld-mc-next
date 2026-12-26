<script setup lang="ts">
/**
 * 可视化配方组件：支持工作台 2×2/3×3（有序/无序）、熔炉、酿造台、锻造台、切石机。
 * 结构与数据模型参考 Lorely-Wiki 的 crafting.mjs（MIT License），改为 Vue 组件。
 */
import { computed } from "vue";
import { getMcItem, normalizeRecipe, type McItem, type McRecipe } from "@/lib/mc-items";
import McItemSlot from "./McItemSlot.vue";

const props = withDefaults(
  defineProps<{
    recipe: McRecipe;
    /** 配方未显式写 result 时使用的默认产物 id（词条自身 id） */
    fallbackResult?: string;
  }>(),
  { fallbackResult: "" },
);

const emit = defineEmits<{
  (e: "enter", el: HTMLElement, item: McItem): void;
  (e: "leave"): void;
  (e: "pick", item: McItem): void;
}>();

const norm = computed(() => normalizeRecipe(props.recipe, props.fallbackResult));
const outputItem = computed(() => getMcItem(norm.value.result) ?? null);
const isTable = computed(() => norm.value.gridSize !== null);
const gridCols = computed(() => `repeat(${norm.value.gridSize || 3}, 52px)`);

const partAt = (i: number) => norm.value.parts[i] ?? { key: null, label: "材料", consumed: true };
const itemAt = (key: string | null) => getMcItem(key) ?? null;

// 熔炉底部燃料槽（缺省燃料时画火焰提示）
const furnaceInput = computed(() => partAt(0));
const furnaceFuel = computed(() => partAt(1));

// 锻造台三格：模板 + 装备 + 材料
const smithingParts = computed(() => norm.value.parts.slice(0, 3));

// 酿造台：燃料 / 药材 / 三瓶基底
const brewFuel = computed(() => partAt(0));
const brewIngredient = computed(() => partAt(1));
const brewBottles = computed(() => {
  const total = props.recipe.count && props.recipe.count > 0 ? Math.min(3, props.recipe.count) : 3;
  return [0, 1, 2].map((i) => ({ active: i < total, item: i < total ? getMcItem(brewBottlesBase.value) ?? null : null }));
});
const brewBottlesBase = computed(() => props.recipe.base || "");

// 材料合计（消耗品汇总，燃料单独提示）
const totals = computed(() => {
  const map = new Map<string, { item: McItem; count: number }>();
  for (const p of norm.value.parts) {
    if (!p.consumed || !p.key) continue;
    const item = getMcItem(p.key);
    if (!item) continue;
    const entry = map.get(item.id);
    if (entry) entry.count += 1;
    else map.set(item.id, { item, count: 1 });
  }
  return [...map.values()];
});
const fuelItem = computed(() => {
  const f = norm.value.parts.find((p) => !p.consumed && p.key);
  return f ? getMcItem(f.key) : null;
});
</script>

<template>
  <div class="rounded-2xl border border-white/10 bg-slate-950/45 p-4 md:p-5">
    <div class="flex flex-wrap items-center justify-center md:justify-start gap-4 md:gap-6">
      <!-- 工作台：2×2 或 3×3 网格 -->
      <div v-if="isTable" class="inline-grid gap-1.5" :style="{ gridTemplateColumns: gridCols }">
        <McItemSlot
          v-for="(p, i) in norm.parts"
          :key="i"
          :item="itemAt(p.key)"
          :label="p.label"
          @enter="(el, item) => emit('enter', el, item)"
          @leave="emit('leave')"
          @pick="(item) => emit('pick', item)"
        />
      </div>

      <!-- 熔炉：上原料、中火焰、下燃料 -->
      <div v-else-if="recipe.type === 'furnace'" class="flex flex-col items-center gap-1.5">
        <McItemSlot :item="itemAt(furnaceInput.key)" label="原料" @enter="(el, item) => emit('enter', el, item)" @leave="emit('leave')" @pick="(item) => emit('pick', item)" />
        <svg viewBox="0 0 24 24" width="20" height="20" class="text-orange-400 my-0.5" fill="currentColor" aria-label="火焰加热">
          <path d="M13.5 1.5s.8 2.7-1.2 4.7C10.3 8.2 7 9.8 7 14a5 5 0 0 0 10 0c0-1.8-.7-3.3-1.6-4.5-.3 1.2-1 2-1.8 2.3.3-2.4-.4-6.3-0.1-10.3Z" />
        </svg>
        <McItemSlot
          :item="itemAt(furnaceFuel.key)"
          :label="furnaceFuel.key ? '燃料' : '燃料（如木板/木炭）'"
          @enter="(el, item) => emit('enter', el, item)"
          @leave="emit('leave')"
          @pick="(item) => emit('pick', item)"
        />
      </div>

      <!-- 锻造台：模板 + 装备 + 材料 -->
      <div v-else-if="recipe.type === 'smithing'" class="flex items-center gap-2">
        <template v-for="(p, i) in smithingParts" :key="i">
          <span v-if="i" class="text-white/45 font-bold text-lg select-none" aria-hidden="true">+</span>
          <div class="flex flex-col items-center gap-1">
            <McItemSlot :item="itemAt(p.key)" :label="p.label" @enter="(el, item) => emit('enter', el, item)" @leave="emit('leave')" @pick="(item) => emit('pick', item)" />
            <span class="text-[11px] text-white/50">{{ p.label }}</span>
          </div>
        </template>
      </div>

      <!-- 酿造台：左上药材、左下烈焰粉、底部三瓶基底 -->
      <div v-else-if="recipe.type === 'brewing'" class="flex items-center gap-4">
        <div class="flex flex-col items-center gap-1.5">
          <McItemSlot :item="itemAt(brewIngredient.key)" label="药材" @enter="(el, item) => emit('enter', el, item)" @leave="emit('leave')" @pick="(item) => emit('pick', item)" />
          <McItemSlot :item="itemAt(brewFuel.key)" label="烈焰粉（燃料）" @enter="(el, item) => emit('enter', el, item)" @leave="emit('leave')" @pick="(item) => emit('pick', item)" />
          <span class="text-[10px] text-white/45">药材 / 燃料</span>
        </div>
        <div class="flex items-end gap-1.5">
          <template v-for="(b, i) in brewBottles" :key="i">
            <McItemSlot v-if="b.item" :item="b.item" :label="`第 ${i + 1} 瓶基底`" @enter="(el, item) => emit('enter', el, item)" @leave="emit('leave')" @pick="(item) => emit('pick', item)" />
            <span v-else class="mc-bottle-empty" :title="`第 ${i + 1} 瓶空槽`">瓶</span>
          </template>
        </div>
      </div>

      <!-- 切石机：单原料 -->
      <div v-else class="flex items-center">
        <McItemSlot :item="itemAt(norm.parts[0]?.key)" label="原料" @enter="(el, item) => emit('enter', el, item)" @leave="emit('leave')" @pick="(item) => emit('pick', item)" />
      </div>

      <!-- 箭头与方式 -->
      <div class="flex flex-col items-center gap-1 text-white/60 px-1">
        <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path d="M4 12h15M13 6l6 6-6 6" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        <span class="text-xs text-white/60">{{ norm.kind }}</span>
      </div>

      <!-- 产物 -->
      <div v-if="outputItem" class="flex items-center gap-3">
        <button
          type="button"
          class="mc-output-slot"
          :aria-label="`产物：${outputItem.name}，数量 ${norm.count}`"
          @mouseenter="(e) => emit('enter', e.currentTarget as HTMLElement, outputItem!)"
          @mouseleave="emit('leave')"
          @focus="(e) => emit('enter', e.currentTarget as HTMLElement, outputItem!)"
          @blur="emit('leave')"
          @click="emit('pick', outputItem!)"
        >
          <img :src="outputItem.icon" :alt="outputItem.name" loading="lazy" />
          <span v-if="norm.count > 1" class="mc-output-count">×{{ norm.count }}</span>
        </button>
        <div>
          <p class="m-0 font-semibold text-white text-sm">{{ outputItem.name }}</p>
          <p class="m-0 text-xs text-white/55 mt-0.5">产出 {{ norm.count }} {{ recipe.type === "brewing" ? "瓶" : "个" }}</p>
        </div>
      </div>
    </div>

    <div class="mt-4 pt-3 border-t border-white/8 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-white/55">
      <span v-for="t in totals" :key="t.item.id" class="inline-flex items-center gap-1.5">
        <img :src="t.item.icon" alt="" class="w-4 h-4 object-contain" style="image-rendering: pixelated" />
        {{ t.item.name }} ×{{ t.count }}
      </span>
      <span v-if="fuelItem" class="text-orange-300/75">燃料参考：{{ fuelItem.name }}（一次可烧多个物品）</span>
    </div>
  </div>
</template>

<style scoped>
.mc-output-slot {
  position: relative;
  width: 72px;
  height: 72px;
  border-radius: 12px;
  padding: 10px;
  background: linear-gradient(145deg, rgba(16, 185, 129, 0.18), rgba(15, 23, 42, 0.95));
  border: 1px solid rgba(52, 211, 153, 0.4);
  box-shadow: 0 0 24px rgba(16, 185, 129, 0.16);
  cursor: pointer;
  transition: transform 0.15s ease;
}
.mc-output-slot:hover { transform: translateY(-2px); }
.mc-output-slot img { width: 100%; height: 100%; object-fit: contain; image-rendering: pixelated; }
.mc-output-count {
  position: absolute; right: 5px; bottom: 2px;
  font-size: 15px; font-weight: 800; color: #fff;
  text-shadow: 2px 2px 0 #000, -1px -1px 0 #000;
}
.mc-bottle-empty {
  width: 52px; height: 52px; border-radius: 8px;
  display: inline-flex; align-items: center; justify-content: center;
  font-size: 11px; color: rgba(255, 255, 255, 0.35);
  background: rgba(15, 23, 42, 0.45); border: 1px dashed rgba(255, 255, 255, 0.12);
}
</style>
