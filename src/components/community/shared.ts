import { defineComponent, h, ref, watch, type PropType } from "vue";

export type CommunityView = "feed" | "community" | "dms" | "groups" | "friends" | "notifications";

export type PresenceStatus = "online" | "away" | "busy" | "invisible";

export interface Presence {
  status: PresenceStatus;
  text: string;
  online: boolean;
  last_seen: number;
}

export interface RoomSummary {
  id: number;
  kind: "community" | "group" | "dm";
  name: string;
  avatar: string;
  notice: string;
  owner_id: number | null;
  display_name: string;
  display_avatar: string;
  peer_id: number;
  peer_presence?: Presence | null;
  my_role: string;
  alias: string;
  remark?: string;
  last_read_id: number;
  member_count: number;
  unread: number;
  last_id: number | null;
  last_text: string | null;
  last_image: string | null;
  last_at: string | null;
  last_user: string | null;
  created_at: string;
  updated_at: string;
}

export interface RoomMember {
  user_id: number;
  username: string;
  avatar: string;
  alias: string;
  remark?: string;
  role: string;
  joined_at: string;
  presence?: Presence | null;
}

export interface RoomDetail {
  room: RoomSummary & { peer_id: number; peer_presence?: Presence | null };
  me: { role: string; alias: string; remark?: string; last_read_id: number };
  members: RoomMember[];
}

export interface ChatMessage {
  id: number;
  room_id: number;
  user_id: number;
  username: string;
  avatar_url: string;
  role: string;
  content: string;
  image_url: string;
  recalled: boolean;
  recalled_at: string;
  recalled_by: number;
  reply_to_id?: number;
  reply_to_name?: string;
  reply_to_text?: string;
  mentions?: number[];
  created_at: string;
}

export interface Contact {
  user_id: number;
  username: string;
  avatar: string;
  alias: string;
  created_at: string;
  presence?: Presence | null;
}

export interface SearchUser {
  id: number;
  username: string;
  avatar: string;
  mc_username: string | null;
  is_contact: number;
  friend_status?: "accepted" | "outgoing" | "incoming" | "none";
  presence?: Presence | null;
}

export interface FriendRequest {
  user_id: number;
  username: string;
  avatar: string;
  created_at: string;
}

export interface ForumPostItem {
  id: number;
  board: string;
  title: string;
  content: string;
  author_id: number | null;
  author_name: string;
  author_avatar: string;
  ip_region?: string;
  image_url?: string;
  pinned: number;
  reply_count: number;
  like_count: number;
  views: number;
  created_at: string;
}

export interface ForumPostDetail extends ForumPostItem {
  updated_at: string;
}

export interface ForumReply {
  id: number;
  post_id: number;
  author_id: number | null;
  author_name: string;
  author_avatar: string;
  ip_region?: string;
  parent_id?: number;
  reply_to?: string;
  image_url?: string;
  content: string;
  created_at: string;
}

export interface CommunityLimits {
  enabled: boolean;
  welcome: string;
  max_text: number;
  max_image_mb: number;
  group_create: "all" | "admin";
  can_create_group: boolean;
  show_announcements: boolean;
  show_chat: boolean;
}

export const BOARDS = [
  { key: "general", name: "综合讨论", cls: "bg-white/10 text-white/70 border-white/15" },
  { key: "announcement", name: "官方公告", cls: "bg-white/10 text-white/70 border-white/15" },
  { key: "qa", name: "问答求助", cls: "bg-white/10 text-white/70 border-white/15" },
  { key: "share", name: "作品分享", cls: "bg-white/10 text-white/70 border-white/15" },
  { key: "guide", name: "攻略教程", cls: "bg-emerald-500/15 text-emerald-300 border-emerald-400/30" },
] as const;

export const COMPOSE_BOARDS = ["general", "qa", "share", "guide"];

export function boardMeta(board: string): { name: string; cls: string } {
  return BOARDS.find((b) => b.key === board) || {
    name: board || "其他",
    cls: "bg-white/10 text-white/60 border-white/20",
  };
}

export function fmtTime(s: string): string {
  if (!s) return "";
  const d = new Date(s.replace(" ", "T") + "Z");
  if (Number.isNaN(d.getTime())) return s;
  return d.toLocaleString("zh-CN", {
    hour12: false,
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function relTime(s: string): string {
  if (!s) return "";
  const d = new Date(s.replace(" ", "T") + "Z");
  if (Number.isNaN(d.getTime())) return s;
  const diff = Date.now() - d.getTime();
  if (diff < 60_000) return "刚刚";
  if (diff < 3600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  if (diff < 86400_000) return `${Math.floor(diff / 3600_000)} 小时前`;
  if (diff < 7 * 86400_000) return `${Math.floor(diff / 86400_000)} 天前`;
  return fmtTime(s);
}

export const Avatar = defineComponent({
  name: "CommunityAvatar",
  props: {
    src: { type: String as PropType<string | null | undefined>, default: null },
    name: { type: String as PropType<string | null | undefined>, default: null },
    size: { type: Number, default: 40 },
    rounded: { type: String, default: "rounded-xl" },
  },
  setup(props) {
    const failed = ref(false);
    watch(() => props.src, () => (failed.value = false));
    return () => {
      const label = (props.name || "?").trim().slice(0, 1).toUpperCase();
      const showImage = !!props.src && !failed.value;
      return h(
        "div",
        {
          style: { width: `${props.size}px`, height: `${props.size}px` },
          class: `relative shrink-0 overflow-hidden border border-white/10 bg-white/10 ${props.rounded}`,
        },
        [
          showImage
            ? h("img", {
                src: props.src || "",
                alt: props.name || "头像",
                loading: "lazy",
                class: "h-full w-full object-cover",
                onError: () => (failed.value = true),
              })
            : h(
                "span",
                {
                  class: "flex h-full w-full items-center justify-center font-bold text-white/70",
                  style: { fontSize: `${Math.max(12, props.size * 0.42)}px` },
                },
                label,
              ),
        ],
      );
    };
  },
});

const PRESENCE_META: Record<PresenceStatus, { label: string; dot: string }> = {
  online: { label: "在线", dot: "bg-emerald-400" },
  away: { label: "离开", dot: "bg-amber-400" },
  busy: { label: "忙碌", dot: "bg-rose-400" },
  invisible: { label: "隐身", dot: "bg-white/25" },
};

export function presenceLabel(presence?: Presence | null): string {
  if (!presence) return "离线";
  if (!presence.online) return presence.status === "invisible" ? "隐身" : "离线";
  return PRESENCE_META[presence.status]?.label || "在线";
}

export const PresenceDot = defineComponent({
  name: "CommunityPresenceDot",
  props: {
    presence: { type: Object as PropType<Presence | null | undefined>, default: null },
    size: { type: Number, default: 8 },
  },
  setup(props) {
    return () => {
      const dot = props.presence?.online ? PRESENCE_META[props.presence.status]?.dot : "bg-white/20";
      return h("span", {
        title: presenceLabel(props.presence),
        class: `inline-block shrink-0 rounded-full ${dot || "bg-white/20"}`,
        style: { width: `${props.size}px`, height: `${props.size}px` },
      });
    };
  },
});

export const RoleBadge = defineComponent({
  name: "CommunityRoleBadge",
  props: {
    role: { type: String, required: true },
  },
  setup(props) {
    return () => {
      if (props.role === "owner") {
        return h(
          "span",
          {
            class:
              "rounded-lg border border-emerald-400/30 bg-emerald-400/15 px-2 py-1 text-[10px] font-semibold text-emerald-300",
          },
          "群主",
        );
      }
      if (props.role === "admin") {
        return h(
          "span",
          {
            class:
              "rounded-lg border border-emerald-400/30 bg-emerald-400/15 px-2 py-1 text-[10px] font-semibold text-emerald-300",
          },
          "管理员",
        );
      }
      return null;
    };
  },
});

export const CARD = "rounded-2xl border border-white/10 bg-white/[0.04]";
export const INPUT =
  "w-full rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2 text-sm text-white outline-none transition placeholder:text-white/30 focus:border-emerald-400/50 focus:bg-white/[0.08]";
export const BTN_PRIMARY =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:from-emerald-400 hover:to-emerald-500 disabled:cursor-not-allowed disabled:opacity-50";
export const BTN_GHOST =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.05] px-4 py-2 text-sm font-semibold text-white/75 transition hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-50";
export const BTN_DANGER =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-2 text-sm font-semibold text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-50";

export const Note = defineComponent({
  name: "CommunityNote",
  props: {
    kind: { type: String as PropType<"error" | "ok">, default: "error" },
    text: { type: String, default: "" },
  },
  setup(props) {
    return () => {
      if (!props.text) return null;
      return h(
        "div",
        {
          class: `rounded-xl border px-4 py-2 text-sm ${
            props.kind === "ok"
              ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200"
              : "border-rose-400/30 bg-rose-400/10 text-rose-200"
          }`,
        },
        props.text,
      );
    };
  },
});

export const EmptyState = defineComponent({
  name: "CommunityEmptyState",
  props: {
    title: { type: String, required: true },
    desc: { type: String, default: "" },
  },
  setup(props, { slots }) {
    return () =>
      h(
        "div",
        { class: `${CARD} flex flex-col items-center justify-center gap-2 px-6 py-12 text-center` },
        [
          h("div", { class: "mb-1 h-12 w-12 rounded-2xl border border-white/10 bg-white/[0.04] p-3" }, [
            h(
              "svg",
              {
                viewBox: "0 0 24 24",
                fill: "none",
                stroke: "currentColor",
                "stroke-width": "1.5",
                class: "h-full w-full text-white/30",
              },
              [h("path", { d: "M4 6h16M4 12h10M4 18h7", "stroke-linecap": "round" })],
            ),
          ]),
          h("p", { class: "text-sm font-semibold text-white/80" }, props.title),
          props.desc ? h("p", { class: "max-w-sm text-xs leading-relaxed text-white/40" }, props.desc) : null,
          slots.action ? h("div", { class: "mt-3" }, slots.action()) : null,
        ],
      );
  },
});

export const Spinner = defineComponent({
  name: "CommunitySpinner",
  props: {
    label: { type: String, default: "加载中" },
  },
  setup(props) {
    return () =>
      h("div", { class: "flex items-center justify-center gap-3 py-16 text-sm text-white/45" }, [
        h("span", {
          class:
            "h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-emerald-400",
        }),
        props.label,
      ]);
  },
});
