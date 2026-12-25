<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { api } from "@/lib/api";
import { Btn, Card, Empty, PageHeader, fmtTime, StatusBadge } from "@/components/ui";

interface Notification {
  id: number;
  type: string;
  title: string;
  content: string;
  is_read: number;
  created_at: string;
}

const list = ref<Notification[] | null>(null);
const error = ref("");

async function load() {
  try {
    list.value = await api<Notification[]>("/user/notifications");
  } catch (e) {
    error.value = e instanceof Error ? e.message : "加载失败";
    if (list.value === null) list.value = [];
  }
}

onMounted(() => {
  void load();
});

async function markRead(id?: number) {
  try {
    await api("/user/notifications/read", {
      method: "POST",
      body: id ? JSON.stringify({ id }) : undefined,
    });
    await load();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "操作失败";
  }
}

const unread = computed(() => list.value?.filter((n) => !n.is_read).length ?? 0);
</script>

<template>
  <div>
    <PageHeader title="通知中心" desc="系统公告、工单与申请动态">
      <template #right>
        <Btn v-if="unread > 0" variant="ghost" @click="markRead()">全部已读（{{ unread }}）</Btn>
      </template>
    </PageHeader>

    <Card>
      <div v-if="error" class="mb-3 text-red-600 text-[0.85rem]">{{ error }}</div>
      <Empty v-if="list === null" text="加载中..." />
      <Empty v-else-if="list.length === 0" text="暂无通知" />
      <div v-else class="flex flex-col divide-y divide-slate-100 stagger-list">
        <div
          v-for="n in list"
          :key="n.id"
          class="py-4"
          :class="!n.is_read ? 'bg-emerald-50/60 -mx-4 px-4 rounded-[8px]' : ''"
        >
          <div class="flex items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <StatusBadge :status="n.type" />
              <span class="text-slate-800 font-medium truncate" :class="!n.is_read ? 'font-semibold' : ''">{{ n.title }}</span>
              <span v-if="!n.is_read" class="w-2 h-2 rounded-full bg-emerald-500 flex-shrink-0" />
            </div>
            <div class="flex items-center gap-3 flex-shrink-0">
              <span class="text-[0.75rem] text-slate-500 tabular-nums">{{ fmtTime(n.created_at) }}</span>
              <button
                v-if="!n.is_read"
                type="button"
                class="text-[0.75rem] text-emerald-600 hover:text-emerald-700 hover:underline cursor-pointer"
                @click="markRead(n.id)"
              >
                标为已读
              </button>
            </div>
          </div>
          <div v-if="n.content" class="mt-2 text-[0.85rem] text-slate-500 whitespace-pre-wrap pl-1">{{ n.content }}</div>
        </div>
      </div>
    </Card>
  </div>
</template>
