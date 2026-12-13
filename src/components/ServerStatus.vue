<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { RouterLink } from "vue-router";

interface GameServer {
  id: number;
  server_name: string;
  host: string;
  port: number;
  status: string; // online / offline
  version: string;
  players_online: number;
  max_players: number;
  players?: string[];
  last_check: string | null;
}

const props = withDefaults(
  defineProps<{
    className?: string;
    /** badge：导航栏小徽章；hero：Hero 区大胶囊；panel：亮色信息卡（用户中心） */
    variant?: "badge" | "hero" | "panel";
  }>(),
  { className: "", variant: "badge" },
);

const server = ref<GameServer | null>(null);
const failed = ref(false);

let cancelled = false;
let timer: ReturnType<typeof setInterval> | undefined;

async function load() {
  try {
    const res = await fetch("/api/monitor/status");
    const body = (await res.json()) as { code: number; data: GameServer[] | null };
    if (!cancelled) {
      if (body.code === 0 && Array.isArray(body.data) && body.data.length > 0) {
        server.value = body.data[0];
        failed.value = false;
      } else {
        failed.value = true;
      }
    }
  } catch {
    if (!cancelled) failed.value = true;
  }
}

onMounted(() => {
  void load();
  timer = setInterval(load, 60_000);
});

onBeforeUnmount(() => {
  cancelled = true;
  if (timer) clearInterval(timer);
});

const online = computed(() => server.value?.status === "online");
</script>

<template>
  <div
    v-if="props.variant === 'hero'"
    :class="[
      'server-status inline-flex items-center gap-2 bg-glass-bg backdrop-blur-glass border border-glass-border px-4 py-2 rounded-2xl mb-6 text-[0.9rem] text-white',
      props.className,
    ]"
  >
    <span
      :class="[
        'status-dot w-2.5 h-2.5 rounded-full',
        failed || !server ? 'bg-slate-400' : online ? 'bg-emerald-400' : 'bg-slate-500',
      ]"
    />
    <span class="status-text">
      <template v-if="failed">服务器状态暂不可用</template>
      <template v-else-if="!server">正在获取服务器状态...</template>
      <template v-else-if="online">
        服务器在线:
        <span class="text-rainbow-fast font-bold">{{ server?.players_online ?? 0 }}</span>
        玩家{{ server?.max_players ? ` / ${server.max_players}` : "" }}
      </template>
      <template v-else>服务器离线</template>
    </span>
  </div>

  <div
    v-else-if="props.variant === 'panel'"
    :class="['rounded-2xl border border-slate-200 p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)]', props.className]"
  >
    <div class="flex items-center justify-between mb-3">
      <h4 class="text-[1.05rem] font-bold text-slate-800">服务器状态</h4>
      <span
        :class="[
          'inline-flex items-center gap-2 text-[0.78rem] font-semibold px-2 py-1 rounded-lg',
          failed ? 'bg-slate-100 text-slate-500' : online ? 'bg-emerald-50 text-accent-emerald' : 'bg-slate-100 text-slate-600',
        ]"
      >
        <span
          :class="[
            'w-1.5 h-1.5 rounded-full',
            failed ? 'bg-slate-400' : online ? 'bg-emerald-500' : 'bg-red-500',
          ]"
        />
        {{ failed ? "状态未知" : online ? "在线" : "离线" }}
      </span>
    </div>
    <dl v-if="server" class="flex flex-col gap-2 text-[0.9rem]">
      <div class="flex items-center justify-between">
        <dt class="text-slate-500">服务器</dt>
        <dd class="text-slate-700 font-semibold">{{ server.server_name }}</dd>
      </div>
      <div class="flex items-center justify-between">
        <dt class="text-slate-500">地址</dt>
        <dd class="font-mono text-[0.82rem] text-slate-700">
          {{ server.host }}:{{ server.port }}
        </dd>
      </div>
      <div class="flex items-center justify-between">
        <dt class="text-slate-500">在线人数</dt>
        <dd class="text-slate-700 font-semibold">
          {{ server.players_online }}{{ server.max_players ? ` / ${server.max_players}` : "" }}
        </dd>
      </div>
      <div v-if="server.version" class="flex items-center justify-between">
        <dt class="text-slate-500">版本</dt>
        <dd class="text-slate-700">{{ server.version }}</dd>
      </div>
      <div v-if="server.players && server.players.length" class="flex flex-col gap-1">
        <dt class="text-slate-500">在线玩家</dt>
        <dd class="flex flex-wrap gap-1">
          <span
            v-for="name in server.players"
            :key="name"
            class="rounded-md bg-slate-100 px-2 py-0.5 text-[0.78rem] text-slate-600"
          >
            {{ name }}
          </span>
        </dd>
      </div>
      <p v-else-if="online" class="text-[0.75rem] leading-relaxed text-slate-400">
        服务器未开放 query 查询，暂时只能显示在线人数。
      </p>
    </dl>
    <p v-else class="text-[0.85rem] text-slate-400">加载中...</p>
    <RouterLink
      v-if="server"
      to="/status"
      class="mt-3 inline-flex items-center gap-1 text-[0.78rem] font-semibold text-emerald-600 transition-colors hover:text-emerald-500"
    >
      查看完整状态与趋势
      <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
        <path d="m9 18 6-6-6-6" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </RouterLink>
  </div>

  <span
    v-else
    :class="[
      'server-status-badge inline-flex items-center gap-2 text-[0.78rem] font-semibold text-white/90 bg-white/5 border border-white/10 rounded-lg px-2 py-1',
      props.className,
    ]"
    :title="server ? `${server.server_name} ${server.host}:${server.port}${server.players?.length ? ` · 在线：${server.players.join('、')}` : ''}` : '服务器状态'"
  >
    <span
      :class="[
        'status-dot w-1.5 h-1.5 rounded-full',
        failed ? 'bg-slate-400' : online ? 'bg-emerald-400' : 'bg-slate-500',
      ]"
    />
    {{ failed ? "状态未知" : !server ? "获取中..." : online ? `${server?.players_online ?? 0} 人在线` : "离线" }}
  </span>
</template>
