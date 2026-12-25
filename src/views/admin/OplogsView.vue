<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { api } from "@/lib/api";
import { Badge, Empty, fmtTime } from "@/components/ui";

interface OpLog {
  id: number;
  action: string;
  target: string;
  detail: string;
  ip: string;
  created_at: string;
  operator: string | null;
}

const actionLabel: Record<string, { label: string; color: "gray" | "blue" | "yellow" | "red" | "green" }> = {
  user_update: { label: "用户变更", color: "yellow" },
  setting_update: { label: "设置变更", color: "blue" },
  blacklist_add: { label: "拉黑", color: "red" },
  blacklist_delete: { label: "移出黑名单", color: "gray" },
  whitelist_review: { label: "白名单审核", color: "green" },
  ticket_status: { label: "工单状态", color: "blue" },
  announce_create: { label: "新建公告", color: "green" },
  announce_update: { label: "更新公告", color: "blue" },
  announce_delete: { label: "删除公告", color: "red" },
  content_update: { label: "内容更新", color: "blue" },
  content_delete: { label: "内容删除", color: "red" },
  contact_reply: { label: "回复留言", color: "green" },
  shop_product_create: { label: "新增商品", color: "green" },
  shop_product_update: { label: "更新商品", color: "blue" },
  shop_product_delete: { label: "删除商品", color: "red" },
  shop_order_deliver: { label: "订单发货", color: "green" },
  rcon_command: { label: "RCON 命令", color: "red" },
};

const list = ref<OpLog[] | null>(null);
const error = ref("");
const keyword = ref("");
const actionFilter = ref("");

onMounted(() => {
  api<OpLog[]>("/admin/oplogs")
    .then((v) => (list.value = v))
    .catch((e) => {
      error.value = e instanceof Error ? e.message : "加载失败";
      if (list.value === null) list.value = [];
    });
});

const filtered = computed(() =>
  (list.value ?? []).filter((o) => {
    if (actionFilter.value && o.action !== actionFilter.value) return false;
    if (keyword.value && !`${o.operator ?? ""} ${o.target} ${o.detail} ${o.ip ?? ""}`.toLowerCase().includes(keyword.value.toLowerCase())) return false;
    return true;
  }),
);

function metaOf(action: string) {
  return actionLabel[action] || { label: action, color: "gray" as const };
}
</script>

<template>
  <div class="px-6 py-6">
    <h1 class="text-[1.35rem] font-bold text-slate-900 mb-6">行为日志</h1>

    <!-- 检索区（图9） -->
    <div class="bg-white border border-slate-200 rounded-[16px] p-4 mb-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      <div class="flex flex-wrap items-center gap-3">
        <input
          v-model="keyword"
          placeholder="搜索用户名 / 邮箱 / 游戏ID / IP / 详情..."
          class="flex-1 min-w-[220px] bg-slate-50 border border-slate-200 rounded-[12px] px-4 py-2 text-[0.9rem] text-slate-800 focus:outline-none focus:border-[#3b82f6] placeholder:text-slate-400"
        />
        <select
          v-model="actionFilter"
          class="bg-slate-50 border border-slate-200 rounded-[12px] px-3 py-2 text-[0.9rem] text-slate-700 focus:outline-none"
        >
          <option value="">全部行为</option>
          <option v-for="(v, k) in actionLabel" :key="k" :value="k">{{ v.label }}</option>
        </select>
        <button type="button" class="px-4 py-2 rounded-[12px] bg-[color:var(--green,#10b981)] text-white text-[0.88rem] font-semibold hover:bg-[color:var(--green-dark,#059669)] transition-colors">查询</button>
      </div>
    </div>

    <div class="bg-white border border-slate-200 rounded-[16px] shadow-[0_1px_2px_rgba(0,0,0,0.04)] overflow-hidden">
      <p v-if="error" class="text-red-500 text-sm px-6 pt-4">{{ error }}</p>
      <Empty v-if="list === null" text="加载中..." />
      <Empty v-else-if="filtered.length === 0" text="暂无日志" />
      <div v-else class="overflow-x-auto">
        <table class="w-full text-[0.88rem]">
          <thead>
            <tr class="text-left text-slate-500 text-[0.8rem] bg-slate-50 border-b border-slate-200">
              <th class="py-3 px-4">时间</th>
              <th class="py-3 px-4">用户</th>
              <th class="py-3 px-4">行为</th>
              <th class="py-3 px-4">详情</th>
              <th class="py-3 px-4">IP</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-for="o in filtered" :key="o.id" class="hover:bg-slate-50">
              <td class="py-3 px-4 text-slate-500">{{ fmtTime(o.created_at) }}</td>
              <td class="py-3 px-4 text-slate-800">{{ o.operator || "系统" }}</td>
              <td class="py-3 px-4"><Badge :color="metaOf(o.action).color">{{ metaOf(o.action).label }}</Badge></td>
              <td class="py-3 px-4 text-slate-500 max-w-[260px] truncate">{{ o.detail || o.target }}</td>
              <td class="py-3 px-4 font-mono text-[0.8rem] text-slate-500">{{ o.ip || "-" }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>
