<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { api } from "@/lib/api";
import { inuErrorText } from "@/lib/inu";
import { Btn, Card, Empty, ErrorNote, Field, Input, PageHeader, SuccessNote } from "@/components/ui";

interface Binding {
  id: number;
  ms_username: string;
  mc_username: string;
  mc_uuid: string;
}

interface UpopBinding {
  id: number;
  upop_username: string;
  external_id: string;
  bound_at: string;
}

interface UpopStatus {
  enabled: boolean;
  missing: string[];
  callback_url: string;
}

interface InuBinding {
  id: number;
  inu_sub: string;
  inu_id: string;
  name: string;
  preferred_username: string;
  orbit: string;
  avatar_text: string;
  tier: string;
  tier_label: string;
  email: string;
  email_verified: number;
  bound_at: string;
  updated_at: string;
}

interface InuStatus {
  enabled: boolean;
  redirect_uri: string;
  scopes: string;
  client_id_set: boolean;
}

const route = useRoute();
const router = useRouter();

const oldPassword = ref("");
const newPassword = ref("");
const confirmPassword = ref("");
const error = ref("");
const success = ref("");
const busy = ref(false);
const bindings = ref<Binding[] | null>(null);
const upopBinding = ref<UpopBinding | null>(null);
const upopStatus = ref<UpopStatus | null>(null);
const inuBinding = ref<InuBinding | null>(null);
const inuStatus = ref<InuStatus | null>(null);

async function loadBindings() {
  try {
    const data = await api<Binding | Binding[] | null>("/user/bindings");
    bindings.value = Array.isArray(data) ? data : data ? [data] : [];
  } catch {
    bindings.value = [];
  }
}

async function loadUpop() {
  try {
    upopStatus.value = await api<UpopStatus>("/upop/status");
  } catch {
    upopStatus.value = null;
  }
  try {
    upopBinding.value = await api<UpopBinding | null>("/upop/bindings");
  } catch {
    upopBinding.value = null;
  }
}

async function loadInu() {
  try {
    inuStatus.value = await api<InuStatus>("/inu/status");
  } catch {
    inuStatus.value = null;
  }
  try {
    inuBinding.value = await api<InuBinding | null>("/inu/binding");
  } catch {
    inuBinding.value = null;
  }
}

onMounted(async () => {
  void loadBindings();
  void loadUpop();
  void loadInu();
  const q = route.query;
  const inuError = q.inu_error ? String(q.inu_error) : "";
  if (inuError) {
    error.value = inuErrorText(inuError);
    await router.replace({ path: route.path, query: {} });
  } else if (q.upop_bound === "1") {
    success.value = "UPOP 账号绑定成功";
    await router.replace({ path: route.path, query: {} });
  } else if (q.inu_bound === "1") {
    success.value = "INU 账号绑定成功";
    await router.replace({ path: route.path, query: {} });
  } else if (q.bound === "1" || q.ms_bound === "1") {
    success.value = "微软账号绑定成功";
    await router.replace({ path: route.path, query: {} });
  }
});

async function changePassword() {
  error.value = "";
  success.value = "";
  if (newPassword.value.length < 8 || !/[A-Za-z]/.test(newPassword.value) || !/\d/.test(newPassword.value)) {
    error.value = "新密码需 8-64 位，且包含字母和数字";
    return;
  }
  if (newPassword.value !== confirmPassword.value) {
    error.value = "两次输入的新密码不一致";
    return;
  }
  busy.value = true;
  try {
    await api("/user/password", {
      method: "POST",
      body: JSON.stringify({ old_password: oldPassword.value, new_password: newPassword.value }),
    });
    success.value = "密码已修改，下次登录请使用新密码";
    oldPassword.value = "";
    newPassword.value = "";
    confirmPassword.value = "";
  } catch (err) {
    error.value = err instanceof Error ? err.message : "修改失败";
  } finally {
    busy.value = false;
  }
}

async function unbind(id: number) {
  if (!confirm("确定解绑微软账号？")) return;
  error.value = "";
  success.value = "";
  try {
    await api("/microsoft/unbind", { method: "POST", body: JSON.stringify({ id }) });
    success.value = "已解绑";
    await loadBindings();
  } catch (err) {
    error.value = err instanceof Error ? err.message : "解绑失败";
  }
}

async function bindMicrosoft() {
  error.value = "";
  success.value = "";
  try {
    const data = await api<{ url: string }>("/microsoft/authorize-url");
    window.location.href = data.url;
  } catch (err) {
    error.value = err instanceof Error ? err.message : "微软账号绑定未启用（需管理后台配置 MICROSOFT_CLIENT_ID / SECRET）";
  }
}

async function bindUpop() {
  error.value = "";
  success.value = "";
  try {
    const data = await api<{ url: string }>("/upop/authorize-url");
    window.location.href = data.url;
  } catch (err) {
    error.value = err instanceof Error ? err.message : "UPOP 绑定未启用（需管理员在后台配置 upop_* 参数）";
  }
}

function bindInu() {
  error.value = "";
  success.value = "";
  window.location.href = "/api/inu/bind";
}

async function unbindInu() {
  if (!confirm("确定解绑 INU 账号？解绑后将不能再用 INU 一键登录。")) return;
  error.value = "";
  success.value = "";
  try {
    await api("/inu/unbind", { method: "POST", body: JSON.stringify({}) });
    success.value = "已解绑 INU 账号";
    await loadInu();
  } catch (err) {
    error.value = err instanceof Error ? err.message : "解绑失败";
  }
}

async function unbindUpop() {
  if (!confirm("确定解绑 UPOP 账号？")) return;
  error.value = "";
  success.value = "";
  try {
    await api("/upop/unbind", { method: "POST", body: JSON.stringify({}) });
    success.value = "已解绑 UPOP 账号";
    await loadUpop();
  } catch (err) {
    error.value = err instanceof Error ? err.message : "解绑失败";
  }
}
</script>

<template>
  <div>
    <PageHeader title="安全中心" desc="修改密码、绑定与解绑第三方账号" />

    <ErrorNote :message="error" />
    <div v-if="success" class="mb-4"><SuccessNote :message="success" /></div>

    <!-- 修改密码 -->
    <Card class="mb-6">
      <h3 class="text-[1.05rem] font-bold text-slate-800 mb-4">修改密码</h3>
      <form class="flex flex-col gap-4 max-w-md" @submit.prevent="changePassword">
        <Field label="当前密码">
          <Input v-model="oldPassword" type="password" placeholder="输入当前密码" autocomplete="current-password" required />
        </Field>
        <Field label="新密码">
          <Input v-model="newPassword" type="password" placeholder="8-64 位，含字母和数字" autocomplete="new-password" required />
        </Field>
        <Field label="确认新密码">
          <Input v-model="confirmPassword" type="password" placeholder="再次输入新密码" autocomplete="new-password" required />
        </Field>
        <div>
          <Btn type="submit" :disabled="busy">{{ busy ? "提交中..." : "修改密码" }}</Btn>
        </div>
      </form>
    </Card>

    <!-- 微软账号绑定 -->
    <Card>
      <h3 class="text-[1.05rem] font-bold text-slate-800 mb-4">微软账号绑定</h3>
      <p class="text-[0.85rem] text-slate-500 mb-4 leading-relaxed">绑定微软账号后，可使用正版 Minecraft 账号自动识别游戏 ID（需管理员在后台开启微软 OAuth 并配置客户端凭据）。</p>
      <Empty v-if="bindings === null" text="加载中..." />
      <div v-else-if="bindings.length === 0" class="flex flex-col items-start gap-3">
        <p class="text-slate-500 text-[0.88rem]">尚未绑定任何微软账号</p>
        <Btn variant="ghost" @click="bindMicrosoft">去绑定微软账号</Btn>
      </div>
      <div v-else class="flex flex-col divide-y divide-slate-100">
        <div v-for="b in bindings" :key="b.id" class="py-3 flex items-center justify-between gap-3">
          <div>
            <div class="text-slate-800 font-medium">{{ b.mc_username }}</div>
            <div class="mt-1 text-[0.78rem] text-slate-500 font-mono">{{ b.ms_username }} · {{ b.mc_uuid }}</div>
          </div>
          <Btn size="sm" variant="danger" @click="unbind(b.id)">解绑</Btn>
        </div>
      </div>
    </Card>

    <!-- INU 星际通行证登录 -->
    <Card class="mt-6">
      <h3 class="text-[1.05rem] font-bold text-slate-800 mb-4">INU 账号绑定</h3>
      <p class="text-[0.85rem] text-slate-500 mb-4 leading-relaxed">
        绑定 INU 无限宇宙 · 星际通行证后，可在登录页使用 INU 账号一键登录；INU 身份以通行证编号（sub）为准。
      </p>
      <div v-if="inuBinding" class="flex items-center justify-between gap-3 py-1">
        <div>
          <div class="text-slate-800 font-medium">
            {{ inuBinding.name || inuBinding.preferred_username || inuBinding.inu_id }}
          </div>
          <div class="mt-1 text-[0.78rem] text-slate-500 font-mono">
            {{ inuBinding.inu_id || inuBinding.inu_sub }}{{ inuBinding.tier_label ? ` · ${inuBinding.tier_label}` : "" }}
          </div>
          <div v-if="inuBinding.email" class="mt-1 text-[0.75rem] text-slate-400">
            {{ inuBinding.email }}{{ inuBinding.email_verified ? "（已验证）" : "（未验证）" }}
          </div>
        </div>
        <Btn size="sm" variant="danger" @click="unbindInu">解绑</Btn>
      </div>
      <Btn v-else-if="inuStatus?.enabled" variant="ghost" @click="bindInu">绑定 INU 账号</Btn>
      <div v-else class="rounded-lg bg-slate-50 border border-slate-100 px-4 py-3 text-[0.85rem] text-slate-500">
        INU 登录暂未启用
        <span v-if="inuStatus && !inuStatus.client_id_set" class="text-slate-400">（待配置 INU_CLIENT_ID）</span>
      </div>
    </Card>

    <!-- UPOP 统一认证绑定（预留接口） -->
    <Card class="mt-6">
      <h3 class="text-[1.05rem] font-bold text-slate-800 mb-4">UPOP 统一认证绑定</h3>
      <p class="text-[0.85rem] text-slate-500 mb-4 leading-relaxed">
        UPOP 统一认证绑定接口已预留。启用后可通过 UPOP 账号快速关联站内身份（需管理员在后台「网站设置 → 三方接口预留」中完成配置）。
      </p>
      <div v-if="upopBinding" class="flex items-center justify-between gap-3 py-1">
        <div>
          <div class="text-slate-800 font-medium">{{ upopBinding.upop_username }}</div>
          <div class="mt-1 text-[0.78rem] text-slate-500 font-mono">ID: {{ upopBinding.external_id }}</div>
        </div>
        <Btn size="sm" variant="danger" @click="unbindUpop">解绑</Btn>
      </div>
      <Btn v-else-if="upopStatus?.enabled" variant="ghost" @click="bindUpop">绑定 UPOP 账号</Btn>
      <div v-else class="rounded-lg bg-slate-50 border border-slate-100 px-4 py-3 text-[0.85rem] text-slate-500">
        UPOP 绑定暂未启用
        <span v-if="upopStatus?.missing?.length" class="text-slate-400">（待配置：{{ upopStatus.missing.join("、") }}）</span>
      </div>
    </Card>
  </div>
</template>
