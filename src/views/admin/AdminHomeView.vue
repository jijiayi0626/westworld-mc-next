<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { RouterLink } from "vue-router";
import { api } from "@/lib/api";

interface Stats {
  users: number;
  today_users: number;
  today_applications: number;
  pending_applications: number;
  approved_unsynced: number;
  need_info_applications: number;
  open_tickets: number;
  pending_orders: number;
  new_messages: number;
}

interface HealthItem {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
}

interface Health {
  all_ok: boolean;
  checked_at: string;
  items: HealthItem[];
}

/** 未配置 / 预留 / 可选项属于正常态，不按异常标红 */
function isOptionalDetail(detail: string) {
  return /未配置|预留|可选/.test(detail);
}

const stats = ref<Stats | null>(null);
const error = ref("");
const health = ref<Health | null>(null);
const healthBusy = ref(false);

async function loadHealth() {
  healthBusy.value = true;
  try {
    health.value = await api<Health>("/admin/health");
  } catch {
    health.value = null;
  } finally {
    healthBusy.value = false;
  }
}

onMounted(() => {
  api<Stats>("/admin/stats")
    .then((v) => (stats.value = v))
    .catch((e) => (error.value = e instanceof Error ? e.message : "加载失败"));
  void loadHealth();
});

// 统计卡片（深浅模式自适应：tone 映射到 admin.css 的 .stat-card.sc-*）
const statCards = computed(() => [
  { label: "今日新增注册", value: stats.value?.today_users, tone: "green", href: "/admin/users" },
  { label: "今日新增申请", value: stats.value?.today_applications, tone: "green", href: "/admin/applications" },
  { label: "待审核申请", value: stats.value?.pending_applications, tone: "amber", href: "/admin/applications" },
  { label: "已通过未同步", value: stats.value?.approved_unsynced, tone: "blue", href: "/admin/applications" },
]);

// 功能卡片（图5：申请审核 / 白名单同步 / 待跟进 / 待处理工单）
const actionCards = computed(() => [
  {
    title: "申请审核",
    desc: "优先处理待审核申请，降低玩家等待时间。",
    num: stats.value?.pending_applications,
    btn: "去审核",
    href: "/admin/applications",
    tone: "blue",
  },
  {
    title: "白名单同步",
    desc: "已通过但未同步的申请需要复制命令到服务器执行。",
    num: stats.value?.approved_unsynced,
    btn: "去同步",
    href: "/admin/applications",
    tone: "amber",
  },
  {
    title: "待跟进申请",
    desc: "已要求补充信息的申请。适合定期复查或通知提醒。",
    num: stats.value?.need_info_applications,
    btn: "查看申请",
    href: "/admin/applications",
    tone: "purple",
  },
  {
    title: "待处理工单",
    desc: "玩家反馈、举报、申诉和建议需要及时回复。",
    num: stats.value?.open_tickets,
    btn: "处理工单",
    href: "/admin/tickets",
    tone: "rose",
  },
]);

// 只把真正异常计为待处理；未配置 / 预留 / 可选不计入
const healthPending = computed(() =>
  health.value ? health.value.items.filter((i) => !i.ok && !isOptionalDetail(i.detail)).length : 0,
);

function isOptional(i: HealthItem) {
  return !i.ok && isOptionalDetail(i.detail);
}

function isAbnormal(i: HealthItem) {
  return !i.ok && !isOptional(i);
}

const quickLinks: [string, string][] = [
  ["公告与论坛", "/admin/forum"],
  ["内容管理", "/admin/content"],
  ["服务器监控", "/admin/monitor"],
  ["AI 用量", "/admin/ai"],
  ["商城管理", "/admin/shop"],
  ["操作日志", "/admin/oplogs"],
  ["网站设置", "/admin/settings/basic"],
  ["返回前台", "/"],
];
</script>

<template>
  <div class="px-6 py-6">
    <div class="flex items-center justify-between mb-6">
      <h1 class="text-[1.35rem] font-bold text-slate-900">后台首页</h1>
    </div>

    <div v-if="error" class="mb-4 px-4 py-3 rounded-[12px] bg-red-50 border border-red-200 text-red-600 text-[0.88rem]">{{ error }}</div>

    <!-- 运营待办概览 -->
    <div class="stat-card sc-blue rounded-[12px] px-4 py-3 mb-6 text-[0.92rem] font-semibold">
      运营待办概览
    </div>

    <!-- 统计卡片区 -->
    <div class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
      <RouterLink
        v-for="c in statCards"
        :key="c.label"
        :to="c.href"
        :class="`stat-card block rounded-[16px] p-4 transition-all hover:shadow-md hover:-translate-y-0.5 sc-${c.tone}`"
      >
        <div class="text-[0.82rem] font-medium">{{ c.label }}</div>
        <div class="text-[2rem] font-extrabold mt-1">{{ c.value ?? "—" }}</div>
      </RouterLink>
    </div>

    <!-- 系统健康自检：自动发现不可用组件，可折叠（默认展开） -->
    <details
      open
      class="admin-health bg-white border border-slate-200 rounded-[16px] mb-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
    >
      <summary class="flex items-center justify-between gap-3 p-6">
        <div class="flex items-center gap-3">
          <h3 class="text-[1.02rem] font-bold text-slate-900">系统健康</h3>
          <span
            v-if="health"
            :class="`px-2 py-1 rounded-full text-[0.72rem] font-medium ${healthPending === 0 ? 'bg-emerald-50 text-emerald-600 border border-emerald-200' : 'bg-red-50 text-red-600 border border-red-200'}`"
          >
            {{ healthPending === 0 ? "全部正常" : `${healthPending} 项待处理` }}
          </span>
        </div>
        <div class="flex items-center gap-3">
          <button
            type="button"
            :disabled="healthBusy"
            class="px-3 py-2 rounded-[8px] bg-slate-50 border border-slate-200 text-slate-600 text-[0.8rem] hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
            @click.prevent.stop="loadHealth"
          >
            {{ healthBusy ? "检测中..." : "重新检测" }}
          </button>
          <svg class="admin-health-chevron" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </div>
      </summary>
      <div class="px-6 pb-6">
        <p v-if="health === null" class="text-slate-400 text-[0.88rem]">{{ healthBusy ? "自动检测中..." : "健康状态加载失败" }}</p>
        <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-3">
          <div v-for="i in health.items" :key="i.id" class="flex items-start gap-3">
            <span :class="`mt-[7px] w-2 h-2 rounded-full shrink-0 ${i.ok ? 'bg-emerald-500' : isAbnormal(i) ? 'bg-red-500' : 'bg-slate-400'}`" />
            <div class="min-w-0">
              <div :class="`text-[0.88rem] font-medium ${i.ok ? 'text-slate-700' : isAbnormal(i) ? 'text-red-600' : 'text-slate-600'}`">{{ i.label }}</div>
              <div :class="`text-[0.78rem] mt-1 leading-relaxed ${i.ok ? 'text-slate-400' : isAbnormal(i) ? 'text-red-500' : 'text-slate-500'}`">{{ i.detail }}</div>
            </div>
          </div>
        </div>
      </div>
    </details>

    <!-- 功能卡片区 -->
    <div class="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
      <div v-for="c in actionCards" :key="c.title" class="bg-white border border-slate-200 rounded-[16px] p-6 flex items-center justify-between gap-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        <div>
          <h3 class="text-[1.02rem] font-bold text-slate-900">{{ c.title }}</h3>
          <p class="text-[0.85rem] text-slate-500 mt-2 leading-relaxed">{{ c.desc }}</p>
        </div>
        <div class="flex flex-col items-center gap-3 flex-shrink-0">
          <span class="text-[1.5rem] font-extrabold text-slate-800">{{ c.num ?? "0" }}</span>
          <RouterLink
            :to="c.href"
            :class="`stat-btn sc-${c.tone} px-4 py-2 rounded-[8px] text-[0.85rem] font-semibold transition-all`"
          >
            {{ c.btn }}
          </RouterLink>
        </div>
      </div>
    </div>

    <!-- 底部按钮区（图5：三个绿色按钮） -->
    <div class="flex flex-wrap gap-3">
      <RouterLink to="/admin/applications" class="px-6 py-3 rounded-[12px] bg-[color:var(--green,#10b981)] text-white text-[0.9rem] font-semibold transition-all hover:bg-[color:var(--green-dark,#059669)]">处理入服申请</RouterLink>
      <RouterLink to="/admin/messages" class="px-6 py-3 rounded-[12px] bg-[color:var(--green,#10b981)] text-white text-[0.9rem] font-semibold transition-all hover:bg-[color:var(--green-dark,#059669)]">查看消息通知</RouterLink>
      <RouterLink to="/admin/blacklist" class="px-6 py-3 rounded-[12px] bg-[color:var(--green,#10b981)] text-white text-[0.9rem] font-semibold transition-all hover:bg-[color:var(--green-dark,#059669)]">查看风险分析</RouterLink>
    </div>

    <!-- 快捷入口 -->
    <div class="mt-8 bg-white border border-slate-200 rounded-[16px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      <h3 class="text-[0.95rem] font-bold text-slate-900 mb-3">快捷入口</h3>
      <div class="flex flex-wrap gap-3 text-[0.88rem]">
        <RouterLink
          v-for="[label, href] in quickLinks"
          :key="href"
          :to="href"
          class="px-4 py-2 rounded-[8px] bg-slate-50 border border-slate-200 text-slate-600 hover:bg-slate-100 hover:border-slate-300 hover:text-slate-900 transition-colors"
        >
          {{ label }}
        </RouterLink>
      </div>
    </div>
  </div>
</template>
