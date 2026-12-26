import { reactive } from "vue";
import rawItems from "@/data/mc-items.json";

/** 工作站类型；省略 type 即为工作台（或 2×2 随身合成区） */
export type McStationType = "furnace" | "brewing" | "smithing" | "stonecutting";

export interface McRecipe {
  type?: McStationType;
  /** 2×2 或 3×3 有序合成方阵，空格为 null */
  grid?: (string | null)[][];
  /** 1–9 个材料的无序合成 */
  ingredients?: string[];
  input?: string;
  fuel?: string;
  ingredient?: string;
  base?: string;
  template?: string;
  addition?: string;
  result?: string;
  count?: number;
}

export interface McItem {
  id: string;
  name: string;
  icon: string;
  category: "blocks" | "items" | "equipment";
  rarity: string;
  summary: string;
  tags: string[];
  stats: Record<string, string | number>;
  enchantments: string[];
  lore: string[];
  recipes: McRecipe[];
}

const EXTRA_GATHER: Record<string, string> = {
  diamond: "在主世界地下用铁镐或更好的镐开采钻石矿石掉落；也可将钻石矿石放入熔炉烧炼。",
  "diamond-ore": "生成于主世界地下深层（深板岩层附近常见），需使用铁镐及以上品质的开采工具。",
  "iron-ingot": "用石镐及以上开采铁矿石获得粗铁，将粗铁放入熔炉配煤炭烧炼得到铁锭。",
  coal: "用木镐及以上开采煤矿石掉落，常出现在山坡与洞穴表层。",
  emerald: "用铁镐及以上开采绿宝石矿石掉落，主产于山地群系；也可与村民交易获得。",
  "blaze-powder": "击杀下界烈焰人获得烈焰棒，再将烈焰棒放入合成区分解为烈焰粉。",
  "nether-wart": "在下界要塞或堡垒遗迹的台阶旁采集，需种植在下界疣块旁的 Soul Sand（灵魂沙）上。",
  "water-bottle": "用玻璃瓶对着水源右键装水获得，是酿造各类药水的基础溶剂。",
  "netherite-ingot": "用 4 块下界合金碎片与 4 块金锭无序合成；下界合金碎片由远古残骸烧制。",
  "netherite-upgrade": "在下界堡垒遗迹的宝箱中有概率找到；也可与钻石、下界岩在锻造台复制。",
  apple: "破坏橡树或深色橡树树叶时小概率掉落，也可与村民交易获得。",
  "grass-block": "主世界地表最常见的方块；若使用精准采集附魔的镐可直接挖取草方块本身。",
  "oak-log": "砍伐任意橡树树干获得，无需工具也可徒手采集，用斧效率更高。",
};

function cloneDefaultItems(): McItem[] {
  return (rawItems as unknown as McItem[]).map((it) => ({
    ...it,
    summary: it.summary || "",
    tags: [...it.tags],
    stats: { ...it.stats },
    enchantments: [...it.enchantments],
    lore: [...it.lore],
    recipes: JSON.parse(JSON.stringify(it.recipes)) as McRecipe[],
  }));
}

/** 运行时百科数据：默认内置 28 个物品，后台保存自定义物品库后原地替换，所有引用处自动响应更新 */
const runtime = reactive({
  items: cloneDefaultItems(),
  gather: { ...EXTRA_GATHER } as Record<string, string>,
  customLoaded: false,
});

/** 保持数组引用不变的原地替换，确保模板中的计算属性与查找函数同步刷新 */
export const MC_ITEMS: McItem[] = runtime.items;

export function getMcItems(): McItem[] {
  return runtime.items;
}

export function applyMcWikiData(data: { items?: McItem[]; gather?: Record<string, string> } | null | undefined): void {
  if (!data || !Array.isArray(data.items) || !data.items.length) {
    resetMcWikiData();
    return;
  }
  runtime.items.splice(0, runtime.items.length, ...data.items.map((it) => ({
    ...it,
    tags: Array.isArray(it.tags) ? it.tags : [],
    stats: it.stats && typeof it.stats === "object" ? it.stats : {},
    enchantments: Array.isArray(it.enchantments) ? it.enchantments : [],
    lore: Array.isArray(it.lore) ? it.lore : [],
    recipes: Array.isArray(it.recipes) ? it.recipes : [],
  })));
  if (data.gather && typeof data.gather === "object") {
    runtime.gather = { ...EXTRA_GATHER, ...data.gather };
  } else {
    runtime.gather = { ...EXTRA_GATHER };
  }
  runtime.customLoaded = true;
}

export function resetMcWikiData(): void {
  runtime.items.splice(0, runtime.items.length, ...cloneDefaultItems());
  runtime.gather = { ...EXTRA_GATHER };
  runtime.customLoaded = false;
}

export function isCustomMcWiki(): boolean {
  return runtime.customLoaded;
}

export function getMcItem(id: string | null | undefined): McItem | undefined {
  return id ? runtime.items.find((i) => i.id === id) : undefined;
}

export const CATEGORY_LABELS: Record<McItem["category"] | "all", string> = {
  all: "全部",
  blocks: "方块",
  items: "材料与物品",
  equipment: "工具与装备",
};

export const STATION_LABELS: Record<McStationType | "table", string> = {
  table: "工作台合成",
  furnace: "熔炉烧炼",
  brewing: "酿造台",
  smithing: "锻造台",
  stonecutting: "切石机",
};

export interface RecipePart {
  key: string | null;
  label: string;
  consumed: boolean;
}

/** 归一化单个配方的输入部分与产物 */
export function normalizeRecipe(rec: McRecipe, fallbackResult?: string): {
  parts: RecipePart[];
  result: string;
  count: number;
  kind: string;
  gridSize: 2 | 3 | null;
} {
  const result = rec.result || fallbackResult || "";
  const count = rec.count && rec.count > 0 ? rec.count : 1;
  if (!rec.type) {
    if (rec.grid) {
      const size = (rec.grid.length === 2 ? 2 : 3) as 2 | 3;
      return {
        parts: rec.grid.flat().map((key) => ({ key: key || null, label: "材料", consumed: true })),
        result, count, kind: size === 2 ? "2×2 合成" : "有序合成", gridSize: size,
      };
    }
    const list = rec.ingredients ?? [];
    const size = (list.length <= 4 ? 2 : 3) as 2 | 3;
    const slots = Array.from({ length: size * size }, (_, i) => list[i] ?? null);
    return {
      parts: slots.map((key) => ({ key, label: "材料", consumed: true })),
      result, count, kind: "无序合成", gridSize: size,
    };
  }
  switch (rec.type) {
    case "furnace":
      return {
        parts: [
          { key: rec.input ?? null, label: "原料", consumed: true },
          { key: rec.fuel ?? null, label: "燃料", consumed: false },
        ],
        result, count, kind: "熔炉烧炼", gridSize: null,
      };
    case "stonecutting":
      return {
        parts: [{ key: rec.input ?? null, label: "原料", consumed: true }],
        result, count, kind: "切石", gridSize: null,
      };
    case "smithing":
      return {
        parts: [
          { key: rec.template ?? null, label: "模板", consumed: true },
          { key: rec.base ?? null, label: "装备", consumed: true },
          { key: rec.addition ?? null, label: "材料", consumed: true },
        ],
        result, count, kind: "锻造升级", gridSize: null,
      };
    case "brewing":
      return {
        parts: [
          { key: rec.fuel ?? null, label: "烈焰粉", consumed: false },
          { key: rec.ingredient ?? null, label: "药材", consumed: true },
          { key: rec.base ?? null, label: "基底", consumed: true },
        ],
        result, count, kind: "酿造", gridSize: null,
      };
  }
}

/** 物品补充获取说明（矿石/自然掉落类） */
export function getGatherNote(item: McItem): string {
  return runtime.gather[item.id] || "";
}

export function getGatherOverrides(): Record<string, string> {
  return { ...runtime.gather };
}

/** 获取代码内置的完整默认物品库与获取说明（深拷贝，供后台编辑器草稿与恢复默认使用） */
export function getDefaultMcWiki(): { items: McItem[]; gather: Record<string, string> } {
  return { items: cloneDefaultItems(), gather: { ...EXTRA_GATHER } };
}

export function initMcWiki(): void {
  void (async () => {
    try {
      const res = await fetch("/api/mc/wiki");
      const body = (await res.json()) as { code: number; data?: { items?: McItem[]; gather?: Record<string, string> } | null };
      if (body.code === 0 && body.data?.items?.length) applyMcWikiData(body.data);
    } catch {
      /* 保持内置默认物品库 */
    }
  })();
}

export interface ItemRelation {
  host: McItem;
  recipe: McRecipe;
  count: number;
}

/** 自动汇总物品的「来源（能做什么/由谁产出）」与「用途（被哪些配方消耗）」 */
export function getItemRelations(id: string): { sources: ItemRelation[]; uses: ItemRelation[] } {
  const sources: ItemRelation[] = [];
  const uses: ItemRelation[] = [];
  for (const host of MC_ITEMS) {
    for (const recipe of host.recipes) {
      const norm = normalizeRecipe(recipe, host.id);
      const targetId = norm.result || host.id;
      if (targetId === id) sources.push({ host, recipe, count: norm.count });
      const usedBy = norm.parts.some((p) => p.key === id);
      // 用前归并：同一 host+recipe 只记一次
      if (usedBy && !uses.some((u) => u.host.id === host.id && u.recipe === recipe)) {
        uses.push({ host, recipe, count: norm.count });
      }
    }
  }
  return { sources, uses };
}
