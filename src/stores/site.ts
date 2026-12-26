import { reactive } from "vue";
import { defaultContent, mergeSiteContent, type SiteContent } from "@/lib/content";

/** 全局站点内容：默认值立即可用，接口返回后就地合并覆盖 */
export const siteContent = reactive<SiteContent>(mergeSiteContent(null));

export function useSiteContent(): SiteContent {
  return siteContent;
}

export function applySiteContent(data: unknown): void {
  const merged = mergeSiteContent(data);
  Object.assign(siteContent, merged);
}

export function initSiteContent(): void {
  void (async () => {
    try {
      const res = await fetch("/api/content/site");
      const body = (await res.json()) as { code: number; data: unknown };
      if (body.code === 0 && body.data) {
        applySiteContent(body.data);
      }
    } catch {
      /* 网络异常时保持默认值 */
    }
  })();
}
