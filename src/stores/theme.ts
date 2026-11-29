import { reactive } from "vue";
import { ALL_THEME_KEYS, isThemeKey, normalizeSlots, normalizeTheme, type ThemeKey } from "@/themes/registry";
import { DEFAULT_FONT, fontDef, normalizeFont } from "@/lib/fonts";

const CACHE_KEY = "front_theme_cache_v1";
const FONT_CACHE_KEY = "front_font_cache_v1";

export const themeState = reactive<{ theme: ThemeKey; slots: ThemeKey[]; font: string }>({
  theme: "v1",
  slots: [...ALL_THEME_KEYS],
  font: DEFAULT_FONT,
});

/** 按字体选项插入对应的字体样式表（同一时间只保留一份） */
function applyFont(key: string): void {
  const def = fontDef(key);
  document.documentElement.setAttribute("data-font", key);
  const existing = document.getElementById("site-font-css") as HTMLLinkElement | null;
  if (!def.css) {
    existing?.remove();
    return;
  }
  if (existing?.dataset.fontKey === key) return;
  existing?.remove();
  const link = document.createElement("link");
  link.id = "site-font-css";
  link.rel = "stylesheet";
  link.href = def.css;
  link.dataset.fontKey = key;
  document.head.appendChild(link);
}

export function useFrontTheme() {
  return themeState;
}

/** 应用启动时调用一次：先套缓存字体，再拉取后台模板设置 */
export function initTheme(): void {
  const boot = document.documentElement.getAttribute("data-frontend");
  if (isThemeKey(boot)) themeState.theme = boot;
  themeState.font = normalizeFont(document.documentElement.getAttribute("data-font"));
  applyFont(themeState.font);
  document.documentElement.setAttribute("data-frontend", themeState.theme);

  void (async () => {
    try {
      const res = await fetch("/api/content/theme");
      const body = (await res.json()) as {
        code: number;
        data?: { theme?: string; slots?: string[]; font?: string };
      };
      if (body.code !== 0) return;
      const next = normalizeTheme(body.data?.theme);
      const nextFont = normalizeFont(body.data?.font);
      themeState.theme = next;
      themeState.font = nextFont;
      themeState.slots = normalizeSlots((body.data?.slots ?? []).join(","));
      applyFont(nextFont);
      document.documentElement.setAttribute("data-frontend", next);
      try {
        localStorage.setItem(CACHE_KEY, next);
        localStorage.setItem(FONT_CACHE_KEY, JSON.stringify({ key: nextFont, css: fontDef(nextFont).css || "" }));
      } catch {
        /* 忽略写入失败 */
      }
    } catch {
      /* 网络异常时沿用缓存/默认值 */
    }
  })();
}
