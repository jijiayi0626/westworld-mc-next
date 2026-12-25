<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { api } from "@/lib/api";
import { Btn, Card, ErrorNote, Field, Input, PageHeader, Select, SuccessNote, TextArea, Empty, StatusBadge, fmtTime } from "@/components/ui";

interface Application {
  id: number;
  mc_name: string;
  type: string;
  status: string;
  created_at: string;
  reviewed_at: string | null;
  review_note: string;
  reviewer: string | null;
}

const list = ref<Application[] | null>(null);
const error = ref("");
const success = ref("");
const busy = ref(false);

const mcName = ref("");
const type = ref("java");
const intro = ref("");
const channel = ref("");

async function load() {
  try {
    list.value = await api<Application[]>("/application/mine");
  } catch (e) {
    error.value = e instanceof Error ? e.message : "加载失败";
    if (list.value === null) list.value = [];
  }
}

onMounted(() => {
  void load();
});

async function submit() {
  error.value = "";
  success.value = "";
  busy.value = true;
  try {
    await api("/application/submit", {
      method: "POST",
      body: JSON.stringify({ mc_name: mcName.value.trim(), type: type.value, intro: intro.value.trim(), channel: channel.value.trim() }),
    });
    success.value = "申请已提交，请等待管理员审核";
    mcName.value = "";
    intro.value = "";
    channel.value = "";
    await load();
  } catch (err) {
    error.value = err instanceof Error ? err.message : "提交失败";
  } finally {
    busy.value = false;
  }
}

const hasPending = computed(() => list.value?.some((a) => a.status === "pending"));
</script>

<template>
  <div>
    <PageHeader title="入服申请" desc="申请白名单，通过审核后即可进入服务器" />

    <Card v-if="!hasPending" class="mb-6">
      <h3 class="text-[1.05rem] font-bold text-slate-800 mb-4">新申请</h3>
      <form class="flex flex-col gap-4" @submit.prevent="submit">
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="游戏名" hint="3-16 位字母/数字/下划线，与游戏内一致">
            <Input v-model="mcName" placeholder="如 Steve_01" :maxlength="16" required />
          </Field>
          <Field label="客户端">
            <Select v-model="type">
              <option value="java">Java 版</option>
              <option value="bedrock">基岩版</option>
            </Select>
          </Field>
        </div>
        <Field label="自我介绍" hint="简单介绍自己，如游玩经历、为何想加入等">
          <TextArea v-model="intro" placeholder="介绍一下自己吧~" :maxlength="2000" required />
        </Field>
        <Field label="从哪里了解到本服" hint="选填">
          <Input v-model="channel" placeholder="如：朋友推荐 / QQ 群 / 服务器列表" :maxlength="50" />
        </Field>
        <ErrorNote :message="error" />
        <SuccessNote :message="success" />
        <div>
          <Btn type="submit" :disabled="busy">{{ busy ? "提交中..." : "提交申请" }}</Btn>
        </div>
      </form>
    </Card>

    <Card>
      <h3 class="text-[1.05rem] font-bold text-slate-800 mb-4">我的申请记录</h3>
      <Empty v-if="list === null" text="加载中..." />
      <Empty v-else-if="list.length === 0" text="还没有提交过申请" />
      <div v-else class="flex flex-col divide-y divide-slate-100">
        <div v-for="a in list" :key="a.id" class="py-4">
          <div class="flex items-center justify-between gap-3">
            <div class="flex items-center gap-3">
              <span class="font-mono text-slate-800 font-semibold">{{ a.mc_name }}</span>
              <StatusBadge :status="a.status" />
              <span class="text-[0.78rem] text-slate-500">{{ a.type === "bedrock" ? "基岩版" : "Java" }}</span>
            </div>
            <span class="text-[0.78rem] text-slate-500">{{ fmtTime(a.created_at) }}</span>
          </div>
          <div
            v-if="a.status === 'rejected' && a.review_note"
            class="mt-2 px-3 py-2 text-[0.82rem] text-red-600 bg-red-50 border border-red-200 rounded-[8px]"
          >
            拒绝原因：{{ a.review_note }}
          </div>
          <div
            v-if="a.status === 'approved'"
            class="mt-2 px-3 py-2 text-[0.82rem] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-[8px]"
          >
            已通过审核（{{ a.reviewer || "管理员" }} · {{ fmtTime(a.reviewed_at) }}）。现在可以加入服务器了：sdcmc.chipzz.top:23400
          </div>
        </div>
      </div>
    </Card>
  </div>
</template>
