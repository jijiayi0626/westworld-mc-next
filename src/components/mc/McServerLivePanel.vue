<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useSiteContent } from "@/stores/site";
import { api } from "@/lib/api";
import McServerCard from "./McServerCard.vue";

/** 状态页「实时状态卡」面板：默认查本站主服，也可输入任意服务器地址或切换基岩版查询 */
const content = useSiteContent();
const cfg = computed(() => content.mc.server);
const addressInput = ref("");
const editionInput = ref<"java" | "bedrock">(content.mc.server.default_edition || "java");
const appliedAddress = ref("");
const appliedEdition = ref<"java" | "bedrock">("java");
const homeAddress = ref("");

interface MonitorRow {
  host: string;
  port: number;
  server_name: string;
}

const canSubmit = computed(() => addressInput.value.trim().length > 3);

onMounted(async () => {
  let fallback = "demo.mcstatus.io";
  try {
    const list = await api<MonitorRow[]>("/monitor/status");
    const first = list?.[0];
    if (first?.host) {
      homeAddress.value = first.port && first.port !== 25565 ? `${first.host}:${first.port}` : first.host;
      fallback = homeAddress.value;
    }
  } catch {
    /* 用默认演示地址兜底 */
  }
  const initial = cfg.value.default_address.trim() || fallback;
  const edition = cfg.value.default_edition || "java";
  addressInput.value = initial;
  appliedAddress.value = initial;
  editionInput.value = edition;
  appliedEdition.value = edition;
});

watch(
  () => [cfg.value.default_address, cfg.value.default_edition] as const,
  ([addr, ed]) => {
    const next = addr.trim() || homeAddress.value || "demo.mcstatus.io";
    addressInput.value = next;
    appliedAddress.value = next;
    editionInput.value = ed || "java";
    appliedEdition.value = ed || "java";
  },
);

function apply() {
  const addr = addressInput.value.trim().replace(/\/.*$/, "");
  if (!addr) return;
  appliedAddress.value = addr;
  appliedEdition.value = editionInput.value;
}

function useQuick(addr: string, edition: "java" | "bedrock") {
  addressInput.value = addr;
  editionInput.value = edition;
  appliedAddress.value = addr;
  appliedEdition.value = edition;
}
</script>

<template>
  <div class="mt-12">
    <div class="flex flex-wrap items-end justify-between gap-4 mb-5">
      <div>
        <p v-if="cfg.tag" class="text-xs font-semibold tracking-widest text-emerald-400/85 mb-2">{{ cfg.tag }}</p>
        <h2 class="text-xl md:text-2xl font-extrabold text-white">{{ cfg.title }}</h2>
        <p class="text-sm text-white/60 mt-2 max-w-2xl leading-relaxed">{{ cfg.subtitle }}</p>
      </div>
    </div>

    <template v-if="cfg.allow_custom">
      <form class="flex flex-col md:flex-row gap-3 mb-4" @submit.prevent="apply">
        <input
          v-model="addressInput"
          type="text"
          maxlength="260"
          placeholder="输入服务器地址，如 play.example.com 或 play.example.com:25565"
          aria-label="要查询的服务器地址"
          class="flex-1 rounded-xl bg-white/5 border border-white/15 px-4 py-2.5 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-emerald-400/60 font-mono"
        />
        <div class="flex rounded-xl bg-white/5 border border-white/15 p-1 self-start">
          <button
            type="button"
            :class="['px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer', editionInput === 'java' ? 'bg-emerald-500 text-slate-950' : 'text-white/70 hover:text-white']"
            :aria-pressed="editionInput === 'java'"
            @click="editionInput = 'java'"
          >Java 版</button>
          <button
            type="button"
            :class="['px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer', editionInput === 'bedrock' ? 'bg-emerald-500 text-slate-950' : 'text-white/70 hover:text-white']"
            :aria-pressed="editionInput === 'bedrock'"
            @click="editionInput = 'bedrock'"
          >基岩版</button>
        </div>
        <button
          type="submit"
          :disabled="!canSubmit"
          class="rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-sm px-5 py-2.5 transition-colors cursor-pointer"
        >查询状态</button>
      </form>

      <div v-if="cfg.show_quick_links || cfg.show_demo_links || cfg.quick_links.length" class="flex flex-wrap items-center gap-2 mb-5 text-xs text-white/55">
        <span>快捷查询：</span>
        <button v-if="homeAddress && cfg.show_quick_links" type="button" class="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 cursor-pointer" @click="useQuick(homeAddress, 'java')">本站主服</button>
        <button v-for="q in cfg.quick_links" :key="`${q.address}:${q.name}`" type="button" class="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 cursor-pointer" @click="useQuick(q.address, q.edition)">{{ q.name || q.address }}</button>
        <template v-if="cfg.show_demo_links">
          <button type="button" class="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 cursor-pointer" @click="useQuick('demo.mcstatus.io', 'java')">演示服（Java）</button>
          <button type="button" class="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 cursor-pointer" @click="useQuick('demo.mcstatus.io', 'bedrock')">演示服（基岩版）</button>
        </template>
      </div>
    </template>

    <McServerCard
      v-if="appliedAddress"
      :key="`${appliedEdition}:${appliedAddress}`"
      :name="appliedAddress"
      :address="appliedAddress"
      :edition="appliedEdition"
    />
  </div>
</template>
