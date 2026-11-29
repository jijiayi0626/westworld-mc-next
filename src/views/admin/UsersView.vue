<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { api } from "@/lib/api";
import { useAuth } from "@/stores/auth";
import { Badge, Btn, Empty, ErrorNote, StatusBadge, fmtTime } from "@/components/ui";
import Modal from "@/components/Modal.vue";

interface AdminUser {
  id: number;
  username: string;
  email: string;
  role: string;
  status: string;
  avatar: string | null;
  points: number;
  mc_name: string | null;
  app_status: string | null;
  profile_pct: number;
  created_at: string;
  last_login_at: string | null;
  register_ip: string;
  last_login_ip: string;
  last_login_ua: string;
}

interface UserStats {
  total: number;
  week_new: number;
  banned: number;
  pending_applications: number;
}

/** 从 UA 解析浏览器与操作系统（管理后台展示用） */
function parseUa(ua: string): { browser: string; os: string } {
  if (!ua) return { browser: "未知", os: "未知" };
  let browser = "未知浏览器";
  let m: RegExpMatchArray | null;
  if ((m = ua.match(/Edg(?:e|A|iOS)?\/([\d.]+)/))) browser = `Edge ${m[1].split(".")[0]}`;
  else if ((m = ua.match(/OPR\/([\d.]+)/))) browser = `Opera ${m[1].split(".")[0]}`;
  else if ((m = ua.match(/Chrome\/([\d.]+)/))) browser = `Chrome ${m[1].split(".")[0]}`;
  else if ((m = ua.match(/Firefox\/([\d.]+)/))) browser = `Firefox ${m[1].split(".")[0]}`;
  else if ((m = ua.match(/Version\/([\d.]+).*Safari/))) browser = `Safari ${m[1].split(".")[0]}`;
  else if (/MSIE|Trident/.test(ua)) browser = "Internet Explorer";
  let os = "未知系统";
  const and = ua.match(/Android ([\d.]+)/);
  if (/Windows NT 10/.test(ua)) os = "Windows 10/11";
  else if (/Windows NT 6\.1/.test(ua)) os = "Windows 7";
  else if (/Windows/.test(ua)) os = "Windows";
  else if (and) os = `Android ${and[1].split(".")[0]}`;
  else if (/iPhone|iPad|iPod/.test(ua)) os = "iOS";
  else if (/Mac OS X/.test(ua)) os = "macOS";
  else if (/Linux/.test(ua)) os = "Linux";
  return { browser, os };
}

const auth = useAuth();
const me = computed(() => auth.state.user);

const list = ref<AdminUser[] | null>(null);
const stats = ref<UserStats | null>(null);
const error = ref("");
const busyId = ref(0);
const keyword = ref("");
const statusFilter = ref("");

// 详情弹窗：查看 IP / UA / 注册与登录信息，并可改邮箱、重置密码
const detail = ref<AdminUser | null>(null);
const newEmail = ref("");
const newPwd = ref("");
const editAvatar = ref("");
const editPoints = ref("0");
const detailMsg = ref<{ err: string; ok: string }>({ err: "", ok: "" });

// 批量通知（邮件投递）
const notifyOpen = ref(false);
const notifySubject = ref("");
const notifyContent = ref("");
const notifyOnlyActive = ref(true);
const notifyBusy = ref(false);
const notifyResult = ref("");

// 新建用户
const createOpen = ref(false);
const createForm = ref({ username: "", email: "", password: "", role: "user" });
const createBusy = ref(false);
const createMsg = ref<{ err: string; ok: string }>({ err: "", ok: "" });

async function load() {
  try {
    const [users, st] = await Promise.all([
      api<AdminUser[]>("/admin/users"),
      api<UserStats>("/admin/users/stats"),
    ]);
    list.value = users;
    stats.value = st;
    // 弹窗打开时同步最新数据
    const d = detail.value;
    detail.value = d ? users.find((u) => u.id === d.id) ?? null : null;
  } catch (e) {
    error.value = e instanceof Error ? e.message : "加载失败";
  }
}

onMounted(() => {
  void load();
});

function openDetail(u: AdminUser) {
  detail.value = u;
  newEmail.value = u.email;
  newPwd.value = "";
  editAvatar.value = u.avatar || "";
  editPoints.value = String(u.points ?? 0);
  detailMsg.value = { err: "", ok: "" };
}

function closeDetail() {
  detail.value = null;
}

function openCreate() {
  createOpen.value = true;
  createMsg.value = { err: "", ok: "" };
}

function closeCreate() {
  createOpen.value = false;
}

function openNotify() {
  notifyOpen.value = true;
  notifyResult.value = "";
}

function closeNotify() {
  notifyOpen.value = false;
}

async function sendNotify() {
  error.value = "";
  notifyResult.value = "";
  if (!notifySubject.value.trim() || !notifyContent.value.trim()) {
    notifyResult.value = "标题和内容不能为空";
    return;
  }
  notifyBusy.value = true;
  try {
    type Batch = {
      total: number;
      sent: number;
      failed: number;
      errors: string[];
      has_more: boolean;
      next_after_id: number;
    };
    let after = 0;
    let total = 0;
    let sent = 0;
    let failed = 0;
    const errors: string[] = [];
    for (let i = 0; i < 1000; i++) {
      const r = await api<Batch>("/admin/users/notify", {
        method: "POST",
        body: JSON.stringify({
          subject: notifySubject.value.trim(),
          content: notifyContent.value.trim(),
          only_active: notifyOnlyActive.value,
          after_id: after,
          limit: 30,
        }),
      });
      total += r.total;
      sent += r.sent;
      failed += r.failed;
      errors.push(...r.errors);
      if (!r.has_more) break;
      after = r.next_after_id;
      notifyResult.value = `发送中：已处理 ${total} 人（成功 ${sent}，失败 ${failed}）...`;
    }
    notifyResult.value = `发送完成：成功 ${sent} / 共 ${total}${failed ? `，失败 ${failed}${errors.length ? `（如 ${errors[0]}）` : ""}` : ""}`;
  } catch (e) {
    notifyResult.value = e instanceof Error ? e.message : "发送失败";
  } finally {
    notifyBusy.value = false;
  }
}

async function change(id: number, body: { status?: string; role?: string }) {
  error.value = "";
  busyId.value = id;
  try {
    await api(`/admin/users/${id}/status`, { method: "POST", body: JSON.stringify(body) });
    await load();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "操作失败";
  } finally {
    busyId.value = 0;
  }
}

async function changeEmail() {
  if (!detail.value) return;
  detailMsg.value = { err: "", ok: "" };
  busyId.value = detail.value.id;
  try {
    await api(`/admin/users/${detail.value.id}/update-email`, { method: "POST", body: JSON.stringify({ email: newEmail.value.trim() }) });
    detailMsg.value = { err: "", ok: "邮箱已更新" };
    await load();
  } catch (e) {
    detailMsg.value = { err: e instanceof Error ? e.message : "修改失败", ok: "" };
  } finally {
    busyId.value = 0;
  }
}

async function saveProfile() {
  if (!detail.value) return;
  detailMsg.value = { err: "", ok: "" };
  busyId.value = detail.value.id;
  try {
    await api(`/admin/users/${detail.value.id}/profile`, {
      method: "POST",
      body: JSON.stringify({ avatar: editAvatar.value.trim(), points: Number(editPoints.value) || 0 }),
    });
    detailMsg.value = { err: "", ok: "头像与积分已更新" };
    await load();
  } catch (e) {
    detailMsg.value = { err: e instanceof Error ? e.message : "保存失败", ok: "" };
  } finally {
    busyId.value = 0;
  }
}

async function resetPassword() {
  if (!detail.value) return;
  if (newPwd.value.length < 8 || !/[A-Za-z]/.test(newPwd.value) || !/\d/.test(newPwd.value)) {
    detailMsg.value = { err: "新密码需 8-64 位，且包含字母和数字", ok: "" };
    return;
  }
  detailMsg.value = { err: "", ok: "" };
  busyId.value = detail.value.id;
  try {
    await api(`/admin/users/${detail.value.id}/reset-password`, { method: "POST", body: JSON.stringify({ new_password: newPwd.value }) });
    detailMsg.value = { err: "", ok: "密码已重置" };
    newPwd.value = "";
  } catch (e) {
    detailMsg.value = { err: e instanceof Error ? e.message : "重置失败", ok: "" };
  } finally {
    busyId.value = 0;
  }
}

async function createUser() {
  createMsg.value = { err: "", ok: "" };
  const { username, email, password, role } = createForm.value;
  if (!/^[a-zA-Z0-9_\u4e00-\u9fa5]{3,20}$/.test(username.trim())) {
    createMsg.value = { err: "用户名需 3-20 位（字母/数字/下划线/中文）", ok: "" };
    return;
  }
  if (password.length < 8 || password.length > 64 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    createMsg.value = { err: "密码需 8-64 位，且包含字母和数字", ok: "" };
    return;
  }
  createBusy.value = true;
  try {
    await api("/admin/users", {
      method: "POST",
      body: JSON.stringify({ username: username.trim(), email: email.trim(), password, role }),
    });
    createMsg.value = { err: "", ok: `用户 ${username.trim()} 已创建` };
    createForm.value = { username: "", email: "", password: "", role: "user" };
    await load();
    window.setTimeout(() => (createOpen.value = false), 900);
  } catch (e) {
    createMsg.value = { err: e instanceof Error ? e.message : "创建失败", ok: "" };
  } finally {
    createBusy.value = false;
  }
}

function onPointsInput(e: Event) {
  editPoints.value = (e.target as HTMLInputElement).value.replace(/\D/g, "").slice(0, 10);
}

const filtered = computed(() =>
  (list.value ?? []).filter((u) => {
    if (statusFilter.value && u.status !== statusFilter.value) return false;
    if (keyword.value && !`${u.username} ${u.email} ${u.mc_name ?? ""}`.toLowerCase().includes(keyword.value.toLowerCase())) return false;
    return true;
  }),
);

const statCards = computed(() => [
  { label: "总用户数", value: stats.value?.total, tone: "green" },
  { label: "待审核申请", value: stats.value?.pending_applications, tone: "amber" },
  { label: "已封禁", value: stats.value?.banned, tone: "pink" },
  { label: "本周新增", value: stats.value?.week_new, tone: "blue" },
]);

const detailUa = computed(() => (detail.value ? parseUa(detail.value.last_login_ua) : null));

const detailRows = computed(() => {
  const d = detail.value;
  if (!d) return [];
  return [
    { label: "注册时间", value: fmtTime(d.created_at) },
    { label: "注册 IP", value: d.register_ip || "—" },
    { label: "最后登录", value: d.last_login_at ? fmtTime(d.last_login_at) : "从未登录" },
    { label: "最后登录 IP", value: d.last_login_ip || "—" },
    { label: "浏览器", value: detailUa.value?.browser ?? "—" },
    { label: "操作系统", value: detailUa.value?.os ?? "—" },
  ];
});
</script>

<template>
  <div class="px-6 py-6">
    <div class="flex items-center justify-between mb-6">
      <h1 class="text-[1.35rem] font-bold text-slate-900">用户管理</h1>
    </div>

    <ErrorNote :message="error" />

    <!-- 检索区 -->
    <div class="bg-white border border-slate-200 rounded-[16px] p-4 mb-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      <div class="flex flex-wrap items-center gap-3">
        <input
          v-model="keyword"
          placeholder="搜索用户名 / 游戏ID / 邮箱"
          class="flex-1 min-w-[220px] bg-slate-50 border border-slate-200 rounded-[12px] px-4 py-2 text-[0.9rem] text-slate-800 focus:outline-none focus:border-[#3b82f6] placeholder:text-slate-400"
        />
        <select
          v-model="statusFilter"
          class="bg-slate-50 border border-slate-200 rounded-[12px] px-3 py-2 text-[0.9rem] text-slate-700 focus:outline-none"
        >
          <option value="">全部状态</option>
          <option value="active">正常</option>
          <option value="banned">已封禁</option>
        </select>
        <button type="button" @click="load()" class="px-4 py-2 rounded-[12px] bg-[color:var(--green,#10b981)] text-white text-[0.88rem] font-semibold hover:bg-[color:var(--green-dark,#059669)] transition-colors">查询</button>
      </div>
      <div class="mt-3 flex items-center gap-2 flex-wrap">
        <button type="button" @click="openCreate" class="px-4 py-2 rounded-[8px] bg-white border border-slate-200 text-slate-700 text-[0.85rem] font-semibold hover:bg-slate-50 transition-colors cursor-pointer">新建用户</button>
        <button type="button" @click="openNotify" class="px-4 py-2 rounded-[8px] bg-[color:var(--green,#10b981)] text-white text-[0.85rem] font-semibold hover:bg-[color:var(--green-dark,#059669)] transition-colors cursor-pointer">批量通知</button>
        <span class="text-slate-400 text-[0.78rem]">通过邮件通知用户，单次最多 500 人；需先在「网站设置 → 邮件服务」完成配置</span>
      </div>
    </div>

    <!-- 统计卡片 -->
    <div class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
      <div v-for="c in statCards" :key="c.label" :class="`stat-card sc-${c.tone} rounded-[16px] p-4`">
        <div class="text-[0.82rem] font-medium">{{ c.label }}</div>
        <div class="text-[1.8rem] font-extrabold mt-1">{{ c.value ?? "—" }}</div>
      </div>
    </div>

    <!-- 用户表格 -->
    <div class="bg-white border border-slate-200 rounded-[16px] shadow-[0_1px_2px_rgba(0,0,0,0.04)] overflow-hidden">
      <Empty v-if="filtered.length === 0" text="暂无用户数据" />
      <div v-else class="overflow-x-auto">
        <table class="w-full text-[0.88rem]">
          <thead>
            <tr class="text-left text-slate-500 text-[0.8rem] bg-slate-50 border-b border-slate-200">
              <th class="py-3 px-4">用户名</th>
              <th class="py-3 px-4">游戏ID</th>
              <th class="py-3 px-4">邮箱</th>
              <th class="py-3 px-4">账号状态</th>
              <th class="py-3 px-4">申请状态</th>
              <th class="py-3 px-4">注册时间</th>
              <th class="py-3 px-4">最后登录</th>
              <th class="py-3 px-4">操作</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr
              v-for="(u, i) in filtered"
              :key="u.id"
              class="hover:bg-slate-50 transition-colors hm-enter"
              :style="{ animationDelay: Math.min(i, 12) * 20 + 'ms' }"
            >
              <td class="py-3 px-4 font-medium text-slate-800">
                {{ u.username }}
                <Badge v-if="u.role === 'admin'" color="yellow">管理员</Badge>
              </td>
              <td class="py-3 px-4 font-mono text-slate-600">{{ u.mc_name || "—" }}</td>
              <td class="py-3 px-4 text-slate-500 max-w-[200px] truncate" :title="u.email">{{ u.email }}</td>
              <td class="py-3 px-4"><StatusBadge :status="u.status" /></td>
              <td class="py-3 px-4">
                <StatusBadge v-if="u.app_status" :status="u.app_status" />
                <Badge v-else color="gray">未申请</Badge>
              </td>
              <td class="py-3 px-4 text-slate-500">{{ fmtTime(u.created_at) }}</td>
              <td class="py-3 px-4 text-slate-500">
                <template v-if="u.last_login_at">
                  {{ fmtTime(u.last_login_at) }}
                  <div v-if="u.last_login_ip" class="text-[0.72rem] text-slate-400 font-mono">{{ u.last_login_ip }}</div>
                </template>
                <span v-else class="text-slate-300">从未登录</span>
              </td>
              <td class="py-3 px-4">
                <div class="flex flex-wrap items-center gap-2">
                  <Btn size="sm" variant="ghost" @click="openDetail(u)">详情</Btn>
                  <span v-if="me?.id === u.id" class="text-[0.78rem] text-slate-400">当前登录账号</span>
                  <Btn
                    v-else-if="u.status === 'banned'"
                    size="sm"
                    variant="ghost"
                    :disabled="busyId === u.id"
                    @click="change(u.id, { status: 'active' })"
                  >解封</Btn>
                  <Btn
                    v-else
                    size="sm"
                    variant="danger"
                    :disabled="busyId === u.id"
                    @click="change(u.id, { status: 'banned' })"
                  >封禁</Btn>
                  <template v-if="me?.id !== u.id">
                    <Btn
                      v-if="u.role === 'admin'"
                      size="sm"
                      variant="ghost"
                      :disabled="busyId === u.id"
                      @click="change(u.id, { role: 'user' })"
                    >取消管理员</Btn>
                    <Btn
                      v-else
                      size="sm"
                      variant="ghost"
                      :disabled="busyId === u.id"
                      @click="change(u.id, { role: 'admin' })"
                    >设为管理员</Btn>
                  </template>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- 用户详情弹窗：登录信息 + 改邮箱 + 重置密码 -->
    <Modal
      :open="!!detail"
      :on-close="closeDetail"
      overlay-class-name="z-50 bg-black/40"
      panel-class-name="bg-white rounded-[16px] p-6 w-full max-w-lg shadow-xl max-h-[90vh] overflow-y-auto"
    >
      <template v-if="detail">
        <div class="flex items-center justify-between mb-4">
          <h3 class="text-[1.05rem] font-bold text-slate-800">
            用户详情：{{ detail.username }}
            <Badge v-if="detail.role === 'admin'" color="yellow">管理员</Badge>
          </h3>
          <button type="button" @click="closeDetail" class="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center cursor-pointer" aria-label="关闭">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" /></svg>
          </button>
        </div>

        <!-- 登录与注册信息 -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
          <div v-for="row in detailRows" :key="row.label" class="bg-slate-50 rounded-[12px] px-4 py-3">
            <div class="text-[0.72rem] text-slate-400 mb-1">{{ row.label }}</div>
            <div class="text-[0.88rem] text-slate-800 font-medium break-all">{{ row.value }}</div>
          </div>
        </div>
        <div v-if="detail.last_login_ua" class="mb-4 px-4 py-3 rounded-[12px] bg-slate-50 border border-slate-100">
          <div class="text-[0.72rem] text-slate-400 mb-1">完整 UA（最后登录）</div>
          <div class="text-[0.72rem] text-slate-500 font-mono break-all leading-relaxed">{{ detail.last_login_ua }}</div>
        </div>

        <!-- 头像与积分 -->
        <div class="border-t border-slate-100 pt-4 mb-4">
          <h4 class="text-[0.9rem] font-bold text-slate-700 mb-3">头像与积分</h4>
          <div class="flex items-center gap-3 mb-3">
            <img v-if="editAvatar" :src="editAvatar" alt="头像预览" class="w-12 h-12 rounded-full object-cover border border-slate-200" />
            <div v-else class="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center font-bold">
              {{ detail.username.slice(0, 1).toUpperCase() }}
            </div>
            <input
              type="text"
              v-model="editAvatar"
              placeholder="头像地址：https://... 或 /static/..."
              class="flex-1 bg-slate-50 border border-slate-200 rounded-[12px] px-4 py-2 text-slate-800 text-[0.82rem] focus:outline-none focus:border-[#3b82f6]"
            />
          </div>
          <div class="flex items-center gap-2">
            <span class="text-[0.82rem] text-slate-500 shrink-0">积分</span>
            <input
              type="text"
              inputmode="numeric"
              :value="editPoints"
              @input="onPointsInput"
              class="w-32 bg-slate-50 border border-slate-200 rounded-[12px] px-4 py-2 text-slate-800 text-[0.88rem] focus:outline-none focus:border-[#3b82f6]"
            />
            <button
              type="button"
              @click="saveProfile()"
              :disabled="busyId === detail.id"
              class="ml-auto px-4 py-2 rounded-[12px] bg-[color:var(--green,#10b981)] text-white text-[0.85rem] font-semibold hover:bg-[color:var(--green-dark,#059669)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              保存头像与积分
            </button>
          </div>
        </div>

        <!-- 修改邮箱 -->
        <div class="border-t border-slate-100 pt-4 mb-4">
          <h4 class="text-[0.9rem] font-bold text-slate-700 mb-3">修改邮箱</h4>
          <div class="flex gap-2">
            <input
              type="email"
              v-model="newEmail"
              placeholder="新邮箱地址"
              class="flex-1 bg-slate-50 border border-slate-200 rounded-[12px] px-4 py-2 text-slate-800 text-[0.88rem] focus:outline-none focus:border-[#3b82f6]"
            />
            <button
              type="button"
              @click="changeEmail()"
              :disabled="busyId === detail.id || newEmail.trim() === detail.email"
              class="px-4 py-2 rounded-[12px] bg-[color:var(--green,#10b981)] text-white text-[0.85rem] font-semibold hover:bg-[color:var(--green-dark,#059669)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              保存
            </button>
          </div>
        </div>

        <!-- 重置密码 -->
        <div v-if="me?.id !== detail.id && detail.role !== 'admin'" class="border-t border-slate-100 pt-4">
          <h4 class="text-[0.9rem] font-bold text-slate-700 mb-3">重置密码</h4>
          <div class="flex gap-2">
            <input
              type="text"
              v-model="newPwd"
              placeholder="新密码（8-64 位，含字母和数字）"
              class="flex-1 bg-slate-50 border border-slate-200 rounded-[12px] px-4 py-2 text-slate-800 text-[0.88rem] focus:outline-none focus:border-[#3b82f6]"
            />
            <button
              type="button"
              @click="resetPassword()"
              :disabled="busyId === detail.id || !newPwd"
              class="px-4 py-2 rounded-[12px] bg-slate-700 text-white text-[0.85rem] font-semibold hover:bg-slate-800 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              重置
            </button>
          </div>
        </div>

        <div v-if="detailMsg.err" class="mt-3 px-4 py-3 rounded-[12px] bg-red-50 border border-red-200 text-red-600 text-[0.85rem]">{{ detailMsg.err }}</div>
        <div v-if="detailMsg.ok" class="mt-3 px-4 py-3 rounded-[12px] bg-emerald-50 border border-emerald-200 text-emerald-700 text-[0.85rem]">{{ detailMsg.ok }}</div>
      </template>
    </Modal>

    <!-- 新建用户弹窗 -->
    <Modal
      :open="createOpen"
      :on-close="closeCreate"
      overlay-class-name="z-50 bg-black/40"
      panel-class-name="bg-white rounded-[16px] p-6 w-full max-w-lg shadow-xl"
    >
      <div class="flex items-center justify-between mb-4">
        <h3 class="text-[1.05rem] font-bold text-slate-800">新建用户</h3>
        <button type="button" @click="closeCreate" class="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center cursor-pointer" aria-label="关闭">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" /></svg>
        </button>
      </div>
      <div class="flex flex-col gap-3">
        <div>
          <label class="block text-[0.82rem] font-medium text-slate-600 mb-1">用户名</label>
          <input
            v-model="createForm.username"
            placeholder="3-20 位字母 / 数字 / 下划线 / 中文"
            maxlength="20"
            class="w-full bg-slate-50 border border-slate-200 rounded-[12px] px-4 py-2 text-[0.88rem] text-slate-800 focus:outline-none focus:border-[#3b82f6]"
          />
        </div>
        <div>
          <label class="block text-[0.82rem] font-medium text-slate-600 mb-1">邮箱（可选）</label>
          <input
            type="email"
            v-model="createForm.email"
            placeholder="user@example.com"
            class="w-full bg-slate-50 border border-slate-200 rounded-[12px] px-4 py-2 text-[0.88rem] text-slate-800 focus:outline-none focus:border-[#3b82f6]"
          />
        </div>
        <div>
          <label class="block text-[0.82rem] font-medium text-slate-600 mb-1">初始密码</label>
          <input
            type="password"
            v-model="createForm.password"
            placeholder="8-64 位，含字母和数字"
            autocomplete="new-password"
            class="w-full bg-slate-50 border border-slate-200 rounded-[12px] px-4 py-2 text-[0.88rem] text-slate-800 focus:outline-none focus:border-[#3b82f6]"
          />
        </div>
        <div>
          <label class="block text-[0.82rem] font-medium text-slate-600 mb-1">角色</label>
          <select
            v-model="createForm.role"
            class="w-full bg-slate-50 border border-slate-200 rounded-[12px] px-3 py-2 text-[0.88rem] text-slate-700 focus:outline-none"
          >
            <option value="user">普通用户</option>
            <option value="admin">管理员</option>
          </select>
        </div>
        <div v-if="createMsg.err" class="px-4 py-3 rounded-[12px] bg-red-50 border border-red-200 text-red-600 text-[0.85rem]">{{ createMsg.err }}</div>
        <div v-if="createMsg.ok" class="px-4 py-3 rounded-[12px] bg-emerald-50 border border-emerald-200 text-emerald-700 text-[0.85rem]">{{ createMsg.ok }}</div>
        <div class="flex justify-end gap-2 mt-1">
          <button type="button" @click="closeCreate" class="px-4 py-2 rounded-[12px] bg-slate-100 text-slate-600 text-[0.86rem] font-semibold hover:bg-slate-200 cursor-pointer">取消</button>
          <button type="button" @click="createUser()" :disabled="createBusy" class="px-4 py-2 rounded-[12px] bg-[color:var(--green,#10b981)] text-white text-[0.86rem] font-semibold hover:bg-[color:var(--green-dark,#059669)] disabled:opacity-50 cursor-pointer">
            {{ createBusy ? "创建中..." : "创建用户" }}
          </button>
        </div>
      </div>
    </Modal>

    <!-- 批量通知弹窗 -->
    <Modal
      :open="notifyOpen"
      :on-close="closeNotify"
      overlay-class-name="z-50 bg-black/40"
      panel-class-name="bg-white rounded-[16px] p-6 w-full max-w-lg shadow-xl"
    >
      <div class="flex items-center justify-between mb-4">
        <h3 class="text-[1.05rem] font-bold text-slate-800">批量通知（邮件）</h3>
        <button type="button" @click="closeNotify" class="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center cursor-pointer" aria-label="关闭">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" /></svg>
        </button>
      </div>
      <div class="flex flex-col gap-3">
        <input
          v-model="notifySubject"
          placeholder="邮件标题"
          maxlength="200"
          class="w-full bg-slate-50 border border-slate-200 rounded-[12px] px-4 py-3 text-slate-800 text-[0.9rem] focus:outline-none focus:border-[#3b82f6]"
        />
        <textarea
          v-model="notifyContent"
          placeholder="邮件正文（支持换行）"
          rows="6"
          maxlength="5000"
          class="w-full bg-slate-50 border border-slate-200 rounded-[12px] px-4 py-3 text-slate-800 text-[0.9rem] resize-y focus:outline-none focus:border-[#3b82f6]"
        />
        <label class="flex items-center gap-2 text-[0.88rem] text-slate-700 cursor-pointer">
          <input type="checkbox" v-model="notifyOnlyActive" class="w-4 h-4 accent-emerald-500" />
          仅发送给正常状态用户（取消勾选则包含已封禁用户）
        </label>
        <div class="flex gap-2">
          <button
            type="button"
            @click="sendNotify()"
            :disabled="notifyBusy"
            class="px-4 py-2 rounded-[12px] bg-[color:var(--green,#10b981)] text-white text-[0.85rem] font-semibold hover:bg-[color:var(--green-dark,#059669)] cursor-pointer disabled:opacity-50"
          >
            {{ notifyBusy ? "发送中..." : "发送" }}
          </button>
          <button type="button" @click="closeNotify" class="px-4 py-2 rounded-[12px] bg-slate-100 text-slate-600 text-[0.85rem] font-semibold hover:bg-slate-200 cursor-pointer">关闭</button>
        </div>
        <div v-if="notifyResult" class="px-4 py-3 rounded-[12px] bg-slate-50 border border-slate-200 text-slate-700 text-[0.85rem] break-all">{{ notifyResult }}</div>
      </div>
    </Modal>
  </div>
</template>
