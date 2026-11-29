<script setup lang="ts">
import { onMounted, ref } from "vue";
import { api } from "@/lib/api";
import { Btn, Card, ErrorNote, Field, Input, PageHeader, Spinner, SuccessNote } from "@/components/ui";

interface PointsConfig {
  enabled: boolean;
  signin_base: number;
  signin_streak_bonus: number;
  signin_streak_max: number;
  post_points: number;
  comment_points: number;
  like_points: number;
  post_daily_limit: number;
  comment_daily_limit: number;
  like_daily_limit: number;
  exchange_enabled: boolean;
  points_per_currency: number;
  min_exchange: number;
}

const DEFAULT: PointsConfig = {
  enabled: true,
  signin_base: 5,
  signin_streak_bonus: 1,
  signin_streak_max: 5,
  post_points: 2,
  comment_points: 1,
  like_points: 1,
  post_daily_limit: 10,
  comment_daily_limit: 20,
  like_daily_limit: 20,
  exchange_enabled: false,
  points_per_currency: 100,
  min_exchange: 100,
};

const config = ref<PointsConfig | null>(null);
const stats = ref({ total_points: 0, today_issued: 0 });
const error = ref("");
const success = ref("");
const saving = ref(false);

onMounted(() => {
  api<{ config: PointsConfig; stats: { total_points: number; today_issued: number } }>("/points/admin/config")
    .then((data) => {
      config.value = { ...DEFAULT, ...data.config };
      stats.value = data.stats;
    })
    .catch((e) => {
      config.value = { ...DEFAULT };
      error.value = e instanceof Error ? e.message : "积分配置加载失败";
    });
});

function setNum(key: keyof PointsConfig, value: string) {
  const n = Number(value.replace(/\D/g, ""));
  if (config.value) config.value = { ...config.value, [key]: n };
}

function toggleEnabled(e: Event) {
  if (config.value) config.value = { ...config.value, enabled: (e.target as HTMLInputElement).checked };
}

function toggleExchange(e: Event) {
  if (!config.value) return;
  const checked = (e.target as HTMLInputElement).checked;
  config.value = { ...config.value, exchange_enabled: checked, enabled: checked ? true : config.value.enabled };
}

async function save() {
  if (!config.value) return;
  saving.value = true;
  error.value = "";
  success.value = "";
  try {
    await api("/points/admin/config", { method: "POST", body: JSON.stringify(config.value) });
    success.value = "积分配置已保存，新行为立即生效";
  } catch (e) {
    error.value = e instanceof Error ? e.message : "保存失败";
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <PageHeader
    title="积分中心"
    desc="配置积分获取方式、每日额度与游戏币兑换比例。"
  >
    <template #right>
      <Btn :disabled="saving || !config" @click="save">{{ saving ? "保存中…" : "保存配置" }}</Btn>
    </template>
  </PageHeader>

  <Spinner v-if="!config" text="加载积分配置…" />
  <div v-else class="grid grid-cols-1 lg:grid-cols-3 gap-6">
    <div class="lg:col-span-2 flex flex-col gap-6">
      <Card>
        <div class="flex items-center justify-between">
          <div>
            <h3 class="text-[1rem] font-bold text-slate-800">总开关</h3>
            <p class="text-[0.8rem] text-slate-400">关闭后签到、发帖、评论、获赞都不再产生积分</p>
          </div>
          <label class="inline-flex items-center gap-2 text-[0.85rem] text-slate-600">
            <input
              type="checkbox"
              :checked="config.enabled"
              @change="toggleEnabled"
            />
            启用积分
          </label>
        </div>
      </Card>

      <Card>
        <h3 class="text-[1rem] font-bold text-slate-800 mb-4">签到积分</h3>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Field label="每日基础积分">
            <Input :model-value="String(config.signin_base)" inputmode="numeric" @update:model-value="setNum('signin_base', $event)" />
          </Field>
          <Field label="连续签到每天加成">
            <Input :model-value="String(config.signin_streak_bonus)" inputmode="numeric" @update:model-value="setNum('signin_streak_bonus', $event)" />
          </Field>
          <Field label="连续加成上限（天）">
            <Input :model-value="String(config.signin_streak_max)" inputmode="numeric" @update:model-value="setNum('signin_streak_max', $event)" />
          </Field>
        </div>
      </Card>

      <Card>
        <h3 class="text-[1rem] font-bold text-slate-800 mb-4">行为积分</h3>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="发布帖子">
            <Input :model-value="String(config.post_points)" inputmode="numeric" @update:model-value="setNum('post_points', $event)" />
          </Field>
          <Field label="发帖每日上限">
            <Input :model-value="String(config.post_daily_limit)" inputmode="numeric" @update:model-value="setNum('post_daily_limit', $event)" />
          </Field>
          <Field label="发表评论">
            <Input :model-value="String(config.comment_points)" inputmode="numeric" @update:model-value="setNum('comment_points', $event)" />
          </Field>
          <Field label="评论每日上限">
            <Input :model-value="String(config.comment_daily_limit)" inputmode="numeric" @update:model-value="setNum('comment_daily_limit', $event)" />
          </Field>
          <Field label="帖子被赞（给作者）">
            <Input :model-value="String(config.like_points)" inputmode="numeric" @update:model-value="setNum('like_points', $event)" />
          </Field>
          <Field label="获赞每日上限">
            <Input :model-value="String(config.like_daily_limit)" inputmode="numeric" @update:model-value="setNum('like_daily_limit', $event)" />
          </Field>
        </div>
        <p class="mt-3 text-[0.78rem] text-slate-400">每日上限填 0 表示不限制；发帖与评论积分只发给内容作者。</p>
      </Card>

      <Card>
        <div class="flex items-center justify-between mb-4">
          <div>
            <h3 class="text-[1rem] font-bold text-slate-800">游戏币兑换</h3>
            <p class="text-[0.8rem] text-slate-400">需要商城经济系统已启用，并配置好发放指令</p>
          </div>
          <label class="inline-flex items-center gap-2 text-[0.85rem] text-slate-600">
            <input
              type="checkbox"
              :checked="config.exchange_enabled"
              @change="toggleExchange"
            />
            允许兑换
          </label>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="多少积分换 1 游戏币">
            <Input :model-value="String(config.points_per_currency)" inputmode="numeric" @update:model-value="setNum('points_per_currency', $event)" />
          </Field>
          <Field label="单次最低使用积分">
            <Input :model-value="String(config.min_exchange)" inputmode="numeric" @update:model-value="setNum('min_exchange', $event)" />
          </Field>
        </div>
      </Card>
    </div>

    <div class="flex flex-col gap-4">
      <Card>
        <div class="text-[0.8rem] text-slate-500">全站积分总量</div>
        <div class="mt-1 text-[1.9rem] font-extrabold text-slate-800">{{ stats.total_points }}</div>
      </Card>
      <Card>
        <div class="text-[0.8rem] text-slate-500">今日发放积分</div>
        <div class="mt-1 text-[1.9rem] font-extrabold text-emerald-600">{{ stats.today_issued }}</div>
      </Card>
      <Card>
        <ErrorNote :message="error" />
        <SuccessNote :message="success" />
        <Btn class="w-full mt-2" :disabled="saving" @click="save">
          {{ saving ? "保存中…" : "保存配置" }}
        </Btn>
      </Card>
    </div>
  </div>
</template>
