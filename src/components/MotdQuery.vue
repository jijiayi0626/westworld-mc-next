<script setup lang="ts">
import { ref } from "vue";

interface MotdResult {
  status?: string;
  type?: string;
  motd: string;
  icon: string;
  version: string;
  players: { online: number; max: number };
}

/** 服务器 MOTD 在线查询卡（MineBBS MOTD API，经后端代理避免跨域） */
const props = defineProps<{ defaultHost?: string }>();

const host = ref(props.defaultHost || "sdcmc.chipzz.top:23400");
const busy = ref(false);
const error = ref("");
const result = ref<MotdResult | null>(null);

async function query() {
  const h = host.value.trim();
  if (!h) return;
  busy.value = true;
  error.value = "";
  result.value = null;
  try {
    const resp = await fetch(`/api/monitor/motd?host=${encodeURIComponent(h)}`);
    const json = (await resp.json()) as { code: number; message: string; data: MotdResult | null };
    if (json.code !== 0 || !json.data) throw new Error(json.message || "查询失败");
    result.value = json.data;
  } catch (e) {
    error.value = e instanceof Error ? e.message : "查询失败";
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="motd-query">
    <div class="flex flex-col sm:flex-row gap-2">
      <input
        v-model="host"
        placeholder="服务器地址，如 play.example.com:25565"
        class="flex-1 min-w-0"
        @keydown.enter="query"
      />
      <button
        type="button"
        :disabled="busy || !host.trim()"
        class="motd-btn"
        @click="query"
      >
        {{ busy ? "查询中..." : "查询 MOTD" }}
      </button>
    </div>

    <div v-if="error" class="mt-2 text-[0.82rem] text-red-500">{{ error }}</div>

    <div v-if="result" class="mt-3 rounded-[12px] bg-white/5 border border-white/10 p-4 flex items-start gap-3 overflow-hidden">
      <img v-if="result.icon" :src="result.icon" alt="server icon" class="w-16 h-16 rounded-lg image-rendering-pixelated flex-shrink-0" />
      <div v-else class="w-16 h-16 rounded-lg bg-white/10 flex items-center justify-center text-[0.6rem] text-white/40 flex-shrink-0">无图标</div>
      <div class="min-w-0 flex-1">
        <div v-if="result.status === 'offline'" class="text-[0.9rem] text-red-400 font-medium">服务器离线或无法连接</div>
        <div
          v-else
          class="font-mono text-[0.85rem] text-white/90 whitespace-pre-wrap break-words leading-relaxed max-h-24 overflow-y-auto"
        >
          {{ result.motd || "（该服务器未设置 MOTD）" }}
        </div>
        <div class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[0.78rem] text-white/50">
          <span v-if="result.type">类型：{{ result.type === "Java" ? "Java 版" : result.type === "Bedrock" ? "基岩版" : result.type }}</span>
          <span>版本：{{ result.version || "未知" }}</span>
          <span>在线：{{ result.players.online }} / {{ result.players.max }}</span>
        </div>
      </div>
    </div>
  </div>
</template>
