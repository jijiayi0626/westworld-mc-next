<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { api } from "@/lib/api";
import { Btn, Empty, ErrorNote, Field, Input, PageHeader, SuccessNote } from "@/components/ui";
import SettingsStack from "@/components/admin-settings/SettingsStack.vue";
import SettingsGroup from "@/components/admin-settings/SettingsGroup.vue";
import { useSettings } from "@/components/admin-settings/useSettings";
import type { Setting } from "@/components/admin-settings/shared";

const { list, error, success, busy, load, saveSetting } = useSettings();

const key = ref("");
const value = ref("");
const editingKey = ref<string | null>(null);
const keyword = ref("");

// 网站图标
const favicon = ref("");
const faviconBusy = ref(false);
const faviconFileRef = ref<HTMLInputElement | null>(null);

onMounted(async () => {
  const rows = await load();
  favicon.value = rows.find((s) => s.key === "site_favicon")?.value || "";
});

function startNew() {
  editingKey.value = null;
  key.value = "";
  value.value = "";
}

function startEdit(s: Setting) {
  editingKey.value = s.key;
  key.value = s.key;
  value.value = s.value;
}

async function save() {
  const ok = await saveSetting(key.value.trim(), value.value, `已保存 ${key.value}`);
  if (ok) startNew();
}

async function saveFavicon(urlOverride?: string) {
  const url = (urlOverride ?? favicon.value).trim();
  error.value = "";
  success.value = "";
  faviconBusy.value = true;
  try {
    const saved = await api<{ url: string }>("/content/admin/favicon", {
      method: "POST",
      body: JSON.stringify({ url }),
    });
    favicon.value = saved.url;
    success.value = saved.url ? "网站图标已保存，刷新页面后生效" : "已清除自定义网站图标";
    await load();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "保存失败";
  } finally {
    faviconBusy.value = false;
  }
}

async function uploadFavicon(file: File) {
  error.value = "";
  success.value = "";
  if (!file.type.startsWith("image/")) {
    error.value = "请选择 PNG / JPG / WEBP / GIF 图片";
    return;
  }
  if (file.size > 1024 * 1024) {
    error.value = "图标建议小于 1MB";
    return;
  }
  faviconBusy.value = true;
  try {
    const fd = new FormData();
    fd.append("file", file);
    const res = await api<{ url: string }>("/upload/image", { method: "POST", body: fd });
    favicon.value = res.url;
    success.value = "图标已上传，请点击保存";
  } catch (e) {
    error.value = e instanceof Error ? e.message : "上传失败";
  } finally {
    faviconBusy.value = false;
    if (faviconFileRef.value) faviconFileRef.value.value = "";
  }
}

function onFaviconFile(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (file) void uploadFavicon(file);
}

function clearFavicon() {
  favicon.value = "";
  void saveFavicon("");
}

const filteredList = computed(() =>
  (list.value ?? []).filter(
    (s) => !keyword.value || `${s.key} ${s.value}`.toLowerCase().includes(keyword.value.toLowerCase()),
  ),
);
</script>

<template>
  <div>
    <PageHeader title="基础配置" desc="站点键值配置的新增与编辑（维护模式、功能开关等）" />

    <ErrorNote :message="error" />
    <SuccessNote :message="success" />

    <SettingsStack>
      <SettingsGroup
        title="网站图标"
        desc="浏览器标签页与收藏夹图标。建议使用 64×64 或 128×128 的方形 PNG；留空则使用默认图标。"
      >
        <div class="flex flex-wrap items-center gap-3">
          <div class="flex h-14 w-14 flex-shrink-0 items-center justify-center overflow-hidden rounded-[12px] border border-slate-200 bg-slate-50">
            <img v-if="favicon" :src="favicon" alt="网站图标预览" class="h-full w-full object-cover" />
            <span v-else class="text-[0.7rem] text-slate-500">默认</span>
          </div>
          <div class="min-w-[220px] flex-1">
            <Input v-model="favicon" placeholder="https://... 或上传后自动填充" :maxlength="500" />
          </div>
          <input
            ref="faviconFileRef"
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            class="hidden"
            @change="onFaviconFile"
          />
          <Btn type="button" variant="ghost" :disabled="faviconBusy" @click="faviconFileRef?.click()">
            {{ faviconBusy ? "处理中..." : "上传图标" }}
          </Btn>
          <Btn type="button" :disabled="faviconBusy" @click="saveFavicon()">保存图标</Btn>
          <Btn v-if="favicon" type="button" variant="ghost" :disabled="faviconBusy" @click="clearFavicon">
            恢复默认
          </Btn>
        </div>
      </SettingsGroup>

      <SettingsGroup
        :title="editingKey ? `编辑设置 ${editingKey}` : '新增 / 编辑设置'"
        desc="站点键值配置，保存后即时生效。"
      >
        <form class="settings-form" @submit.prevent="save">
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="Key" hint="不能以 reset_code: 开头">
              <Input v-model="key" placeholder="如 site_title / maintenance" :maxlength="100" required />
            </Field>
            <Field label="Value">
              <Input v-model="value" placeholder="值" :maxlength="10000" />
            </Field>
          </div>
          <div class="flex gap-2">
            <Btn type="submit" :disabled="busy">{{ busy ? "保存中..." : "保存" }}</Btn>
            <Btn v-if="editingKey" type="button" variant="ghost" @click="startNew">取消编辑</Btn>
          </div>
        </form>
      </SettingsGroup>

      <SettingsGroup title="现有设置">
        <template #aside>
          <input
            v-model="keyword"
            placeholder="搜索 Key / 值..."
            class="w-full sm:w-[260px] bg-slate-50 border border-slate-200 rounded-[12px] px-4 py-2 text-[0.88rem] text-slate-800 focus:outline-none focus:border-slate-400 placeholder:text-slate-500"
          />
        </template>
        <Empty v-if="list === null" text="加载中..." />
        <Empty v-else-if="filteredList.length === 0" :text="list.length === 0 ? '暂无设置' : '没有匹配的设置'" />
        <div v-else class="flex flex-col">
          <div v-for="s in filteredList" :key="s.key" class="settings-row">
            <div class="settings-row__label">
              <div class="font-mono text-[0.85rem] text-emerald-700 break-all">{{ s.key }}</div>
              <div class="mt-1 text-[0.85rem] text-slate-600 break-all">{{ s.value }}</div>
            </div>
            <div class="settings-row__control">
              <Btn size="sm" variant="ghost" @click="startEdit(s)">编辑</Btn>
            </div>
          </div>
        </div>
      </SettingsGroup>

      <SettingsGroup title="高级设置" desc="可信反代 / CDN 出口段、图标与横幅等">
        <div class="settings-note flex flex-col gap-2">
          <p>网站标题、描述、服务器 IP、LOGO、ICO 图标等站点信息在「内容管理」中编辑。</p>
          <p>站点键值配置可在「基础配置」中新增 / 编辑（如维护模式、功能开关），不能以 <code class="font-mono bg-slate-100 px-1 rounded-[8px]">reset_code:</code> 开头。</p>
          <p>若站点部署在反向代理 / CDN 之后，相关出口 IP 段需在部署层（Cloudflare / Nginx）配置，本站不额外存储。</p>
        </div>
      </SettingsGroup>
    </SettingsStack>
  </div>
</template>
