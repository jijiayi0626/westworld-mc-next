<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import { api } from "@/lib/api";
import { Avatar, CARD, EmptyState, Spinner, relTime } from "./shared";

interface NotificationItem {
  id: number;
  type: "reply" | "like";
  post_id: number;
  reply_id: number;
  actor_id: number;
  actor_name: string;
  actor_avatar: string;
  content: string;
  read: number;
  created_at: string;
}

const emit = defineEmits<{
  (e: "open-post", id: number): void;
  (e: "read"): void;
}>();

const items = ref<NotificationItem[] | null>(null);
const error = ref("");
let alive = true;

onMounted(() => {
  api<{ items: NotificationItem[]; unread: number }>("/forum/notifications?limit=30")
    .then(async (data) => {
      if (!alive) return;
      items.value = data.items;
      if (data.unread > 0) {
        await api("/forum/notifications/read", { method: "POST", body: JSON.stringify({}) }).catch(() => undefined);
        if (alive) {
          items.value = items.value ? items.value.map((n) => ({ ...n, read: 1 })) : items.value;
          emit("read");
        }
      }
    })
    .catch((e) => {
      if (alive) {
        items.value = [];
        error.value = e instanceof Error ? e.message : "通知加载失败";
      }
    });
});

onBeforeUnmount(() => {
  alive = false;
});

function openNotification(n: NotificationItem) {
  if (!n.read) {
    void api("/forum/notifications/read", {
      method: "POST",
      body: JSON.stringify({ id: n.id }),
    }).catch(() => undefined);
  }
  emit("open-post", n.post_id);
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div>
      <h2 class="text-xl font-extrabold tracking-tight text-white">通知</h2>
      <p class="mt-1 text-xs text-white/40">收到的评论与点赞提醒</p>
    </div>

    <p v-if="error" class="text-xs text-rose-300/80">{{ error }}</p>

    <Spinner v-if="items === null" />
    <EmptyState v-else-if="items.length === 0" title="暂时没有通知" desc="别人评论或点赞你的帖子后，会在这里提醒你。" />
    <div v-else class="flex flex-col gap-3 stagger-list">
      <button
        v-for="n in items"
        :key="n.id"
        :class="`${CARD} flex w-full items-start gap-3 p-4 text-left transition hover:border-emerald-400/25 hover:bg-white/[0.06]`"
        @click="openNotification(n)"
      >
        <Avatar :src="n.actor_avatar" :name="n.actor_name" :size="34" />
        <div class="min-w-0 flex-1">
          <p class="text-xs text-white/65">
            <span class="font-semibold text-white/85">{{ n.actor_name }}</span>
            {{ n.type === "like" ? " 赞了你的帖子" : " 评论了你的帖子" }}
          </p>
          <p v-if="n.content && n.type === 'reply'" class="mt-1 line-clamp-1 text-[11px] text-white/35">“{{ n.content }}”</p>
          <p class="mt-1 text-[10px] text-white/25">{{ relTime(n.created_at) }}</p>
        </div>
        <span v-if="!n.read" class="mt-1 h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
      </button>
    </div>
  </div>
</template>
