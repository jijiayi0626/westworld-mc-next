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

/** 只保留当前分区需要的样式表，避免 admin.css / user.css / front.css 的全局规则互相污染 */
export function applyRouteCss(kind: CssKind | null): void {
  const wanted = kind ? SETS[kind] : [];
  document.querySelectorAll(`link[${ATTR}]`).forEach((el) => {
    const href = el.getAttribute("href") || "";
    if (!wanted.includes(href)) el.remove();
  });
  for (const href of wanted) {
    if (document.querySelector(`link[${ATTR}][href="${href}"]`)) continue;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.setAttribute(ATTR, "");
    document.head.appendChild(link);
  }
}
