<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { useAuth } from "@/stores/auth";
import { api } from "@/lib/api";
import { inuErrorText } from "@/lib/inu";

type Tab = "login" | "register" | "forgot" | "reset";

function isStrongPassword(v: string): boolean {
  return v.length >= 8 && v.length <= 64 && /[A-Za-z]/.test(v) && /\d/.test(v);
}

const router = useRouter();
const route = useRoute();
const auth = useAuth();

const tab = ref<Tab>("login");
const account = ref("");
const password = ref("");
const username = ref("");
const email = ref("");
const code = ref("");
const newPassword = ref("");
const error = ref("");
const success = ref("");
const busy = ref(false);
const inuEnabled = ref(false);

watch(
  () => auth.state.user,
  (user) => {
    if (user) router.replace("/user");
  },
  { immediate: true },
);

onMounted(async () => {
  try {
    const data = await api<{ enabled: boolean }>("/inu/status");
    inuEnabled.value = !!data.enabled;
  } catch {
    /* 忽略 */
  }
  const inuError = String(route.query.inu_error || "");
  if (inuError) {
    error.value = inuErrorText(inuError);
    await router.replace({ path: route.path, query: {} });
  }
});

const tabs: { key: Tab; label: string }[] = [
  { key: "login", label: "登录" },
  { key: "register", label: "注册" },
  { key: "forgot", label: "找回密码" },
];

const title = computed(() =>
  tab.value === "forgot" ? "找回密码" : tab.value === "register" ? "注册用户中心" : "Westworld 用户中心",
);

const subtitle = computed(() =>
  tab.value === "register"
    ? "请填写真实有效的邮箱和游戏 ID"
    : tab.value === "reset"
      ? "输入邮箱收到的重置码与新密码"
      : "登录后进入用户中心 / 管理后台",
);

function switchTab(next: Tab) {
  tab.value = next;
  error.value = "";
  success.value = "";
}

async function handleSubmit() {
  error.value = "";
  success.value = "";
  if (tab.value === "register" && !isStrongPassword(password.value)) {
    error.value = "密码需 8-64 位，且包含字母和数字";
    return;
  }
  busy.value = true;
  try {
    if (tab.value === "login") {
      await auth.login(account.value.trim(), password.value);
      router.replace("/user");
    } else if (tab.value === "register") {
      await auth.register(username.value.trim(), email.value.trim(), password.value);
      router.replace("/user");
    } else {
      const data = await api<{ sent: boolean; devCode?: string }>("/auth/forgot", {
        method: "POST",
        body: JSON.stringify({ email: email.value.trim() }),
      });
      if (data.devCode) {
        success.value = `重置码已生成（邮件未配置，演示模式）：${data.devCode}`;
      } else {
        success.value = "如果该邮箱已注册，重置邮件已发送（当前邮件未配置，请查看后台日志获取重置码）";
      }
      tab.value = "reset";
    }
  } catch (err) {
    error.value = err instanceof Error ? err.message : "操作失败";
  } finally {
    busy.value = false;
  }
}

async function handleReset() {
  error.value = "";
  success.value = "";
  if (!isStrongPassword(newPassword.value)) {
    error.value = "密码需 8-64 位，且包含字母和数字";
    return;
  }
  busy.value = true;
  try {
    await api("/auth/reset", {
      method: "POST",
      body: JSON.stringify({ email: email.value.trim(), code: code.value.trim(), new_password: newPassword.value }),
    });
    success.value = "密码已重置，请使用新密码登录";
    tab.value = "login";
  } catch (err) {
    error.value = err instanceof Error ? err.message : "重置失败";
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="login-page">
    <div class="login-wrapper">
      <div class="login-card">
        <div class="login-header">
          <div class="login-logo">
            <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M4 4H20V20H4V4Z" />
              <path d="M4 12H20" />
              <path d="M12 4V20" />
            </svg>
          </div>
          <h1>{{ title }}</h1>
          <p>{{ subtitle }}</p>
        </div>

        <div v-if="error" class="login-error">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="10" />
            <path d="M12 8v4" />
            <path d="M12 16h.01" />
          </svg>
          <span>{{ error }}</span>
        </div>
        <div
          v-if="success"
          class="px-4 py-3 rounded-[12px] mb-4 text-center text-[0.88rem] bg-emerald-50 border border-emerald-200 text-emerald-700"
        >
          {{ success }}
        </div>

        <div class="flex gap-1 mb-4 p-1 bg-slate-100 rounded-[12px]">
          <button
            v-for="t in tabs"
            :key="t.key"
            type="button"
            class="flex-1 py-2 rounded-[8px] text-[0.88rem] font-semibold transition-all cursor-pointer"
            :class="tab === t.key ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-500 hover:text-emerald-600'"
            @click="switchTab(t.key)"
          >
            {{ t.label }}
          </button>
        </div>

        <form v-if="tab === 'reset'" class="login-form flex flex-col" @submit.prevent="handleReset">
          <div class="form-group">
            <label>邮箱</label>
            <div class="input-wrap">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="2" y="4" width="20" height="16" rx="2" />
                <path d="m22 7-10 6L2 7" />
              </svg>
              <input v-model="email" type="email" placeholder="注册时的邮箱" required />
            </div>
          </div>
          <div class="form-group">
            <label>重置码</label>
            <div class="input-wrap">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="11" width="18" height="11" rx="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
              <input v-model="code" placeholder="6 位重置码" maxlength="10" required />
            </div>
          </div>
          <div class="form-group">
            <label>新密码</label>
            <div class="input-wrap">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="11" width="18" height="11" rx="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
              <input v-model="newPassword" type="password" placeholder="8-64 位，含字母和数字" required />
            </div>
          </div>
          <button type="submit" class="login-btn hm-press" :disabled="busy">
            {{ busy ? "提交中..." : "重置密码" }}
          </button>
          <div class="login-footer">
            <button
              type="button"
              class="bg-transparent border-none text-slate-500 hover:text-emerald-600 cursor-pointer text-[0.85rem]"
              @click="switchTab('login')"
            >
              ← 返回登录
            </button>
          </div>
        </form>

        <form v-else class="login-form flex flex-col" @submit.prevent="handleSubmit">
          <template v-if="tab === 'login'">
            <div class="form-group">
              <label>用户名 / 邮箱</label>
              <div class="input-wrap">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
                <input v-model="account" placeholder="请输入账号" autocomplete="username" required />
              </div>
            </div>
            <div class="form-group">
              <label>登录密码</label>
              <div class="input-wrap">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="3" y="11" width="18" height="11" rx="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
                <input v-model="password" type="password" placeholder="请输入密码" autocomplete="current-password" required />
              </div>
            </div>
          </template>
          <template v-if="tab === 'register'">
            <div class="form-group">
              <label>用户名</label>
              <div class="input-wrap">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
                <input v-model="username" placeholder="3-20 位字母/数字/下划线/中文" autocomplete="username" required />
              </div>
            </div>
            <div class="form-group">
              <label>邮箱</label>
              <div class="input-wrap">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="2" y="4" width="20" height="16" rx="2" />
                  <path d="m22 7-10 6L2 7" />
                </svg>
                <input v-model="email" type="email" placeholder="you@email.com" autocomplete="email" required />
              </div>
            </div>
            <div class="form-group">
              <label>密码</label>
              <div class="input-wrap">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="3" y="11" width="18" height="11" rx="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
                <input v-model="password" type="password" placeholder="8-64 位，含字母和数字" autocomplete="new-password" required />
              </div>
            </div>
          </template>
          <template v-if="tab === 'forgot'">
            <div class="form-group">
              <label>注册邮箱</label>
              <div class="input-wrap">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="2" y="4" width="20" height="16" rx="2" />
                  <path d="m22 7-10 6L2 7" />
                </svg>
                <input v-model="email" type="email" placeholder="输入注册邮箱获取重置码" required />
              </div>
            </div>
          </template>
          <button type="submit" class="login-btn hm-press" :disabled="busy">
            {{ busy ? "提交中..." : tab === "login" ? "登录" : tab === "register" ? "创建账号" : "获取重置码" }}
          </button>
        </form>

        <template v-if="tab === 'login' && inuEnabled">
          <div class="flex items-center gap-3 my-4 text-[0.78rem] text-slate-500">
            <span class="flex-1 h-px bg-slate-300" />
            或
            <span class="flex-1 h-px bg-slate-300" />
          </div>
          <a
            href="/api/inu/start"
            class="block w-full py-3 rounded-[12px] border border-slate-200 text-center text-[0.92rem] font-semibold text-slate-700 hover:border-emerald-400 hover:text-emerald-600 transition-colors"
          >
            使用 INU 账号登录
          </a>
          <p class="mt-2 text-center text-[0.75rem] text-slate-500">INU 无限宇宙 · 星际通行证</p>
        </template>

        <div class="login-footer">
          <div class="flex items-center justify-between text-[0.82rem]">
            <button
              type="button"
              class="bg-transparent border-none text-slate-500 hover:text-emerald-600 cursor-pointer text-[0.82rem]"
              @click="switchTab('forgot')"
            >
              忘记密码？
            </button>
            <RouterLink to="/" class="text-slate-500 hover:text-emerald-600">返回网站首页</RouterLink>
          </div>
          <div class="mt-4 pt-3 border-t border-slate-100 text-slate-500 text-[0.78rem]">
            注册即代表同意遵守服务器规则，请文明游戏
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
