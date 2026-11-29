<script setup lang="ts">
import { onMounted, ref } from "vue";
import { api } from "@/lib/api";
import { Badge, Btn, Empty, ErrorNote, Field, Input, PageHeader, SuccessNote, TextArea } from "@/components/ui";
import SettingsStack from "@/components/admin-settings/SettingsStack.vue";
import SettingsGroup from "@/components/admin-settings/SettingsGroup.vue";
import SettingRow from "@/components/admin-settings/SettingRow.vue";
import type { MailConfigView } from "@/components/admin-settings/shared";

const mailCfg = ref<MailConfigView | null>(null);
const mailForm = ref({
  provider: "none",
  from: "",
  resend_keys: "",
  smtp_host: "",
  smtp_port: 587,
  smtp_user: "",
  smtp_pass: "",
  smtp_ssl: false,
});
const mailBusy = ref(false);
const mailEvents = ref<Record<string, boolean>>({
  ticket: true,
  application: true,
  order: true,
  contact: true,
});
const notifyEmails = ref("");
const testTo = ref("");
const testMsg = ref<{ err: string; ok: string }>({ err: "", ok: "" });
const error = ref("");
const success = ref("");

async function load() {
  try {
    const mail = await api<MailConfigView>("/admin/mail-config");
    mailCfg.value = mail;
    mailForm.value = {
      ...mailForm.value,
      provider: mail.provider,
      from: mail.from,
      smtp_host: mail.smtp_host,
      smtp_port: mail.smtp_port,
      smtp_user: mail.smtp_user,
      smtp_ssl: mail.smtp_ssl,
    };
    if (mail.events) {
      mailEvents.value = { ticket: true, application: true, order: true, contact: true, ...mail.events };
    }
    notifyEmails.value = mail.notify_emails || "";
  } catch (e) {
    error.value = e instanceof Error ? e.message : "加载失败";
  }
}

onMounted(() => {
  void load();
});

async function saveMail() {
  error.value = "";
  success.value = "";
  mailBusy.value = true;
  try {
    await api("/admin/mail-config", {
      method: "POST",
      body: JSON.stringify({
        provider: mailForm.value.provider,
        from: mailForm.value.from.trim(),
        resend_keys: mailForm.value.resend_keys,
        smtp_host: mailForm.value.smtp_host.trim(),
        smtp_port: mailForm.value.smtp_port,
        smtp_user: mailForm.value.smtp_user.trim(),
        smtp_pass: mailForm.value.smtp_pass.trim(),
        smtp_ssl: mailForm.value.smtp_ssl,
        events: mailEvents.value,
        notify_emails: notifyEmails.value,
      }),
    });
    // 清空密钥输入，避免下次误覆盖
    mailForm.value = { ...mailForm.value, resend_keys: "", smtp_pass: "" };
    success.value = "邮件服务配置已保存";
    await load();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "邮件配置保存失败";
  } finally {
    mailBusy.value = false;
  }
}

async function sendTest() {
  testMsg.value = { err: "", ok: "" };
  if (!testTo.value.trim()) {
    testMsg.value = { err: "请填写收件邮箱", ok: "" };
    return;
  }
  mailBusy.value = true;
  try {
    await api("/admin/mail-test", { method: "POST", body: JSON.stringify({ to: testTo.value.trim() }) });
    testMsg.value = { err: "", ok: "测试邮件已发送，请查收（若未收到请检查垃圾箱）" };
  } catch (e) {
    testMsg.value = { err: e instanceof Error ? e.message : "发送失败", ok: "" };
  } finally {
    mailBusy.value = false;
  }
}

const evOptions = [
  { key: "ticket", label: "新工单" },
  { key: "application", label: "入服申请" },
  { key: "order", label: "新订单" },
  { key: "contact", label: "联系留言" },
];
</script>

<template>
  <div>
    <PageHeader title="邮件服务" desc="接入 Resend 或 SMTP，用于找回密码验证码与批量通知投递" />

    <ErrorNote :message="error" />
    <SuccessNote :message="success" />

    <SettingsStack>
      <SettingsGroup
        title="邮件服务"
        desc="用于找回密码验证码与后台批量通知的邮件投递。支持 Resend API（推荐，无需开端口）或自有 SMTP 邮箱（587 STARTTLS / 465 SSL）。"
      >
        <template #aside>
          <Badge
            v-if="mailCfg"
            :color="mailCfg.provider !== 'none' ? 'green' : 'gray'"
          >
            {{ mailCfg.provider === "none" ? "未启用" : mailCfg.provider === "resend" ? "Resend API" : "SMTP" }}
          </Badge>
        </template>
        <Empty v-if="mailCfg === null" text="加载中..." />
        <template v-else>
          <form class="settings-form" @submit.prevent="saveMail">
            <SettingRow label="投递方式" wide>
              <select
                v-model="mailForm.provider"
                class="w-full bg-slate-50 border border-slate-200 rounded-[12px] px-3 py-2 text-[0.88rem] focus:outline-none focus:border-[color:var(--green,#10b981)]"
              >
                <option value="none">关闭（不发送邮件）</option>
                <option value="resend">Resend API</option>
                <option value="smtp">SMTP 邮箱</option>
              </select>
            </SettingRow>
            <Field label="发件人地址" hint="如 noreply@yourdomain.com，需与邮箱服务商已验证域名一致">
              <Input v-model="mailForm.from" placeholder="noreply@yourdomain.com" />
            </Field>

            <Field
              v-if="mailForm.provider === 'resend'"
              label="Resend API Keys（多 Key 轮换）"
              :hint="mailCfg.resend_key_set
                ? `已保存 ${mailCfg.resend_key_count} 个 Key，留空保留原值；追加时会把新 Key 放到最前`
                : '在 resend.com/api-keys 创建，re_ 开头。每行一个，当前 Key 失败自动切换下一个'"
            >
              <TextArea
                v-model="mailForm.resend_keys"
                :placeholder="mailCfg.resend_key_set ? '••••••（留空保留，可粘贴新 Key 追加）' : 're_xxxx\nre_yyyy'"
                :rows="3"
              />
            </Field>

            <template v-if="mailForm.provider === 'smtp'">
              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Field label="SMTP 服务器" hint="如 smtp.qq.com / smtp.163.com">
                  <Input v-model="mailForm.smtp_host" placeholder="smtp.qq.com" />
                </Field>
                <Field label="端口" hint="465 = SSL 直连；587 = STARTTLS">
                  <Input
                    type="number"
                    :min="1"
                    :max="65535"
                    :model-value="mailForm.smtp_port"
                    @update:model-value="(v) => (mailForm.smtp_port = Number(v) || 587)"
                  />
                </Field>
                <Field label="SMTP 用户名" hint="通常为邮箱地址">
                  <Input v-model="mailForm.smtp_user" placeholder="you@qq.com" />
                </Field>
                <Field
                  label="SMTP 密码 / 授权码"
                  :hint="mailCfg.smtp_pass_set ? '已保存，留空保留原值' : 'QQ/163 等需使用授权码，非登录密码'"
                >
                  <Input
                    v-model="mailForm.smtp_pass"
                    type="password"
                    :placeholder="mailCfg.smtp_pass_set ? '••••••（留空保留）' : '授权码'"
                    autocomplete="new-password"
                  />
                </Field>
              </div>
              <SettingRow label="使用 SSL 直连" hint="465 端口勾选；587 端口保持关闭">
                <input v-model="mailForm.smtp_ssl" type="checkbox" class="w-4 h-4 accent-emerald-500" />
              </SettingRow>
            </template>

            <div class="settings-subgroup">
              <div>
                <h4 class="settings-subgroup__title">事件通知</h4>
                <p class="text-[0.78rem] text-slate-500 mt-1">开启后，对应事件发生时会自动发送邮件提醒；未填写收件人时默认发送给所有管理员账号邮箱。</p>
              </div>
              <Field label="通知收件人" hint="每行一个邮箱，也可用逗号分隔，最多 10 个">
                <TextArea v-model="notifyEmails" placeholder="admin@example.com" :rows="2" />
              </Field>
              <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
                <label
                  v-for="ev in evOptions"
                  :key="ev.key"
                  class="flex items-center gap-2 text-[0.86rem] text-slate-700 cursor-pointer"
                >
                  <input
                    v-model="mailEvents[ev.key]"
                    type="checkbox"
                    class="w-4 h-4 accent-emerald-500"
                  />
                  {{ ev.label }}
                </label>
              </div>
            </div>

            <div>
              <Btn type="submit" :disabled="mailBusy">{{ mailBusy ? "保存中..." : "保存邮件配置" }}</Btn>
            </div>
          </form>
        </template>
      </SettingsGroup>

      <SettingsGroup title="发送测试邮件" desc="保存配置后可发送一封测试邮件，确认投递是否正常。">
        <div class="flex flex-wrap gap-2">
          <input
            v-model="testTo"
            type="email"
            placeholder="你的收件邮箱"
            class="flex-1 min-w-[220px] max-w-[320px] bg-slate-50 border border-slate-200 rounded-[12px] px-4 py-2 text-[0.88rem] text-slate-800 focus:outline-none focus:border-[color:var(--green,#10b981)]"
          />
          <button
            type="button"
            :disabled="mailBusy"
            class="px-4 py-2 rounded-[12px] bg-gradient-to-r from-emerald-500 to-green-600 text-white text-[0.85rem] font-semibold hover:from-emerald-600 hover:to-green-700 transition-colors disabled:opacity-50 cursor-pointer"
            @click="sendTest"
          >
            {{ mailBusy ? "发送中..." : "发送测试" }}
          </button>
        </div>
        <div v-if="testMsg.err" class="settings-error break-all">{{ testMsg.err }}</div>
        <div v-if="testMsg.ok" class="mt-3 px-4 py-2.5 rounded-[12px] bg-emerald-50 border border-emerald-200 text-emerald-700 text-[0.85rem]">{{ testMsg.ok }}</div>
      </SettingsGroup>
    </SettingsStack>
  </div>
</template>
