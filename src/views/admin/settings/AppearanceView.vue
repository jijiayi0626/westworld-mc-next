<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { api } from "@/lib/api";
import { Btn, ErrorNote, PageHeader, SuccessNote } from "@/components/ui";
import { useSettings } from "@/components/admin-settings/useSettings";
import { THEME_META } from "@/themes/registry";
import { FONT_OPTIONS } from "@/lib/fonts";

const { list, error, success, busy, load, saveSetting } = useSettings();
const slots = ref<string[]>(THEME_META.map((t) => t.key));

onMounted(async () => {
  void load();
  try {
    const res = await api<{ theme: string; slots: string[] }>("/content/theme");
    if (Array.isArray(res.slots) && res.slots.length) slots.value = res.slots;
  } catch {
    /* 读取失败时显示全部已构建模板 */
  }
});

const visibleThemes = computed(() => THEME_META.filter((t) => slots.value.includes(t.key)));
const currentTheme = computed(
  () => list.value?.find((s) => s.key === "frontend_theme")?.value || THEME_META[0]?.key || "v1",
);
const currentFont = computed(() => list.value?.find((s) => s.key === "site_font")?.value || "system");

function choose(key: "frontend_theme" | "site_font", value: string, label: string) {
  return saveSetting(key, value, `已切换到「${label}」，前台刷新后即刻生效`);
}
</script>

<template>
  <div class="pb-16">
    <PageHeader title="外观模板" desc="切换前台页面模板，保存后前台即时生效，无需重新部署" />

    <ErrorNote :message="error" />
    <SuccessNote :message="success" />

    <section>
      <h2 class="text-[1.05rem] font-bold text-slate-900">前台页面模板</h2>
      <p class="mt-2 text-[0.88rem] text-slate-500 leading-relaxed">
        选择前台展示使用的页面模板，保存后前台刷新即可切换，无需重新部署。每个模板都是独立的主题文件，
        切换时会直接替换挂载的页面组件。可用模板由环境变量
        <span class="mx-1 font-mono text-slate-600">THEME_SLOTS</span>
        控制（例如 <span class="font-mono text-slate-600">v1,v3</span>）。
      </p>

      <div class="mt-6">
        <div v-for="t in visibleThemes" :key="t.key" class="flex items-center justify-between gap-6 py-4">
          <div class="min-w-0">
            <div class="flex items-center gap-3">
              <span class="text-[0.98rem] font-semibold text-slate-900">{{ t.name }}</span>
              <span class="flex gap-2">
                <span v-for="c in t.swatch" :key="c" class="w-3 h-3 rounded-full" :style="{ background: c }" />
              </span>
            </div>
            <p class="mt-1 text-[0.85rem] text-slate-500 leading-relaxed">{{ t.desc }}</p>
          </div>
          <div class="shrink-0">
            <span v-if="currentTheme === t.key" class="text-[0.85rem] text-slate-500">当前使用</span>
            <Btn v-else size="sm" variant="ghost" :disabled="busy" @click="choose('frontend_theme', t.key, t.name)">
              切换
            </Btn>
          </div>
        </div>
      </div>
    </section>

    <section class="mt-12">
      <h2 class="text-[1.05rem] font-bold text-slate-900">站点字体</h2>
      <p class="mt-2 text-[0.88rem] text-slate-500 leading-relaxed">
        切换全站显示字体（前台、用户中心、后台同时生效）。霞鹜文楷系列首次使用会从 CDN 加载字体文件，
        选中后会缓存到本地，下次打开不再重新下载。
      </p>

      <div class="mt-6">
        <div v-for="f in FONT_OPTIONS" :key="f.key" class="flex items-center justify-between gap-6 py-4">
          <div class="min-w-0">
            <span class="text-[0.98rem] font-semibold text-slate-900">{{ f.name }}</span>
            <p class="mt-1 text-[0.85rem] text-slate-500 leading-relaxed">{{ f.desc }}</p>
            <div class="mt-2 text-[0.9rem] text-slate-700 tabular-nums" :style="{ fontFamily: f.family }">
              西域之光 · 我的世界服务器 0123456789
            </div>
          </div>
          <div class="shrink-0">
            <span v-if="currentFont === f.key" class="text-[0.85rem] text-slate-500">当前使用</span>
            <Btn v-else size="sm" variant="ghost" :disabled="busy" @click="choose('site_font', f.key, f.name)">
              切换
            </Btn>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
