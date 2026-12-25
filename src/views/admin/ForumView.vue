<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { api } from "@/lib/api";
import { Btn, Card, Empty, ErrorNote, Field, Input, Select, StatusBadge, SuccessNote, TextArea, fmtTime } from "@/components/ui";

/** 官网公告（主库 announcements：首页公告区展示） */
interface HomeAnnouncement {
  id: number;
  title: string;
  status: string;
  created_at: string;
  published_at: string | null;
}

/** 论坛公告（论坛库 forum_posts：公开论坛页 + 用户中心展示） */
interface ForumAnnouncement {
  id: number;
  title: string;
  content: string;
  author_name: string;
  pinned: number;
  created_at: string;
  updated_at: string;
}

type Tag = "home" | "forum";

/** 公告与论坛合并管理：通过标签切换管理「官网公告」与「论坛公告」 */
const tag = ref<Tag>("home");
const homeList = ref<HomeAnnouncement[] | null>(null);
const forumList = ref<ForumAnnouncement[] | null>(null);
const error = ref("");
const success = ref("");
const busy = ref(false);

// 编辑态（编辑哪个标签的哪条内容）
const editingTag = ref<Tag | null>(null);
const editingId = ref<number | null>(null);
const title = ref("");
const content = ref("");
const status = ref("draft"); // 官网公告：draft / published / archived
const pinned = ref(false); // 论坛公告：置顶

async function load() {
  try {
    const [h, f] = await Promise.all([
      api<HomeAnnouncement[]>("/announce/admin/list").catch(() => []),
      api<ForumAnnouncement[]>("/forum/announcements").catch(() => []),
    ]);
    homeList.value = h;
    forumList.value = f;
  } catch (e) {
    error.value = e instanceof Error ? e.message : "加载失败";
    if (homeList.value === null) homeList.value = [];
    if (forumList.value === null) forumList.value = [];
  }
}

onMounted(() => {
  void load();
});

function startNew() {
  editingTag.value = tag.value;
  editingId.value = null;
  title.value = "";
  content.value = "";
  status.value = "draft";
  pinned.value = false;
}

async function startEditHome(id: number) {
  error.value = "";
  success.value = "";
  try {
    const a = await api<{ id: number; title: string; content: string; status: string }>(`/announce/admin/${id}`);
    editingTag.value = "home";
    editingId.value = id;
    title.value = a.title;
    content.value = a.content;
    status.value = a.status;
    pinned.value = false;
    window.scrollTo({ top: 0, behavior: "smooth" });
  } catch (e) {
    error.value = e instanceof Error ? e.message : "加载失败";
  }
}

function startEditForum(a: ForumAnnouncement) {
  editingTag.value = "forum";
  editingId.value = a.id;
  title.value = a.title;
  content.value = a.content;
  status.value = "published";
  pinned.value = a.pinned === 1;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function cancelEdit() {
  editingTag.value = null;
  editingId.value = null;
}

async function save() {
  if (!editingTag.value) return;
  error.value = "";
  success.value = "";
  busy.value = true;
  try {
    if (editingTag.value === "home") {
      const body = { title: title.value.trim(), content: content.value.trim(), status: status.value };
      if (editingId.value) {
        await api(`/announce/admin/update`, { method: "POST", body: JSON.stringify({ ...body, id: editingId.value }) });
        success.value = "官网公告已更新";
      } else {
        await api("/announce/admin/create", { method: "POST", body: JSON.stringify(body) });
        success.value = "官网公告已创建";
      }
    } else {
      const body = { title: title.value.trim(), content: content.value.trim(), pinned: pinned.value };
      if (editingId.value) {
        await api(`/forum/admin/announcements/${editingId.value}`, { method: "PUT", body: JSON.stringify(body) });
        success.value = "论坛公告已更新";
      } else {
        await api("/forum/admin/announcements", { method: "POST", body: JSON.stringify(body) });
        success.value = "论坛公告已发布";
      }
    }
    cancelEdit();
    await load();
  } catch (err) {
    error.value = err instanceof Error ? err.message : "保存失败";
  } finally {
    busy.value = false;
  }
}

async function removeHome(id: number) {
  error.value = "";
  success.value = "";
  try {
    await api("/announce/admin/delete", { method: "POST", body: JSON.stringify({ id }) });
    if (editingTag.value === "home" && editingId.value === id) cancelEdit();
    success.value = "已删除";
    await load();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "删除失败";
  }
}

async function removeForum(a: ForumAnnouncement) {
  if (!confirm(`确定删除公告「${a.title}」？`)) return;
  error.value = "";
  success.value = "";
  try {
    await api(`/forum/admin/announcements/${a.id}`, { method: "DELETE" });
    if (editingTag.value === "forum" && editingId.value === a.id) cancelEdit();
    success.value = "已删除";
    await load();
  } catch (err) {
    error.value = err instanceof Error ? err.message : "删除失败";
  }
}

const editing = computed(() => editingTag.value !== null);

const tabs = computed(() => [
  { value: "home" as Tag, label: `官网公告${homeList.value ? `（${homeList.value.length}）` : ""}` },
  { value: "forum" as Tag, label: `论坛公告${forumList.value ? `（${forumList.value.length}）` : ""}` },
]);

function switchTag(value: Tag) {
  tag.value = value;
  if (editing.value && editingTag.value !== value) cancelEdit();
}

function togglePinned(e: Event) {
  pinned.value = (e.target as HTMLInputElement).checked;
}
</script>

<template>
  <div class="px-6 py-6">
    <div class="flex items-center justify-between mb-6 flex-wrap gap-3">
      <h1 class="text-[1.35rem] font-bold text-slate-900">公告与论坛</h1>
      <Btn variant="ghost" @click="editing ? cancelEdit() : startNew()">{{ editing ? "取消编辑" : "发布公告" }}</Btn>
    </div>

    <!-- 标签切换 -->
    <div class="flex gap-1 mb-6 bg-slate-100 rounded-[12px] p-1 w-fit">
      <button
        v-for="t in tabs"
        :key="t.value"
        type="button"
        :class="`px-4 py-2 rounded-[8px] text-[0.88rem] font-medium transition-colors cursor-pointer ${
          tag === t.value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
        }`"
        @click="switchTag(t.value)"
      >
        {{ t.label }}
      </button>
    </div>

    <ErrorNote :message="error" />
    <SuccessNote :message="success" />

    <template v-if="tag === 'home'">
      <p class="text-[0.85rem] text-slate-500 mb-4">官网首页「官方公告」区展示的内容；状态设为「发布」后对外可见。</p>
      <Card v-if="editing && editingTag === 'home'" class="mb-6">
        <h3 class="text-[1.05rem] font-bold text-slate-800 mb-4">{{ editingId ? `编辑官网公告 #${editingId}` : "新建官网公告" }}</h3>
        <form class="flex flex-col gap-4" @submit.prevent="save">
          <div class="grid grid-cols-1 md:grid-cols-[1fr_180px] gap-4">
            <Field label="标题">
              <Input v-model="title" placeholder="公告标题" :maxlength="100" required />
            </Field>
            <Field label="状态">
              <Select v-model="status">
                <option value="draft">草稿</option>
                <option value="published">发布</option>
                <option v-if="editingId" value="archived">归档</option>
              </Select>
            </Field>
          </div>
          <Field label="内容">
            <TextArea v-model="content" placeholder="公告正文" :maxlength="20000" required />
          </Field>
          <div class="flex gap-2">
            <Btn type="submit" :disabled="busy">{{ busy ? "保存中..." : "保存" }}</Btn>
            <Btn type="button" variant="ghost" @click="cancelEdit">取消编辑</Btn>
          </div>
        </form>
      </Card>

      <Card>
        <h3 class="text-[1.05rem] font-bold text-slate-800 mb-4">官网公告列表
          <span class="ml-2 text-[0.82rem] font-normal text-slate-400">{{ homeList === null ? "" : `共 ${homeList.length} 条` }}</span>
        </h3>
        <Empty v-if="homeList === null" text="加载中..." />
        <Empty v-else-if="homeList.length === 0" text="暂无官网公告，点击右上角发布" />
        <div v-else class="flex flex-col divide-y divide-slate-100">
          <div
            v-for="a in homeList"
            :key="a.id"
            class="py-4 flex items-center justify-between gap-3 hm-enter"
          >
            <div class="min-w-0">
              <div class="text-slate-800 font-medium truncate">{{ a.title }}</div>
              <div class="mt-1 text-[0.78rem] text-slate-500">
                {{ fmtTime(a.created_at) }}
                <span v-if="a.published_at" class="ml-3">发布于 {{ fmtTime(a.published_at) }}</span>
              </div>
            </div>
            <div class="flex items-center gap-2 flex-shrink-0">
              <StatusBadge :status="a.status" />
              <Btn size="sm" variant="ghost" @click="startEditHome(a.id)">编辑</Btn>
              <Btn size="sm" variant="danger" @click="removeHome(a.id)">删除</Btn>
            </div>
          </div>
        </div>
      </Card>
    </template>

    <template v-else>
      <p class="text-[0.85rem] text-slate-500 mb-4">官网「论坛」页（无需登录即可查看）与用户中心论坛页展示的内容；置顶的公告排在最前。</p>
      <Card v-if="editing && editingTag === 'forum'" class="mb-6">
        <h3 class="text-[1.05rem] font-bold text-slate-800 mb-4">{{ editingId ? `编辑论坛公告 #${editingId}` : "发布论坛公告" }}</h3>
        <form class="flex flex-col gap-4" @submit.prevent="save">
          <Field label="标题">
            <Input v-model="title" :maxlength="120" placeholder="公告标题" required />
          </Field>
          <Field label="内容">
            <TextArea v-model="content" :maxlength="10000" :rows="6" placeholder="公告正文，支持换行" required />
          </Field>
          <label class="flex items-center gap-2 text-[0.88rem] text-slate-700 cursor-pointer">
            <input type="checkbox" :checked="pinned" class="w-4 h-4 accent-emerald-500" @change="togglePinned" />
            置顶显示
          </label>
          <div class="flex gap-2">
            <Btn type="submit" :disabled="busy">{{ busy ? "保存中..." : editingId ? "保存修改" : "发布公告" }}</Btn>
            <Btn type="button" variant="ghost" @click="cancelEdit">取消编辑</Btn>
          </div>
        </form>
      </Card>

      <Card>
        <h3 class="text-[1.05rem] font-bold text-slate-800 mb-4">论坛公告列表
          <span class="ml-2 text-[0.82rem] font-normal text-slate-400">{{ forumList === null ? "" : `共 ${forumList.length} 条` }}</span>
        </h3>
        <Empty v-if="forumList === null" text="加载中..." />
        <Empty v-else-if="forumList.length === 0" text="暂无论坛公告，点击右上角发布" />
        <div v-else class="flex flex-col divide-y divide-slate-100">
          <div
            v-for="a in forumList"
            :key="a.id"
            class="py-3 flex items-start justify-between gap-3 hm-enter"
          >
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2">
                <span v-if="a.pinned === 1" class="px-2 py-1 rounded-full bg-red-50 border border-red-200 text-red-600 text-[0.66rem] font-semibold flex-shrink-0">置顶</span>
                <span class="text-[0.92rem] font-semibold text-slate-800 truncate">{{ a.title }}</span>
              </div>
              <div class="mt-1 text-[0.82rem] text-slate-500 line-clamp-2 whitespace-pre-wrap">{{ a.content }}</div>
              <div class="mt-1 text-[0.72rem] text-slate-400">{{ a.author_name }} · {{ fmtTime(a.created_at) }}{{ a.updated_at !== a.created_at ? `（编辑于 ${fmtTime(a.updated_at)}）` : "" }}</div>
            </div>
            <div class="flex flex-col sm:flex-row gap-2 flex-shrink-0">
              <Btn size="sm" variant="ghost" @click="startEditForum(a)">编辑</Btn>
              <Btn size="sm" variant="ghost" @click="removeForum(a)">
                <span class="text-red-600">删除</span>
              </Btn>
            </div>
          </div>
        </div>
      </Card>
    </template>
  </div>
</template>
