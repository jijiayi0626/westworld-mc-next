<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useAuth } from "@/stores/auth";
import { api } from "@/lib/api";
import { Badge, Btn, Card, ErrorNote, Field, Input, PageHeader, Spinner, SuccessNote, fmtTime } from "@/components/ui";

interface PointsLog {
  amount: number;
  reason: string;
  detail: string;
  created_at: string;
}

interface PointsData {
  points: number;
  history: PointsLog[];
  checkin: { checked_in: boolean; streak: number; next_points: number };
  exchange: {
    enabled: boolean;
    currency_name: string;
    points_per_currency: number;
    min_exchange: number;
    mc_name: string | null;
    bound: boolean;
  };
  config: {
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
  };
}

const REASON_LABEL: Record<string, string> = {
  checkin: "每日签到",
  post: "发布帖子",
  comment: "发表评论",
  like_received: "帖子获赞",
  exchange: "兑换游戏币",
  admin: "管理员调整",
};

const auth = useAuth();
const user = computed(() => auth.state.user);

const data = ref<PointsData | null>(null);
const error = ref("");
const success = ref("");
const checking = ref(false);
const amount = ref("");
const exchanging = ref(false);
const loading = ref(true);
const loadFailed = ref(false);

async function load() {
  loading.value = true;
  try {
    data.value = await api<PointsData>("/points");
    loadFailed.value = false;
  } catch (e) {
    error.value = e instanceof Error ? e.message : "积分信息加载失败";
    if (!data.value) loadFailed.value = true;
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  void load();
});

async function checkin() {
  error.value = "";
  success.value = "";
  checking.value = true;
  try {
    const res = await api<{ gained: number; streak: number; points: number }>("/forum/checkin", {
      method: "POST",
      body: JSON.stringify({}),
    });
    success.value = `签到成功，获得 ${res.gained} 积分，已连续签到 ${res.streak} 天`;
    await load();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "签到失败";
  } finally {
    checking.value = false;
  }
}

async function exchange() {
  error.value = "";
  success.value = "";
  const value = Math.floor(Number(amount.value));
  if (!value) {
    error.value = "请输入要使用的积分数量";
    return;
  }
  exchanging.value = true;
  try {
    const res = await api<{ points: number; cost: number; amount: number; currency_name: string }>("/points/exchange", {
      method: "POST",
      body: JSON.stringify({ amount: value }),
    });
    success.value = `兑换成功：消耗 ${res.cost} 积分，获得 ${res.amount} ${res.currency_name}`;
    amount.value = "";
    await load();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "兑换失败";
  } finally {
    exchanging.value = false;
  }
}

const rate = computed(() => data.value?.exchange.points_per_currency || 100);
const preview = computed(() => Math.floor((Number(amount.value) || 0) / rate.value));

const rules = computed(() => {
  if (!data.value) return [];
  const c = data.value.config;
  return [
    {
      label: "每日签到",
      value: `${c.signin_base} 分起`,
      hint: `连续签到每天 +${c.signin_streak_bonus}，最多 +${c.signin_streak_max * c.signin_streak_bonus}`,
    },
    {
      label: "发布帖子",
      value: `+${c.post_points}`,
      hint: c.post_daily_limit ? `每日最多 ${c.post_daily_limit} 分` : "不限次数",
    },
    {
      label: "发表评论",
      value: `+${c.comment_points}`,
      hint: c.comment_daily_limit ? `每日最多 ${c.comment_daily_limit} 分` : "不限次数",
    },
    {
      label: "帖子获赞",
      value: `+${c.like_points}`,
      hint: c.like_daily_limit ? `每日最多 ${c.like_daily_limit} 分` : "不限次数",
    },
  ];
});
</script>

<template>
  <div v-if="user">
    <PageHeader title="积分中心" desc="签到、发帖、评论都能获得积分，可兑换游戏币。" />

    <Spinner v-if="loading" text="加载积分…" />
    <Card v-else-if="loadFailed && !data" class="flex flex-col items-center gap-3 py-10 text-center">
      <p class="text-[0.88rem] text-slate-500">{{ error || "积分信息加载失败" }}</p>
      <Btn variant="ghost" :disabled="loading" @click="load">重新加载</Btn>
    </Card>
    <div v-else-if="data" class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div class="flex flex-col gap-4">
        <Card class="text-center">
          <div class="text-[0.82rem] text-slate-500">当前积分</div>
          <div class="mt-1 text-[2.6rem] font-extrabold text-emerald-600 leading-none tabular-nums">{{ data.points }}</div>
          <div class="mt-3 flex items-center justify-center gap-2">
            <Badge v-if="data.checkin.checked_in" color="green">今日已签到</Badge>
            <Badge v-else color="yellow">连续 {{ data.checkin.streak }} 天</Badge>
          </div>
          <div class="mt-4">
            <Btn class="w-full" :disabled="checking || data.checkin.checked_in" @click="checkin">
              {{ data.checkin.checked_in ? "今天已经签过啦" : checking ? "签到中…" : `签到领 ${data.checkin.next_points} 积分` }}
            </Btn>
          </div>
        </Card>

        <Card>
          <h3 class="text-[0.95rem] font-bold text-slate-800 mb-3">积分获取方式</h3>
          <ul class="flex flex-col gap-3 text-[0.82rem]">
            <li v-for="r in rules" :key="r.label" class="flex items-start justify-between gap-3">
              <div>
                <p class="font-medium text-slate-700">{{ r.label }}</p>
                <p class="text-[0.75rem] text-slate-400">{{ r.hint }}</p>
              </div>
              <span class="shrink-0 font-bold text-emerald-600 tabular-nums">{{ r.value }}</span>
            </li>
          </ul>
        </Card>

        <Card>
          <h3 class="text-[0.95rem] font-bold text-slate-800 mb-1">积分兑换</h3>
          <p class="text-[0.8rem] text-slate-400 mb-3">
            {{ data.exchange.enabled
              ? `${rate} 积分 = 1 ${data.exchange.currency_name}，单次至少 ${data.exchange.min_exchange} 积分`
              : "管理员暂未开启积分兑换" }}
          </p>
          <template v-if="data.exchange.enabled">
            <div class="text-[0.8rem] text-slate-500 mb-2">
              发放到：<span v-if="data.exchange.mc_name" class="font-mono text-slate-700">{{ data.exchange.mc_name }}</span><template v-else>尚未绑定游戏角色</template>
            </div>
            <Field label="使用积分">
              <Input
                :model-value="amount"
                :placeholder="`最少 ${data.exchange.min_exchange}`"
                inputmode="numeric"
                @update:model-value="(v: string) => (amount = v.replace(/\D/g, '').slice(0, 9))"
              />
            </Field>
            <p class="mt-1 text-[0.78rem] text-slate-400 tabular-nums">预计获得 {{ preview }} {{ data.exchange.currency_name }}</p>
            <Btn
              class="mt-3 w-full"
              :disabled="exchanging || !data.exchange.bound || !amount"
              @click="exchange"
            >
              {{ exchanging ? "兑换中…" : data.exchange.bound ? "立即兑换" : "请先绑定游戏角色" }}
            </Btn>
          </template>
        </Card>
      </div>

      <Card class="lg:col-span-2">
        <h3 class="text-[0.95rem] font-bold text-slate-800 mb-3">积分明细</h3>
        <div class="flex flex-col gap-2">
          <ErrorNote :message="error" />
          <SuccessNote :message="success" />
        </div>
        <p v-if="data.history.length === 0" class="py-8 text-center text-[0.85rem] text-slate-400">还没有积分记录，去签到或发帖试试吧。</p>
        <ul v-else class="divide-y divide-slate-100 stagger-list">
          <li v-for="(log, i) in data.history" :key="`${log.created_at}-${i}`" class="flex items-center gap-3 py-3">
            <div class="min-w-0 flex-1">
              <p class="text-[0.88rem] font-medium text-slate-700">{{ REASON_LABEL[log.reason] || log.reason }}</p>
              <p class="truncate text-[0.75rem] text-slate-400">
                {{ log.detail || "—" }} · {{ fmtTime(log.created_at) }}
              </p>
            </div>
            <span class="text-[0.95rem] font-bold tabular-nums" :class="log.amount >= 0 ? 'text-emerald-600' : 'text-red-600'">
              {{ log.amount >= 0 ? "+" : "" }}{{ log.amount }}
            </span>
          </li>
        </ul>
      </Card>
    </div>
  </div>
</template>
