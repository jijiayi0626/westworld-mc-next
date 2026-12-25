<script setup lang="ts">
import { onMounted, ref } from "vue";
import { api } from "@/lib/api";
import { Card, Empty, PageHeader, fmtTime } from "@/components/ui";

interface Log {
  id: number;
  action: string;
  ip: string;
  ua: string;
  detail: string;
  created_at: string;
}

const actionLabel: Record<string, string> = {
  register: "注册",
  login: "登录",
  logout: "登出",
  forgot_password: "找回密码",
  reset_password: "重置密码",
  change_password: "修改密码",
  bind_microsoft: "绑定微软",
  unbind_microsoft: "解绑微软",
  bind_game_name: "绑定游戏名",
};

const list = ref<Log[] | null>(null);
const error = ref("");

async function load() {
  try {
    list.value = await api<Log[]>("/user/logs");
  } catch (e) {
    error.value = e instanceof Error ? e.message : "加载失败";
    if (list.value === null) list.value = [];
  }
}

onMounted(() => {
  void load();
});
</script>

<template>
  <div>
    <PageHeader title="操作日志" desc="账号最近 50 条操作记录" />

    <Card>
      <div v-if="error" class="mb-3 text-red-600 text-[0.85rem]">{{ error }}</div>
      <Empty v-if="list === null" text="加载中..." />
      <Empty v-else-if="list.length === 0" text="暂无操作记录" />
      <div v-else class="overflow-x-auto">
        <table class="w-full text-left text-[0.88rem]">
          <thead>
            <tr class="text-slate-500 text-[0.78rem] border-b border-slate-200">
              <th class="py-3 pr-3 font-medium">时间</th>
              <th class="py-3 pr-3 font-medium">操作</th>
              <th class="py-3 pr-3 font-medium">详情</th>
              <th class="py-3 font-medium">IP</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-for="l in list" :key="l.id" class="text-slate-600">
              <td class="py-3 pr-3 whitespace-nowrap text-slate-500">{{ fmtTime(l.created_at) }}</td>
              <td class="py-3 pr-3 whitespace-nowrap">{{ actionLabel[l.action] || l.action }}</td>
              <td class="py-3 pr-3 text-slate-500">{{ l.detail || "-" }}</td>
              <td class="py-3 whitespace-nowrap font-mono text-[0.78rem] text-slate-500">{{ l.ip || "-" }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </Card>
  </div>
</template>
