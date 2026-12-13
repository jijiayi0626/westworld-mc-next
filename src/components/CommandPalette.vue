<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { api } from "@/lib/api";

interface PostHit {
  id: number;
  title: string;
  board: string;
  author_name: string;
  created_at: string;
}

interface UserHit {
  id: number;
  username: string;
  avatar?: string;
  mc_username?: string;
}

interface Item {
  key: string;
  group: "页面" | "帖子" | "玩家" | "最近搜索";
  label: string;
  desc?: string;
  to?: string;
  query?: string;
  avatar?: string;
}

const PAGES: { label: string; to: string; desc: string }[] = [
  { label: "首页", to: "/", desc: "站点首页" },
  { label: "服务器状态", to: "/status", desc: "在线人数与趋势" },
  { label: "西域社区", to: "/forum", desc: "动态 · 消息 · 通知" },
  { label: "服务器配置", to: "/specs", desc: "硬件与网络" },
  { label: "新手指引", to: "/help", desc: "客户端下载与进入服务器" },
  { label: "服务器规则", to: "/rules", desc: "行为规范" },
  { label: "常见问题", to: "/faq", desc: "FAQ" },
  { label: "玩法特色", to: "/features", desc: "服务器玩法" },
  { label: "管理团队", to: "/team", desc: "成员名单" },
  { label: "服务器画廊", to: "/gallery", desc: "游戏截图" },
  { label: "联系我们", to: "/contact", desc: "反馈与工单" },
];

const RECENT_KEY = "ww:search:recent";
const router = useRouter();

const open = ref(false);
const q = ref("");
const loading = ref(false);
const posts = ref<PostHit[]>([]);
const users = ref<UserHit[]>([]);
const active = ref(0);
const inputRef = ref<HTMLInputElement | null>(null);
const recent = ref<string[]>([]);
let seq = 0;
let timer: number | undefined;

const items = computed<Item[]>(() => {
  const keyword = q.value.trim().toLowerCase();
  const pages: Item[] = PAGES.filter(
    (p) => !keyword || p.label.toLowerCase().includes(keyword) || p.desc.toLowerCase().includes(keyword),
  )
    .slice(0, keyword ? 4 : PAGES.length)
    .map((p) => ({ key: `page:${p.to}`, group: "页面", label: p.label, desc: p.desc, to: p.to }));

  if (!keyword) {
    const list: Item[] = pages;
    for (const r of recent.value.slice(0, 5)) {
      list.push({ key: `recent:${r}`, group: "最近搜索", label: r, query: r });
    }
    return list;
  }

  const postItems: Item[] = posts.value.map((p) => ({
    key: `post:${p.id}`,
    group: "帖子",
    label: p.title || "无标题",
    desc: `${p.author_name} · ${p.board}`,
    to: `/forum?post=${p.id}`,
  }));

  const userItems: Item[] = users.value.map((u) => ({
    key: `user:${u.id}`,
    group: "玩家",
    label: u.username,
    desc: u.mc_username ? `游戏名 ${u.mc_username}` : "社区成员",
    to: `/forum?user=${u.id}`,
    avatar: u.avatar,
  }));

  return [...pages, ...postItems, ...userItems];
});

function groups(): { name: Item["group"]; items: Item[] }[] {
  const order: Item["group"][] = ["页面", "帖子", "玩家", "最近搜索"];
  return order
    .map((name) => ({ name, items: items.value.filter((i) => i.group === name) }))
    .filter((g) => g.items.length > 0);
}

function indexOf(item: Item): number {
  return items.value.findIndex((i) => i.key === item.key);
}

function remember(text: string) {
  const value = text.trim();
  if (!value) return;
  const next = [value, ...recent.value.filter((r) => r !== value)].slice(0, 6);
  recent.value = next;
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    /* 隐私模式忽略 */
  }
}

function show() {
  if (open.value) return;
  open.value = true;
  q.value = "";
  posts.value = [];
  users.value = [];
  active.value = 0;
  document.body.style.overflow = "hidden";
  void nextTick(() => inputRef.value?.focus());
}

function hide() {
  open.value = false;
  document.body.style.overflow = "";
}

function choose(item: Item) {
  if (item.query) {
    q.value = item.query;
    return;
  }
  if (!item.to) return;
  remember(q.value);
  hide();
  router.push(item.to);
}

function onKeydown(e: KeyboardEvent) {
  if (!open.value) return;
  if (e.key === "Escape") {
    e.preventDefault();
    hide();
    return;
  }
  if (e.key === "ArrowDown") {
    e.preventDefault();
    active.value = items.value.length ? (active.value + 1) % items.value.length : 0;
    return;
  }
  if (e.key === "ArrowUp") {
    e.preventDefault();
    active.value = items.value.length ? (active.value - 1 + items.value.length) % items.value.length : 0;
    return;
  }
  if (e.key === "Enter") {
    const item = items.value[active.value];
    if (item) {
      e.preventDefault();
      choose(item);
    }
  }
}

async function search(keyword: string) {
  const id = ++seq;
  loading.value = true;
  try {
    const data = await api<{ posts: PostHit[]; users: UserHit[] }>(`/search?q=${encodeURIComponent(keyword)}`);
    if (id !== seq) return;
    posts.value = data.posts || [];
    users.value = data.users || [];
  } catch {
    if (id === seq) {
      posts.value = [];
      users.value = [];
    }
  } finally {
    if (id === seq) loading.value = false;
  }
}

watch(q, (value) => {
  active.value = 0;
  if (timer) window.clearTimeout(timer);
  const keyword = value.trim();
  if (!keyword) {
    seq += 1;
    posts.value = [];
    users.value = [];
    loading.value = false;
    return;
  }
  loading.value = true;
  timer = window.setTimeout(() => void search(keyword), 180);
});

watch(active, () => {
  void nextTick(() => {
    document.querySelector<HTMLElement>(".cmdk__item.is-active")?.scrollIntoView({ block: "nearest" });
  });
});

function onHotkey(e: KeyboardEvent) {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    open.value ? hide() : show();
  }
}

const onExternalOpen = () => show();

onMounted(() => {
  window.addEventListener("keydown", onHotkey);
  window.addEventListener("open-command-palette", onExternalOpen);
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    if (Array.isArray(list)) recent.value = list.map(String).slice(0, 6);
  } catch {
    recent.value = [];
  }
});

onBeforeUnmount(() => {
  window.removeEventListener("keydown", onHotkey);
  window.removeEventListener("open-command-palette", onExternalOpen);
  document.body.style.overflow = "";
});
</script>

<template>
  <Teleport to="body">
    <Transition name="cmdk">
      <div v-if="open" class="cmdk" @mousedown.self="hide">
        <div class="cmdk__panel" role="dialog" aria-modal="true" aria-label="全站搜索" @mousedown.stop>
          <div class="cmdk__bar">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
              <circle cx="11" cy="11" r="6" />
              <path d="m20 20-4.2-4.2" stroke-linecap="round" />
            </svg>
            <input
              ref="inputRef"
              v-model="q"
              type="search"
              class="cmdk__input"
              placeholder="搜索帖子、玩家或页面"
              aria-label="搜索帖子、玩家或页面"
              @keydown="onKeydown"
            />
            <span v-if="loading" class="cmdk__loading" aria-hidden="true" />
            <button v-else type="button" class="cmdk__esc" @click="hide">Esc</button>
          </div>

          <div class="cmdk__body">
            <p v-if="!items.length" class="cmdk__empty">
              {{ q.trim() ? "没有找到匹配的内容" : "输入关键词开始搜索" }}
            </p>

            <div v-for="group in groups()" :key="group.name" class="cmdk__group">
              <p class="cmdk__group-title">{{ group.name }}</p>
              <button
                v-for="item in group.items"
                :key="item.key"
                type="button"
                :class="['cmdk__item', indexOf(item) === active ? 'is-active' : '']"
                @mousemove="active = indexOf(item)"
                @click="choose(item)"
              >
                <span v-if="item.avatar !== undefined" class="cmdk__avatar">
                  <img v-if="item.avatar" :src="item.avatar" :alt="item.label" loading="lazy" />
                  <span v-else>{{ item.label.slice(0, 1).toUpperCase() }}</span>
                </span>
                <svg v-else-if="item.group === '帖子'" class="cmdk__glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
                  <path d="M5 5.5h14v13H9l-4 3z" stroke-linejoin="round" />
                </svg>
                <svg v-else class="cmdk__glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
                  <path d="M5 12h14M13 6l6 6-6 6" stroke-linecap="round" stroke-linejoin="round" />
                </svg>

                <span class="cmdk__text">
                  <span class="cmdk__label">{{ item.label }}</span>
                  <span v-if="item.desc" class="cmdk__desc">{{ item.desc }}</span>
                </span>
              </button>
            </div>
          </div>

          <div class="cmdk__foot">
            <span><kbd>↑</kbd><kbd>↓</kbd> 选择</span>
            <span><kbd>Enter</kbd> 打开</span>
            <span><kbd>Esc</kbd> 关闭</span>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.cmdk {
  position: fixed;
  inset: 0;
  z-index: 1200;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: clamp(56px, 12vh, 140px) 12px 24px;
  background: rgba(3, 7, 14, 0.62);
  backdrop-filter: blur(6px);
}

.cmdk__panel {
  display: flex;
  width: min(640px, 100%);
  max-height: min(70vh, 560px);
  flex-direction: column;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 16px;
  background: #0f1726;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.55);
}

.cmdk__bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}
.cmdk__bar svg {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  color: rgba(255, 255, 255, 0.35);
}
.cmdk__input {
  width: 100%;
  min-width: 0;
  border: 0;
  background: transparent;
  color: #fff;
  font-size: 15px;
  outline: none;
}
.cmdk__input::placeholder {
  color: rgba(255, 255, 255, 0.3);
}
.cmdk__esc {
  flex-shrink: 0;
  padding: 2px 6px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 6px;
  background: transparent;
  color: rgba(255, 255, 255, 0.35);
  font-size: 10px;
  cursor: pointer;
}
.cmdk__loading {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
  border: 2px solid rgba(255, 255, 255, 0.15);
  border-top-color: #34d399;
  border-radius: 50%;
  animation: cmdk-spin 0.7s linear infinite;
}

.cmdk__body {
  min-height: 0;
  flex: 1;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 8px;
}

.cmdk__group + .cmdk__group {
  margin-top: 4px;
}
.cmdk__group-title {
  margin: 8px 8px 4px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: rgba(255, 255, 255, 0.28);
}

.cmdk__item {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  text-align: left;
  cursor: pointer;
}
.cmdk__item.is-active {
  background: rgba(16, 185, 129, 0.12);
}

.cmdk__glyph {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  color: rgba(255, 255, 255, 0.3);
}
.cmdk__item.is-active .cmdk__glyph {
  color: #6ee7b7;
}

.cmdk__avatar {
  display: inline-grid;
  width: 26px;
  height: 26px;
  flex-shrink: 0;
  place-items: center;
  overflow: hidden;
  border-radius: 6px;
  background: rgba(16, 185, 129, 0.16);
  color: #6ee7b7;
  font-size: 11px;
  font-weight: 700;
}
.cmdk__avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.cmdk__text {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 1px;
}
.cmdk__label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.88);
}
.cmdk__desc {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11px;
  color: rgba(255, 255, 255, 0.32);
}

.cmdk__empty {
  margin: 0;
  padding: 40px 16px;
  color: rgba(255, 255, 255, 0.3);
  font-size: 12px;
  text-align: center;
}

.cmdk__foot {
  display: flex;
  flex-shrink: 0;
  gap: 16px;
  padding: 8px 14px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  color: rgba(255, 255, 255, 0.25);
  font-size: 10px;
}
.cmdk__foot kbd {
  margin-right: 3px;
  padding: 1px 4px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 4px;
  font-family: inherit;
  font-size: 9px;
}

.cmdk-enter-active,
.cmdk-leave-active {
  transition: opacity 160ms ease-out;
}
.cmdk-enter-active .cmdk__panel,
.cmdk-leave-active .cmdk__panel {
  transition: transform 180ms cubic-bezier(0.16, 1, 0.3, 1), opacity 160ms ease-out;
}
.cmdk-enter-from,
.cmdk-leave-to {
  opacity: 0;
}
.cmdk-enter-from .cmdk__panel,
.cmdk-leave-to .cmdk__panel {
  transform: translateY(-6px) scale(0.99);
  opacity: 0;
}

@keyframes cmdk-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 480px) {
  .cmdk__foot {
    display: none;
  }
  .cmdk__panel {
    max-height: 76vh;
  }
}

@media (prefers-reduced-motion: reduce) {
  .cmdk-enter-active,
  .cmdk-leave-active,
  .cmdk-enter-active .cmdk__panel,
  .cmdk-leave-active .cmdk__panel {
    transition: none;
  }
  .cmdk__loading {
    animation: none;
  }
}
</style>
