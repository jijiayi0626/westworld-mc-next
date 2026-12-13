<script setup lang="ts">
import { computed, defineComponent, h, nextTick, ref, watch, type PropType } from "vue";
import type { Me } from "@/stores/auth";
import type { ChatMessage } from "@/components/community/shared";
import ChatAvatar from "./ChatAvatar.vue";
import ChatDialog from "./ChatDialog.vue";
import { useChatRoom, type ChatTimelineItem } from "./useChatRoom";

const props = withDefaults(
  defineProps<{
    roomId: number;
    me: Me;
    fallbackName?: string;
    theme?: "light" | "dark";
    onBack?: () => void;
  }>(),
  { fallbackName: "", theme: "light", onBack: undefined },
);

const emit = defineEmits<{ (e: "room-exit"): void }>();

const c = useChatRoom({
  roomId: () => props.roomId,
  me: () => props.me,
  fallbackName: () => props.fallbackName,
});

const {
  loaded,
  messages,
  error,
  text,
  sending,
  uploading,
  panelOpen,
  aliasOpen,
  aliasDraft,
  remarkDraft,
  settingsOpen,
  nameDraft,
  noticeDraft,
  qqGroup,
  replyTarget,
  mentionOpen,
  menuOpen,
  searchQ,
  searchResults,
  searching,
  memberBusy,
  listRef,
  room,
  kind,
  myRole,
  privileged,
  canEditRoom,
  title,
  members,
  mentionNames,
  mentionCandidates,
  subtitle,
  timeline,
  canChangeRole,
  canRemove,
  canInvite,
  sendText,
  sendImage,
  recall,
  saveAlias,
  openSettings,
  applyQqGroupAvatar,
  saveSettings,
  dissolveRoom,
  changeAvatar,
  leaveRoom,
  setRole,
  removeMember,
  searchUsers,
  addMember,
  scrollToMessage,
  beginQuote,
  insertMention,  openImage,
  onScroll,
  scrollToBottom,
} = c;

const fileRef = ref<HTMLInputElement | null>(null);
const avatarRef = ref<HTMLInputElement | null>(null);
const composerRef = ref<HTMLTextAreaElement | null>(null);

/** 把 @昵称 渲染成绿色高亮；仅对会话成员昵称生效 */
const MentionText = defineComponent({
  name: "ChatMentionText",
  props: {
    content: { type: String, required: true },
    names: { type: Object as PropType<Set<string>>, required: true },
    mentionedMe: { type: Boolean, default: false },
  },
  setup(p) {
    return () => {
      const parts = p.content.split(/(@[^\s@，。,.!?！？]{1,20})/g);
      return parts.map((part, i) => {
        if (part.startsWith("@") && p.names.has(part.slice(1))) {
          return h("span", { key: i, class: p.mentionedMe ? "cr-mention cr-mention--me" : "cr-mention" }, part);
        }
        return h("span", { key: i }, part);
      });
    };
  },
});

function onAvatarChange(e: Event) {
  const input = e.target as HTMLInputElement;
  const f = input.files?.[0];
  if (f) void changeAvatar(f);
  input.value = "";
}

function onFileChange(e: Event) {
  const input = e.target as HTMLInputElement;
  const f = input.files?.[0];
  if (f) void sendImage(f);
  input.value = "";
}

function onQqInput(e: Event) {
  qqGroup.value = (e.target as HTMLInputElement).value.replace(/\D/g, "").slice(0, 12);
}

/** 输入框随内容增高，最多 112px 后滚动 */
function autoGrow(e: Event) {
  const el = e.target as HTMLTextAreaElement;
  el.style.height = "auto";
  el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
}

/** 引用指定消息：模板只拿到扁平条目，这里按 id 找回原消息 */
function quoteById(id?: number) {
  if (!id) return;
  const target = messages.value.find((m) => m.id === id);
  if (target) beginQuote(target);
}

const actionItem = ref<ChatTimelineItem | null>(null);
let pressTimer: number | undefined;
let pressX = 0;
let pressY = 0;

function openActions(item: ChatTimelineItem) {
  if (!item.id) return;
  actionItem.value = item;
}
function closeActions() {
  actionItem.value = null;
}
function quoteAction() {
  quoteById(actionItem.value?.id);
  closeActions();
}
function copyAction() {
  const content = actionItem.value?.content;
  if (content) void navigator.clipboard?.writeText(content).catch(() => {});
  closeActions();
}
function recallAction() {
  void recall(actionItem.value?.id);
  closeActions();
}

/** 触屏长按：桌面的悬浮操作在手机上改为长按菜单 */
function pressStart(e: PointerEvent, item: ChatTimelineItem) {
  if (e.pointerType === "mouse") return;
  pressX = e.clientX;
  pressY = e.clientY;
  window.clearTimeout(pressTimer);
  pressTimer = window.setTimeout(() => openActions(item), 420);
}
function pressMove(e: PointerEvent) {
  if (Math.abs(e.clientX - pressX) > 10 || Math.abs(e.clientY - pressY) > 10) pressCancel();
}
function pressCancel() {
  window.clearTimeout(pressTimer);
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    void sendText().then(() => nextTick(() => resizeComposer()));
  }
}

function resizeComposer() {
  const el = composerRef.value;
  if (!el) return;
  el.style.height = "auto";
  el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
}

watch(
  () => props.roomId,
  () => nextTick(() => resizeComposer()),
);

async function exitRoom(kindOfExit: "leave" | "dissolve") {
  const ok = kindOfExit === "leave" ? await leaveRoom() : await dissolveRoom();
  if (!ok) return;
  panelOpen.value = false;
  settingsOpen.value = false;
  emit("room-exit");
  props.onBack?.();
}

const rootClass = computed(() => (props.theme === "dark" ? "cr cr--dark" : "cr"));
</script>

<template>
  <section :class="rootClass">
    <header class="cr-head">
      <button v-if="onBack" type="button" class="cr-icon-btn" aria-label="返回" @click="onBack?.()">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
          <path d="m15 18-6-6 6-6" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>

      <ChatAvatar :src="room?.display_avatar" :name="title" :size="40" />

      <div class="cr-head__text">
        <div class="cr-head__title-row">
          <h2 class="cr-head__title">{{ title }}</h2>
          <span v-if="myRole !== 'member'" class="cr-head__role">{{ myRole === "owner" ? "群主" : "管理员" }}</span>
        </div>
        <p class="cr-head__sub">{{ subtitle }}</p>
      </div>

      <div class="cr-head__actions">
        <button
          v-if="kind !== 'dm'"
          type="button"
          class="cr-icon-btn"
          aria-label="查看成员"
          @click="panelOpen = true"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <circle cx="9" cy="8" r="3.2" />
            <path d="M3.5 19a5.5 5.5 0 0 1 11 0" stroke-linecap="round" />
            <path d="M16 5.5a3 3 0 0 1 0 5.6M17.5 14.4A4.5 4.5 0 0 1 21 18.6" stroke-linecap="round" />
          </svg>
        </button>

        <div class="cr-menu-wrap">
          <button
            type="button"
            class="cr-icon-btn"
            aria-label="更多操作"
            :aria-expanded="menuOpen"
            @click="menuOpen = !menuOpen"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <circle cx="5" cy="12" r="1.6" />
              <circle cx="12" cy="12" r="1.6" />
              <circle cx="19" cy="12" r="1.6" />
            </svg>
          </button>

          <template v-if="menuOpen">
            <div class="cr-menu-mask" @click="menuOpen = false" />
            <div class="cr-menu" role="menu">
              <button
                v-if="kind !== 'dm'"
                type="button"
                class="cr-menu__item"
                @click="menuOpen = false; panelOpen = true"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                  <circle cx="9" cy="8" r="3.2" />
                  <path d="M3.5 19a5.5 5.5 0 0 1 11 0" stroke-linecap="round" />
                  <path d="M16 5.5a3 3 0 0 1 0 5.6M17.5 14.4A4.5 4.5 0 0 1 21 18.6" stroke-linecap="round" />
                </svg>
                <span>查看成员</span>
              </button>
              <button
                type="button"
                class="cr-menu__item"
                @click="menuOpen = false; aliasOpen = true"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                  <path d="M4 7h16M4 12h10M4 17h7" stroke-linecap="round" />
                </svg>
                <span>{{ kind === "dm" ? "设置对方备注" : "我的群昵称 / 群备注" }}</span>
              </button>
              <button
                v-if="canEditRoom"
                type="button"
                class="cr-menu__item"
                @click="menuOpen = false; openSettings()"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                  <circle cx="12" cy="12" r="3" />
                  <path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6" stroke-linecap="round" />
                </svg>
                <span>群资料与公告</span>
              </button>
              <button
                v-if="canEditRoom"
                type="button"
                class="cr-menu__item"
                :disabled="uploading"
                @click="menuOpen = false; avatarRef?.click()"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                  <rect x="3" y="4.5" width="18" height="15" rx="2.5" />
                  <circle cx="8.5" cy="9.5" r="1.4" />
                  <path d="m20.5 15.5-4.6-4.6L5 21" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
                <span>更换群头像</span>
              </button>
              <div v-if="(kind !== 'dm' && kind !== 'community' && myRole !== 'owner') || (kind === 'group' && myRole === 'owner')" class="cr-menu__split" />
              <button
                v-if="kind !== 'dm' && kind !== 'community' && myRole !== 'owner'"
                type="button"
                class="cr-menu__item cr-menu__item--danger"
                @click="menuOpen = false; exitRoom('leave')"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                  <path d="M14 5H6a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h8" stroke-linecap="round" />
                  <path d="m17 9 3 3-3 3M20 12h-8" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
                <span>退出群聊</span>
              </button>
              <button
                v-if="kind === 'group' && myRole === 'owner'"
                type="button"
                class="cr-menu__item cr-menu__item--danger"
                @click="menuOpen = false; exitRoom('dissolve')"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                  <path d="M5 7h14M9 7V5h6v2M7 7l1 12h8l1-12" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
                <span>解散群聊</span>
              </button>
            </div>
          </template>
        </div>
      </div>
    </header>

    <p v-if="room?.notice" class="cr-notice">{{ room.notice }}</p>

    <p v-if="error" class="cr-alert">{{ error }}</p>

    <div ref="listRef" class="cr-body" @scroll="onScroll">
      <div v-if="!loaded" class="cr-skeleton" aria-hidden="true">
        <div v-for="i in 3" :key="i" class="cr-skeleton__row">
          <span class="cr-skeleton__avatar" />
          <span class="cr-skeleton__bubble" />
        </div>
      </div>

      <div v-else-if="!timeline.length" class="cr-empty">
        <ChatAvatar :src="room?.display_avatar" :name="title" :size="56" />
        <p class="cr-empty__title">{{ title }}</p>
        <p class="cr-empty__desc">
          {{ kind === "dm" ? "还没有聊天记录，发第一条消息开始对话。" : "还没有消息，来这里说第一句。" }}
        </p>
      </div>

      <template v-else>
        <template v-for="item in timeline" :key="item.key">
          <p v-if="item.divider" class="cr-time">{{ item.divider }}</p>

          <p v-else-if="item.unread" class="cr-unread">以下是新消息</p>

          <div v-else-if="item.recalled" class="cr-recall">{{ item.recalled }}</div>

          <div v-else :data-mid="item.id" :class="['cr-msg', item.mine ? 'cr-msg--mine' : '']">
            <ChatAvatar :src="item.avatar" :name="item.username" :size="40" />

            <div class="cr-msg__main">
              <div v-if="!item.mine && kind !== 'dm'" class="cr-msg__meta">
                <span class="cr-msg__name">{{ item.username }}</span>
                <span v-if="item.role === 'admin' || item.role === 'owner'" class="cr-msg__tag">
                  {{ item.role === "owner" ? "群主" : "管理员" }}
                </span>
              </div>

              <div
                :class="['cr-bubble', item.imageUrl ? 'cr-bubble--media' : '']"
                @pointerdown="pressStart($event, item)"
                @pointermove="pressMove"
                @pointerup="pressCancel"
                @pointercancel="pressCancel"
                @pointerleave="pressCancel"
                @contextmenu.prevent="openActions(item)"
              >
                <button
                  v-if="item.replyToId"
                  type="button"
                  class="cr-quote"
                  @click="scrollToMessage(item.replyToId)"
                >
                  <span class="cr-quote__name">{{ item.replyToName }}</span>
                  <span class="cr-quote__text">{{ item.replyToText || "[消息]" }}</span>
                </button>

                <img
                  v-if="item.imageUrl"
                  :src="item.imageUrl"
                  alt="聊天图片"
                  class="cr-image"
                  loading="lazy"
                  decoding="async"
                  @click="openImage(item.imageUrl)"
                />
                <p v-else class="cr-text">
                  <MentionText
                    :content="item.content || ''"
                    :names="mentionNames"
                    :mentioned-me="!!item.mentionedMe"
                  />
                </p>
              </div>

              <div class="cr-msg__actions">
                <button type="button" class="cr-link" @click="quoteById(item.id)">引用</button>
                <button
                  v-if="item.canRecall"
                  type="button"
                  class="cr-link cr-link--danger"
                  @click="recall(item.id)"
                >
                  撤回
                </button>
              </div>
            </div>
          </div>
        </template>
      </template>
    </div>

    <div class="cr-compose">
      <div v-if="replyTarget" class="cr-reply">
        <div class="cr-reply__text">
          <span>回复 {{ replyTarget.username }}</span>
          <p>{{ replyTarget.content || "[图片]" }}</p>
        </div>
        <button type="button" class="cr-icon-btn cr-icon-btn--sm" aria-label="取消引用" @click="replyTarget = null">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <path d="M18 6 6 18M6 6l12 12" stroke-linecap="round" />
          </svg>
        </button>
      </div>

      <div v-if="mentionOpen" class="cr-mentions">
        <p class="cr-mentions__label">选择要 @ 的成员</p>
        <p v-if="mentionCandidates.length === 0" class="cr-mentions__empty">暂无可提及的成员</p>
        <button
          v-for="m in mentionCandidates"
          :key="m.user_id"
          type="button"
          class="cr-mentions__item"
          @click="insertMention(m)"
        >
          <ChatAvatar :src="m.avatar" :name="m.alias || m.username" :size="24" />
          <span>{{ m.alias || m.username }}</span>
        </button>
      </div>

      <div class="cr-bar">
        <input
          ref="fileRef"
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          class="cr-hidden"
          @change="onFileChange"
        />
        <input
          ref="avatarRef"
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          class="cr-hidden"
          @change="onAvatarChange"
        />

        <button type="button" class="cr-icon-btn" aria-label="发送图片" :disabled="uploading" @click="fileRef?.click()">
          <span v-if="uploading" class="cr-spin" />
          <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <rect x="3" y="4.5" width="18" height="15" rx="2.5" />
            <circle cx="8.5" cy="9.5" r="1.4" />
            <path d="m20.5 15.5-4.6-4.6L5 21" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>

        <button
          type="button"
          :class="['cr-icon-btn', mentionOpen ? 'cr-icon-btn--on' : '']"
          aria-label="提及成员"
          @click="mentionOpen = !mentionOpen"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <circle cx="12" cy="12" r="4" />
            <path d="M16 8v6a3 3 0 0 0 5-2 9 9 0 1 0-3.5 7.1" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>

        <textarea
          ref="composerRef"
          v-model="text"
          class="cr-input"
          rows="1"
          maxlength="400"
          placeholder="输入消息"
          title="Enter 发送，Shift + Enter 换行"
          @input="autoGrow"
          @keydown="onKeydown"
        />

        <button type="button" class="cr-send" :disabled="sending || !text.trim()" @click="sendText()">
          {{ sending ? "发送中" : "发送" }}
        </button>
      </div>
    </div>

    <ChatDialog
      :open="aliasOpen"
      :theme="theme"
      :title="kind === 'dm' ? '设置对方备注' : '群昵称与群备注'"
      :on-close="() => (aliasOpen = false)"
    >
      <div class="cr-form">
        <label v-if="kind === 'dm'" class="cr-field">
          <span class="cr-field__label">对方备注</span>
          <input v-model="aliasDraft" class="cr-field__input" maxlength="20" placeholder="最多 20 个字" />
          <span class="cr-field__hint">只对你显示，留空恢复原名</span>
        </label>
        <template v-else>
          <label class="cr-field">
            <span class="cr-field__label">我的群昵称</span>
            <input v-model="aliasDraft" class="cr-field__input" maxlength="20" placeholder="留空显示原名" />
            <span class="cr-field__hint">群里其他成员看到的昵称</span>
          </label>
          <label class="cr-field">
            <span class="cr-field__label">群备注</span>
            <input v-model="remarkDraft" class="cr-field__input" maxlength="20" placeholder="留空显示原群名" />
            <span class="cr-field__hint">只对你显示的群名称，不影响其他成员</span>
          </label>
        </template>
        <div class="cr-form__actions">
          <button type="button" class="cr-btn" @click="aliasOpen = false">取消</button>
          <button type="button" class="cr-btn cr-btn--primary" @click="saveAlias()">保存</button>
        </div>
      </div>
    </ChatDialog>

    <ChatDialog
      :open="settingsOpen"
      :theme="theme"
      title="群资料"
      :on-close="() => (settingsOpen = false)"
    >
      <div class="cr-form">
        <label class="cr-field">
          <span class="cr-field__label">群名称</span>
          <input v-model="nameDraft" class="cr-field__input" maxlength="30" placeholder="2-30 个字" />
        </label>
        <label class="cr-field">
          <span class="cr-field__label">群公告</span>
          <textarea v-model="noticeDraft" class="cr-field__textarea" maxlength="200" placeholder="群规、活动通知等" />
          <span class="cr-field__hint">所有成员可见</span>
        </label>
        <label class="cr-field">
          <span class="cr-field__label">QQ 群号</span>
          <div class="cr-field__row">
            <input
              :value="qqGroup"
              class="cr-field__input"
              placeholder="例如 838177210"
              inputmode="numeric"
              @input="onQqInput"
            />
            <button type="button" class="cr-btn" :disabled="uploading" @click="applyQqGroupAvatar()">
              {{ uploading ? "设置中" : "使用群头像" }}
            </button>
          </div>
          <span class="cr-field__hint">填写后自动使用该群的高清群头像</span>
        </label>
        <div class="cr-form__actions">
          <button type="button" class="cr-btn" @click="settingsOpen = false">取消</button>
          <button type="button" class="cr-btn cr-btn--primary" @click="saveSettings()">保存</button>
        </div>
        <div v-if="kind === 'group' && (myRole === 'owner' || me.role === 'admin')" class="cr-form__danger">
          <p>解散后群消息与成员关系会被删除，且无法恢复。</p>
          <button type="button" class="cr-btn cr-btn--danger" @click="exitRoom('dissolve')">解散群聊</button>
        </div>
      </div>
    </ChatDialog>

    <ChatDialog
      :open="panelOpen"
      :theme="theme"
      :title="`成员（${members.length}）`"
      :on-close="() => (panelOpen = false)"
    >
      <div class="cr-form">
        <div v-if="kind === 'group' && privileged" class="cr-invite">
          <p class="cr-invite__label">邀请好友加入</p>
          <div class="cr-field__row">
            <input v-model="searchQ" class="cr-field__input" placeholder="搜索玩家名称" />
            <button type="button" class="cr-btn" :disabled="searching" @click="searchUsers()">
              {{ searching ? "搜索中" : "搜索" }}
            </button>
          </div>
          <div v-if="searchResults.length" class="cr-invite__list">
            <div v-for="u in searchResults" :key="u.id" class="cr-invite__row">
              <ChatAvatar :src="u.avatar" :name="u.username" :size="28" />
              <span class="cr-invite__name">{{ u.username }}</span>
              <button
                type="button"
                class="cr-link"
                :disabled="memberBusy === u.id || !canInvite(u)"
                :title="canInvite(u) ? undefined : '只能邀请已成为好友的玩家'"
                @click="addMember(u.id)"
              >
                {{ canInvite(u) ? "邀请" : "仅好友" }}
              </button>
            </div>
          </div>
        </div>

        <div class="cr-members">
          <div v-for="m in members" :key="m.user_id" class="cr-member">
            <ChatAvatar :src="m.avatar" :name="m.alias || m.username" :size="32" />
            <div class="cr-member__text">
              <div class="cr-member__name-row">
                <span class="cr-member__name">{{ m.alias || m.username }}</span>
                <span v-if="m.role === 'owner'" class="cr-member__role">群主</span>
                <span v-else-if="m.role === 'admin'" class="cr-member__role">管理员</span>
                <span v-if="m.user_id === me.id" class="cr-member__self">我</span>
              </div>
              <p class="cr-member__desc">
                {{ m.presence?.online ? "在线" : "离线" }}{{ m.alias ? ` · 原名 ${m.username}` : "" }}
              </p>
            </div>
            <button
              v-if="canChangeRole(m)"
              type="button"
              class="cr-link"
              :disabled="memberBusy === m.user_id"
              @click="setRole(m.user_id, m.role === 'admin' ? 'member' : 'admin')"
            >
              {{ m.role === "admin" ? "取消管理" : "设为管理员" }}
            </button>
            <button
              v-if="canRemove(m)"
              type="button"
              class="cr-link cr-link--danger"
              :disabled="memberBusy === m.user_id"
              @click="removeMember(m.user_id)"
            >
              移出
            </button>
          </div>
        </div>
      </div>
    </ChatDialog>
    <Teleport to="body">
      <Transition name="cr-sheet">
        <div
          v-if="actionItem"
          :class="['cr-sheet', theme === 'dark' ? 'cr-sheet--dark' : 'cr-sheet--light']"
          @click.self="closeActions()"
        >
          <div class="cr-sheet__panel">
            <button type="button" class="cr-sheet__item" @click="quoteAction()">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                <path d="M9 7H5v6h4l-2 4M19 7h-4v6h4l-2 4" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <span>引用</span>
            </button>
            <button v-if="actionItem.content" type="button" class="cr-sheet__item" @click="copyAction()">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                <rect x="9" y="9" width="11" height="11" rx="2" />
                <path d="M15 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3" stroke-linecap="round" />
              </svg>
              <span>复制</span>
            </button>
            <button
              v-if="actionItem.canRecall"
              type="button"
              class="cr-sheet__item cr-sheet__item--danger"
              @click="recallAction()"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                <path d="M9 14 4 9l5-5" stroke-linecap="round" stroke-linejoin="round" />
                <path d="M4 9h9a6 6 0 0 1 0 12h-2" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <span>撤回</span>
            </button>
          </div>
          <div class="cr-sheet__panel">
            <button type="button" class="cr-sheet__item cr-sheet__item--cancel" @click="closeActions()">取消</button>
          </div>
        </div>
      </Transition>
    </Teleport>
  </section>
</template>

<style scoped>
.cr {
  --cr-bg: var(--bg-secondary, #ffffff);
  --cr-bg-soft: var(--bg-subtle, #f8fafc);
  --cr-bg-sunken: var(--bg-primary, #f1f5f9);
  --cr-border: var(--border, #e2e8f0);
  --cr-text: var(--text-primary, #0f172a);
  --cr-text-2: var(--text-secondary, #475569);
  --cr-text-3: var(--text-muted, #94a3b8);
  --cr-green: var(--green, #10b981);
  --cr-green-ink: var(--green-text, #047857);
  --cr-danger: var(--red, #ef4444);
  --cr-bubble-mine: color-mix(in srgb, var(--cr-green) 14%, var(--cr-bg));
  --cr-bubble-mine-border: color-mix(in srgb, var(--cr-green) 26%, transparent);
  --cr-bubble-other: var(--cr-bg-sunken);
  --cr-bubble-other-border: var(--cr-border);
  --cr-bubble-mine-text: var(--cr-text);
  --cr-bubble-other-text: var(--cr-text);
  --cr-input-bg: var(--cr-bg-soft);
  display: flex;
  min-height: 0;
  flex-direction: column;
  background: var(--cr-bg);
  color: var(--cr-text);
}

.cr--dark {
  --cr-bg: transparent;
  --cr-bg-soft: rgba(255, 255, 255, 0.05);
  --cr-bg-sunken: rgba(255, 255, 255, 0.07);
  --cr-border: rgba(255, 255, 255, 0.1);
  --cr-text: rgba(255, 255, 255, 0.92);
  --cr-text-2: rgba(255, 255, 255, 0.6);
  --cr-text-3: rgba(255, 255, 255, 0.35);
  --cr-green: #10b981;
  --cr-green-ink: #6ee7b7;
  --cr-bubble-mine: rgba(16, 185, 129, 0.16);
  --cr-bubble-mine-border: rgba(16, 185, 129, 0.3);
  --cr-bubble-other: rgba(255, 255, 255, 0.07);
  --cr-bubble-other-border: rgba(255, 255, 255, 0.08);
  --cr-bubble-mine-text: #ecfdf5;
  --cr-bubble-other-text: rgba(255, 255, 255, 0.86);
  --cr-input-bg: rgba(255, 255, 255, 0.05);
}

.cr-head {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 64px;
  flex-shrink: 0;
  padding: 0 16px;
  border-bottom: 1px solid var(--cr-border);
}

.cr-head__text {
  min-width: 0;
  flex: 1;
}
.cr-head__title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.cr-head__title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.01em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-wrap: balance;
}
.cr-head__role {
  flex-shrink: 0;
  font-size: 11px;
  color: var(--cr-green-ink);
}
.cr-head__sub {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--cr-text-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.cr-head__actions {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.cr-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  flex-shrink: 0;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--cr-text-3);
  cursor: pointer;
  transition: background-color 120ms ease-out, color 120ms ease-out, transform 120ms ease-out;
}
.cr-icon-btn svg {
  width: 18px;
  height: 18px;
}
.cr-icon-btn--sm {
  width: 24px;
  height: 24px;
}
.cr-icon-btn--sm svg {
  width: 14px;
  height: 14px;
}
.cr-icon-btn:hover {
  background: var(--cr-bg-soft);
  color: var(--cr-text);
}
.cr-icon-btn:active {
  transform: scale(0.94);
}
.cr-icon-btn--on {
  background: color-mix(in srgb, var(--cr-green) 14%, transparent);
  color: var(--cr-green-ink);
}
.cr-icon-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.cr-menu-wrap {
  position: relative;
}
.cr-menu-mask {
  position: fixed;
  inset: 0;
  z-index: 30;
}
.cr-menu {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  z-index: 31;
  width: 184px;
  overflow: hidden;
  padding: 4px;
  border-radius: 12px;
  border: 1px solid var(--cr-border);
  background: var(--cr-bg);
  box-shadow: 0 12px 32px rgba(15, 23, 42, 0.16), 0 1px 2px rgba(15, 23, 42, 0.08);
}
.cr--dark .cr-menu {
  background: #101a2b;
  box-shadow: 0 16px 32px rgba(0, 0, 0, 0.4);
}
.cr-menu__item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 8px 12px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--cr-text-2);
  font-size: 13px;
  text-align: left;
  cursor: pointer;
  transition: background-color 120ms ease-out, color 120ms ease-out;
}
.cr-menu__item svg {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  opacity: 0.8;
}
.cr-menu__item:hover {
  background: var(--cr-bg-soft);
  color: var(--cr-text);
}
.cr-menu__item--danger {
  color: var(--cr-danger);
}
.cr-menu__split {
  height: 1px;
  margin: 4px 8px;
  background: var(--cr-border);
}

.cr-notice {
  margin: 0;
  flex-shrink: 0;
  padding: 8px 16px;
  border-bottom: 1px solid var(--cr-border);
  background: color-mix(in srgb, var(--cr-green) 7%, transparent);
  color: var(--cr-text-2);
  font-size: 12px;
  line-height: 1.6;
}
.cr-alert {
  margin: 0;
  flex-shrink: 0;
  padding: 8px 16px;
  color: var(--cr-danger);
  font-size: 12px;
  background: color-mix(in srgb, var(--cr-danger) 8%, transparent);
}

.cr-body {
  min-height: 0;
  flex: 1;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 16px 24px 8px;
  scrollbar-gutter: stable;
}

.cr-time {
  margin: 8px 0;
  text-align: center;
  font-size: 12px;
  color: var(--cr-text-3);
  font-variant-numeric: tabular-nums;
}

.cr-unread {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 8px 0;
  font-size: 12px;
  color: var(--cr-green-ink);
}
.cr-unread::before,
.cr-unread::after {
  content: "";
  height: 1px;
  flex: 1;
  background: color-mix(in srgb, var(--cr-green) 26%, transparent);
}

.cr-recall {
  margin: 8px 0;
  text-align: center;
  font-size: 12px;
  color: var(--cr-text-3);
}

.cr-msg {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-bottom: 12px;
}
.cr-msg--mine {
  flex-direction: row-reverse;
}

.cr-msg__main {
  display: flex;
  min-width: 0;
  max-width: min(70%, 560px);
  flex-direction: column;
  align-items: flex-start;
}
.cr-msg--mine .cr-msg__main {
  align-items: flex-end;
}

.cr-msg__meta {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
  padding: 0 4px;
  font-size: 12px;
  color: var(--cr-text-3);
}
.cr-msg__name {
  font-weight: 500;
  color: var(--cr-text-2);
}
.cr-msg__tag {
  font-size: 11px;
  color: var(--cr-green-ink);
}

.cr-bubble {
  padding: 8px 12px;
  border-radius: 12px;
  border: 1px solid var(--cr-bubble-other-border);
  background: var(--cr-bubble-other);
  color: var(--cr-bubble-other-text);
  font-size: 14px;
  line-height: 1.6;
  word-break: break-word;
}
.cr-msg--mine .cr-bubble {
  border-color: var(--cr-bubble-mine-border);
  background: var(--cr-bubble-mine);
  color: var(--cr-bubble-mine-text);
}
.cr-bubble--media {
  padding: 4px;
  overflow: hidden;
}

.cr-text {
  margin: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.cr-mention {
  padding: 0 4px;
  border-radius: 8px;
  color: var(--cr-green-ink);
  background: color-mix(in srgb, var(--cr-green) 14%, transparent);
  font-weight: 500;
}
.cr-mention--me {
  color: #fff;
  background: var(--cr-green);
}

.cr-image {
  display: block;
  max-width: 100%;
  max-height: 280px;
  border-radius: 8px;
  object-fit: contain;
  cursor: zoom-in;
}

.cr-quote {
  display: block;
  width: 100%;
  margin-bottom: 8px;
  padding: 4px 8px;
  border: 0;
  border-left: 2px solid color-mix(in srgb, var(--cr-green) 60%, transparent);
  border-radius: 8px;
  background: color-mix(in srgb, var(--cr-text) 5%, transparent);
  text-align: left;
  cursor: pointer;
}
.cr-quote__name {
  display: block;
  font-size: 12px;
  font-weight: 500;
  color: var(--cr-green-ink);
}
.cr-quote__text {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  font-size: 12px;
  line-height: 1.5;
  color: var(--cr-text-2);
}

.cr-msg__actions {
  display: flex;
  gap: 12px;
  margin-top: 4px;
  padding: 0 4px;
  opacity: 0;
  transition: opacity 120ms ease-out;
}
.cr-msg:hover .cr-msg__actions,
.cr-msg:focus-within .cr-msg__actions {
  opacity: 1;
}
@media (hover: none) {
  .cr-msg__actions {
    display: none;
  }
}

.cr-link {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--cr-text-3);
  font-size: 12px;
  cursor: pointer;
  transition: color 120ms ease-out;
}
.cr-link:hover {
  color: var(--cr-text);
}
.cr-link--danger:hover {
  color: var(--cr-danger);
}
.cr-link:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.cr-empty {
  display: flex;
  min-height: 100%;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 48px 0;
  text-align: center;
}
.cr-empty__title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
}
.cr-empty__desc {
  margin: 0;
  max-width: 280px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--cr-text-3);
  text-wrap: balance;
}

.cr-skeleton {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 8px 0;
}
.cr-skeleton__row {
  display: flex;
  gap: 8px;
  align-items: flex-start;
}
.cr-skeleton__row:nth-child(even) {
  flex-direction: row-reverse;
}
.cr-skeleton__avatar {
  width: 40px;
  height: 40px;
  flex-shrink: 0;
  border-radius: 12px;
  background: var(--cr-bg-soft);
  animation: cr-pulse 1.4s ease-in-out infinite;
}
.cr-skeleton__bubble {
  width: 40%;
  height: 40px;
  border-radius: 12px;
  background: var(--cr-bg-soft);
  animation: cr-pulse 1.4s ease-in-out infinite 60ms;
}
@keyframes cr-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.55; }
}

.cr-compose {
  min-width: 0;
  flex-shrink: 0;
  padding: 8px 16px 12px;
  border-top: 1px solid var(--cr-border);
}

.cr-reply {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-bottom: 8px;
  padding: 8px;
  border-radius: 8px;
  background: var(--cr-bg-soft);
  border-left: 2px solid color-mix(in srgb, var(--cr-green) 60%, transparent);
}
.cr-reply__text {
  min-width: 0;
  flex: 1;
  font-size: 12px;
  color: var(--cr-text-3);
}
.cr-reply__text span {
  color: var(--cr-green-ink);
  font-weight: 500;
}
.cr-reply__text p {
  margin: 4px 0 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--cr-text-2);
}

.cr-mentions {
  max-height: 240px;
  overflow-y: auto;
  margin-bottom: 8px;
  padding: 4px;
  border-radius: 12px;
  border: 1px solid var(--cr-border);
  background: var(--cr-bg);
}
.cr-mentions__label {
  margin: 4px 8px;
  font-size: 11px;
  color: var(--cr-text-3);
}
.cr-mentions__empty {
  margin: 8px;
  font-size: 12px;
  color: var(--cr-text-3);
}
.cr-mentions__item {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 8px;
  padding: 8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--cr-text-2);
  font-size: 13px;
  text-align: left;
  cursor: pointer;
  transition: background-color 120ms ease-out, color 120ms ease-out;
}
.cr-mentions__item:hover {
  background: var(--cr-bg-soft);
  color: var(--cr-text);
}

.cr-bar {
  display: flex;
  min-width: 0;
  align-items: flex-end;
  gap: 8px;
  padding: 8px;
  border-radius: 12px;
  border: 1px solid var(--cr-border);
  background: var(--cr-input-bg);
  transition: border-color 150ms ease-out, box-shadow 150ms ease-out;
}
.cr-bar:focus-within {
  border-color: color-mix(in srgb, var(--cr-green) 55%, transparent);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--cr-green) 16%, transparent);
}

.cr-input {
  min-width: 0;
  flex: 1;
  height: 32px;
  max-height: 112px;
  padding: 4px 0;
  border: 0;
  background: transparent;
  color: var(--cr-text);
  font-size: 14px;
  line-height: 1.5;
  resize: none;
  outline: none;
}
.cr-input::placeholder {
  color: var(--cr-text-3);
}

.cr-send {
  flex-shrink: 0;
  height: 32px;
  padding: 0 16px;
  border: 0;
  border-radius: 8px;
  background: linear-gradient(135deg, #10b981, #059669);
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: transform 120ms ease-out, opacity 120ms ease-out, filter 120ms ease-out;
}
.cr-send:hover {
  filter: brightness(1.05);
}
.cr-send:active {
  transform: scale(0.97);
}
.cr-send:disabled {
  opacity: 0.45;
  cursor: not-allowed;
  filter: none;
}

.cr-spin {
  width: 16px;
  height: 16px;
  border: 2px solid color-mix(in srgb, var(--cr-text) 18%, transparent);
  border-top-color: var(--cr-green);
  border-radius: 50%;
  animation: cr-spin 0.8s linear infinite;
}
@keyframes cr-spin {
  to { transform: rotate(360deg); }
}

.cr-hidden {
  display: none;
}

/* —— 弹窗内容：颜色取自 ChatDialog 注入的 --cd-* 变量，明暗主题一致 —— */
.cr-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
  color: var(--cd-text, #0f172a);
}

.cr-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.cr-field__label {
  font-size: 12px;
  font-weight: 500;
  color: var(--cd-text-2, #475569);
}
.cr-field__hint {
  font-size: 11px;
  line-height: 1.5;
  color: var(--cd-text-2, #64748b);
  opacity: 0.75;
}
.cr-field__input,
.cr-field__textarea {
  width: 100%;
  padding: 8px 12px;
  border-radius: 8px;
  border: 1px solid var(--cd-border, #e2e8f0);
  background: var(--cd-soft, #f8fafc);
  color: var(--cd-text, #0f172a);
  font-size: 13px;
  line-height: 1.6;
  outline: none;
  transition: border-color 120ms ease-out, box-shadow 120ms ease-out;
}
.cr-field__input::placeholder,
.cr-field__textarea::placeholder {
  color: var(--cd-text-2, #94a3b8);
  opacity: 0.6;
}
.cr-field__input:focus,
.cr-field__textarea:focus {
  border-color: var(--cd-green, #10b981);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--cd-green, #10b981) 16%, transparent);
}
.cr-field__textarea {
  min-height: 88px;
  resize: vertical;
}
.cr-field__row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.cr-form__actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding-top: 4px;
}

.cr-btn {
  height: 32px;
  padding: 0 16px;
  border-radius: 8px;
  border: 1px solid var(--cd-border, #e2e8f0);
  background: transparent;
  color: var(--cd-text-2, #475569);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 120ms ease-out, color 120ms ease-out, border-color 120ms ease-out, opacity 120ms ease-out;
}
.cr-btn:hover {
  background: var(--cd-soft, #f8fafc);
  color: var(--cd-text, #0f172a);
}
.cr-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.cr-btn--primary {
  border-color: transparent;
  background: linear-gradient(135deg, #10b981, #059669);
  color: #fff;
}
.cr-btn--primary:hover {
  background: linear-gradient(135deg, #10b981, #059669);
  color: #fff;
  filter: brightness(1.05);
}
.cr-btn--danger {
  border-color: color-mix(in srgb, var(--cd-danger, #ef4444) 40%, transparent);
  color: var(--cd-danger, #ef4444);
}
.cr-btn--danger:hover {
  background: color-mix(in srgb, var(--cd-danger, #ef4444) 10%, transparent);
  color: var(--cd-danger, #ef4444);
}

.cr-form__danger {
  padding-top: 16px;
  border-top: 1px solid var(--cd-border, #e2e8f0);
}
.cr-form__danger p {
  margin: 0 0 8px;
  font-size: 12px;
  color: var(--cd-text-2, #64748b);
}

.cr-invite {
  padding: 12px;
  border-radius: 12px;
  background: var(--cd-soft, #f8fafc);
}
.cr-invite__label {
  margin: 0 0 8px;
  font-size: 12px;
  font-weight: 600;
  color: var(--cd-text-2, #475569);
}
.cr-invite__list {
  margin-top: 8px;
  max-height: 160px;
  overflow-y: auto;
}
.cr-invite__row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 0;
}
.cr-invite__name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  color: var(--cd-text, #334155);
}
.cr-invite .cr-link {
  color: var(--cd-green-text, #059669);
}

.cr-members {
  display: flex;
  max-height: none;
  flex-direction: column;
  gap: 4px;
  overflow-y: auto;
}
.cr-member {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 4px;
  border-radius: 8px;
}
.cr-member__text {
  min-width: 0;
  flex: 1;
}
.cr-member__name-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.cr-member__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  font-weight: 500;
  color: var(--cd-text, #0f172a);
}
.cr-member__role {
  font-size: 11px;
  color: var(--cd-green-text, #059669);
}
.cr-member__self {
  font-size: 11px;
  color: var(--cd-text-2, #94a3b8);
  opacity: 0.7;
}
.cr-member__desc {
  margin: 0;
  font-size: 11px;
  color: var(--cd-text-2, #94a3b8);
  opacity: 0.7;
}
.cr-member .cr-link {
  color: var(--cd-text-2, #64748b);
}
.cr-member .cr-link--danger {
  color: var(--cd-danger, #ef4444);
}


/* —— 长按菜单（触屏） —— */
.cr-sheet {
  position: fixed;
  inset: 0;
  z-index: 75;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  gap: 8px;
  padding: 8px;
  padding-bottom: calc(8px + env(safe-area-inset-bottom, 0px));
  background: rgba(15, 23, 42, 0.4);
}
.cr-sheet--light {
  --cs-bg: var(--bg-secondary, #ffffff);
  --cs-text: var(--text-primary, #0f172a);
  --cs-text-2: var(--text-secondary, #475569);
  --cs-border: var(--border, #e2e8f0);
  --cs-danger: var(--red, #ef4444);
}
.cr-sheet--dark {
  --cs-bg: #101a2b;
  --cs-text: rgba(255, 255, 255, 0.92);
  --cs-text-2: rgba(255, 255, 255, 0.62);
  --cs-border: rgba(255, 255, 255, 0.1);
  --cs-danger: #f87171;
}
.cr-sheet__panel {
  width: 100%;
  max-width: 420px;
  margin: 0 auto;
  overflow: hidden;
  border-radius: 16px;
  border: 1px solid var(--cs-border);
  background: var(--cs-bg);
  color: var(--cs-text);
  box-shadow: 0 16px 40px rgba(15, 23, 42, 0.24);
}
.cr-sheet__item {
  display: flex;
  width: 100%;
  height: 48px;
  align-items: center;
  gap: 12px;
  padding: 0 16px;
  border: 0;
  border-bottom: 1px solid var(--cs-border);
  background: transparent;
  color: var(--cs-text);
  font-size: 15px;
  text-align: left;
  cursor: pointer;
}
.cr-sheet__item:last-child {
  border-bottom: 0;
}
.cr-sheet__item svg {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  color: var(--cs-text-2);
}
.cr-sheet__item:active {
  background: color-mix(in srgb, var(--cs-text) 6%, transparent);
}
.cr-sheet__item--danger {
  color: var(--cs-danger);
}
.cr-sheet__item--danger svg {
  color: var(--cs-danger);
}
.cr-sheet__item--cancel {
  justify-content: center;
  color: var(--cs-text-2);
}
.cr-sheet-enter-active,
.cr-sheet-leave-active {
  transition: opacity 180ms ease-out;
}
.cr-sheet-enter-active .cr-sheet__panel,
.cr-sheet-leave-active .cr-sheet__panel {
  transition: transform 180ms ease-out;
}
.cr-sheet-enter-from,
.cr-sheet-leave-to {
  opacity: 0;
}
.cr-sheet-enter-from .cr-sheet__panel,
.cr-sheet-leave-to .cr-sheet__panel {
  transform: translateY(8px);
}
.cr-sheet-leave-active,
.cr-sheet-leave-active .cr-sheet__panel {
  transition-duration: 140ms;
}

@media (max-width: 720px) {
  .cr-head {
    padding: 0 12px;
  }
  .cr-body {
    padding: 12px 16px 4px;
  }
  .cr-msg__main {
    max-width: 78%;
  }
  .cr-compose {
    padding: 8px 12px 12px;
  }
}

@media (max-width: 480px) {
  .cr-head {
    height: 56px;
    gap: 8px;
    padding: 0 8px;
  }
  .cr-body {
    padding: 10px 12px 4px;
  }
  .cr-msg {
    gap: 6px;
  }
  .cr-msg__main {
    max-width: 84%;
  }
  .cr-compose {
    padding: 6px 8px 10px;
  }
  .cr-bar {
    gap: 6px;
    padding: 6px;
  }
  .cr-send {
    padding: 0 12px;
  }
}

@media (max-height: 620px) {
  .cr-skeleton {
    padding: 4px 0;
  }
  .cr-msg {
    margin-bottom: 8px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .cr-icon-btn,
  .cr-link,
  .cr-send,
  .cr-menu__item,
  .cr-msg__actions,
  .cr-bar {
    transition: none;
  }
  .cr-icon-btn:active,
  .cr-send:active {
    transform: none;
  }
  .cr-skeleton__avatar,
  .cr-skeleton__bubble {
    animation: none;
  }
  .cr-sheet-enter-active,
  .cr-sheet-leave-active,
  .cr-sheet-enter-active .cr-sheet__panel,
  .cr-sheet-leave-active .cr-sheet__panel {
    transition: none;
  }
  .cr-sheet-enter-from .cr-sheet__panel,
  .cr-sheet-leave-to .cr-sheet__panel {
    transform: none;
  }
}
</style>
