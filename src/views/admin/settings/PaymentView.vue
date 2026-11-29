<script setup lang="ts">
import { onMounted, ref } from "vue";
import { api } from "@/lib/api";
import { Badge, Btn, Empty, ErrorNote, Field, Input, PageHeader, SuccessNote } from "@/components/ui";
import SettingsStack from "@/components/admin-settings/SettingsStack.vue";
import SettingsGroup from "@/components/admin-settings/SettingsGroup.vue";
import SettingRow from "@/components/admin-settings/SettingRow.vue";
import type { PayConfigView } from "@/components/admin-settings/shared";

const payCfg = ref<PayConfigView | null>(null);
const payForm = ref({
  enabled: false,
  api_url: "",
  pid: "",
  key: "",
  sitename: "",
  types: ["alipay", "wxpay", "qqpay"],
});
const payBusy = ref(false);
const payTest = ref<{ err: string; ok: string }>({ err: "", ok: "" });
const error = ref("");
const success = ref("");

async function load() {
  try {
    const pay = await api<PayConfigView>("/admin/pay-config");
    payCfg.value = pay;
    payForm.value = {
      ...payForm.value,
      enabled: pay.enabled,
      api_url: pay.api_url,
      pid: pay.pid,
      sitename: pay.sitename,
      types: pay.types.length > 0 ? pay.types : pay.types_available.map((t) => t.key),
    };
  } catch (e) {
    error.value = e instanceof Error ? e.message : "加载失败";
  }
}

onMounted(() => {
  void load();
});

async function savePay() {
  error.value = "";
  success.value = "";
  payTest.value = { err: "", ok: "" };
  payBusy.value = true;
  try {
    const saved = await api<PayConfigView>("/admin/pay-config", {
      method: "POST",
      body: JSON.stringify({
        enabled: payForm.value.enabled,
        api_url: payForm.value.api_url.trim(),
        pid: payForm.value.pid.trim(),
        key: payForm.value.key.trim(),
        sitename: payForm.value.sitename.trim(),
        types: payForm.value.types,
      }),
    });
    payCfg.value = saved;
    payForm.value = { ...payForm.value, key: "" };
    success.value = "支付配置已保存";
    await load();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "支付配置保存失败";
  } finally {
    payBusy.value = false;
  }
}

async function testPay() {
  payTest.value = { err: "", ok: "" };
  payBusy.value = true;
  try {
    const r = await api<{ reachable: boolean; status: number }>("/admin/pay-config/test", { method: "POST" });
    payTest.value = { err: "", ok: `接口可达（HTTP ${r.status}），可以正常发起支付` };
  } catch (e) {
    payTest.value = { err: e instanceof Error ? e.message : "连通性测试失败", ok: "" };
  } finally {
    payBusy.value = false;
  }
}

function toggleType(key: string, checked: boolean) {
  payForm.value.types = checked
    ? [...payForm.value.types, key]
    : payForm.value.types.filter((x) => x !== key);
}

function onTypeChange(e: Event, key: string) {
  toggleType(key, (e.target as HTMLInputElement).checked);
}
</script>

<template>
  <div>
    <PageHeader title="支付配置" desc="接入易支付（Epay 通用协议），支持支付宝 / 微信 / QQ 钱包" />

    <ErrorNote :message="error" />
    <SuccessNote :message="success" />

    <SettingsStack>
      <SettingsGroup
        title="易支付（Epay）"
        desc="兼容主流易支付服务商的通用协议。用户在商城下单后可直接跳转支付宝 / 微信 / QQ 钱包收银台，支付成功由服务端异步通知自动更新订单状态。"
      >
        <template #aside>
          <Badge
            v-if="payCfg"
            :color="payCfg.configured ? 'green' : payCfg.enabled ? 'yellow' : 'gray'"
          >
            {{ payCfg.configured ? "已配置可用" : payCfg.enabled ? "已启用（配置不完整）" : "未启用" }}
          </Badge>
        </template>
        <Empty v-if="payCfg === null" text="加载中..." />
        <form v-else class="settings-form" @submit.prevent="savePay">
          <SettingRow label="启用在线支付" hint="关闭后商城仅保留手动下单">
            <input v-model="payForm.enabled" type="checkbox" class="w-4 h-4 accent-emerald-600" />
          </SettingRow>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="接口地址" hint="易支付站点根地址，如 https://pay.example.com（不要带 submit.php）">
              <Input v-model="payForm.api_url" placeholder="https://pay.example.com" />
            </Field>
            <Field label="商户 PID" hint="易支付后台的商户 ID">
              <Input v-model="payForm.pid" placeholder="1001" />
            </Field>
            <Field label="商户密钥" :hint="payCfg.key_set ? '已保存，留空保留原值' : '用于 MD5 签名校验，务必与服务端一致'">
              <Input
                v-model="payForm.key"
                type="password"
                :placeholder="payCfg.key_set ? '••••••（留空保留）' : '商户密钥'"
                autocomplete="new-password"
              />
            </Field>
            <Field label="站点名称" hint="显示在收银台">
              <Input v-model="payForm.sitename" placeholder="Westworld西域之光" :maxlength="60" />
            </Field>
          </div>

          <Field label="启用的支付方式" hint="至少选择一种">
            <div class="flex flex-wrap gap-4 pt-1">
              <label
                v-for="t in payCfg.types_available"
                :key="t.key"
                class="flex items-center gap-2 text-[0.88rem] text-slate-700 cursor-pointer"
              >
                <input
                  type="checkbox"
                  :checked="payForm.types.includes(t.key)"
                  class="w-4 h-4 accent-emerald-600"
                  @change="onTypeChange($event, t.key)"
                />
                {{ t.label }}
              </label>
            </div>
          </Field>

          <div class="settings-note">
            <div class="font-semibold text-slate-700 mb-1">回调地址（无需手动填写，已自动生成）</div>
            <div class="font-mono text-[0.75rem] break-all text-slate-700">{{ payCfg.notify_url }}</div>
            <div class="font-mono text-[0.75rem] break-all text-slate-700 mt-1">{{ payCfg.return_url }}</div>
            <p class="mt-2 text-slate-500">
              若服务商要求单独填写通知地址，请填写上面的 notify 地址；接口地址只填根域名。
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-3">
            <Btn type="submit" :disabled="payBusy">{{ payBusy ? "保存中..." : "保存支付配置" }}</Btn>
            <Btn type="button" variant="ghost" :disabled="payBusy" @click="testPay">测试接口连通性</Btn>
          </div>
          <div v-if="payTest.err" class="settings-error break-all">{{ payTest.err }}</div>
          <div v-if="payTest.ok" class="px-4 py-2.5 rounded-[12px] bg-emerald-50 border border-emerald-200 text-emerald-700 text-[0.85rem]">{{ payTest.ok }}</div>
        </form>
      </SettingsGroup>
    </SettingsStack>
  </div>
</template>
