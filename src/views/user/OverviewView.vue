<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import { useAuth } from "@/stores/auth";
import { api } from "@/lib/api";
import { Badge, Btn, Card, ErrorNote, Field, Input, PageHeader, StatusBadge, SuccessNote, TextArea, fmtTime } from "@/components/ui";

interface GameServer {
  id: number;
  server_name: string;
  host: string;
  port: number;
  status: string;
  version: string;
  players_online: number;
  max_players: number;
  last_check: string | null;
}

const auth = useAuth();
const user = computed(() => auth.state.user);

const bio = ref(user.value?.bio || "");
const avatar = ref(user.value?.avatar || "");
const mcName = ref("");
const qqId = ref("");
const discord = ref("");
const appStatus = ref("");
const error = ref("");
const success = ref("");
const saving = ref(false);
const uploading = ref(false);
const loadedFor = ref<number | null>(null);

watch(
  user,
  (u) => {
    if (!u || loadedFor.value === u.id) return;
    loadedFor.value = u.id;
    bio.value = u.bio || "";
    avatar.value = u.avatar || "";
    mcName.value = u.mc_username || "";
    qqId.value = u.qq || "";
    discord.value = u.discord || "";
    api<{ status: string }[]>("/application/mine")
      .then((rows) => (appStatus.value = rows[0]?.status || ""))
      .catch(() => (appStatus.value = ""));
  },
  { immediate: true },
);

async function uploadAvatar(file: File) {
  error.value = "";
  success.value = "";
  uploading.value = true;
  try {
    const fd = new FormData();
    fd.append("file", file);
    const data = await api<{ url: string }>("/upload/avatar", { method: "POST", body: fd });
    avatar.value = data.url;
    success.value = "头像已上传，点击「保存资料」生效";
  } catch (e) {
    error.value = e instanceof Error ? e.message : "上传失败";
  } finally {
    uploading.value = false;
  }
}

function onAvatarChange(e: Event) {
  const input = e.target as HTMLInputElement;
  const f = input.files?.[0];
  if (f) void uploadAvatar(f);
  input.value = "";
}

async function saveProfile() {
  error.value = "";
  success.value = "";
  saving.value = true;
  try {
    await api("/user/profile", {
      method: "POST",
      body: JSON.stringify({ bio: bio.value, avatar: avatar.value, qq: qqId.value, discord: discord.value, mc_username: mcName.value }),
    });
    success.value = "资料已保存";
    await auth.refresh();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "保存失败";
  } finally {
    saving.value = false;
  }
}

function onMcName(v: string) {
  mcName.value = v.replace(/[^a-zA-Z0-9_]/g, "").slice(0, 16);
}

function onQq(v: string) {
  const next = v.replace(/\D/g, "").slice(0, 12);
  qqId.value = next;
  if (next && (!avatar.value || avatar.value.startsWith("https://q.qlogo.cn/"))) {
    avatar.value = `https://q.qlogo.cn/headimg_dl?dst_uin=${next}&spec=640`;
  }
}

const quickLinks = computed(() => [
  { href: "/user/application", label: "入服申请", desc: "申请白名单" },
  { href: "/user/tickets", label: "我的工单", desc: "提交与跟进问题" },
  { href: "/user/ai", label: "AI 助手", desc: "咨询服务器问题" },
  { href: "/user/orders", label: "我的订单", desc: "查看商城订单" },
  { href: "/user/points", label: "积分中心", desc: `${user.value?.points ?? 0} 积分` },
]);

const tasks = computed(() => [
  { label: "上传头像", done: !!user.value?.avatar },
  { label: "填写个性签名", done: !!user.value?.bio },
  { label: "绑定游戏名", done: !!user.value?.mc_username },
  { label: "绑定 QQ", done: !!user.value?.qq },
  { label: "绑定 Discord", done: !!user.value?.discord },
  { label: "通过入服申请", done: appStatus.value === "approved" },
]);

const doneCount = computed(() => tasks.value.filter((t) => t.done).length);
const percent = computed(() => Math.round((doneCount.value / tasks.value.length) * 100));

const rows = computed(() => {
  const u = user.value;
  if (!u) return [];
  const r = [
    { label: "注册时间", value: fmtTime(u.created_at), mono: false },
    { label: "社区积分", value: `${u.points ?? 0} 分`, mono: false },
    { label: "最近登录", value: fmtTime(u.last_login_at), mono: false },
    { label: "登录 IP", value: u.last_login_ip || "-", mono: false },
    { label: "绑定游戏名", value: u.mc_username || "未绑定", mono: false },
  ];
  if (u.mc_uuid) r.push({ label: "绑定 UUID", value: u.mc_uuid, mono: true });
  return r;
});

// —— 服务器状态（panel 样式，内联迁移自 ServerStatus） ——
const server = ref<GameServer | null>(null);
const failed = ref(false);
const loading = ref(true);
const online = computed(() => server.value?.status === "online");
let timer: ReturnType<typeof setInterval> | undefined;

async function loadServer() {
  try {
    const res = await fetch("/api/monitor/status");
    const body = (await res.json()) as { code: number; data: GameServer[] | null };
    if (body.code === 0 && Array.isArray(body.data) && body.data.length > 0) {
      server.value = body.data[0];
      failed.value = false;
    } else {
      // 接口返回空或异常：可能管理员尚未添加服务器，保留旧数据时不要误判为失败
      if (!server.value) failed.value = true;
    }
  } catch {
    if (!server.value) failed.value = true;
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  void loadServer();
  timer = setInterval(loadServer, 60_000);
});

onBeforeUnmount(() => {
  if (timer) clearInterval(timer);
});
</script>

<template>
  <div v-if="user">
    <PageHeader title="个人中心" :desc="`欢迎回来，${user.username}`">
      <template #right>
        <StatusBadge :status="user.status" />
      </template>
    </PageHeader>

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <!-- 左侧：账号信息 -->
      <Card class="lg:col-span-1 h-fit">
        <div class="flex flex-col items-center text-center gap-3 pb-6 border-b border-slate-200">
          <img
            v-if="user.avatar"
            :src="user.avatar"
            alt="头像"
            class="w-20 h-20 rounded-full object-cover border-2 border-emerald-500/40"
          />
          <div
            v-else
            class="w-20 h-20 rounded-full bg-gradient-to-br from-[#10b981] to-[#059669] flex items-center justify-center text-3xl font-extrabold text-white"
          >
            {{ user.username.slice(0, 1).toUpperCase() }}
          </div>
          <div>
            <div class="text-lg font-bold text-slate-800">{{ user.username }}</div>
            <div class="text-[0.8rem] text-slate-500 mt-1">{{ user.email }}</div>
          </div>
          <Badge v-if="user.role === 'admin'" color="gray">管理员</Badge>
        </div>

        <ul class="mt-6 flex flex-col gap-3 text-[0.85rem]">
          <li v-for="r in rows" :key="r.label" class="flex items-center justify-between gap-3">
            <span class="text-slate-500 flex-shrink-0">{{ r.label }}</span>
            <span class="text-slate-600 text-right break-all" :class="r.mono ? 'font-mono text-[0.78rem]' : ''">{{ r.value }}</span>
          </li>
        </ul>

        <RouterLink to="/user/security" class="block mt-6 text-center">
          <Btn variant="ghost" class="w-full">安全设置（改密 / 绑定微软）</Btn>
        </RouterLink>
      </Card>

      <!-- 右侧：快捷入口 + 资料编辑 -->
      <div class="lg:col-span-2 flex flex-col gap-6">
        <Card>
          <div class="flex items-center justify-between mb-2">
            <h3 class="text-[1.05rem] font-bold text-slate-800">新人任务</h3>
            <span class="text-[0.85rem] font-semibold text-emerald-600 tabular-nums">{{ doneCount }} / {{ tasks.length }}</span>
          </div>
          <p class="text-[0.8rem] text-slate-500 mb-3">完善资料后即可获得更完整的社区体验</p>
          <div class="h-2 rounded-full bg-slate-100 overflow-hidden mb-4">
            <div class="h-full bg-gradient-to-r from-[#10b981] to-[#059669] transition-all" :style="{ width: `${percent}%` }" />
          </div>
          <ul class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <li v-for="t in tasks" :key="t.label" class="flex items-center gap-2 text-[0.85rem]">
              <span
                class="inline-flex w-5 h-5 items-center justify-center rounded-full"
                :class="t.done ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-100 text-slate-400'"
              >
                <svg
                  v-if="t.done"
                  viewBox="0 0 24 24"
                  width="12"
                  height="12"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path d="M20 6L9 17l-5-5" />
                </svg>
                <span v-else class="w-1 h-1 rounded-full bg-current" />
              </span>
              <span :class="t.done ? 'text-slate-400 line-through' : 'text-slate-700'">{{ t.label }}</span>
            </li>
          </ul>
        </Card>

        <Card>
          <h3 class="text-[1.05rem] font-bold text-slate-800 mb-2">快捷入口</h3>
          <ul class="flex flex-col">
            <li v-for="q in quickLinks" :key="q.href" class="border-b border-slate-100 last:border-b-0">
              <RouterLink :to="q.href" class="flex items-center justify-between gap-3 py-3 group">
                <span class="min-w-0">
                  <span class="block text-[0.95rem] font-semibold text-slate-800 group-hover:text-emerald-700 transition-colors">{{ q.label }}</span>
                  <span class="block text-[0.82rem] text-slate-500 mt-1">{{ q.desc }}</span>
                </span>
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  class="flex-shrink-0 text-slate-400 group-hover:text-emerald-600 transition-colors"
                  aria-hidden="true"
                >
                  <path d="m9 18 6-6-6-6" />
                </svg>
              </RouterLink>
            </li>
          </ul>
        </Card>

        <div class="rounded-2xl border border-slate-200 p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <div class="flex items-center justify-between mb-3">
            <h4 class="text-[1.05rem] font-bold text-slate-800">服务器状态</h4>
            <span
              class="inline-flex items-center gap-2 text-[0.78rem] font-semibold px-2 py-1 rounded-lg"
              :class="loading ? 'bg-slate-100 text-slate-500' : failed ? 'bg-slate-100 text-slate-500' : online ? 'bg-emerald-50 text-accent-emerald' : 'bg-slate-100 text-slate-600'"
            >
              <span
                class="w-1.5 h-1.5 rounded-full"
                :class="loading ? 'bg-slate-300' : failed ? 'bg-slate-400' : online ? 'bg-emerald-500' : 'bg-red-500'"
              />
              {{ loading ? "检测中" : failed ? "状态未知" : online ? "在线" : "离线" }}
            </span>
          </div>
          <dl v-if="server" class="flex flex-col gap-2 text-[0.9rem]">
            <div class="flex items-center justify-between">
              <dt class="text-slate-500">服务器</dt>
              <dd class="text-slate-700 font-semibold">{{ server.server_name }}</dd>
            </div>
            <div class="flex items-center justify-between">
              <dt class="text-slate-500">地址</dt>
              <dd class="font-mono text-[0.82rem] text-slate-700">{{ server.host }}:{{ server.port }}</dd>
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
          </dl>
          <p v-else-if="loading" class="text-[0.85rem] text-slate-400">加载中...</p>
          <p v-else class="text-[0.85rem] text-slate-500 leading-relaxed">
            {{ failed ? "暂时无法获取服务器状态，稍后再试。" : "管理员尚未添加服务器。" }}
            <a href="/status" class="text-emerald-600 hover:underline">前往状态页</a>
          </p>
        </div>

        <Card>
          <h3 class="text-[1.05rem] font-bold text-slate-800 mb-4">编辑资料</h3>
          <div class="flex flex-col gap-4">
            <Field label="头像" hint="支持 PNG/JPG/WEBP，小于 2MB；上传后自动填入 URL">
              <div class="flex items-center gap-3">
                <img
                  v-if="avatar"
                  :src="avatar"
                  alt="头像预览"
                  class="w-10 h-10 rounded-full object-cover border border-slate-200 flex-shrink-0"
                />
                <Input v-model="avatar" placeholder="https://... 或点击右侧上传" />
                <label class="flex-shrink-0 cursor-pointer">
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    class="hidden"
                    :disabled="uploading"
                    @change="onAvatarChange"
                  />
                  <span class="inline-flex items-center gap-2 px-4 py-2 rounded-[8px] bg-[#10b981] text-white text-[0.85rem] font-semibold hover:bg-[#059669] transition-colors">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M12 5v14M5 12h14" />
                    </svg>
                    {{ uploading ? "上传中..." : "上传头像" }}
                  </span>
                </label>
              </div>
            </Field>
            <Field label="游戏名（Minecraft ID）" hint="3-16 位字母/数字/下划线；留空保存可解绑，入服申请通过后会自动绑定">
              <Input
                :model-value="mcName"
                placeholder="例如 Steve"
                autocomplete="off"
                @update:model-value="onMcName"
              />
            </Field>
            <Field label="QQ 号" hint="填写后自动使用 QQ 高清头像（640px），仅用于社区联系，不公开显示">
              <Input
                :model-value="qqId"
                placeholder="例如 10001"
                inputmode="numeric"
                @update:model-value="onQq"
              />
            </Field>
            <Field label="Discord" hint="填写用户名或 ID">
              <Input :model-value="discord" placeholder="例如 name#1234" @update:model-value="(v: string) => (discord = v.slice(0, 50))" />
            </Field>
            <Field label="个性签名">
              <TextArea v-model="bio" placeholder="介绍一下自己吧~（200 字内）" :maxlength="200" />
            </Field>
            <ErrorNote :message="error" />
            <SuccessNote :message="success" />
            <div>
              <Btn :disabled="saving" @click="saveProfile">{{ saving ? "保存中..." : "保存资料" }}</Btn>
            </div>
          </div>
        </Card>
      </div>
    </div>
  </div>
</template>
