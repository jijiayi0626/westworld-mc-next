<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { api } from "@/lib/api";

interface ServerRow {
  id: number;
  server_name: string;
  host: string;
  port: number;
  game: string;
  version: string;
  status: string;
  players_online: number;
  max_players: number;
  motd: string;
  players?: string[];
  last_check: string | null;
}

interface Sample {
  server_id: number;
  players: number;
  max_players: number;
  status: string;
  created_at: string;
}

const servers = ref<ServerRow[] | null>(null);
const samples = ref<Sample[]>([]);
const error = ref("");
const refreshing = ref(false);
const copied = ref(0);
const updatedAt = ref<Date | null>(null);
let timer: number | undefined;

const totalOnline = computed(() =>
  (servers.value || []).reduce((sum, s) => (s.status === "online" ? sum + (s.players_online || 0) : sum), 0),
);
const onlineCount = computed(() => (servers.value || []).filter((s) => s.status === "online").length);
const playerTotal = computed(() =>
  (servers.value || []).reduce((sum, s) => (s.status === "online" ? sum + (s.max_players || 0) : sum), 0),
);
const failedNames = ref<Set<string>>(new Set());

function parseTime(raw: string | null): Date | null {
  if (!raw) return null;
  const d = new Date(raw.replace(" ", "T") + "Z");
  return Number.isNaN(d.getTime()) ? null : d;
}

function relTime(raw: string | null): string {
  const d = parseTime(raw);
  if (!d) return "尚未巡检";
  const diff = Math.max(0, Date.now() - d.getTime());
  const min = Math.floor(diff / 60000);
  if (min < 1) return "刚刚";
  if (min < 60) return `${min} 分钟前`;
  const hour = Math.floor(min / 60);
  if (hour < 24) return `${hour} 小时前`;
  return `${Math.floor(hour / 24)} 天前`;
}

function clock(raw: string): string {
  const d = parseTime(raw);
  if (!d) return "";
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function seriesOf(id: number): Sample[] {
  return samples.value.filter((s) => Number(s.server_id) === id);
}

function sparkPoints(id: number): string {
  const list = seriesOf(id);
  if (!list.length) return "";
  const w = 300;
  const h = 56;
  const max = Math.max(1, ...list.map((s) => Number(s.players) || 0));
  if (list.length === 1) {
    const y = h - (Number(list[0].players) / max) * (h - 6) - 3;
    return `0,${y} ${w},${y}`;
  }
  return list
    .map((s, i) => {
      const x = (i / (list.length - 1)) * w;
      const y = h - ((Number(s.players) || 0) / max) * (h - 6) - 3;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

function sparkArea(id: number): string {
  const points = sparkPoints(id);
  if (!points) return "";
  return `0,56 ${points} 300,56`;
}

function sampleMax(id: number): number {
  return Math.max(1, ...seriesOf(id).map((s) => Number(s.players) || 0));
}

function sampleAvg(id: number): string {
  const list = seriesOf(id);
  if (!list.length) return "—";
  const sum = list.reduce((acc, s) => acc + (Number(s.players) || 0), 0);
  return (sum / list.length).toFixed(1);
}

function sampleUptime(id: number): string {
  const list = seriesOf(id);
  if (!list.length) return "—";
  const online = list.filter((s) => s.status === "online").length;
  return `${Math.round((online / list.length) * 100)}%`;
}

function seriesRange(id: number): string {
  const list = seriesOf(id);
  if (list.length < 2) return "";
  return `${clock(list[0].created_at)} – ${clock(list[list.length - 1].created_at)}`;
}

function skin(name: string): string {
  return `https://mc-heads.net/avatar/${encodeURIComponent(name)}/40`;
}

function onSkinError(name: string) {
  const next = new Set(failedNames.value);
  next.add(name);
  failedNames.value = next;
}

function initial(name: string): string {
  return name.slice(0, 1).toUpperCase();
}

async function load(silent = false) {
  if (!silent) refreshing.value = true;
  error.value = "";
  try {
    const [list, history] = await Promise.all([
      api<ServerRow[]>("/monitor/status"),
      api<{ hours: number; samples: Sample[] }>("/monitor/history?hours=24"),
    ]);
    servers.value = Array.isArray(list) ? list : [];
    samples.value = history?.samples || [];
    updatedAt.value = new Date();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "服务器状态加载失败";
    if (servers.value === null) servers.value = [];
  } finally {
    refreshing.value = false;
  }
}

async function copyAddress(s: ServerRow) {
  const text = `${s.host}:${s.port}`;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
  copied.value = s.id;
  window.setTimeout(() => {
    if (copied.value === s.id) copied.value = 0;
  }, 1600);
}

function startTimer() {
  timer = window.setInterval(() => {
    if (document.visibilityState === "visible") void load(true);
  }, 60000);
}

const onVisible = () => {
  if (document.visibilityState === "visible") void load(true);
};

onMounted(() => {
  void load();
  startTimer();
  document.addEventListener("visibilitychange", onVisible);
});

onBeforeUnmount(() => {
  if (timer) window.clearInterval(timer);
  document.removeEventListener("visibilitychange", onVisible);
});
</script>

<template>
  <section class="status-page">
    <div class="container-mc">
      <header class="status-head">
        <div>
          <p class="status-eyebrow">SERVER STATUS</p>
          <h1 class="status-title">服务器状态</h1>
          <p class="status-sub">主服在线情况、玩家名单与最近 24 小时人数趋势，每分钟自动刷新。</p>
        </div>
        <div class="status-actions">
          <span v-if="updatedAt" class="status-time">更新于 {{ updatedAt.toLocaleTimeString("zh-CN", { hour12: false }) }}</span>
          <button type="button" class="status-refresh" :disabled="refreshing" @click="load()">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
              <path d="M20 11a8 8 0 1 0-2.3 6.3" stroke-linecap="round" />
              <path d="M20 5v6h-6" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
            {{ refreshing ? "刷新中" : "刷新" }}
          </button>
        </div>
      </header>

      <div class="status-summary">
        <div class="summary-cell">
          <span class="summary-label">当前在线</span>
          <span class="summary-value">{{ totalOnline }}<small>/ {{ playerTotal }}</small></span>
        </div>
        <div class="summary-cell">
          <span class="summary-label">在线服务器</span>
          <span class="summary-value">{{ onlineCount }}<small>/ {{ servers?.length ?? 0 }}</small></span>
        </div>
        <div class="summary-cell">
          <span class="summary-label">采样区间</span>
          <span class="summary-value summary-value--text">最近 24 小时</span>
        </div>
      </div>

      <p v-if="error" class="status-error">{{ error }}</p>

      <div v-if="servers === null" class="status-grid" aria-hidden="true">
        <div v-for="i in 2" :key="i" class="status-card status-card--skeleton">
          <span />
          <span />
          <span />
        </div>
      </div>

      <div v-else-if="!servers.length" class="status-empty">
        <p>还没有添加服务器。管理员可以在后台「服务器监控」里添加。</p>
      </div>

      <div v-else class="status-grid">
        <article v-for="s in servers" :key="s.id" class="status-card">
          <header class="card-head">
            <div class="card-title-wrap">
              <span :class="['dot', s.status === 'online' ? 'dot--on' : 'dot--off']" aria-hidden="true" />
              <div class="min-w-0">
                <h2 class="card-title">{{ s.server_name }}</h2>
                <button type="button" class="card-address" :title="`复制 ${s.host}:${s.port}`" @click="copyAddress(s)">
                  {{ s.host }}:{{ s.port }}
                  <span v-if="copied === s.id" class="copied">已复制</span>
                </button>
              </div>
            </div>
            <span :class="['card-state', s.status === 'online' ? 'card-state--on' : 'card-state--off']">
              {{ s.status === "online" ? "在线" : "离线" }}
            </span>
          </header>

          <div class="card-numbers">
            <div class="num">
              <span class="num-label">玩家</span>
              <span class="num-value">{{ s.players_online }}<small>/ {{ s.max_players || "—" }}</small></span>
            </div>
            <div class="num">
              <span class="num-label">版本</span>
              <span class="num-value num-value--text">{{ s.version || "未知" }}</span>
            </div>
            <div class="num">
              <span class="num-label">上次巡检</span>
              <span class="num-value num-value--text">{{ relTime(s.last_check) }}</span>
            </div>
          </div>

          <p v-if="s.motd" class="card-motd">{{ s.motd }}</p>

          <div class="trend">
            <div class="trend-head">
              <span class="trend-title">24 小时在线趋势</span>
              <span class="trend-range">{{ seriesRange(s.id) || "数据积累中" }}</span>
            </div>
            <svg v-if="seriesOf(s.id).length" class="trend-svg" viewBox="0 0 300 56" preserveAspectRatio="none" role="img" :aria-label="`${s.server_name} 最近 24 小时在线人数趋势`">
              <polygon :points="sparkArea(s.id)" class="trend-area" />
              <polyline :points="sparkPoints(s.id)" class="trend-line" />
            </svg>
            <div v-else class="trend-empty">开始巡检后会自动积累趋势数据</div>
            <div v-if="seriesOf(s.id).length" class="trend-stats">
              <span>峰值 {{ sampleMax(s.id) }}</span>
              <span>平均 {{ sampleAvg(s.id) }}</span>
              <span>在线率 {{ sampleUptime(s.id) }}</span>
            </div>
          </div>

          <div class="players">
            <p class="players-title">在线玩家</p>
            <div v-if="s.players && s.players.length" class="players-list">
              <span v-for="name in s.players" :key="name" class="player">
                <span class="player-avatar" aria-hidden="true">
                  <img
                    v-if="!failedNames.has(name)"
                    :src="skin(name)"
                    :alt="name"
                    width="20"
                    height="20"
                    loading="lazy"
                    referrerpolicy="no-referrer"
                    @error="onSkinError(name)"
                  />
                  <span v-else>{{ initial(name) }}</span>
                </span>
                <span class="player-name">{{ name }}</span>
              </span>
            </div>
            <p v-else-if="s.status === 'online'" class="players-hint">
              服务器未开放 query 查询，暂时只能显示人数。
            </p>
            <p v-else class="players-hint">服务器离线。</p>
          </div>
        </article>
      </div>
    </div>
  </section>
</template>

<style scoped>
.status-page {
  min-height: 100vh;
  padding: clamp(88px, 12vw, 128px) 0 clamp(48px, 8vw, 80px);
  background: #0b1220;
  color: #fff;
}

.status-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
}

.status-eyebrow {
  margin: 0;
  font-size: 10px;
  letter-spacing: 0.22em;
  color: rgba(110, 231, 183, 0.65);
}

.status-title {
  margin: 8px 0 0;
  font-size: clamp(1.8rem, 4vw, 2.5rem);
  font-weight: 800;
  letter-spacing: -0.02em;
  text-wrap: balance;
}

.status-sub {
  margin: 8px 0 0;
  max-width: 560px;
  font-size: 13px;
  line-height: 1.7;
  color: rgba(255, 255, 255, 0.45);
  text-wrap: balance;
}

.status-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

.status-time {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.3);
  font-variant-numeric: tabular-nums;
}

.status-refresh {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 14px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.05);
  color: rgba(255, 255, 255, 0.75);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 140ms ease-out, color 140ms ease-out;
}
.status-refresh svg {
  width: 14px;
  height: 14px;
}
.status-refresh:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.1);
  color: #fff;
}
.status-refresh:disabled {
  opacity: 0.5;
  cursor: wait;
}

.status-summary {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 1px;
  margin-top: 24px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.1);
  overflow: hidden;
}
.summary-cell {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 16px 20px;
  background: #0f1726;
}
.summary-label {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.35);
}
.summary-value {
  font-size: 24px;
  font-weight: 800;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
  color: #6ee7b7;
}
.summary-value small {
  margin-left: 4px;
  font-size: 12px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.3);
}
.summary-value--text {
  font-size: 15px;
  font-weight: 700;
  color: rgba(255, 255, 255, 0.75);
}

.status-error {
  margin: 16px 0 0;
  padding: 10px 14px;
  border: 1px solid rgba(244, 63, 94, 0.3);
  border-radius: 10px;
  background: rgba(244, 63, 94, 0.08);
  color: #fda4af;
  font-size: 12px;
}

.status-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 380px), 1fr));
  gap: 16px;
  margin-top: 16px;
}

.status-card {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: clamp(16px, 2.4vw, 24px);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.04);
  backdrop-filter: blur(12px);
}

.card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.card-title-wrap {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
}
.dot {
  width: 8px;
  height: 8px;
  margin-top: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}
.dot--on {
  background: #10b981;
  box-shadow: 0 0 0 4px rgba(16, 185, 129, 0.12);
}
.dot--off {
  background: rgba(255, 255, 255, 0.25);
}
.card-title {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  letter-spacing: -0.01em;
}
.card-address {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-top: 2px;
  padding: 0;
  border: 0;
  background: transparent;
  color: rgba(255, 255, 255, 0.35);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  cursor: pointer;
}
.card-address:hover {
  color: rgba(255, 255, 255, 0.65);
}
.copied {
  color: #6ee7b7;
  font-family: inherit;
}
.card-state {
  flex-shrink: 0;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 700;
}
.card-state--on {
  background: rgba(16, 185, 129, 0.14);
  color: #6ee7b7;
}
.card-state--off {
  background: rgba(255, 255, 255, 0.06);
  color: rgba(255, 255, 255, 0.35);
}

.card-numbers {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  padding: 12px 16px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.04);
}
.num {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.num-label {
  font-size: 10px;
  color: rgba(255, 255, 255, 0.3);
}
.num-value {
  font-size: 20px;
  font-weight: 800;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
  color: #fff;
}
.num-value small {
  margin-left: 2px;
  font-size: 11px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.3);
}
.num-value--text {
  font-size: 13px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.7);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.card-motd {
  margin: 0;
  padding: 10px 12px;
  border-left: 2px solid rgba(16, 185, 129, 0.4);
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.03);
  color: rgba(255, 255, 255, 0.6);
  font-size: 12px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.trend {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.trend-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}
.trend-title {
  font-size: 11px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.45);
}
.trend-range {
  font-size: 10px;
  color: rgba(255, 255, 255, 0.25);
  font-variant-numeric: tabular-nums;
}
.trend-svg {
  width: 100%;
  height: 56px;
  overflow: visible;
}
.trend-area {
  fill: rgba(16, 185, 129, 0.12);
}
.trend-line {
  fill: none;
  stroke: #10b981;
  stroke-width: 1.6;
  stroke-linejoin: round;
  stroke-linecap: round;
  vector-effect: non-scaling-stroke;
}
.trend-empty {
  padding: 14px 0;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.03);
  color: rgba(255, 255, 255, 0.3);
  font-size: 11px;
  text-align: center;
}
.trend-peak {
  align-self: flex-end;
  font-size: 10px;
  color: rgba(255, 255, 255, 0.25);
  font-variant-numeric: tabular-nums;
}
.trend-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  font-size: 10px;
  color: rgba(255, 255, 255, 0.3);
  font-variant-numeric: tabular-nums;
}

.players {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.players-title {
  margin: 0;
  font-size: 11px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.45);
}
.players-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.player {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 8px 3px 3px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.04);
}
.player-avatar {
  display: inline-grid;
  width: 20px;
  height: 20px;
  place-items: center;
  overflow: hidden;
  border-radius: 50%;
  background: rgba(16, 185, 129, 0.16);
  color: #6ee7b7;
  font-size: 10px;
  font-weight: 700;
}
.player-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  image-rendering: pixelated;
}
.player-name {
  max-width: 140px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11px;
  color: rgba(255, 255, 255, 0.7);
}
.players-hint {
  margin: 0;
  font-size: 11px;
  color: rgba(255, 255, 255, 0.3);
}

.status-empty {
  margin-top: 24px;
  padding: 48px 24px;
  border: 1px dashed rgba(255, 255, 255, 0.12);
  border-radius: 16px;
  color: rgba(255, 255, 255, 0.35);
  font-size: 13px;
  text-align: center;
}

.status-card--skeleton {
  min-height: 280px;
  gap: 12px;
}
.status-card--skeleton span {
  display: block;
  height: 16px;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.05);
  animation: status-pulse 1.4s ease-in-out infinite;
}
.status-card--skeleton span:nth-child(2) {
  width: 70%;
}
.status-card--skeleton span:nth-child(3) {
  width: 45%;
}
@keyframes status-pulse {
  0%,
  100% {
    opacity: 0.5;
  }
  50% {
    opacity: 1;
  }
}

@media (max-width: 640px) {
  .status-head {
    align-items: flex-start;
  }
  .status-actions {
    width: 100%;
    justify-content: space-between;
  }
  .card-numbers {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (prefers-reduced-motion: reduce) {
  .status-refresh {
    transition: none;
  }
  .status-card--skeleton span {
    animation: none;
  }
}
</style>
