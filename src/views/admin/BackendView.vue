<script setup lang="ts">
import { onMounted, ref } from "vue";
import { api } from "@/lib/api";
import { Btn, Card, ErrorNote, Field, Select, SuccessNote } from "@/components/ui";

interface AdminStyle {
  sidebarCollapsed?: boolean;
  theme?: "light" | "dark" | "system";
  accent?: string;
}

const ACCENTS = [
  { name: "翡翠绿", value: "#10b981" },
  { name: "宝石蓝", value: "#3b82f6" },
  { name: "紫罗兰", value: "#8b5cf6" },
  { name: "琥珀金", value: "#f59e0b" },
  { name: "玫红", value: "#ec4899" },
  { name: "绯红", value: "#ef4444" },
];

const DEFAULT_STYLE: AdminStyle = { sidebarCollapsed: false, theme: "light", accent: "#10b981" };

const style = ref<AdminStyle>({ ...DEFAULT_STYLE });
const loaded = ref(false);
const error = ref("");
const success = ref("");
const busy = ref(false);

// 读取现有后台样式设置（site_settings.admin_style）
onMounted(async () => {
  try {
    const list = await api<{ key: string; value: string }[]>("/admin/settings");
    const row = list.find((s) => s.key === "admin_style");
    style.value = row?.value ? { ...DEFAULT_STYLE, ...JSON.parse(row.value) } : { ...DEFAULT_STYLE };
  } catch (e) {
    error.value = e instanceof Error ? e.message : "加载失败";
    style.value = { ...DEFAULT_STYLE };
  } finally {
    loaded.value = true;
  }
});

async function save() {
  error.value = "";
  success.value = "";
  busy.value = true;
  try {
    await api("/admin/settings", {
      method: "POST",
      body: JSON.stringify({ key: "admin_style", value: JSON.stringify(style.value) }),
    });
    success.value = "后台样式设置已保存，刷新即生效。";
  } catch (e) {
    error.value = e instanceof Error ? e.message : "保存失败";
  } finally {
    busy.value = false;
  }
}

function reset() {
  style.value = { ...DEFAULT_STYLE };
}

function setCollapsed(v: string | number | null) {
  style.value.sidebarCollapsed = v === "1";
}

function setTheme(v: string | number | null) {
  style.value.theme = v === "dark" ? "dark" : v === "light" ? "light" : "system";
}
</script>

<template>
  <div v-if="!loaded" class="px-6 py-6">
    <h1 class="text-[1.35rem] font-bold text-slate-900 mb-6">后台样式</h1>
    <Card>加载中...</Card>
  </div>

  <div v-else class="px-6 py-6">
    <h1 class="text-[1.35rem] font-bold text-slate-900 mb-2">后台样式</h1>
    <p class="text-slate-500 text-[0.9rem] mb-6">自定义后台与用户中心的界面外观（主题、主色、侧栏折叠）。</p>

    <Card class="mb-6">
      <div class="flex flex-col gap-6">
        <Field label="主题模式" hint="跟随系统：随设备亮暗自动切换。">
          <Select :model-value="style.theme" @update:model-value="setTheme">
            <option value="light">亮色</option>
            <option value="dark">暗色</option>
            <option value="system">跟随系统</option>
          </Select>
        </Field>

        <Field label="主色 / 强调色" hint="影响按钮、激活态、链接等主题色。">
          <div class="flex flex-wrap gap-3">
            <button
              v-for="a in ACCENTS"
              :key="a.value"
              type="button"
              :class="[
                'h-10 px-4 rounded-[12px] text-white text-[0.85rem] font-semibold transition-all',
                style.accent === a.value ? 'ring-2 ring-offset-2 ring-slate-400 scale-[1.04]' : 'opacity-90 hover:opacity-100',
              ]"
              :style="{ background: a.value }"
              @click="style.accent = a.value"
            >
              {{ a.name }}
            </button>
            <label class="flex items-center gap-2 px-2 rounded-[12px] border border-slate-200 bg-white cursor-pointer">
              <span class="text-slate-500 text-[0.85rem]">自定义</span>
              <input v-model="style.accent" type="color" class="w-9 h-9 border-0 bg-transparent cursor-pointer" />
            </label>
          </div>
        </Field>

        <Field label="侧栏默认折叠" hint="桌面端打开后台时，侧栏默认收起为图标条还是展开全宽。">
          <Select :model-value="style.sidebarCollapsed ? '1' : '0'" @update:model-value="setCollapsed">
            <option value="0">展开（显示完整文字）</option>
            <option value="1">折叠（仅显示图标）</option>
          </Select>
        </Field>
      </div>

      <ErrorNote :message="error" />
      <SuccessNote :message="success" />

      <div class="mt-6 flex gap-2">
        <Btn :disabled="busy" @click="save">{{ busy ? "保存中..." : "保存设置" }}</Btn>
        <Btn variant="ghost" @click="reset">恢复默认</Btn>
      </div>
    </Card>
  </div>
</template>
