<script setup lang="ts">
/**
 * Minecraft 服务器卡片：参考 Lorely-Wiki 的 server 卡片（MIT License），
 * 查询改为 Worker 代理 /api/mc/server（30s 服务端缓存），前端再加 30s 缓存与并发去重。
 */
import { computed, onMounted, ref, watch } from "vue";
import { api } from "@/lib/api";
import McRichText from "./McRichText.vue";

interface ServerPayload {
  state: "online" | "offline";
  address: string;
  edition: "java" | "bedrock";
  playersOnline: number;
  playersMax: number;
  version: string;
  motdRaw: string;
  motdClean: string;
  icon: string;
  fetchedAt: number;
}

const props = withDefaults(
  defineProps<{
    name?: string;
    address: string;
    edition?: "java" | "bedrock";
    description?: string;
    /** 作者写死的版本号；留空则展示实时探测到的版本 */
    version?: string;
    icon?: string;
  }>(),
  { name: "", edition: "java", description: "", version: "", icon: "" },
);

const frontCache = new Map<string, { expires: number; data: ServerPayload }>();
const frontPending = new Map<string, Promise<ServerPayload>>();

async function queryServer(address: string, edition: "java" | "bedrock", refresh = false): Promise<ServerPayload> {
  const key = `${edition}:${address}`;
  const now = Date.now();
  const hit = frontCache.get(key);
  if (!refresh && hit && hit.expires > now) return hit.data;
  const running = frontPending.get(key);
  if (!refresh && running) return running;

  const p = api<ServerPayload>(`/mc/server?address=${encodeURIComponent(address)}&edition=${edition}`)
    .then((data) => {
      frontCache.set(key, { expires: Date.now() + 30_000, data });
      return data;
    })
    .finally(() => {
      frontPending.delete(key);
    });
  frontPending.set(key, p);
  return p;
}

type CardState = "loading" | "online" | "offline" | "error";
const state = ref<CardState>("loading");
const detail = ref<ServerPayload | null>(null);
const errorMsg = ref("");
const copied = ref(false);
let seq = 0;
let copyTimer = 0;

async function load(refresh = false) {
  const mySeq = ++seq;
  state.value = "loading";
  errorMsg.value = "";
  try {
    const data = await queryServer(props.address, props.edition, refresh);
    if (mySeq !== seq) return;
    detail.value = data;
    state.value = data.state;
  } catch (err) {
    if (mySeq !== seq) return;
    state.value = "error";
    errorMsg.value = err instanceof Error ? err.message : "查询失败，请稍后重试";
  }
}

onMounted(() => void load());
watch(() => [props.address, props.edition] as const, () => void load());

const labelMap: Record<CardState, string> = { loading: "查询中", online: "在线", offline: "离线", error: "查询失败" };
const motdText = computed(() => detail.value?.motdRaw || detail.value?.motdClean || "");
const displayVersion = computed(() => props.version || detail.value?.version || "—");
const iconSrc = computed(() => props.icon || detail.value?.icon || "/mc-sprites/grass-block.png");

async function copyAddress() {
  try {
    await navigator.clipboard.writeText(props.address);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = props.address;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
  copied.value = true;
  window.clearTimeout(copyTimer);
  copyTimer = window.setTimeout(() => (copied.value = false), 1600);
}
</script>

<template>
  <div class="mc-server-card" :data-state="state">
    <div class="mc-server-head">
      <span class="mc-server-icon-wrap">
        <img :src="iconSrc" alt="" class="mc-server-icon" loading="lazy" />
      </span>
      <div class="mc-server-titles">
        <strong class="mc-server-name">{{ props.name || address }}</strong>
        <div class="mc-server-meta">
          <span>{{ props.edition === "java" ? "Java 版" : "基岩版" }} · {{ displayVersion }}</span>
          <span v-if="state === 'online'" class="mc-server-players" title="在线人数 / 最大人数">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" />
              <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
            {{ detail?.playersOnline ?? 0 }} / {{ detail?.playersMax || "—" }}
          </span>
        </div>
      </div>
      <div class="mc-server-live">
        <span class="mc-server-state" :data-state="state">
          <span class="mc-state-dot" :class="state === 'loading' ? 'animate-pulse' : ''" />
          {{ labelMap[state] }}
        </span>
        <button
          type="button"
          class="mc-icon-btn"
          title="重新查询服务器状态"
          aria-label="重新查询服务器状态"
          :disabled="state === 'loading'"
          @click="load(true)"
        >
          <svg :class="state === 'loading' ? 'animate-spin' : ''" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="M21 12a9 9 0 1 1-2.64-6.36" stroke-linecap="round" /><path d="M21 3v6h-6" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
      </div>
    </div>

    <p v-if="props.description" class="mc-server-desc">{{ props.description }}</p>

    <div v-if="state === 'online' && motdText" class="mc-server-motd">
      <McRichText :text="motdText" :edition="props.edition" />
    </div>
    <p v-else-if="state === 'offline'" class="mc-server-note">服务器当前离线或未开启查询，稍后再来看看。</p>
    <p v-else-if="state === 'error'" class="mc-server-note mc-server-note--err">{{ errorMsg }}</p>

    <div class="mc-server-address">
      <code>{{ address }}</code>
      <button type="button" class="mc-copy-btn" :aria-label="`复制服务器地址 ${address}`" @click="copyAddress">
        {{ copied ? "已复制" : "复制地址" }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.mc-server-card {
  border-radius: 16px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(15, 23, 42, 0.82);
  color: #f8fafc;
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.25);
}
.mc-server-head {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.mc-server-icon-wrap {
  width: 52px;
  height: 52px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.1);
  display: grid;
  place-items: center;
  flex-shrink: 0;
  overflow: hidden;
}
.mc-server-icon {
  width: 40px;
  height: 40px;
  object-fit: contain;
  image-rendering: pixelated;
}
.mc-server-titles { min-width: 0; flex: 1; }
.mc-server-name { font-size: 16px; font-weight: 700; color: #fff; word-break: break-word; }
.mc-server-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-top: 3px; font-size: 12px; color: rgba(255, 255, 255, 0.62); }
.mc-server-players { display: inline-flex; align-items: center; gap: 4px; color: #6ee7b7; font-weight: 600; }
.mc-server-live { display: flex; align-items: center; gap: 8px; margin-left: auto; }
.mc-server-state {
  display: inline-flex; align-items: center; gap: 6px;
  font-size: 12px; font-weight: 600; padding: 3px 10px; border-radius: 999px;
  background: rgba(255, 255, 255, 0.07); color: rgba(255, 255, 255, 0.75);
}
.mc-state-dot { width: 7px; height: 7px; border-radius: 999px; background: #94a3b8; }
.mc-server-state[data-state="online"] { color: #34d399; background: rgba(16, 185, 129, 0.14); }
.mc-server-state[data-state="online"] .mc-state-dot { background: #34d399; }
.mc-server-state[data-state="offline"] .mc-state-dot { background: #94a3b8; }
.mc-server-state[data-state="loading"] .mc-state-dot { background: #fbbf24; }
.mc-server-state[data-state="error"] { color: #fca5a5; background: rgba(239, 68, 68, 0.14); }
.mc-server-state[data-state="error"] .mc-state-dot { background: #f87171; }
.mc-icon-btn {
  width: 30px; height: 30px; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center;
  color: rgba(255, 255, 255, 0.7); background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.1); cursor: pointer;
}
.mc-icon-btn:hover:not(:disabled) { background: rgba(255, 255, 255, 0.14); color: #fff; }
.mc-icon-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.mc-server-desc { margin: 0; font-size: 13px; line-height: 1.6; color: rgba(255, 255, 255, 0.72); }
.mc-server-motd {
  border-radius: 10px;
  background: rgba(0, 0, 0, 0.38);
  border: 1px solid rgba(255, 255, 255, 0.06);
  padding: 10px 12px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 13px;
  line-height: 1.55;
}
.mc-server-note { margin: 0; font-size: 12.5px; color: rgba(255, 255, 255, 0.5); }
.mc-server-note--err { color: #fca5a5; }
.mc-server-address {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  border-top: 1px solid rgba(255, 255, 255, 0.08); padding-top: 12px;
}
.mc-server-address code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 13px; color: #e2e8f0; word-break: break-all; }
.mc-copy-btn {
  flex-shrink: 0; font-size: 12px; font-weight: 600; padding: 5px 12px; border-radius: 8px; cursor: pointer;
  background: rgba(16, 185, 129, 0.15); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.3); transition: background 0.2s;
}
.mc-copy-btn:hover { background: rgba(16, 185, 129, 0.28); }
</style>
