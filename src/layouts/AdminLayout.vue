<script setup lang="ts">
import { watch } from "vue";
import { RouterView, useRouter } from "vue-router";
import Shell from "@/components/Shell.vue";
import BootLoader from "@/components/BootLoader.vue";
import { useAuth } from "@/stores/auth";

const router = useRouter();
const auth = useAuth();

watch(
  () => [auth.state.loading, auth.state.user] as const,
  () => {
    if (auth.state.loading) return;
    if (!auth.state.user) router.replace("/login");
    else if (auth.state.user.role !== "admin") router.replace("/user");
  },
  { immediate: true },
);

const items = [
  { href: "/admin", label: "后台首页", icon: "home" },
  {
    label: "运营管理",
    icon: "analytics",
    children: [
      { href: "/admin/messages", label: "消息通知", icon: "chat" },
      { href: "/admin/forum", label: "公告与论坛", icon: "campaign" },
      { href: "/admin/reports", label: "社区举报", icon: "report" },
      { href: "/admin/points", label: "积分中心", icon: "stars" },
      { href: "/admin/tickets", label: "工单管理", icon: "confirmation_number" },
      { href: "/admin/oplogs", label: "行为日志", icon: "history" },
      { href: "/admin/d1", label: "D1 用量", icon: "backup" },
      { href: "/admin/blacklist", label: "风控看板", icon: "shield" },
    ],
  },
  {
    label: "用户与申请",
    icon: "group",
    children: [
      { href: "/admin/users", label: "用户管理", icon: "person" },
      { href: "/admin/applications", label: "入服申请", icon: "edit_note" },
    ],
  },
  {
    label: "商城与AI",
    icon: "shopping_cart",
    children: [
      { href: "/admin/shop", label: "商城管理", icon: "storefront" },
      { href: "/admin/ai", label: "AI 管理", icon: "smart_toy" },
      { href: "/admin/library", label: "图片管理", icon: "image" },
    ],
  },
  {
    label: "系统设置",
    icon: "settings",
    children: [
      { href: "/admin/monitor", label: "服务器监控", icon: "monitoring" },
      { href: "/admin/rainyun", label: "雨云面板", icon: "cloud" },
      { href: "/admin/backup", label: "数据备份", icon: "backup" },
      { href: "/admin/visual", label: "可视化编辑", icon: "palette" },
      { href: "/admin/content", label: "内容管理", icon: "description" },
      { href: "/admin/backend", label: "后台样式", icon: "tune" },
      { href: "/admin/about", label: "关于本站", icon: "info" },
    ],
  },
  {
    label: "网站设置",
    icon: "language",
    children: [
      { href: "/admin/settings/basic", label: "基础配置", icon: "tune" },
      { href: "/admin/settings/appearance", label: "外观模板", icon: "palette" },
      { href: "/admin/settings/forum", label: "社区与聊天", icon: "forum" },
      { href: "/admin/settings/mail", label: "邮件服务", icon: "mail" },
      { href: "/admin/settings/payment", label: "支付配置", icon: "payments" },
      { href: "/admin/settings/integrations", label: "三方集成", icon: "hub" },
    ],
  },
];
</script>

<template>
  <BootLoader v-if="auth.state.loading" label="正在进入管理后台…" />
  <Shell
    v-else-if="auth.state.user && auth.state.user.role === 'admin'"
    :items="items"
    base="/admin"
    home-title="管理后台"
    user-role="admin"
  >
    <RouterView />
  </Shell>
</template>
