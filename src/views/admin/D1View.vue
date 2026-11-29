<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { api } from "@/lib/api";
import { Btn, Card, Empty, ErrorNote, Field, Input, PageHeader, SuccessNote } from "@/components/ui";

interface TableRow {
  name: string;
  rows: number;
}

interface LocalDb {
  name: string;
  rows: number;
  table_count: number;
  tables: TableRow[];
  bound?: boolean;
}

interface Analytics {
  readQueries: number;
  writeQueries: number;
  rowsRead: number;
  rowsWritten: number;
}

interface RemoteDb {
  uuid: string;
  name: string;
  file_size: number;
  num_tables: number;
  analytics: Analytics | null;
}

interface UsageResp {
  configured: boolean;
  account_id: string;
  local: { main: LocalDb; forum: LocalDb };
  remote?: RemoteDb[];
  remote_error?: string;
  analytics_error?: string;
}

const FREE_STORAGE = 5 * 1024 * 1024 * 1024;
const FREE_ROWS_READ = 5_000_000;
const FREE_ROWS_WRITTEN = 100_000;

const fmtBytes = (n: number) => {
  if (!n) return "—";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(2)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
};

const pct = (used: number, total: number) => {
  if (!used) return 0;
  return Math.min(100, (used / total) * 100);
};

const fmtNum = (n: number) => n.toLocaleString("zh-CN");

const data = ref<UsageResp | null>(null);
const error = ref("");
const success = ref("");
const busy = ref(false);
const accountId = ref("");
const token = ref("");

async function load() {
  busy.value = true;
  try {
    const res = await api<UsageResp>("/admin/d1-usage");
    data.value = res;
    if (!accountId.value) accountId.value = res.account_id || "";
  } catch (e) {
    error.value = e instanceof Error ? e.message : "D1 用量加载失败";
  } finally {
    busy.value = false;
  }
}

onMounted(() => {
  void load();
});

async function saveConfig() {
  error.value = "";
  success.value = "";
  busy.value = true;
  try {
    await api("/admin/d1-usage/config", {
      method: "POST",
      body: JSON.stringify({ account_id: accountId.value.trim(), token: token.value.trim() }),
    });
    token.value = "";
    success.value = "Cloudflare 用量查询已保存";
    await load();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "保存失败";
  } finally {
    busy.value = false;
  }
}

async function clearToken() {
  error.value = "";
  success.value = "";
  busy.value = true;
  try {
    await api("/admin/d1-usage/config", {
      method: "POST",
      body: JSON.stringify({ account_id: accountId.value.trim(), clear_token: true }),
    });
    success.value = "已清除 Cloudflare Token";
    await load();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "清除失败";
  } finally {
    busy.value = false;
  }
}

function remoteFor(dbName: string): RemoteDb | undefined {
  return (data.value?.remote ?? []).find((r) => r.name === dbName || r.uuid === dbName);
}

const dbs = computed(() => {
  const d = data.value;
  if (!d) return [];
  return [
    { local: d.local.main, remoteName: "mc-next", freeNote: "主库：用户、积分、商城、工单、通知等" },
    {
      local: d.local.forum,
      remoteName: "westworld-forum",
      freeNote: d.local.forum.bound ? "社区库：帖子、评论、私信、群聊、举报等" : "未绑定 FORUM_DB，当前回退主库",
    },
  ];
});

function dbSize(local: LocalDb, remoteName: string) {
  return remoteFor(remoteName)?.file_size ?? 0;
}

function barWidth(local: LocalDb, remoteName: string) {
  const size = dbSize(local, remoteName);
  return `${Math.max(pct(size, FREE_STORAGE), size ? 0.5 : 0)}%`;
}

function topTables(local: LocalDb) {
  return [...local.tables].sort((a, b) => b.rows - a.rows).slice(0, 8);
}

function metricsFor(remoteName: string) {
  const analytics = remoteFor(remoteName)?.analytics;
  if (!analytics) return null;
  return [
    { label: "24h 读查询", value: fmtNum(analytics.readQueries) },
    { label: "24h 读行数", value: `${fmtNum(analytics.rowsRead)} / ${fmtNum(FREE_ROWS_READ)}` },
    { label: "24h 写查询", value: fmtNum(analytics.writeQueries) },
    { label: "24h 写行数", value: `${fmtNum(analytics.rowsWritten)} / ${fmtNum(FREE_ROWS_WRITTEN)}` },
  ];
}
</script>

<template>
  <div class="px-6 py-6">
    <PageHeader
      title="D1 用量"
      desc="查看主库与社区库的存储、表行数和近 24 小时读写；免费额度为每库 5 GB 存储、每天 500 万行读、10 万行写。"
    />

    <ErrorNote :message="error" />
    <SuccessNote :message="success" />
    <ErrorNote v-if="data?.remote_error" :message="`Cloudflare 接口：${data.remote_error}`" />
    <ErrorNote v-if="data?.analytics_error" :message="`用量分析：${data.analytics_error}`" />

    <Card class="mb-6">
      <h3 class="text-[1.05rem] font-bold text-slate-800 mb-1">Cloudflare 实时数据（可选）</h3>
      <p class="text-[0.8rem] text-slate-400 mb-4">
        填写账户 ID 与只读 API Token 后，可显示数据库大小和 24 小时读写量。Token 需要
        <span class="font-mono text-slate-600"> D1:Read </span>与
        <span class="font-mono text-slate-600"> Account Analytics:Read </span>权限，保存后加密存放。
      </p>
      <div class="grid gap-3 sm:grid-cols-2">
        <Field label="账户 ID">
          <Input v-model="accountId" placeholder="Cloudflare Account ID" />
        </Field>
        <Field label="API Token" :hint="data?.configured ? '已保存，留空不修改' : '只读 Token'">
          <Input
            v-model="token"
            type="password"
            :placeholder="data?.configured ? '••••••（留空不修改）' : '粘贴只读 Token'"
            autocomplete="new-password"
          />
        </Field>
      </div>
      <div class="mt-4 flex flex-wrap items-center gap-2">
        <Btn :disabled="busy" @click="saveConfig">
          {{ busy ? "保存中..." : "保存并刷新" }}
        </Btn>
        <Btn variant="ghost" :disabled="busy" @click="load">
          刷新用量
        </Btn>
        <Btn v-if="data?.configured" variant="danger" :disabled="busy" @click="clearToken">
          清除 Token
        </Btn>
      </div>
    </Card>

    <Card v-if="data === null">
      <Empty text="正在统计 D1 用量..." />
    </Card>
    <template v-else>
      <Card v-for="db in dbs" :key="db.local.name" class="mb-6">
        <div class="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <h3 class="text-[1.05rem] font-bold text-slate-800">{{ db.local.name }}</h3>
            <p class="text-[0.78rem] text-slate-400 mt-1">{{ db.freeNote }}</p>
          </div>
          <div class="text-right">
            <div class="text-[1.5rem] font-bold text-slate-800">{{ fmtBytes(dbSize(db.local, db.remoteName)) }}</div>
            <div class="text-[0.75rem] text-slate-400">已用存储 / {{ fmtBytes(FREE_STORAGE) }} 免费额度</div>
          </div>
        </div>

        <div class="mb-4">
          <div class="h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              class="h-full rounded-full bg-emerald-500 transition-all"
              :style="{ width: barWidth(db.local, db.remoteName) }"
            />
          </div>
          <div class="mt-2 flex justify-between text-[0.72rem] text-slate-400">
            <span>存储占用 {{ pct(dbSize(db.local, db.remoteName), FREE_STORAGE).toFixed(3) }}%</span>
            <span>{{ db.local.table_count }} 张表 · {{ fmtNum(db.local.rows) }} 行</span>
          </div>
        </div>

        <div v-if="metricsFor(db.remoteName)" class="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div
            v-for="m in metricsFor(db.remoteName) ?? []"
            :key="m.label"
            class="rounded-[12px] border border-slate-200 bg-slate-50 px-3 py-3"
          >
            <div class="text-[0.72rem] text-slate-400">{{ m.label }}</div>
            <div class="mt-1 text-[0.9rem] font-semibold text-slate-700">{{ m.value }}</div>
          </div>
        </div>
        <p v-else class="text-[0.8rem] text-slate-400">未配置 Cloudflare 用量查询，暂只能查看本地表行数。</p>

        <div class="mt-4">
          <p class="mb-2 text-[0.8rem] font-medium text-slate-600">行数最多的表</p>
          <Empty v-if="topTables(db.local).length === 0" text="暂无表" />
          <div v-else class="grid gap-2 sm:grid-cols-2">
            <div
              v-for="t in topTables(db.local)"
              :key="t.name"
              class="flex items-center justify-between rounded-[8px] bg-slate-50 px-3 py-2 text-[0.8rem]"
            >
              <span class="truncate font-mono text-slate-500">{{ t.name }}</span>
              <span class="ml-3 flex-shrink-0 font-semibold text-slate-700">{{ t.rows < 0 ? "—" : fmtNum(t.rows) }}</span>
            </div>
          </div>
        </div>
      </Card>
    </template>
  </div>
</template>
