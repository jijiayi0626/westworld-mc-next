<script setup lang="ts">
import { onMounted, ref } from "vue";
import { api } from "@/lib/api";
import { Btn, Empty, ErrorNote, Field, Input, PageHeader, SuccessNote } from "@/components/ui";
import SettingsStack from "@/components/admin-settings/SettingsStack.vue";
import SettingsGroup from "@/components/admin-settings/SettingsGroup.vue";
import SettingRow from "@/components/admin-settings/SettingRow.vue";
import StatusDot from "@/components/admin-settings/StatusDot.vue";
import { useSettings } from "@/components/admin-settings/useSettings";
import { UPOP_FIELDS, type Integrations } from "@/components/admin-settings/shared";

const { error, success, saveAll } = useSettings();

const integrations = ref<Integrations | null>(null);
const upopForm = ref<Record<string, string>>({});
const upopBusy = ref(false);
const msForm = ref<{ enabled: boolean; client_id: string; client_secret: string }>({
  enabled: false,
  client_id: "",
  client_secret: "",
});
const msBusy = ref(false);
const inuForm = ref({ enabled: false, client_id: "", client_secret: "", scopes: "profile email", redirect_uri: "" });
const inuBusy = ref(false);

async function load() {
  try {
    const data = await api<Integrations>("/admin/integrations");
    integrations.value = data;
    upopForm.value = {
      ...upopForm.value,
      upop_enabled: data.upop.enabled ? "true" : "false",
      upop_scope: data.upop.scope || "openid profile",
    };
    msForm.value = { ...msForm.value, enabled: data.microsoft.enabled };
    inuForm.value = {
      ...inuForm.value,
      enabled: data.inu.enabled,
      scopes: data.inu.scopes || "profile email",
      redirect_uri: data.inu.redirect_uri || "",
    };
  } catch (e) {
    error.value = e instanceof Error ? e.message : "加载失败";
  }
}

onMounted(() => {
  void load();
});

async function saveMs() {
  error.value = "";
  success.value = "";
  msBusy.value = true;
  try {
    await api("/admin/integrations/microsoft", {
      method: "POST",
      body: JSON.stringify({ enabled: msForm.value.enabled, client_id: msForm.value.client_id, client_secret: msForm.value.client_secret }),
    });
    success.value = "微软 OAuth 配置已保存";
    await load();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "微软配置保存失败";
  } finally {
    msBusy.value = false;
  }
}

async function saveInu() {
  error.value = "";
  success.value = "";
  inuBusy.value = true;
  try {
    await api("/admin/integrations/inu", {
      method: "POST",
      body: JSON.stringify({
        enabled: inuForm.value.enabled,
        client_id: inuForm.value.client_id,
        client_secret: inuForm.value.client_secret,
        scopes: inuForm.value.scopes,
        redirect_uri: inuForm.value.redirect_uri,
      }),
    });
    success.value = "INU OAuth 配置已保存";
    inuForm.value = { ...inuForm.value, client_id: "", client_secret: "" };
    await load();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "INU 配置保存失败";
  } finally {
    inuBusy.value = false;
  }
}

async function saveUpop() {
  error.value = "";
  success.value = "";
  const entries = Object.entries(upopForm.value).filter(([, v]) => v !== "" && v !== undefined);
  if (entries.length === 0) return;
  upopBusy.value = true;
  try {
    const ok = await saveAll(entries.map(([key, value]) => ({ key, value })), "UPOP 配置已保存");
    if (ok) await load();
  } finally {
    upopBusy.value = false;
  }
}

function setUpop(key: string, value: string) {
  upopForm.value = { ...upopForm.value, [key]: value };
}

function onUpopEnabled(e: Event) {
  setUpop("upop_enabled", (e.target as HTMLSelectElement).value);
}
</script>

<template>
  <div>
    <PageHeader title="三方集成" desc="微软 OAuth、UPOP 统一认证与 INU 星际通行证的凭据配置" />

    <ErrorNote :message="error" />
    <SuccessNote :message="success" />

    <SettingsStack>
      <Empty v-if="integrations === null" text="加载中..." />
      <template v-else>
        <SettingsGroup
          title="微软 OAuth"
          :desc="`当前状态：Client ID ${integrations.microsoft.client_id || '未配置'}${integrations.microsoft.client_id && integrations.microsoft.client_secret_set ? ' · Secret 已配置' : ''}`"
        >
          <template #aside>
            <StatusDot :ok="integrations.microsoft.enabled" :label="integrations.microsoft.enabled ? '已启用' : '未启用'" />
          </template>
          <form class="settings-form" @submit.prevent="saveMs">
            <SettingRow label="启用微软账号绑定">
              <input v-model="msForm.enabled" type="checkbox" class="w-4 h-4 accent-emerald-500" />
            </SettingRow>
            <Field label="Client ID">
              <input
                v-model="msForm.client_id"
                :placeholder="integrations.microsoft.client_id ? `Client ID（已保存 ${integrations.microsoft.client_id}，留空保留）` : 'Azure 应用 Client ID'"
                class="w-full bg-slate-50 border border-slate-200 rounded-[12px] px-3 py-2 text-[0.85rem] focus:outline-none focus:border-[color:var(--green,#10b981)]"
              />
            </Field>
            <Field label="Client Secret">
              <input
                v-model="msForm.client_secret"
                type="password"
                :placeholder="integrations.microsoft.client_secret_set ? 'Client Secret（已保存，留空保留）' : 'Azure 应用 Client Secret'"
                autocomplete="new-password"
                class="w-full bg-slate-50 border border-slate-200 rounded-[12px] px-3 py-2 text-[0.85rem] focus:outline-none focus:border-[color:var(--green,#10b981)]"
              />
            </Field>
            <div class="settings-note">
              回调地址（填入 Azure 应用注册）
              <code class="block mt-1 font-mono text-[0.75rem] break-all text-slate-700">
                {{ integrations.microsoft.callback_url }}
              </code>
            </div>
            <div>
              <button
                type="submit"
                :disabled="msBusy"
                class="px-4 py-2 rounded-[12px] bg-gradient-to-r from-emerald-500 to-green-600 text-white text-[0.85rem] font-semibold hover:from-emerald-600 hover:to-green-700 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {{ msBusy ? "保存中..." : "保存微软配置" }}
              </button>
            </div>
          </form>
        </SettingsGroup>

        <SettingsGroup
          title="UPOP 统一认证"
          desc="回调地址见下方；配置保存到站点设置中，即时生效、无需重新部署。全部填好后将「启用」设为 true。"
        >
          <template #aside>
            <StatusDot :ok="integrations.upop.enabled" :label="integrations.upop.enabled ? '已启用' : '未启用'" />
          </template>
          <div class="settings-note">
            回调地址
            <code class="block mt-1 font-mono text-[0.75rem] break-all text-slate-700">
              {{ integrations.upop.callback_url }}
            </code>
          </div>
          <form class="settings-form" @submit.prevent="saveUpop">
            <SettingRow label="启用 UPOP 统一认证">
              <select
                :value="upopForm.upop_enabled ?? 'false'"
                class="bg-slate-50 border border-slate-200 rounded-[12px] px-3 py-2 text-[0.85rem] focus:outline-none focus:border-[color:var(--green,#10b981)]"
                @change="onUpopEnabled"
              >
                <option value="false">关闭</option>
                <option value="true">启用</option>
              </select>
            </SettingRow>
            <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Field v-for="f in UPOP_FIELDS" :key="f.key" :label="f.label" :hint="f.hint">
                <Input
                  :model-value="upopForm[f.key] ?? ''"
                  :placeholder="f.key"
                  @update:model-value="(v) => setUpop(f.key, v)"
                />
              </Field>
            </div>
            <div>
              <Btn type="submit" :disabled="upopBusy">{{ upopBusy ? "保存中..." : "保存 UPOP 配置" }}</Btn>
            </div>
          </form>
        </SettingsGroup>

        <SettingsGroup
          title="INU 星际通行证"
          :desc="`当前状态：Client ID ${integrations.inu.client_id || '未配置'} · Secret ${integrations.inu.client_secret_set ? '已配置' : '未配置'} · 已绑定 ${integrations.inu.bound_users} 人`"
        >
          <template #aside>
            <StatusDot :ok="integrations.inu.enabled" :label="integrations.inu.enabled ? '已启用' : '未启用'" />
          </template>
          <form class="settings-form" @submit.prevent="saveInu">
            <SettingRow label="启用 INU 账号登录" hint="登录页显示「使用 INU 账号登录」">
              <input v-model="inuForm.enabled" type="checkbox" class="w-4 h-4 accent-emerald-500" />
            </SettingRow>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field label="Client ID">
                <input
                  v-model="inuForm.client_id"
                  :placeholder="integrations.inu.client_id ? `Client ID（已保存 ${integrations.inu.client_id}，留空保留）` : 'INU 应用 Client ID'"
                  class="w-full bg-slate-50 border border-slate-200 rounded-[12px] px-3 py-2 text-[0.85rem] focus:outline-none focus:border-[color:var(--green,#10b981)]"
                />
              </Field>
              <Field label="Client Secret">
                <input
                  v-model="inuForm.client_secret"
                  type="password"
                  :placeholder="integrations.inu.client_secret_set ? 'Client Secret（已保存，留空保留）' : 'Client Secret（公开客户端可留空）'"
                  autocomplete="new-password"
                  class="w-full bg-slate-50 border border-slate-200 rounded-[12px] px-3 py-2 text-[0.85rem] focus:outline-none focus:border-[color:var(--green,#10b981)]"
                />
              </Field>
              <Field label="授权范围">
                <input
                  v-model="inuForm.scopes"
                  placeholder="授权范围，默认 profile email"
                  class="w-full bg-slate-50 border border-slate-200 rounded-[12px] px-3 py-2 text-[0.85rem] focus:outline-none focus:border-[color:var(--green,#10b981)]"
                />
              </Field>
              <Field label="回调地址">
                <input
                  v-model="inuForm.redirect_uri"
                  placeholder="如 https://站点域名/api/inu/callback"
                  class="w-full bg-slate-50 border border-slate-200 rounded-[12px] px-3 py-2 text-[0.85rem] focus:outline-none focus:border-[color:var(--green,#10b981)]"
                />
              </Field>
            </div>
            <div class="settings-note">
              回调地址（填入 INU 后台）
              <code class="block mt-1 font-mono text-[0.75rem] break-all text-slate-700">
                {{ integrations.inu.redirect_uri }}
              </code>
            </div>
            <p class="settings-row__hint">
              保存到站点设置并即时生效，无需重新部署；Secret 仅保存在服务端，不会回传到浏览器，环境变量仍可作为回退。
            </p>
            <div>
              <button
                type="submit"
                :disabled="inuBusy"
                class="px-4 py-2 rounded-[12px] bg-gradient-to-r from-emerald-500 to-green-600 text-white text-[0.85rem] font-semibold hover:from-emerald-600 hover:to-green-700 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {{ inuBusy ? "保存中..." : "保存 INU 配置" }}
              </button>
            </div>
          </form>
        </SettingsGroup>
      </template>
    </SettingsStack>
  </div>
</template>
