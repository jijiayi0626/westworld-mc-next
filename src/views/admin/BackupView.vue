<script setup lang="ts">
import { onMounted, ref } from "vue";
import { api } from "@/lib/api";
import { Badge, Btn, Card, Empty, ErrorNote, Field, Input, PageHeader, Select, SuccessNote, fmtTime } from "@/components/ui";

interface BackupItem {
  key: string;
  filename: string;
  size: number;
  uploaded: string | null;
  mode: string;
}

interface RestoreResult {
  restored: Record<string, number>;
  wiped: string[];
  errors: string[];
  warnings: string[];
}

function fmtSize(bytes: number): string {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let v = bytes;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${v.toFixed(v >= 100 ? 0 : 1)} ${units[i]}`;
}

const mode = ref<"safe" | "full">("safe");
const items = ref<BackupItem[] | null>(null);
const error = ref("");
const success = ref("");
const busy = ref("");
const lastCounts = ref<Record<string, number> | null>(null);

// 恢复
const restoreKey = ref("");
const uploadName = ref("");
const uploadText = ref("");
const wipe = ref(false);
const confirmText = ref("");
const restoreResult = ref<RestoreResult | null>(null);
const fileRef = ref<HTMLInputElement | null>(null);

async function load() {
  try {
    const data = await api<{ items: BackupItem[] }>("/backup/admin/list");
    items.value = data.items;
  } catch (e) {
    items.value = [];
    error.value = e instanceof Error ? e.message : "读取备份列表失败";
  }
}

onMounted(() => {
  void load();
});

async function downloadBlob(url: string, fallbackName: string) {
  const res = await fetch(url);
  if (!res.ok) {
    let message = `下载失败（HTTP ${res.status}）`;
    try {
      const body = (await res.json()) as { message?: string };
      if (body.message) message = body.message;
    } catch {
      /* 非 JSON 错误响应 */
    }
    throw new Error(message);
  }
  const disposition = res.headers.get("Content-Disposition") || "";
  const match = /filename="?([^";]+)"?/.exec(disposition);
  const name = match?.[1] || fallbackName;
  const blob = await res.blob();
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(href);
}

async function exportLocal() {
  error.value = "";
  success.value = "";
  busy.value = "export";
  try {
    await downloadBlob(`/api/backup/admin/export?mode=${mode.value}`, `mc-next-${mode.value}.json`);
    success.value = `已导出${mode.value === "full" ? "完整" : "配置"}备份到本地`;
  } catch (e) {
    error.value = e instanceof Error ? e.message : "导出失败";
  } finally {
    busy.value = "";
  }
}

async function createBackup() {
  error.value = "";
  success.value = "";
  lastCounts.value = null;
  busy.value = "create";
  try {
    const data = await api<{ key: string; size: number; counts: Record<string, number>; truncated: string[]; errors: string[] }>(
      "/backup/admin/create",
      { method: "POST", body: JSON.stringify({ mode: mode.value }) },
    );
    lastCounts.value = data.counts;
    const extra = data.truncated.length ? `；${data.truncated.length} 张表超限已截断` : "";
    success.value = `备份已保存到 R2：${data.key}（${fmtSize(data.size)}${extra}）`;
    if (data.errors.length) error.value = `部分表读取失败：${data.errors.join("；")}`;
    await load();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "创建备份失败";
  } finally {
    busy.value = "";
  }
}

async function downloadSaved(item: BackupItem) {
  error.value = "";
  success.value = "";
  busy.value = item.key;
  try {
    await downloadBlob(`/api/backup/admin/download?key=${encodeURIComponent(item.key)}`, item.filename);
    success.value = `已下载 ${item.filename}`;
  } catch (e) {
    error.value = e instanceof Error ? e.message : "下载失败";
  } finally {
    busy.value = "";
  }
}

async function removeBackup(item: BackupItem) {
  if (!window.confirm(`确定删除备份 ${item.filename}？删除后不可恢复。`)) return;
  error.value = "";
  success.value = "";
  busy.value = item.key;
  try {
    await api("/backup/admin/delete", { method: "POST", body: JSON.stringify({ key: item.key }) });
    success.value = `已删除 ${item.filename}`;
    if (restoreKey.value === item.key) restoreKey.value = "";
    await load();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "删除失败";
  } finally {
    busy.value = "";
  }
}

async function pickFile(file: File | null) {
  error.value = "";
  success.value = "";
  restoreResult.value = null;
  if (!file) {
    uploadName.value = "";
    uploadText.value = "";
    return;
  }
  if (file.size > 20 * 1024 * 1024) {
    error.value = "备份文件超过 20MB 限制";
    return;
  }
  try {
    const text = await file.text();
    JSON.parse(text);
    uploadName.value = file.name;
    uploadText.value = text;
    restoreKey.value = "";
  } catch {
    uploadName.value = "";
    uploadText.value = "";
    error.value = "所选文件不是合法 JSON 备份";
  }
}

function onFileChange(e: Event) {
  void pickFile((e.target as HTMLInputElement).files?.[0] ?? null);
}

async function restore() {
  if (confirmText.value !== "RESTORE") {
    error.value = "请输入 RESTORE 确认恢复操作";
    return;
  }
  if (!restoreKey.value && !uploadText.value) {
    error.value = "请选择已保存的备份或上传备份文件";
    return;
  }
  const target = restoreKey.value || uploadName.value;
  if (!window.confirm(`将用「${target}」覆盖导入数据${wipe.value ? "，并先清空所选数据表" : ""}。确定继续？`)) return;
  error.value = "";
  success.value = "";
  restoreResult.value = null;
  busy.value = "restore";
  try {
    const body = restoreKey.value
      ? JSON.stringify({ key: restoreKey.value, confirm: "RESTORE", wipe: wipe.value })
      : JSON.stringify({ backup: JSON.parse(uploadText.value), confirm: "RESTORE", wipe: wipe.value });
    const data = await api<RestoreResult>("/backup/admin/restore", { method: "POST", body });
    restoreResult.value = data;
    const total = Object.values(data.restored).reduce((a, b) => a + b, 0);
    success.value = `恢复完成，共写入 ${total} 行`;
    if (data.errors.length) error.value = `部分表恢复失败：${data.errors.join("；")}`;
    confirmText.value = "";
    await load();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "恢复失败";
  } finally {
    busy.value = "";
  }
}

function selectRestoreSource(item: BackupItem) {
  restoreKey.value = item.key;
  uploadName.value = "";
  uploadText.value = "";
  confirmText.value = "";
  if (fileRef.value) fileRef.value.value = "";
}

function onRestoreKeyInput(v: string) {
  restoreKey.value = v;
  uploadName.value = "";
  uploadText.value = "";
}
</script>

<template>
  <PageHeader title="数据备份" desc="导出站点数据库快照，保存到 R2 或从备份恢复" />

  <ErrorNote :message="error" />
  <SuccessNote :message="success" />

  <Card class="mb-6">
    <h3 class="text-[1.05rem] font-bold text-slate-800 mb-1">创建备份</h3>
    <p class="text-[0.8rem] text-slate-400 mb-4">
      「配置备份」仅包含站点内容、商品、服务器等可公开配置并自动抹除密钥；「完整备份」包含用户、订单、工单等全部数据，
      内含密码哈希与绑定信息，请妥善保管。
    </p>
    <div class="flex flex-wrap items-end gap-3">
      <Field label="备份模式">
        <Select :model-value="mode" @update:model-value="(v) => (mode = v === 'full' ? 'full' : 'safe')" class="w-[220px]">
          <option value="safe">配置备份（不含用户与密钥）</option>
          <option value="full">完整备份（包含全部数据）</option>
        </Select>
      </Field>
      <Btn @click="exportLocal" :disabled="!!busy" variant="ghost">{{ busy === "export" ? "导出中..." : "下载到本地" }}</Btn>
      <Btn @click="createBackup" :disabled="!!busy">{{ busy === "create" ? "备份中..." : "备份并保存到 R2" }}</Btn>
    </div>
    <div v-if="mode === 'full'" class="mt-3 px-4 py-3 rounded-[12px] bg-amber-50 border border-amber-200 text-amber-700 text-[0.82rem]">
      完整备份包含敏感数据，请勿上传到公开渠道或提交进代码仓库。
    </div>
    <div v-if="lastCounts" class="mt-3 text-[0.8rem] text-slate-500 break-words">
      本次行数：{{ Object.entries(lastCounts).map(([k, v]) => `${k} ${v}`).join(" · ") || "无数据" }}
    </div>
  </Card>

  <Card class="mb-6">
    <div class="flex items-center justify-between gap-3 mb-3">
      <h3 class="text-[1.05rem] font-bold text-slate-800">R2 中的备份</h3>
      <Btn size="sm" variant="ghost" @click="load()" :disabled="!!busy">刷新</Btn>
    </div>
    <Empty v-if="items === null" text="加载中..." />
    <Empty v-else-if="items.length === 0" text="暂无已保存的备份" />
    <div v-else class="flex flex-col divide-y divide-slate-100">
      <div v-for="item in items" :key="item.key" class="py-3 flex flex-wrap items-center gap-3">
        <div class="min-w-0 flex-1">
          <div class="text-[0.88rem] text-slate-800 font-medium break-all">{{ item.filename }}</div>
          <div class="text-[0.76rem] text-slate-400 mt-1">
            {{ fmtSize(item.size) }} · {{ fmtTime(item.uploaded) }}
            <Badge v-if="item.mode" :color="item.mode === 'full' ? 'yellow' : 'blue'">{{ item.mode === "full" ? "完整" : "配置" }}</Badge>
          </div>
        </div>
        <div class="flex gap-2">
          <Btn size="sm" variant="ghost" @click="downloadSaved(item)" :disabled="!!busy">
            {{ busy === item.key ? "处理中..." : "下载" }}
          </Btn>
          <Btn size="sm" variant="subtle" @click="selectRestoreSource(item)" :disabled="!!busy">选为恢复源</Btn>
          <Btn size="sm" variant="danger" @click="removeBackup(item)" :disabled="!!busy">删除</Btn>
        </div>
      </div>
    </div>
  </Card>

  <Card>
    <h3 class="text-[1.05rem] font-bold text-slate-800 mb-1">恢复数据</h3>
    <p class="text-[0.8rem] text-slate-400 mb-4">
      恢复会按备份中的表执行 INSERT OR REPLACE；勾选「先清空数据表」会删除所选表现有数据，请务必先另行备份。
    </p>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <Field label="从 R2 备份恢复" :hint="restoreKey ? `已选择：${restoreKey.slice('backups/'.length)}` : '在上方列表点击「选为恢复源」'">
        <Input :model-value="restoreKey" @update:model-value="onRestoreKeyInput" placeholder="backups/mc-next-safe-....json" />
      </Field>
      <Field label="或上传备份文件" :hint="uploadName ? `已选择：${uploadName}` : '仅支持本系统导出的 JSON，最大 20MB'">
        <input
          ref="fileRef"
          type="file"
          accept="application/json,.json"
          @change="onFileChange"
          class="block w-full text-[0.85rem] text-slate-500 file:mr-3 file:px-3 file:py-2 file:rounded-[8px] file:border-0 file:bg-slate-100 file:text-slate-700 file:font-semibold"
        />
      </Field>
    </div>

    <div class="mt-4 flex flex-wrap items-end gap-3">
      <Field label="确认口令" hint="输入大写 RESTORE 后才能执行">
        <Input v-model="confirmText" placeholder="RESTORE" class="w-[180px]" />
      </Field>
      <label class="flex items-center gap-2 text-[0.85rem] text-red-600 pb-3">
        <input type="checkbox" v-model="wipe" />
        先清空数据表
      </label>
      <Btn variant="danger" @click="restore" :disabled="!!busy || confirmText !== 'RESTORE' || (!restoreKey && !uploadText)">
        {{ busy === "restore" ? "恢复中..." : "开始恢复" }}
      </Btn>
    </div>

    <div v-if="restoreResult" class="mt-4 rounded-[12px] border border-slate-200 bg-slate-50 p-4 text-[0.82rem] text-slate-600">
      <div class="font-semibold text-slate-700 mb-2">恢复结果</div>
      <div class="break-words">
        {{ Object.entries(restoreResult.restored).map(([k, v]) => `${k}: ${v} 行`).join(" · ") || "没有写入任何数据" }}
      </div>
      <div v-if="restoreResult.wiped.length > 0" class="mt-1 text-amber-700">已清空：{{ restoreResult.wiped.join("、") }}</div>
      <div v-if="restoreResult.warnings.length > 0" class="mt-1 text-amber-700">提示：{{ restoreResult.warnings.join("；") }}</div>
      <div v-if="restoreResult.errors.length > 0" class="mt-1 text-red-600">错误：{{ restoreResult.errors.join("；") }}</div>
    </div>
  </Card>
</template>
