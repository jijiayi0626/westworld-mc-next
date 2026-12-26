<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useSiteContent } from "@/stores/site";
import type { SkinModelMode } from "@/lib/mc-skin";
import SkinViewer from "./SkinViewer.vue";

const content = useSiteContent();
const memberNames = computed(() =>
  (content.team?.members || [])
    .map((m) => m.name)
    .filter((name) => /^[A-Za-z0-9_]{3,16}$/.test(name)),
);

const skinCfg = computed(() => content.mc.skin);
const presets = computed(() => (skinCfg.value.presets?.length ? skinCfg.value.presets : defaultPresets));
const defaultPresets = [
  { label: "Fern", desc: "示例皮肤 · 自然绿", src: "/mc-skins/fern.png" },
  { label: "Ember", desc: "示例皮肤 · 暖色系", src: "/mc-skins/ember.png" },
  { label: "Iris", desc: "示例皮肤 · 冷色系", src: "/mc-skins/iris.png" },
];

const initialPreset = presets.value[0] ?? defaultPresets[0];
const currentSrc = ref(initialPreset.src);
const currentName = ref(initialPreset.label);

watch(
  () => presets.value[0],
  (next, prev) => {
    if (next && prev && currentSrc.value === prev.src) {
      currentSrc.value = next.src;
      currentName.value = next.label;
    }
  },
);
const modelMode = ref<SkinModelMode>("auto");
const playerInput = ref("");
const playerHint = ref("");
const fileInput = ref<HTMLInputElement | null>(null);
let blobUrl = "";

function clearBlob() {
  if (blobUrl) {
    URL.revokeObjectURL(blobUrl);
    blobUrl = "";
  }
}

function setSkin(src: string, name: string) {
  clearBlob();
  currentSrc.value = src;
  currentName.value = name;
  playerHint.value = "";
}

function loadPlayer(raw: string) {
  const name = raw.trim();
  if (!/^[A-Za-z0-9_]{3,16}$/.test(name)) {
    playerHint.value = "游戏 ID 需为 3–16 位字母、数字或下划线（支持 UUID）。";
    return;
  }
  clearBlob();
  currentSrc.value = `/api/mc/skin/${encodeURIComponent(name)}`;
  currentName.value = name;
  playerHint.value = `正在预览玩家「${name}」的正版皮肤（首次查询需几秒钟拉取）。`;
}

function onPickFile(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  if (file.type !== "image/png") {
    playerHint.value = "请上传 PNG 格式的 Minecraft 皮肤文件。";
    input.value = "";
    return;
  }
  if (file.size > 1024 * 1024) {
    playerHint.value = "皮肤 PNG 大小请控制在 1MB 以内。";
    input.value = "";
    return;
  }
  clearBlob();
  blobUrl = URL.createObjectURL(file);
  currentSrc.value = blobUrl;
  currentName.value = file.name.replace(/\.png$/i, "");
  playerHint.value = "已载入本地皮肤文件（仅在浏览器本地预览，不会上传）。";
  input.value = "";
}

onBeforeUnmount(clearBlob);
</script>

<template>
  <section v-if="skinCfg.enabled" class="relative py-20 px-4 bg-[#0d1424] text-white">
    <div class="container-mc max-w-[1060px] mx-auto">
      <div class="text-center mb-10">
        <p v-if="skinCfg.tag" class="text-xs font-bold tracking-widest text-emerald-400/85 mb-2">{{ skinCfg.tag }}</p>
        <h2 class="text-[clamp(1.7rem,3.6vw,2.4rem)] font-extrabold mb-3 text-balance">{{ skinCfg.title }}</h2>
        <p class="text-white/70 max-w-[640px] mx-auto text-sm md:text-base leading-relaxed">
          {{ skinCfg.subtitle }}
        </p>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-[380px_minmax(0,1fr)] gap-6 items-start">
        <SkinViewer :src="currentSrc" :model="modelMode" :name="currentName" />

        <div class="rounded-2xl border border-white/10 bg-white/[0.04] p-5 md:p-6 space-y-5">
          <div>
            <h3 class="text-sm font-bold text-white mb-2.5">{{ skinCfg.presets_title || "示例皮肤" }}</h3>
            <div class="grid grid-cols-3 gap-2.5">
              <button
                v-for="p in presets"
                :key="p.src"
                type="button"
                :class="[
                  'rounded-xl border p-3 text-left transition-colors cursor-pointer',
                  currentSrc === p.src ? 'border-emerald-400/60 bg-emerald-500/12' : 'border-white/10 bg-slate-950/40 hover:bg-white/[0.08]',
                ]"
                @click="setSkin(p.src, p.label)"
              >
                <strong class="block text-sm text-white">{{ p.label }}</strong>
                <span class="block text-[11px] text-white/55 mt-1">{{ p.desc }}</span>
              </button>
            </div>
          </div>

          <div v-if="skinCfg.show_member_skins">
            <h3 class="text-sm font-bold text-white mb-2.5">{{ skinCfg.members_title || "一键查看管理员的正版皮肤" }}</h3>
            <div v-if="memberNames.length" class="flex flex-wrap gap-2">
              <button
                v-for="name in memberNames"
                :key="name"
                type="button"
                :class="[
                  'px-3 py-1.5 rounded-lg text-xs font-semibold font-mono transition-colors cursor-pointer border',
                  currentSrc === `/api/mc/skin/${encodeURIComponent(name)}`
                    ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                    : 'bg-white/5 text-white/85 border-white/12 hover:bg-white/12',
                ]"
                @click="loadPlayer(name)"
              >{{ name }}</button>
            </div>
            <p v-else class="m-0 text-xs text-white/50">暂无可识别的成员游戏 ID。</p>
          </div>

          <div>
            <h3 class="text-sm font-bold text-white mb-2.5">按游戏 ID 查询</h3>
            <form class="flex flex-col sm:flex-row gap-2.5" @submit.prevent="loadPlayer(playerInput)">
              <input
                v-model="playerInput"
                type="text"
                maxlength="36"
                placeholder="输入正版游戏 ID，如 Notch"
                aria-label="正版游戏 ID"
                class="flex-1 rounded-xl bg-slate-950/60 border border-white/15 px-3.5 py-2.5 text-sm font-mono text-white placeholder:text-white/40 focus:outline-none focus:border-emerald-400/60"
              />
              <button type="submit" class="rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm px-4 py-2.5 transition-colors cursor-pointer">加载皮肤</button>
            </form>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
            <div class="flex items-center gap-2 text-xs">
              <span class="text-white/55">手臂型号：</span>
              <button
                v-for="m in ([['auto', '自动识别'], ['classic', '宽臂'], ['slim', '细臂']] as const)"
                :key="m[0]"
                type="button"
                :class="[
                  'px-2.5 py-1 rounded-lg cursor-pointer transition-colors',
                  modelMode === m[0] ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40' : 'bg-white/5 text-white/65 border border-white/10',
                ]"
                :aria-pressed="modelMode === m[0]"
                @click="modelMode = m[0]"
              >{{ m[1] }}</button>
            </div>

            <div v-if="skinCfg.show_upload">
              <input ref="fileInput" type="file" accept="image/png" class="hidden" @change="onPickFile" />
              <button
                type="button"
                class="rounded-xl bg-white/8 hover:bg-white/15 border border-white/15 text-white text-xs font-semibold px-3.5 py-2 cursor-pointer"
                @click="fileInput?.click()"
              >上传本地皮肤 PNG</button>
            </div>
          </div>

          <p v-if="playerHint" class="m-0 text-xs text-emerald-300/85 leading-relaxed">{{ playerHint }}</p>
          <p class="m-0 text-[11px] text-white/45 leading-relaxed">
            支持 64×64（新版）与 64×32（旧版）皮肤。渲染采用纯 Canvas 软件光栅化算法（原理参考开源项目 Lorely-Wiki，MIT License），不依赖 WebGL 显卡性能。
          </p>
        </div>
      </div>
    </div>
  </section>
</template>
