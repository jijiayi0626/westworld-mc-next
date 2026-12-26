<script setup lang="ts">
/**
 * McWikiAdminEditor — 物品与配方百科后台编辑器
 * 存储：独立写入 D1 site_settings.mc_wiki（POST /api/mc/admin/wiki），前台实时生效；不随站点文案整包覆盖。
 * 层级：工具条 → 左物品列表 / 右分组表单（Section 自带分组卡片，不额外套外层大卡片）。
 * 规范：表单名称上控件下；设置开关名称左控件右；删除操作独立靠右或独立危险区；无装饰徽章与感叹号。
 */
import { computed, onMounted, ref } from "vue";
import { api } from "@/lib/api";
import { Btn, Card, ErrorNote, Field, Input, Select, SuccessNote, TextArea } from "@/components/ui";
import { ImgTxt, ListEditor, Row, Section } from "@/components/content-editors";
import Modal from "@/components/Modal.vue";
import {
  applyMcWikiData,
  CATEGORY_LABELS,
  getDefaultMcWiki,
  resetMcWikiData,
  STATION_LABELS,
  type McItem,
  type McRecipe,
  type McStationType,
} from "@/lib/mc-items";

const ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const MAT_INPUT_CLASS =
  "mc-input h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-[0.88rem] text-slate-800 focus:border-emerald-500 focus:outline-none";

type StationKey = McStationType | "table";

const items = ref<McItem[]>([]);
const gather = ref<Record<string, string>>({});
const isCustom = ref(false);
const loading = ref(true);
const saving = ref(false);
const resetting = ref(false);
const error = ref("");
const success = ref("");
const savedSnapshot = ref("");
const dirty = computed(() => {
  if (loading.value) return false;
  return JSON.stringify({ items: items.value, gather: gather.value }) !== savedSnapshot.value;
});
function markClean() {
  savedSnapshot.value = JSON.stringify({ items: items.value, gather: gather.value });
}

const selectedIdx = ref(0);
const search = ref("");
const catFilter = ref<"all" | McItem["category"]>("all");

const filteredEntries = computed(() => {
  const q = search.value.trim().toLowerCase();
  return items.value
    .map((item, idx) => ({ item, idx }))
    .filter(({ item }) => {
      if (catFilter.value !== "all" && item.category !== catFilter.value) return false;
      if (!q) return true;
      return item.name.toLowerCase().includes(q) || item.id.toLowerCase().includes(q);
    });
});

const current = computed<McItem | null>(() => items.value[selectedIdx.value] ?? null);


function normalizeItems(list: McItem[]): McItem[] {
  return list.map((it) => ({
    id: String(it.id || ""),
    name: String(it.name || ""),
    icon: String(it.icon || "/mc-sprites/grass-block.png"),
    category: (["blocks", "items", "equipment"].includes(it.category) ? it.category : "items") as McItem["category"],
    rarity: String(it.rarity || ""),
    summary: String(it.summary || ""),
    tags: Array.isArray(it.tags) ? it.tags.map(String) : [],
    stats: it.stats && typeof it.stats === "object" && !Array.isArray(it.stats) ? { ...it.stats } : {},
    enchantments: Array.isArray(it.enchantments) ? it.enchantments.map(String) : [],
    lore: Array.isArray(it.lore) ? it.lore.map(String) : [],
    recipes: Array.isArray(it.recipes) ? (JSON.parse(JSON.stringify(it.recipes)) as McRecipe[]) : [],
  }));
}

async function loadFromServer() {
  loading.value = true;
  error.value = "";
  try {
    const data = await api<{ items?: McItem[]; gather?: Record<string, string> } | null>("/mc/wiki");
    if (data?.items?.length) {
      items.value = normalizeItems(data.items);
      gather.value = { ...getDefaultMcWiki().gather, ...(data.gather || {}) };
      isCustom.value = true;
    } else {
      const def = getDefaultMcWiki();
      items.value = def.items;
      gather.value = def.gather;
      isCustom.value = false;
    }
    selectedIdx.value = 0;
    markClean();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "百科数据加载失败";
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  void loadFromServer();
});

function uniqueId(base: string): string {
  const clean = base.replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 50) || "custom-item";
  let candidate = clean;
  let n = 2;
  const ids = new Set(items.value.map((i) => i.id));
  while (ids.has(candidate)) {
    candidate = `${clean}-${n++}`;
  }
  return candidate;
}

function addItem() {
  const it: McItem = {
    id: uniqueId("custom-item"),
    name: "新物品",
    icon: "/mc-sprites/grass-block.png",
    category: catFilter.value === "all" ? "items" : catFilter.value,
    rarity: "",
    summary: "",
    tags: [],
    stats: {},
    enchantments: [],
    lore: [],
    recipes: [],
  };
  items.value.push(it);
  search.value = "";
  catFilter.value = "all";
  selectedIdx.value = items.value.length - 1;
}

function duplicateCurrent() {
  if (!current.value) return;
  const copy = JSON.parse(JSON.stringify(current.value)) as McItem;
  copy.id = uniqueId(`${current.value.id}-copy`);
  copy.name = `${current.value.name}副本`;
  items.value.splice(selectedIdx.value + 1, 0, copy);
  selectedIdx.value = selectedIdx.value + 1;
}

function removeCurrent() {
  if (!current.value || items.value.length <= 1) return;
  if (!confirm(`确定从百科库中删除「${current.value.name}」（${current.value.id}）？其他配方中引用该 ID 的地方不会自动清理。`)) return;
  items.value.splice(selectedIdx.value, 1);
  selectedIdx.value = Math.max(0, selectedIdx.value - 1);
}

const tagsText = computed({
  get: () => current.value?.tags.join(", ") ?? "",
  set: (v: string) => {
    if (current.value) current.value.tags = v.split(/[,，]/).map((s) => s.trim()).filter(Boolean).slice(0, 16);
  },
});

const gatherText = computed({
  get: () => (current.value ? gather.value[current.value.id] ?? "" : ""),
  set: (v: string) => {
    if (!current.value) return;
    const id = current.value.id;
    if (v.trim()) gather.value = { ...gather.value, [id]: v };
    else {
      const next = { ...gather.value };
      delete next[id];
      gather.value = next;
    }
  },
});

function statRows(it: McItem): [string, string | number][] {
  return Object.entries(it.stats || {});
}

function renameStatKey(it: McItem, oldKey: string, newKey: string) {
  if (oldKey === newKey) return;
  it.stats = Object.fromEntries(Object.entries(it.stats).map(([k, v]) => (k === oldKey ? [newKey, v] : [k, v])));
}

function updateStatVal(it: McItem, key: string, val: string) {
  it.stats = { ...it.stats, [key]: val };
}

function addStat(it: McItem) {
  let k = "新属性";
  let n = 1;
  while (k in it.stats) k = `新属性${++n}`;
  it.stats = { ...it.stats, [k]: "" };
}

function removeStat(it: McItem, key: string) {
  const next = { ...it.stats };
  delete next[key];
  it.stats = next;
}

function stationOf(r: McRecipe): StationKey {
  return r.type && r.type !== ("table" as string) ? r.type : "table";
}

function tableMode(r: McRecipe): "grid" | "ingredients" {
  return Array.isArray(r.grid) ? "grid" : "ingredients";
}

function gridSize(r: McRecipe): 2 | 3 {
  return r.grid && r.grid.length === 2 ? 2 : 3;
}

function setStation(r: McRecipe, nextStation: string) {
  const out: McRecipe = { count: r.count && r.count > 0 ? r.count : 1 };
  if (r.result) out.result = r.result;
  if (nextStation === "table") {
    if (tableMode(r) === "grid" || r.ingredients) {
      if (tableMode(r) === "grid" && r.grid) {
        const size = gridSize(r);
        out.grid = Array.from({ length: size }, (_, i) => Array.from({ length: size }, (_, j) => r.grid?.[i]?.[j] ?? null));
      } else {
        out.ingredients = [...(r.ingredients ?? [])];
      }
    } else {
      out.grid = Array.from({ length: 3 }, () => [null, null, null]);
    }
  } else {
    out.type = nextStation as McStationType;
    if (nextStation === "furnace") {
      out.input = r.input ?? "iron-ingot";
      out.fuel = r.fuel ?? "coal";
    } else if (nextStation === "stonecutting") {
      out.input = r.input ?? "stone";
    } else if (nextStation === "smithing") {
      out.template = r.template ?? "netherite-upgrade";
      out.base = r.base ?? "diamond-pickaxe";
      out.addition = r.addition ?? "netherite-ingot";
    } else if (nextStation === "brewing") {
      out.ingredient = r.ingredient ?? "nether-wart";
      out.base = r.base ?? "water-bottle";
      out.fuel = r.fuel ?? "blaze-powder";
    }
  }
  return out;
}

function replaceRecipe(index: number, next: McRecipe) {
  if (!current.value) return;
  current.value.recipes.splice(index, 1, next);
}

function setTableMode(recipeIndex: number, r: McRecipe, mode: "grid" | "ingredients") {
  if (mode === tableMode(r)) return;
  if (mode === "grid") {
    const list = r.ingredients ?? [];
    const size: 2 | 3 = list.length <= 4 ? 2 : 3;
    const cells = Array.from({ length: size * size }, (_, i) => list[i] ?? null);
    const grid: (string | null)[][] = Array.from({ length: size }, (_, i) =>
      Array.from({ length: size }, (_, j) => cells[i * size + j] ?? null),
    );
    replaceRecipe(recipeIndex, { type: undefined, count: r.count ?? 1, result: r.result, grid } as McRecipe);
  } else {
    const flat = (r.grid ?? []).flat().filter((x): x is string => Boolean(x));
    const list = flat.length ? flat : r.ingredients ? [...r.ingredients] : [];
    const next: McRecipe = { count: r.count ?? 1, ingredients: list };
    if (r.result) next.result = r.result;
    replaceRecipe(recipeIndex, next);
  }
}

function setGridSize(r: McRecipe, size: 2 | 3, recipeIndex: number) {
  if (gridSize(r) === size) return;
  const grid = Array.from({ length: size }, (_, i) =>
    Array.from({ length: size }, (_, j) => r.grid?.[i]?.[j] ?? null),
  );
  const next: McRecipe = { count: r.count ?? 1, grid };
  if (r.result) next.result = r.result;
  replaceRecipe(recipeIndex, next);
}

function updateCell(recipeIndex: number, r: McRecipe, row: number, col: number, val: string) {
  const size = gridSize(r);
  const clean = val.trim();
  const grid = Array.from({ length: size }, (_, i) =>
    Array.from({ length: size }, (_, j) => (i === row && j === col ? clean || null : r.grid?.[i]?.[j] ?? null)),
  );
  const next: McRecipe = { count: r.count ?? 1, grid };
  if (r.result) next.result = r.result;
  replaceRecipe(recipeIndex, next);
}

function updateRecipeField(recipeIndex: number, r: McRecipe, key: keyof McRecipe, val: string | number) {
  const next: McRecipe = { ...r };
  if (key === "count") next.count = Math.min(64, Math.max(1, Math.round(Number(val) || 1)));
  else if (typeof val === "string") {
    const t = val.trim();
    if (t) (next as Record<string, unknown>)[key] = t;
    else delete (next as Record<string, unknown>)[key];
  }
  replaceRecipe(recipeIndex, next);
}

function addRecipe() {
  if (!current.value) return;
  current.value.recipes.push({
    count: 1,
    grid: Array.from({ length: 3 }, () => [null, null, null]),
  });
}

function copyRecipe(i: number) {
  if (!current.value) return;
  const copy = JSON.parse(JSON.stringify(current.value.recipes[i])) as McRecipe;
  current.value.recipes.splice(i + 1, 0, copy);
}

function removeRecipe(i: number) {
  if (!current.value) return;
  current.value.recipes.splice(i, 1);
}

function ingredientsStr(r: McRecipe): string {
  return (r.ingredients ?? []).join(", ");
}
function setIngredientsStr(r: McRecipe, recipeIndex: number, val: string) {
  const list = val.split(/[,，\s]+/).map((s) => s.trim()).filter(Boolean).slice(0, 9);
  const next: McRecipe = { count: r.count ?? 1, ingredients: list };
  if (r.result) next.result = r.result;
  replaceRecipe(recipeIndex, next);
}

function validateDraft(): string | null {
  if (!items.value.length || items.value.length > 200) return "物品数量需在 1 至 200 个之间";
  const seen = new Set<string>();
  for (let i = 0; i < items.value.length; i++) {
    const it = items.value[i];
    if (!ID_RE.test(it.id)) {
      selectedIdx.value = i;
      return `第 ${i + 1} 个物品「${it.name || "未命名"}」的 ID「${it.id}」无效：仅限英文、数字、下划线、连字符（1–64 位）`;
    }
    if (seen.has(it.id)) {
      selectedIdx.value = i;
      return `物品 ID「${it.id}」重复，请保持每个物品 ID 唯一`;
    }
    seen.add(it.id);
    if (!it.name.trim()) {
      selectedIdx.value = i;
      return `物品「${it.id}」的名称不能为空`;
    }
  }
  return null;
}

async function save() {
  error.value = "";
  success.value = "";
  const invalid = validateDraft();
  if (invalid) {
    error.value = invalid;
    return;
  }
  saving.value = true;
  try {
    await api("/mc/admin/wiki", {
      method: "POST",
      body: JSON.stringify({ items: items.value, gather: gather.value }),
    });
    const fresh = await api<{ items?: McItem[]; gather?: Record<string, string> } | null>("/mc/wiki");
    if (fresh?.items?.length) {
      items.value = normalizeItems(fresh.items);
      gather.value = { ...getDefaultMcWiki().gather, ...(fresh.gather || {}) };
      applyMcWikiData(fresh);
    }
    isCustom.value = true;
    markClean();
    success.value = `已保存 ${items.value.length} 个物品，前台百科实时生效（访客刷新页面即可看到最新物品与配方）。`;
  } catch (e) {
    error.value = e instanceof Error ? e.message : "保存失败";
  } finally {
    saving.value = false;
  }
}

async function resetToDefault() {
  if (!confirm("确定恢复为代码内置的 28 个默认物品与配方？服务器上的自定义百科数据将被清除，且立即在前台生效。")) return;
  resetting.value = true;
  error.value = "";
  success.value = "";
  try {
    await api("/mc/admin/wiki", { method: "POST", body: JSON.stringify({ reset: true }) });
    const def = getDefaultMcWiki();
    items.value = def.items;
    gather.value = def.gather;
    resetMcWikiData();
    selectedIdx.value = 0;
    search.value = "";
    catFilter.value = "all";
    isCustom.value = false;
    markClean();
    success.value = "已恢复内置默认物品库并立即生效。";
  } catch (e) {
    error.value = e instanceof Error ? e.message : "恢复默认失败";
  } finally {
    resetting.value = false;
  }
}

function exportJson() {
  const payload = { items: items.value, gather: gather.value };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `mc-wiki-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

const importOpen = ref(false);
const importText = ref("");
const importError = ref("");

function openImport() {
  importError.value = "";
  importText.value = JSON.stringify({ items: items.value, gather: gather.value }, null, 2);
  importOpen.value = true;
}

function applyImport() {
  importError.value = "";
  try {
    const parsed = JSON.parse(importText.value) as unknown;
    const rawList = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === "object" && Array.isArray((parsed as { items?: unknown }).items)
        ? ((parsed as { items: McItem[] }).items)
        : null;
    if (!rawList || !rawList.length) throw new Error("JSON 中未找到非空的 items 物品数组");
    const normalized = normalizeItems(rawList);
    for (const it of normalized) {
      if (!ID_RE.test(it.id)) throw new Error(`物品 ID「${it.id}」无效`);
      if (!it.name.trim()) throw new Error(`物品「${it.id}」缺少名称`);
    }
    items.value = normalized;
    if (!Array.isArray(parsed) && parsed && typeof parsed === "object" && (parsed as { gather?: Record<string, string> }).gather) {
      gather.value = { ...getDefaultMcWiki().gather, ...(parsed as { gather: Record<string, string> }).gather };
    }
    selectedIdx.value = 0;
    search.value = "";
    catFilter.value = "all";
    importOpen.value = false;
    success.value = "JSON 已导入到编辑器草稿，请检查无误后点击「保存百科物品库」生效。";
  } catch (e) {
    importError.value = e instanceof Error ? e.message : "JSON 解析失败";
  }
}
</script>

<template>
  <div>
    <div class="flex items-center justify-between gap-4 flex-wrap mb-4">
      <div class="flex items-center gap-3 flex-wrap">
        <span
          class="px-3 py-1 rounded-full text-[0.8rem] font-semibold border"
          :class="isCustom ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-600 border-slate-200'"
        >
          {{ isCustom ? "已使用自定义物品库" : "当前为内置默认物品库" }}
        </span>
        <span class="text-sm text-slate-500" style="font-variant-numeric: tabular-nums">共 {{ items.length }} 个物品</span>
        <span v-if="dirty" class="text-xs text-amber-600 font-medium">有未保存修改</span>
      </div>
      <div class="flex items-center gap-2 flex-wrap">
        <Btn size="sm" variant="ghost" @click="openImport">导入 / 编辑 JSON</Btn>
        <Btn size="sm" variant="ghost" @click="exportJson">导出 JSON</Btn>
        <Btn size="sm" variant="ghost" :disabled="saving || resetting" @click="loadFromServer">重新加载已存数据</Btn>
        <Btn size="sm" variant="danger" :disabled="saving || resetting" @click="resetToDefault">
          {{ resetting ? "恢复中..." : "恢复内置默认库" }}
        </Btn>
        <Btn size="sm" :disabled="saving || resetting" @click="save">{{ saving ? "保存中..." : "保存百科物品库" }}</Btn>
      </div>
    </div>

    <ErrorNote :message="error" />
    <div v-if="success" class="mb-4"><SuccessNote :message="success" /></div>

    <Card v-if="loading"><p class="text-slate-500 text-sm">正在加载百科物品库...</p></Card>

    <div v-else class="grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)] gap-5 items-start">
      <Section :title="`物品列表（${filteredEntries.length}）`">
        <Input v-model="search" placeholder="搜索物品名称或 ID..." />
        <Select v-model="catFilter">
          <option value="all">{{ CATEGORY_LABELS.all }}</option>
          <option value="blocks">{{ CATEGORY_LABELS.blocks }}</option>
          <option value="items">{{ CATEGORY_LABELS.items }}</option>
          <option value="equipment">{{ CATEGORY_LABELS.equipment }}</option>
        </Select>
        <div>
          <Btn size="sm" variant="subtle" class="w-full" @click="addItem">+ 新增物品</Btn>
        </div>
        <div class="max-h-[540px] overflow-y-auto flex flex-col gap-1 pr-1 -mr-1">
          <button
            v-for="{ item, idx } in filteredEntries"
            :key="idx"
            type="button"
            :class="[
              'w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg border text-left cursor-pointer transition-colors duration-150',
              selectedIdx === idx
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                : 'bg-white border-transparent hover:bg-slate-50 text-slate-700',
            ]"
            @click="selectedIdx = idx"
          >
            <img
              :src="item.icon"
              :alt="item.name"
              class="w-8 h-8 flex-shrink-0 object-contain"
              style="image-rendering: pixelated"
              @error="($event.target as HTMLImageElement).style.visibility = 'hidden'"
            />
            <span class="min-w-0 flex-1 flex flex-col">
              <span class="text-[0.88rem] font-medium truncate">{{ item.name || "未命名" }}</span>
              <span class="text-[0.72rem] text-slate-400 truncate font-mono">{{ item.id }}</span>
            </span>
          </button>
          <p v-if="!filteredEntries.length" class="text-xs text-slate-400 text-center py-6">没有匹配的物品</p>
        </div>
      </Section>

      <div v-if="current" class="min-w-0 flex flex-col gap-0">
        <Section :title="`基础信息 — ${current.name || current.id}`">
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="物品 ID（唯一标识，供配方与链接引用）" hint="仅限英文、数字、下划线、连字符。修改后记得同步改「功能模块」里的默认选中物品。">
              <input v-model="current.id" :class="MAT_INPUT_CLASS" class="font-mono" placeholder="如：diamond-sword" />
            </Field>
            <Field label="物品中文名称">
              <Input v-model="current.name" placeholder="如：钻石剑" />
            </Field>
            <Field label="分类">
              <Select v-model="current.category">
                <option value="blocks">{{ CATEGORY_LABELS.blocks }}</option>
                <option value="items">{{ CATEGORY_LABELS.items }}</option>
                <option value="equipment">{{ CATEGORY_LABELS.equipment }}</option>
              </Select>
            </Field>
            <Field label="稀有度文字（可留空）" hint="如：普通、稀有、史诗">
              <Input v-model="current.rarity" placeholder="留空则不显示稀有度" />
            </Field>
          </div>
          <Row label="物品图标" hint="建议使用 /mc-sprites/ 下的贴图路径，或从图库选择图片。">
            <div class="flex items-center gap-3">
              <img
                :src="current.icon"
                :alt="current.name"
                class="w-12 h-12 rounded-xl object-contain bg-slate-50 border border-slate-200 flex-shrink-0"
                style="image-rendering: pixelated"
              />
              <div class="flex-1 min-w-0">
                <ImgTxt v-model:value="current.icon" placeholder="/mc-sprites/diamond-sword.png" />
              </div>
            </div>
          </Row>
          <Row label="物品简介">
            <textarea v-model="current.summary" rows="3" class="mc-textarea w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-emerald-500 focus:outline-none" placeholder="一句话介绍物品的用途与特点"></textarea>
          </Row>
        </Section>

        <Section title="提示框属性、标签与获取说明">
          <Row label="标签" hint="多个标签用逗号分隔，如：工具、钻石、近战。">
            <Input v-model="tagsText" placeholder="工具, 装备" />
          </Row>
          <div class="flex flex-col gap-2">
            <span class="text-slate-500 text-[0.85rem] font-medium ml-1">属性键值对（如：攻击力 / 7，耐久 / 1561）</span>
            <div v-for="([k, v], idx) in statRows(current)" :key="idx" class="flex items-center gap-2">
              <Input :model-value="k" class="w-36 sm:w-44 flex-shrink-0" placeholder="属性名" @update:model-value="(val) => renameStatKey(current!, k, val)" />
              <Input :model-value="String(v)" placeholder="数值或描述" @update:model-value="(val) => updateStatVal(current!, k, val)" />
              <Btn size="sm" variant="danger" @click="removeStat(current!, k)">删除</Btn>
            </div>
            <div>
              <Btn size="sm" variant="ghost" @click="addStat(current)">+ 添加属性</Btn>
            </div>
          </div>
          <ListEditor label="附魔列表（逐行添加）" :items="current.enchantments" @update:items="(v) => (current!.enchantments = v)" />
          <ListEditor label="Lore 描述行（提示框底部灰色小字）" :items="current.lore" @update:items="(v) => (current!.lore = v)" />
          <Row label="补充获取说明" hint="显示在「获取方式」区的文字说明，适合填写挖掘、掉落、村民交易等非合成来源。">
            <textarea v-model="gatherText" rows="2" class="mc-textarea w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-emerald-500 focus:outline-none" placeholder="如：在主世界地下用铁镐及以上品质的开采工具挖取钻石矿石掉落。"></textarea>
          </Row>
        </Section>

        <Section :title="`合成与加工配方（${current.recipes.length} 个）`">
          <p class="text-[0.85rem] text-slate-500 m-0">
            材料框可直接输入物品 ID（输入时自动联想当前物品库中的物品，如 <code>diamond</code>、<code>stick</code>）。「产出物品 ID」留空表示产出当前物品本身；若一个配方产出的是别的物品（如矿石烧制铁锭），填写目标物品 ID 后会自动归入对应物品的来源。
          </p>
          <div
            v-for="(r, ri) in current.recipes"
            :key="ri"
            class="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col gap-4"
          >
            <div class="grid grid-cols-1 sm:grid-cols-[1fr_110px_1.2fr] gap-3">
              <Field label="工作站类型">
                <Select :model-value="stationOf(r)" @update:model-value="(v) => replaceRecipe(ri, setStation(r, v))">
                  <option value="table">工作台（有序 / 无序）</option>
                  <option value="furnace">{{ STATION_LABELS.furnace }}</option>
                  <option value="stonecutting">{{ STATION_LABELS.stonecutting }}</option>
                  <option value="smithing">{{ STATION_LABELS.smithing }}</option>
                  <option value="brewing">{{ STATION_LABELS.brewing }}</option>
                </Select>
              </Field>
              <Field label="产出数量">
                <input
                  type="number"
                  min="1"
                  max="64"
                  :value="r.count ?? 1"
                  :class="MAT_INPUT_CLASS"
                  style="font-variant-numeric: tabular-nums"
                  @change="(e) => updateRecipeField(ri, r, 'count', Number((e.target as HTMLInputElement).value))"
                />
              </Field>
              <Field label="产出物品 ID（可选）" hint="留空产出本物品">
                <input
                  :value="r.result || ''"
                  list="mc-wiki-item-ids"
                  :class="MAT_INPUT_CLASS"
                  placeholder="默认当前物品"
                  @change="(e) => updateRecipeField(ri, r, 'result', (e.target as HTMLInputElement).value)"
                />
              </Field>
            </div>

            <!-- 工作台配方 -->
            <template v-if="stationOf(r) === 'table'">
              <div class="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  :class="['mc-chip', tableMode(r) === 'grid' ? 'mc-chip-on' : '']"
                  @click="setTableMode(ri, r, 'grid')"
                >有序方阵</button>
                <button
                  type="button"
                  :class="['mc-chip', tableMode(r) === 'ingredients' ? 'mc-chip-on' : '']"
                  @click="setTableMode(ri, r, 'ingredients')"
                >无序材料</button>
                <div v-if="tableMode(r) === 'grid'" class="flex items-center gap-2 ml-2">
                  <span class="text-xs text-slate-500">网格尺寸：</span>
                  <button type="button" :class="['mc-chip', gridSize(r) === 2 ? 'mc-chip-on' : '']" @click="setGridSize(r, 2, ri)">2×2</button>
                  <button type="button" :class="['mc-chip', gridSize(r) === 3 ? 'mc-chip-on' : '']" @click="setGridSize(r, 3, ri)">3×3</button>
                </div>
              </div>

              <div v-if="tableMode(r) === 'grid'" class="flex flex-col gap-2">
                <div
                  class="grid gap-2 w-full max-w-[300px]"
                  :style="{ gridTemplateColumns: `repeat(${gridSize(r)}, minmax(0, 1fr))` }"
                >
                  <template v-for="row in gridSize(r)" :key="row">
                    <input
                      v-for="col in gridSize(r)"
                      :key="col"
                      :value="r.grid?.[row - 1]?.[col - 1] || ''"
                      list="mc-wiki-item-ids"
                      :class="MAT_INPUT_CLASS"
                      class="text-center font-mono"
                      placeholder="空格"
                      :title="`第 ${row} 行第 ${col} 列`"
                      @change="(e) => updateCell(ri, r, row - 1, col - 1, (e.target as HTMLInputElement).value)"
                    />
                  </template>
                </div>
                <span class="text-xs text-slate-400">留空代表空格；点击框外或按 Tab 确认每格输入。</span>
              </div>
              <Field v-else label="无序材料 ID 列表" hint="用逗号分隔，1–9 个物品 ID，摆放顺序不限。">
                <input
                  :value="ingredientsStr(r)"
                  :class="MAT_INPUT_CLASS"
                  class="font-mono"
                  placeholder="如：diamond, stick"
                  @change="(e) => setIngredientsStr(r, ri, (e.target as HTMLInputElement).value)"
                />
              </Field>
            </template>

            <!-- 熔炉 -->
            <div v-else-if="stationOf(r) === 'furnace'" class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="原料 input">
                <input :value="r.input || ''" list="mc-wiki-item-ids" :class="MAT_INPUT_CLASS" class="font-mono" @change="(e) => updateRecipeField(ri, r, 'input', (e.target as HTMLInputElement).value)" />
              </Field>
              <Field label="燃料 fuel（可不填）">
                <input :value="r.fuel || ''" list="mc-wiki-item-ids" :class="MAT_INPUT_CLASS" class="font-mono" @change="(e) => updateRecipeField(ri, r, 'fuel', (e.target as HTMLInputElement).value)" />
              </Field>
            </div>

            <!-- 切石机 -->
            <div v-else-if="stationOf(r) === 'stonecutting'">
              <Field label="原料 input">
                <input :value="r.input || ''" list="mc-wiki-item-ids" :class="MAT_INPUT_CLASS" class="font-mono" @change="(e) => updateRecipeField(ri, r, 'input', (e.target as HTMLInputElement).value)" />
              </Field>
            </div>

            <!-- 锻造台 -->
            <div v-else-if="stationOf(r) === 'smithing'" class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Field label="锻造模板 template">
                <input :value="r.template || ''" list="mc-wiki-item-ids" :class="MAT_INPUT_CLASS" class="font-mono" @change="(e) => updateRecipeField(ri, r, 'template', (e.target as HTMLInputElement).value)" />
              </Field>
              <Field label="基底装备 base">
                <input :value="r.base || ''" list="mc-wiki-item-ids" :class="MAT_INPUT_CLASS" class="font-mono" @change="(e) => updateRecipeField(ri, r, 'base', (e.target as HTMLInputElement).value)" />
              </Field>
              <Field label="升级材料 addition">
                <input :value="r.addition || ''" list="mc-wiki-item-ids" :class="MAT_INPUT_CLASS" class="font-mono" @change="(e) => updateRecipeField(ri, r, 'addition', (e.target as HTMLInputElement).value)" />
              </Field>
            </div>

            <!-- 酿造台 -->
            <div v-else-if="stationOf(r) === 'brewing'" class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Field label="药材 ingredient">
                <input :value="r.ingredient || ''" list="mc-wiki-item-ids" :class="MAT_INPUT_CLASS" class="font-mono" @change="(e) => updateRecipeField(ri, r, 'ingredient', (e.target as HTMLInputElement).value)" />
              </Field>
              <Field label="基底 base">
                <input :value="r.base || ''" list="mc-wiki-item-ids" :class="MAT_INPUT_CLASS" class="font-mono" @change="(e) => updateRecipeField(ri, r, 'base', (e.target as HTMLInputElement).value)" />
              </Field>
              <Field label="燃料 fuel">
                <input :value="r.fuel || ''" list="mc-wiki-item-ids" :class="MAT_INPUT_CLASS" class="font-mono" @change="(e) => updateRecipeField(ri, r, 'fuel', (e.target as HTMLInputElement).value)" />
              </Field>
            </div>

            <div class="flex items-center justify-between gap-2 pt-2 border-t border-slate-200">
              <Btn size="sm" variant="ghost" @click="copyRecipe(ri)">复制此配方</Btn>
              <Btn size="sm" variant="danger" @click="removeRecipe(ri)">删除此配方</Btn>
            </div>
          </div>
          <div>
            <Btn size="sm" variant="ghost" @click="addRecipe">+ 添加配方</Btn>
          </div>
        </Section>

        <Section title="删除物品（独立操作区）">
          <div class="flex items-center justify-between gap-4 flex-wrap">
            <div class="flex items-center gap-3 flex-wrap">
              <Btn size="sm" variant="ghost" @click="duplicateCurrent">以此为基础复制新物品</Btn>
            </div>
            <Btn size="sm" variant="danger" :disabled="items.length <= 1" @click="removeCurrent">删除「{{ current.name || current.id }}」</Btn>
          </div>
        </Section>
      </div>
    </div>

    <datalist id="mc-wiki-item-ids">
      <option v-for="it in items" :key="it.id" :value="it.id" :label="it.name" />
    </datalist>

    <Modal
      :open="importOpen"
      :on-close="() => (importOpen = false)"
      overlay-class-name="z-50 bg-black/40"
      panel-class-name="bg-white rounded-2xl w-full max-w-3xl max-h-[85vh] overflow-hidden shadow-xl flex flex-col"
      label="导入或批量编辑百科 JSON"
    >
      <div class="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
        <h3 class="font-bold text-slate-800">导入 / 批量编辑百科 JSON</h3>
        <button type="button" class="text-slate-400 hover:text-slate-600 cursor-pointer text-xl leading-none" @click="importOpen = false">×</button>
      </div>
      <div class="p-5 overflow-y-auto flex flex-col gap-3 flex-1">
        <p class="text-xs text-slate-500 m-0">支持 <code>{"{ items: [...], gather: {...} }"}</code> 或纯物品数组 <code>[...]</code>。格式为 {count, grid} 或 {count, ingredients} 或 {type, input, ...}。</p>
        <TextArea v-model="importText" rows="18" class="font-mono text-xs" />
        <ErrorNote :message="importError" />
      </div>
      <div class="px-5 py-3 border-t border-slate-200 flex justify-end gap-2">
        <Btn variant="ghost" size="sm" @click="importOpen = false">取消</Btn>
        <Btn size="sm" @click="applyImport">解析并替换草稿</Btn>
      </div>
    </Modal>
  </div>
</template>

<style scoped>
.mc-chip {
  padding: 4px 12px;
  border-radius: 8px;
  border: 1px solid var(--tw-border-opacity, #e2e8f0);
  background: #ffffff;
  color: #475569;
  font-size: 0.8rem;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 140ms ease-out, color 140ms ease-out, border-color 140ms ease-out;
}
.mc-chip-on {
  background: #ecfdf5;
  border-color: #6ee7b7;
  color: #047857;
  font-weight: 600;
}
.mc-input::placeholder {
  color: #94a3b8;
  font-family: inherit;
}
:global(:root[data-theme="dark"]) .mc-input,
:global(:root[data-theme="dark"]) .mc-textarea {
  background-color: #10161d !important;
  border-color: #2b3852 !important;
  color: #e8eef4 !important;
}
:global(:root[data-theme="dark"]) .mc-chip {
  background-color: #171d23;
  border-color: #2b3852;
  color: #c6d0dc;
}
:global(:root[data-theme="dark"]) .mc-chip-on {
  background-color: rgba(16, 185, 129, 0.16);
  border-color: rgba(52, 211, 153, 0.45);
  color: #34d399;
}
</style>
