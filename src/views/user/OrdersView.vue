<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { api } from "@/lib/api";
import { Btn, Card, Empty, PageHeader, StatusBadge, fmtTime, ErrorNote, SuccessNote, Badge } from "@/components/ui";

interface Product {
  id: number;
  name: string;
  description: string;
  price: number;
  currency: string;
  category: string;
  active: number;
  stock: number;
}

interface Order {
  id: number;
  order_no: string;
  product_name: string;
  qty: number;
  total: number;
  currency: string;
  status: string;
  delivery_status: string | null;
  paid_at: string | null;
  completed_at: string | null;
  created_at: string;
}

type OrderFilter = "all" | "pending" | "paid" | "completed" | "cancelled";

const DELIVERY_HINTS: Record<string, { text: string; className: string }> = {
  pending: { text: "自动发货处理中", className: "text-slate-400" },
  sent: { text: "已自动发货", className: "text-emerald-600" },
  failed: { text: "发货重试中，请联系管理员", className: "text-amber-600" },
  exhausted: { text: "自动发货失败，请联系管理员", className: "text-red-600" },
  skipped: { text: "等待管理员手动发货", className: "text-slate-400" },
};

const PAY_TYPE_LABELS: Record<string, string> = { alipay: "支付宝", wxpay: "微信支付", qqpay: "QQ 钱包" };

const products = ref<Product[] | null>(null);
const orders = ref<Order[] | null>(null);
const error = ref("");
const success = ref("");
const busy = ref(false);
const orderFilter = ref<OrderFilter>("all");

// 经济支付
const ecoEnabled = ref(false);
const ecoCurrency = ref("金币");
const mcName = ref("");
const balance = ref<number | null>(null);
const balanceLoading = ref(false);

// 在线支付（易支付）
const epayEnabled = ref(false);
const payTypes = ref<string[]>([]);
const payType = ref("alipay");
const payMethod = ref<"economy" | "epay" | "manual">("manual");

async function load() {
  try {
    const [p, o, info, pay] = await Promise.all([
      api<Product[]>("/shop/products"),
      api<Order[]>("/shop/orders"),
      api<{ enabled: boolean; currency_name?: string; mc_name?: string | null; bound?: boolean }>("/shop/economy-info"),
      api<{ epay: { enabled: boolean; types: string[] } }>("/pay/config").catch(() => ({ epay: { enabled: false, types: [] } })),
    ]);
    products.value = p;
    orders.value = o;
    if (info.enabled && info.mc_name) {
      ecoEnabled.value = true;
      ecoCurrency.value = info.currency_name || "金币";
      mcName.value = info.mc_name || "";
    }
    if (pay.epay.enabled) {
      epayEnabled.value = true;
      payTypes.value = pay.epay.types;
      if (pay.epay.types.length > 0) payType.value = pay.epay.types[0];
      payMethod.value = "epay";
    } else if (info.enabled && info.mc_name) {
      payMethod.value = "economy";
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : "加载失败";
    if (products.value === null) products.value = [];
    if (orders.value === null) orders.value = [];
  }
}

onMounted(() => {
  void load();
});

async function refreshBalance() {
  balanceLoading.value = true;
  try {
    const r = await api<{ balance: number }>("/shop/balance");
    balance.value = r.balance;
  } catch {
    balance.value = null;
  } finally {
    balanceLoading.value = false;
  }
}

watch(ecoEnabled, (v) => {
  if (v) void refreshBalance();
});

const filteredOrders = computed(() => (orders.value ?? []).filter((o) => orderFilter.value === "all" || o.status === orderFilter.value));

async function buy(productId: number, qty = 1) {
  error.value = "";
  success.value = "";
  busy.value = true;
  try {
    const data = await api<{ order_id: number; order_no: string; total: number; currency: string; status: string; economy_paid: boolean }>("/shop/order", {
      method: "POST",
      body: JSON.stringify({ product_id: productId, qty, payment_method: payMethod.value === "economy" && ecoEnabled.value ? "economy" : "manual" }),
    });
    if (data.economy_paid) {
      success.value = `支付成功，订单 ${data.order_no} 已扣除 ${data.total} ${data.currency}，等待管理员发货。`;
      void refreshBalance();
    } else if (payMethod.value === "epay" && epayEnabled.value) {
      const pay = await api<{ pay_url: string }>("/pay/create", {
        method: "POST",
        body: JSON.stringify({ order_id: data.order_id, provider: "epay", pay_type: payType.value }),
      });
      if (pay.pay_url) {
        window.location.href = pay.pay_url;
        return;
      }
      success.value = `订单已创建：${data.order_no}，请前往支付。`;
    } else {
      success.value = `订单已创建：${data.order_no}，应付 ${data.total} ${data.currency}。请按商品说明联系管理员转账，管理员确认收款后订单状态会更新为「已支付」。`;
    }
    await load();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "下单失败";
  } finally {
    busy.value = false;
  }
}

async function payOrder(o: Order) {
  error.value = "";
  success.value = "";
  busy.value = true;
  try {
    const pay = await api<{ pay_url: string }>("/pay/create", {
      method: "POST",
      body: JSON.stringify({ order_id: o.id, provider: "epay", pay_type: payType.value }),
    });
    if (pay.pay_url) window.location.href = pay.pay_url;
  } catch (e) {
    error.value = e instanceof Error ? e.message : "发起支付失败";
  } finally {
    busy.value = false;
  }
}

const filters: { key: OrderFilter; label: string }[] = [
  { key: "all", label: "全部" },
  { key: "pending", label: "待支付" },
  { key: "paid", label: "待发货" },
  { key: "completed", label: "已完成" },
  { key: "cancelled", label: "已取消" },
];

function filterCount(key: OrderFilter): number {
  return (orders.value ?? []).filter((o) => o.status === key).length;
}
</script>

<template>
  <div>
    <PageHeader title="我的订单" desc="商城订单与支付状态" />

    <ErrorNote :message="error" />
    <SuccessNote :message="success" />

    <!-- 商城商品 -->
    <Card class="mt-4 mb-6">
      <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h3 class="text-[1.05rem] font-bold text-slate-800">商城商品</h3>
        <div v-if="ecoEnabled" class="flex items-center gap-2 text-[0.82rem]">
          <span class="text-slate-500">{{ mcName ? `游戏币余额（${mcName}）：` : "游戏币余额：" }}</span>
          <span class="font-bold text-emerald-600 tabular-nums">
            {{ balanceLoading ? "查询中..." : balance !== null ? `${balance} ${ecoCurrency}` : "获取失败" }}
          </span>
          <Btn size="sm" variant="ghost" :disabled="balanceLoading" @click="refreshBalance">刷新</Btn>
        </div>
      </div>
      <div v-if="ecoEnabled || epayEnabled" class="flex flex-wrap items-center gap-2 mb-4">
        <button
          v-if="ecoEnabled"
          type="button"
          class="px-4 py-2 rounded-[8px] text-[0.84rem] font-medium border transition-colors cursor-pointer"
          :class="payMethod === 'economy' ? 'bg-emerald-50 border-emerald-500 text-emerald-700' : 'border-slate-200 text-slate-500 hover:text-slate-800'"
          @click="payMethod = 'economy'"
        >
          游戏币支付（{{ ecoCurrency }}）
        </button>
        <button
          v-if="epayEnabled"
          type="button"
          class="px-4 py-2 rounded-[8px] text-[0.84rem] font-medium border transition-colors cursor-pointer"
          :class="payMethod === 'epay' ? 'bg-emerald-50 border-emerald-500 text-emerald-700' : 'border-slate-200 text-slate-500 hover:text-slate-800'"
          @click="payMethod = 'epay'"
        >
          在线支付
        </button>
        <button
          type="button"
          class="px-4 py-2 rounded-[8px] text-[0.84rem] font-medium border transition-colors cursor-pointer"
          :class="payMethod === 'manual' ? 'bg-emerald-50 border-emerald-500 text-emerald-700' : 'border-slate-200 text-slate-500 hover:text-slate-800'"
          @click="payMethod = 'manual'"
        >
          转账支付（联系管理员）
        </button>
        <select
          v-if="payMethod === 'epay' && payTypes.length > 0"
          v-model="payType"
          class="px-3 py-2 rounded-[8px] border border-slate-200 bg-white text-[0.84rem] text-slate-700 focus:outline-none focus:border-emerald-500"
        >
          <option v-for="t in payTypes" :key="t" :value="t">{{ PAY_TYPE_LABELS[t] || t }}</option>
        </select>
      </div>
      <Empty v-if="products === null" text="加载中..." />
      <Empty v-else-if="products.length === 0" text="暂无可购买商品" />
      <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div v-for="p in products" :key="p.id" class="flex flex-col gap-2 p-4">
          <div class="flex items-center justify-between">
            <span class="text-slate-800 font-semibold">{{ p.name }}</span>
            <Badge color="gray">{{ p.category || "综合" }}</Badge>
          </div>
          <p class="text-[0.82rem] text-slate-500 flex-1">{{ p.description || "暂无描述" }}</p>
          <div class="flex items-end justify-between gap-2 mt-2">
            <div class="flex flex-col">
              <span class="text-emerald-600 font-bold text-[1.05rem] tabular-nums">{{ p.price }} {{ p.currency }}</span>
              <span v-if="p.stock === 0" class="text-[0.72rem] text-red-600">已售罄</span>
              <span v-else-if="p.stock > 0" class="text-[0.72rem] text-slate-400 tabular-nums">剩余 {{ p.stock }} 件</span>
            </div>
            <Btn size="sm" :disabled="busy || p.stock === 0" @click="buy(p.id)">{{ p.stock === 0 ? "售罄" : "购买" }}</Btn>
          </div>
        </div>
      </div>
      <p class="mt-4 text-[0.78rem] text-slate-500">
        {{ epayEnabled
          ? "在线支付：下单后跳转服务商收银台完成付款，支付成功后订单自动更新为「已支付」；游戏币支付按服务器内经济插件实时结算；转账支付需联系管理员确认收款。"
          : ecoEnabled
            ? "选择「游戏币支付」下单即自动扣款（按服务器内经济插件实时结算）；选择「转账支付」则联系管理员确认收款后订单标记为「已支付」。"
            : "说明：下单后请联系管理员完成转账，管理员在后台确认收款后订单才会标记为「已支付」。" }}
      </p>
    </Card>

    <!-- 我的订单 -->
    <Card>
      <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h3 class="text-[1.05rem] font-bold text-slate-800">订单列表</h3>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="t in filters"
            :key="t.key"
            type="button"
            class="px-3 py-2 rounded-[8px] text-[0.8rem] font-medium border transition-colors cursor-pointer tabular-nums"
            :class="orderFilter === t.key
              ? 'bg-emerald-50 border-emerald-500 text-emerald-700'
              : 'bg-white border-slate-200 text-slate-500 hover:text-slate-800'"
            @click="orderFilter = t.key"
          >
            {{ t.label }}{{ t.key !== "all" ? ` ${filterCount(t.key)}` : "" }}
          </button>
        </div>
      </div>
      <Empty v-if="orders === null" text="加载中..." />
      <Empty v-else-if="orders.length === 0" text="还没有订单" />
      <Empty v-else-if="filteredOrders.length === 0" text="没有该状态的订单" />
      <div v-else class="overflow-x-auto">
        <table class="w-full text-left text-[0.85rem]">
          <thead>
            <tr class="text-slate-500 text-[0.78rem] border-b border-slate-200">
              <th class="py-3 pr-3 font-medium">订单号</th>
              <th class="py-3 pr-3 font-medium">商品</th>
              <th class="py-3 pr-3 font-medium">数量</th>
              <th class="py-3 pr-3 font-medium">金额</th>
              <th class="py-3 pr-3 font-medium">状态</th>
              <th class="py-3 pr-3 font-medium">下单时间</th>
              <th class="py-3 font-medium">操作</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 stagger-list">
            <tr v-for="o in filteredOrders" :key="o.id" class="text-slate-600">
              <td class="py-3 pr-3 font-mono text-[0.78rem]">{{ o.order_no }}</td>
              <td class="py-3 pr-3">{{ o.product_name }}</td>
              <td class="py-3 pr-3">{{ o.qty }}</td>
              <td class="py-3 pr-3 text-emerald-600 font-semibold tabular-nums">{{ o.total }} {{ o.currency }}</td>
              <td class="py-3 pr-3">
                <StatusBadge :status="o.status" />
                <span
                  v-if="o.status === 'paid' && o.delivery_status && DELIVERY_HINTS[o.delivery_status]"
                  class="block mt-1 text-[0.72rem]"
                  :class="DELIVERY_HINTS[o.delivery_status].className"
                >
                  {{ DELIVERY_HINTS[o.delivery_status].text }}
                </span>
              </td>
              <td class="py-3 pr-3 whitespace-nowrap text-slate-500">{{ fmtTime(o.created_at) }}</td>
              <td class="py-3">
                <template v-if="o.status === 'pending'">
                  <Btn v-if="epayEnabled" size="sm" :disabled="busy" @click="payOrder(o)">立即支付</Btn>
                  <span v-else class="text-[0.75rem] text-slate-500">待管理员确认收款</span>
                </template>
                <span v-if="o.status === 'paid'" class="text-[0.75rem] text-slate-500">待发货</span>
                <span v-if="o.status === 'completed'" class="text-[0.75rem] text-slate-500">已交付</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </Card>
  </div>
</template>
