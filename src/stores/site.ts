import { reactive } from "vue";
import { defaultContent, type SiteContent } from "@/lib/content";

// 深合并：以 base 为主，overlay 中存在的键覆盖（数组整体替换）
function deepMerge<T>(base: T, overlay: unknown): T {
  if (overlay === null || overlay === undefined) return base;
  if (Array.isArray(base) || Array.isArray(overlay)) {
    return (Array.isArray(overlay) ? overlay : base) as T;
  }
  if (typeof base === "object" && typeof overlay === "object") {
    const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
    for (const k of Object.keys(overlay as Record<string, unknown>)) {
      const v = (overlay as Record<string, unknown>)[k];
      if (v === null || v === undefined) continue;
      out[k] = deepMerge(out[k], v);
    }
    return out as T;
  }
  return (typeof overlay === typeof base ? overlay : base) as T;
}

/** 全局站点内容：默认值立即可用，接口返回后就地覆盖顶层键 */
export const siteContent = reactive<SiteContent>(JSON.parse(JSON.stringify(defaultContent)) as SiteContent);

export function useSiteContent(): SiteContent {
  return siteContent;
}

export function initSiteContent(): void {
  void (async () => {
    try {
      const res = await fetch("/api/content/site");
      const body = (await res.json()) as { code: number; data: unknown };
      if (body.code === 0 && body.data) {
        Object.assign(siteContent, deepMerge(defaultContent, body.data));
      }
    } catch {
      /* 网络异常时保持默认值 */
    }
  })();
}
