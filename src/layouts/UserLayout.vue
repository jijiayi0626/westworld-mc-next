<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { RouterView, useRouter } from "vue-router";
import Shell from "@/components/Shell.vue";
import BootLoader from "@/components/BootLoader.vue";
import { useAuth } from "@/stores/auth";

const router = useRouter();
const auth = useAuth();
const unread = ref(0);

watch(
  () => [auth.state.loading, auth.state.user] as const,
  () => {
    if (!auth.state.loading && !auth.state.user) router.replace("/login");
  },
  { immediate: true },
);

watch(
  () => auth.state.user,
  async (user) => {
    if (!user) return;
    try {
      const res = await fetch("/api/user/notifications", { credentials: "include" });
      const body = (await res.json()) as { code: number; data?: { is_read: number | boolean }[] };
      if (body.code !== 0 || !Array.isArray(body.data)) return;
      unread.value = body.data.filter((n) => !n.is_read).length;
    } catch {
      /* 忽略 */
    }
  },
  { immediate: true },
);

const items = computed(() => [
  {
    label: "账户",
    icon: "person",
    children: [
      { href: "/user", label: "个人中心", icon: "person" },
      { href: "/user/security", label: "安全中心", icon: "lock" },
      { href: "/user/logs", label: "操作日志", icon: "receipt_long" },
      { href: "/user/notifications", label: "通知中心", icon: "notifications", badge: unread.value },
    ],
  },
  {
    label: "社区",
    icon: "forum",
    children: [
      { href: "/forum", label: "社区广场", icon: "forum" },
      { href: "/user/chat", label: "社区私信", icon: "chat" },
      { href: "/user/forum", label: "我的帖子", icon: "description" },
      { href: "/user/points", label: "积分中心", icon: "stars" },
    ],
  },
  {
    label: "服务",
    icon: "confirmation_number",
    children: [
      { href: "/user/application", label: "入服申请", icon: "edit_note" },
      { href: "/user/tickets", label: "我的工单", icon: "confirmation_number" },
      { href: "/user/orders", label: "我的订单", icon: "inventory_2" },
      { href: "/user/ai", label: "AI 助手", icon: "smart_toy" },
    ],
  },
]);
</script>

<template>
  <BootLoader v-if="auth.state.loading" label="正在进入用户中心…" />
  <Shell
    v-else-if="auth.state.user"
    :items="items"
    base="/user"
    home-title="用户中心"
    :user-role="auth.state.user.role"
  >
    <RouterView />
  </Shell>
</template>
