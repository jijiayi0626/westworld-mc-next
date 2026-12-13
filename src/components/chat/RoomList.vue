<script setup lang="ts">
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import type { RoomSummary } from "@/components/community/shared";
import ChatAvatar from "./ChatAvatar.vue";

const props = withDefaults(
  defineProps<{
    rooms: RoomSummary[] | null;
    activeId: number;
    loading?: boolean;
    title?: string;
    showHead?: boolean;
    actionHref?: string | null;
  }>(),
  { loading: false, title: "聊天", showHead: true, actionHref: "/forum?view=friends" },
);

const emit = defineEmits<{ (e: "select", room: RoomSummary): void }>();

const WEEK = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/** 会话列表右上角时间，按微信规则降级：今天时刻 → 昨天 → 星期X → 月日 → 年月日 */
function listTime(raw: string | null): string {
  if (!raw) return "";
  const d = new Date(raw.replace(" ", "T") + "Z");
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const diffDays = Math.floor((startOfToday - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86400000);
  if (diffDays <= 1) return "昨天";
  if (diffDays < 7) return WEEK[d.getDay()];
  if (d.getFullYear() === now.getFullYear()) return `${d.getMonth() + 1}月${d.getDate()}日`;
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}

function preview(room: RoomSummary): string {
  if (room.last_text) {
    if (room.kind === "dm") return room.last_text;
    return room.last_user ? `${room.last_user}：${room.last_text}` : room.last_text;
  }
  if (room.last_image) return "[图片]";
  return "还没有消息";
}

const q = ref("");

const ordered = computed(() => {
  const keyword = q.value.trim().toLowerCase();
  const list = [...(props.rooms ?? [])].filter((room) =>
    keyword
      ? room.display_name.toLowerCase().includes(keyword) || preview(room).toLowerCase().includes(keyword)
      : true,
  );
  return list.sort((a, b) => {
    if (a.kind === "community" && b.kind !== "community") return -1;
    if (b.kind === "community" && a.kind !== "community") return 1;
    const ta = a.last_at ? new Date(a.last_at.replace(" ", "T") + "Z").getTime() : 0;
    const tb = b.last_at ? new Date(b.last_at.replace(" ", "T") + "Z").getTime() : 0;
    return tb - ta;
  });
});

function kindLabel(room: RoomSummary): string {
  if (room.kind === "community") return "社区";
  if (room.kind === "group") return "群聊";
  return "";
}
</script>

<template>
  <div class="rl">
    <div v-if="showHead" class="rl__head">
      <h2 class="rl__title">{{ title }}</h2>
      <span class="rl__count">{{ ordered.length }}</span>
      <RouterLink v-if="actionHref" :to="actionHref" class="rl__action" aria-label="添加好友或发起新会话" title="添加好友">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
          <circle cx="10" cy="8" r="3.2" />
          <path d="M4 19a6 6 0 0 1 12 0" stroke-linecap="round" />
          <path d="M18 8v6M15 11h6" stroke-linecap="round" />
        </svg>
      </RouterLink>
    </div>

    <div class="rl__search">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
        <circle cx="11" cy="11" r="6" />
        <path d="m20 20-4.2-4.2" stroke-linecap="round" />
      </svg>
      <input v-model="q" type="search" placeholder="搜索会话" aria-label="搜索会话" />
    </div>

    <div v-if="rooms === null || loading" class="rl__skeleton" aria-hidden="true">
      <div v-for="i in 5" :key="i" class="rl__skeleton-row">
        <span class="rl__skeleton-avatar" />
        <span class="rl__skeleton-lines">
          <span />
          <span />
        </span>
      </div>
    </div>

    <p v-else-if="!ordered.length" class="rl__empty">
      {{ q.trim() ? "没有匹配的会话" : "还没有会话。先去社区添加好友，或者进入社区群。" }}
    </p>

    <div v-else class="rl__list" role="list">
      <button
        v-for="room in ordered"
        :key="room.id"
        type="button"
        role="listitem"
        :class="['rl__item', room.id === activeId ? 'rl__item--active' : '']"
        @click="emit('select', room)"
      >
        <span class="rl__avatar">
          <ChatAvatar :src="room.display_avatar" :name="room.display_name" :size="40" />
          <span v-if="room.unread > 0" class="rl__badge">{{ room.unread > 99 ? "99+" : room.unread }}</span>
        </span>

        <span class="rl__main">
          <span class="rl__row">
            <span class="rl__name">{{ room.display_name }}</span>
            <span v-if="kindLabel(room)" class="rl__kind">{{ kindLabel(room) }}</span>
            <span class="rl__time">{{ listTime(room.last_at) }}</span>
          </span>
          <span class="rl__preview">{{ preview(room) }}</span>
        </span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.rl {
  display: flex;
  min-height: 0;
  flex-direction: column;
  border-right: 1px solid var(--border, #e2e8f0);
  background: var(--bg-secondary, #fff);
  color: var(--text-primary, #0f172a);
}

.rl__head {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 64px;
  flex-shrink: 0;
  padding: 0 16px;
  border-bottom: 1px solid var(--border, #e2e8f0);
}
.rl__title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.01em;
}
.rl__count {
  font-size: 12px;
  color: var(--text-muted, #94a3b8);
  font-variant-numeric: tabular-nums;
}
.rl__action {
  display: inline-flex;
  width: 28px;
  height: 28px;
  margin-left: auto;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  color: var(--text-muted, #94a3b8);
  transition: background-color 120ms ease-out, color 120ms ease-out;
}
.rl__action svg {
  width: 16px;
  height: 16px;
}
.rl__action:hover {
  background: var(--bg-card-hover, #f8fafc);
  color: var(--text-primary, #0f172a);
}

.rl__search {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
  margin: 8px 12px;
  padding: 0 8px;
  height: 32px;
  border-radius: 8px;
  background: var(--bg-input, #f8fafc);
  color: var(--text-muted, #94a3b8);
  transition: box-shadow 120ms ease-out;
}
.rl__search:focus-within {
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--green, #10b981) 16%, transparent);
}
.rl__search svg {
  width: 15px;
  height: 15px;
  flex-shrink: 0;
}
.rl__search input {
  width: 100%;
  min-width: 0;
  border: 0;
  background: transparent;
  color: var(--text-primary, #0f172a);
  font-size: 13px;
  outline: none;
}
.rl__search input::placeholder {
  color: var(--text-muted, #94a3b8);
}

.rl__list {
  min-height: 0;
  flex: 1;
  overflow-y: auto;
  padding: 4px 0 8px;
}

.rl__item {
  position: relative;
  display: flex;
  width: 100%;
  align-items: center;
  gap: 12px;
  padding: 8px 16px;
  border: 0;
  background: transparent;
  text-align: left;
  cursor: pointer;
  transition: background-color 120ms ease-out;
}
.rl__item::after {
  content: "";
  position: absolute;
  left: 68px;
  right: 0;
  bottom: 0;
  height: 1px;
  background: color-mix(in srgb, var(--border, #e2e8f0) 70%, transparent);
}
.rl__item:last-child::after {
  display: none;
}
.rl__item:hover {
  background: var(--bg-card-hover, #f8fafc);
}
.rl__item--active {
  background: color-mix(in srgb, var(--green, #10b981) 9%, transparent);
}

.rl__avatar {
  position: relative;
  flex-shrink: 0;
}
.rl__badge {
  position: absolute;
  top: -4px;
  right: -6px;
  min-width: 18px;
  height: 18px;
  padding: 0 4px;
  border-radius: 8px;
  background: #10b981;
  color: #fff;
  font-size: 11px;
  font-weight: 600;
  line-height: 18px;
  text-align: center;
  font-variant-numeric: tabular-nums;
}

.rl__main {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 4px;
}
.rl__row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.rl__name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 14px;
  font-weight: 500;
  color: var(--text-primary, #0f172a);
}
.rl__kind {
  flex-shrink: 0;
  font-size: 11px;
  color: var(--text-muted, #94a3b8);
}
.rl__time {
  margin-left: auto;
  flex-shrink: 0;
  font-size: 11px;
  color: var(--text-muted, #94a3b8);
  font-variant-numeric: tabular-nums;
}
.rl__preview {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  color: var(--text-secondary, #475569);
}

.rl__empty {
  margin: 0;
  padding: 48px 24px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-muted, #94a3b8);
  text-align: center;
  text-wrap: balance;
}

.rl__skeleton {
  padding: 8px 0;
}
.rl__skeleton-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 16px;
}
.rl__skeleton-avatar {
  width: 40px;
  height: 40px;
  flex-shrink: 0;
  border-radius: 12px;
  background: var(--bg-primary, #f1f5f9);
  animation: rl-pulse 1.4s ease-in-out infinite;
}
.rl__skeleton-lines {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 8px;
}
.rl__skeleton-lines span {
  height: 10px;
  border-radius: 8px;
  background: var(--bg-primary, #f1f5f9);
  animation: rl-pulse 1.4s ease-in-out infinite;
}
.rl__skeleton-lines span:last-child {
  width: 60%;
  animation-delay: 60ms;
}
@keyframes rl-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.55; }
}

@media (max-width: 480px) {
  .rl__head {
    height: 56px;
    padding: 0 12px;
  }
  .rl__item {
    padding: 8px 12px;
  }
  .rl__item::after {
    left: 60px;
  }
  .rl__search {
    margin: 8px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rl__item {
    transition: none;
  }
  .rl__skeleton-avatar,
  .rl__skeleton-lines span {
    animation: none;
  }
}
</style>
