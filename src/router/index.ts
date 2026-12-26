import { nextTick } from "vue";
import { createRouter, createWebHistory } from "vue-router";
import { applyRouteCss, prefetchRouteCss, type CssKind } from "@/lib/route-css";
import { siteContent } from "@/stores/site";

const PublicLayout = () => import("@/layouts/PublicLayout.vue");
const AdminLayout = () => import("@/layouts/AdminLayout.vue");
const UserLayout = () => import("@/layouts/UserLayout.vue");

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: "/",
      component: PublicLayout,
      children: [
        { path: "", name: "home", component: () => import("@/views/public/HomeView.vue"), meta: { title: "首页", css: "public" } },
        { path: "about", component: () => import("@/views/public/AboutView.vue"), meta: { title: "关于我们", css: "public" } },
        { path: "community", component: () => import("@/views/public/CommunityView.vue"), meta: { title: "社区", css: "public" } },
        { path: "contact", component: () => import("@/views/public/ContactView.vue"), meta: { title: "联系我们", css: "public" } },
        { path: "faq", component: () => import("@/views/public/FaqView.vue"), meta: { title: "常见问题", css: "public" } },
        { path: "features", component: () => import("@/views/public/FeaturesView.vue"), meta: { title: "玩法特色", css: "public" } },
        { path: "gallery", component: () => import("@/views/public/GalleryView.vue"), meta: { title: "服务器画廊", css: "public" } },
        { path: "status", component: () => import("@/views/public/StatusView.vue"), meta: { title: "服务器状态", css: "public" } },
        { path: "help", component: () => import("@/views/public/HelpView.vue"), meta: { title: "新手指引", css: "public" } },
        { path: "rules", component: () => import("@/views/public/RulesView.vue"), meta: { title: "服务器规则", css: "public" } },
        { path: "specs", component: () => import("@/views/public/SpecsView.vue"), meta: { title: "服务器配置", css: "public" } },
        { path: "team", component: () => import("@/views/public/TeamView.vue"), meta: { title: "管理团队", css: "public" } },
      ],
    },
    {
      path: "/forum",
      component: () => import("@/views/community/ForumView.vue"),
      meta: { title: "西域社区", css: "community" },
    },
    {
      path: "/login",
      component: () => import("@/views/LoginView.vue"),
      meta: { title: "登录", css: "login", bodyClass: "login-page-body" },
    },
    {
      path: "/user",
      component: UserLayout,
      children: [
        { path: "", component: () => import("@/views/user/OverviewView.vue"), meta: { title: "个人中心", css: "user", bodyClass: "user-page" } },
        { path: "security", component: () => import("@/views/user/SecurityView.vue"), meta: { title: "安全中心", css: "user", bodyClass: "user-page" } },
        { path: "logs", component: () => import("@/views/user/LogsView.vue"), meta: { title: "操作日志", css: "user", bodyClass: "user-page" } },
        { path: "notifications", component: () => import("@/views/user/NotificationsView.vue"), meta: { title: "通知中心", css: "user", bodyClass: "user-page" } },
        { path: "points", component: () => import("@/views/user/PointsView.vue"), meta: { title: "积分中心", css: "user", bodyClass: "user-page" } },
        { path: "application", component: () => import("@/views/user/ApplicationView.vue"), meta: { title: "入服申请", css: "user", bodyClass: "user-page" } },
        { path: "tickets", component: () => import("@/views/user/TicketsView.vue"), meta: { title: "我的工单", css: "user", bodyClass: "user-page" } },
        { path: "orders", component: () => import("@/views/user/OrdersView.vue"), meta: { title: "我的订单", css: "user", bodyClass: "user-page" } },
        { path: "ai", component: () => import("@/views/user/AiView.vue"), meta: { title: "AI 助手", css: "user", bodyClass: "user-page" } },
        { path: "chat", component: () => import("@/views/user/ChatView.vue"), meta: { title: "社区私信", css: "user", bodyClass: "user-page" } },
        { path: "forum", component: () => import("@/views/user/ForumView.vue"), meta: { title: "我的帖子", css: "user", bodyClass: "user-page" } },
      ],
    },
    {
      path: "/admin",
      component: AdminLayout,
      children: [
        { path: "", component: () => import("@/views/admin/AdminHomeView.vue"), meta: { title: "后台首页", css: "admin", bodyClass: "admin-page" } },
        { path: "messages", component: () => import("@/views/admin/MessagesView.vue"), meta: { title: "消息通知", css: "admin", bodyClass: "admin-page" } },
        { path: "forum", component: () => import("@/views/admin/ForumView.vue"), meta: { title: "公告与论坛", css: "admin", bodyClass: "admin-page" } },
        { path: "reports", component: () => import("@/views/admin/ReportsView.vue"), meta: { title: "社区举报", css: "admin", bodyClass: "admin-page" } },
        { path: "points", component: () => import("@/views/admin/PointsView.vue"), meta: { title: "积分中心", css: "admin", bodyClass: "admin-page" } },
        { path: "tickets", component: () => import("@/views/admin/TicketsView.vue"), meta: { title: "工单管理", css: "admin", bodyClass: "admin-page" } },
        { path: "oplogs", component: () => import("@/views/admin/OplogsView.vue"), meta: { title: "行为日志", css: "admin", bodyClass: "admin-page" } },
        { path: "d1", component: () => import("@/views/admin/D1View.vue"), meta: { title: "D1 用量", css: "admin", bodyClass: "admin-page" } },
        { path: "blacklist", component: () => import("@/views/admin/BlacklistView.vue"), meta: { title: "风控看板", css: "admin", bodyClass: "admin-page" } },
        { path: "users", component: () => import("@/views/admin/UsersView.vue"), meta: { title: "用户管理", css: "admin", bodyClass: "admin-page" } },
        { path: "applications", component: () => import("@/views/admin/ApplicationsView.vue"), meta: { title: "入服申请", css: "admin", bodyClass: "admin-page" } },
        { path: "shop", component: () => import("@/views/admin/ShopView.vue"), meta: { title: "商城管理", css: "admin", bodyClass: "admin-page" } },
        { path: "ai", component: () => import("@/views/admin/AiView.vue"), meta: { title: "AI 管理", css: "admin", bodyClass: "admin-page" } },
        { path: "library", component: () => import("@/views/admin/LibraryView.vue"), meta: { title: "图片管理", css: "admin", bodyClass: "admin-page" } },
        { path: "monitor", component: () => import("@/views/admin/MonitorView.vue"), meta: { title: "服务器监控", css: "admin", bodyClass: "admin-page" } },
        { path: "rainyun", component: () => import("@/views/admin/RainyunView.vue"), meta: { title: "雨云面板", css: "admin", bodyClass: "admin-page" } },
        { path: "backup", component: () => import("@/views/admin/BackupView.vue"), meta: { title: "数据备份", css: "admin", bodyClass: "admin-page" } },
        { path: "visual", component: () => import("@/views/admin/VisualView.vue"), meta: { title: "可视化编辑", css: "admin", bodyClass: "admin-page" } },
        { path: "content", component: () => import("@/views/admin/ContentView.vue"), meta: { title: "内容管理", css: "admin", bodyClass: "admin-page" } },
        { path: "backend", component: () => import("@/views/admin/BackendView.vue"), meta: { title: "后台样式", css: "admin", bodyClass: "admin-page" } },
        { path: "about", component: () => import("@/views/admin/AboutView.vue"), meta: { title: "关于本站", css: "admin", bodyClass: "admin-page" } },
        { path: "settings", redirect: "/admin/settings/basic" },
        { path: "settings/basic", component: () => import("@/views/admin/settings/BasicView.vue"), meta: { title: "基础配置", css: "admin", bodyClass: "admin-page" } },
        { path: "settings/appearance", component: () => import("@/views/admin/settings/AppearanceView.vue"), meta: { title: "外观模板", css: "admin", bodyClass: "admin-page" } },
        { path: "settings/forum", component: () => import("@/views/admin/settings/ForumSettingsView.vue"), meta: { title: "社区与聊天", css: "admin", bodyClass: "admin-page" } },
        { path: "settings/mail", component: () => import("@/views/admin/settings/MailView.vue"), meta: { title: "邮件服务", css: "admin", bodyClass: "admin-page" } },
        { path: "settings/payment", component: () => import("@/views/admin/settings/PaymentView.vue"), meta: { title: "支付配置", css: "admin", bodyClass: "admin-page" } },
        { path: "settings/integrations", component: () => import("@/views/admin/settings/IntegrationsView.vue"), meta: { title: "三方集成", css: "admin", bodyClass: "admin-page" } },
      ],
    },
    {
      path: "/:pathMatch(.*)*",
      component: () => import("@/views/NotFoundView.vue"),
      meta: { title: "页面不存在", css: "public" },
    },
  ],
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition;
    if (to.path === from.path) return false;
    return { top: 0 };
  },
});

let firstNavigation = true;

/**
 * 页面切换后的内容入场：轻量淡入 + 6px 上移，只动 opacity / transform，可随时被打断。
 * 用 Web Animations 补间，不依赖页面组件是否为单根节点。
 */
function playPageEnter(): void {
  if (typeof window === "undefined") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const host = document.querySelector<HTMLElement>(".front-main, .user-main, .main-content");
  if (!host) return;
  if (host.classList.contains("front-main") && !siteContent.mc.motion.page_rise) return;
  host.getAnimations().forEach((anim) => anim.cancel());
  host.animate(
    [
      { opacity: 0, transform: "translateY(6px)" },
      { opacity: 1, transform: "none" },
    ],
    { duration: 220, easing: "cubic-bezier(0.16, 1, 0.3, 1)" },
  );
}

router.afterEach(async (to, from) => {
  document.title = to.meta.title ? `${to.meta.title} - Westworld西域之光` : "我的世界Westworld西域之光";
  applyRouteCss((to.meta.css as CssKind) || null);
  document.body.className = (to.meta.bodyClass as string) || "";
  if (firstNavigation || to.path === from.path) {
    firstNavigation = false;
    return;
  }
  await nextTick();
  playPageEnter();
});

/**
 * 悬停/按下时预取目标路由的懒加载分包，避免点击后才开始下载造成跳转卡顿。
 * 动态 import 由浏览器与打包器缓存，重复调用不会重复请求。
 */
export function prefetchRoute(path?: string) {
  if (!path) return;
  try {
    const resolved = router.resolve(path);
    prefetchRouteCss((resolved.meta.css as CssKind) || null);
    for (const record of resolved.matched) {
      const components = record.components;
      if (!components) continue;
      for (const component of Object.values(components)) {
        if (typeof component === "function") {
          void (component as () => Promise<unknown>)().catch(() => {});
        }
      }
    }
  } catch {
    /* 预取失败不影响正常跳转 */
  }
}

export default router;
