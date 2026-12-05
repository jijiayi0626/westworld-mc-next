import { APP_VERSION } from "@/lib/version";

export type CssKind = "public" | "admin" | "user" | "login" | "community";

/** 各路由分区需要挂载的全局样式表（与旧版各 layout 的 <link> 一一对应） */
const SETS: Record<CssKind, string[]> = {
  public: ["/css/front.css", "/css/mobile.css", "/css/fonts.css"],
  admin: ["/css/fuxsto.css", "/css/fuxsto-theme.css", "/css/admin.css", "/css/mobile.css", "/css/shell.css"],
  user: ["/css/fuxsto.css", "/css/fuxsto-theme.css", "/css/user.css", "/css/mobile.css", "/css/shell.css"],
  login: ["/css/admin.css"],
  community: [],
};

const ATTR = "data-route-css";
const PRELOAD_ATTR = "data-route-css-preload";

/** 带上版本号，配合 _headers 的长缓存，发布新版本后自动失效 */
function hrefOf(path: string): string {
  return `${path}?v=${APP_VERSION}`;
}

function ensureStylesheet(href: string): void {
  if (document.querySelector(`link[${ATTR}][href="${href}"]`)) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  link.setAttribute(ATTR, "");
  document.head.appendChild(link);
}

/** 只保留当前分区需要的样式表，避免 admin.css / user.css / front.css 的全局规则互相污染 */
export function applyRouteCss(kind: CssKind | null): void {
  const wanted = kind ? SETS[kind].map(hrefOf) : [];
  document.querySelectorAll(`link[${ATTR}]`).forEach((el) => {
    const href = el.getAttribute("href") || "";
    if (!wanted.includes(href)) el.remove();
  });
  wanted.forEach(ensureStylesheet);
  // 真正的样式表已就位，丢掉对应的预取链接，避免重复请求
  document.querySelectorAll(`link[${PRELOAD_ATTR}]`).forEach((el) => {
    if (wanted.includes(el.getAttribute("href") || "")) el.remove();
  });
}

/** 预取目标分区的样式表（只下载不生效），点击导航时不再临时等待 CSS */
export function prefetchRouteCss(kind: CssKind | null): void {
  if (!kind) return;
  for (const path of SETS[kind]) {
    const href = hrefOf(path);
    if (document.querySelector(`link[${ATTR}][href="${href}"]`)) continue;
    if (document.querySelector(`link[${PRELOAD_ATTR}][href="${href}"]`)) continue;
    const link = document.createElement("link");
    link.rel = "preload";
    link.as = "style";
    link.href = href;
    link.setAttribute(PRELOAD_ATTR, "");
    document.head.appendChild(link);
  }
}
