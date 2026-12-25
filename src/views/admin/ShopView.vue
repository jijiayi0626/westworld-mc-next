<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { api } from "@/lib/api";
import { Badge, Btn, Card, Empty, ErrorNote, Field, Input, PageHeader, Select, StatusBadge, SuccessNote, TextArea, fmtTime } from "@/components/ui";
import SwitchFade from "@/components/SwitchFade.vue";

interface Product {
  id: number;
  name: string;
  description: string;
  price: number;
  currency: string;
  category: string;
  sort: number;
  active: number;
  stock: number;
  delivery_cmd: string;
  created_at: string;
}

interface Order {
  id: number;
  order_no: string;
  product_name: string;
  qty: number;
  total: number;
  currency: string;
  status: string;
  delivery: string | null;
  delivery_status: string | null;
  delivery_attempts: number | null;
  delivery_log: string | null;
  next_retry_at: string | null;
  mc_name: string | null;
  paid_at: string | null;
  created_at: string;
  username: string;
  provider?: string | null;
}

type Tab = "products" | "orders" | "economy";

interface EconomyConfigView {
  enabled: boolean;
  currency_name: string;
  balance_cmd: string;
  deduct_cmd: string;
  give_cmd: string;
}

const PROVIDER_LABELS: Record<string, string> = {
  "epay:alipay": "支付宝",
  "epay:wxpay": "微信",
  "epay:qqpay": "QQ 钱包",
  economy: "游戏币",
  manual: "手动/转账",
};

const providerLabel = (provider?: string | null): string => {
  if (!provider) return "—";
  return PROVIDER_LABELS[provider] ?? provider;
};

const DELIVERY_LABELS: Record<string, { label: string; color: "green" | "red" | "yellow" | "blue" | "gray" }> = {
  pending: { label: "待发货", color: "yellow" },
  sent: { label: "已自动发货", color: "green" },
  failed: { label: "发货失败", color: "red" },
  exhausted: { label: "重试耗尽", color: "red" },
  skipped: { label: "需手动发货", color: "blue" },
};

type OrderStatusFilter = "all" | "pending" | "paid" | "completed" | "cancelled";
type ProductStatusFilter = "all" | "active" | "inactive";

const tab = ref<Tab>("products");
const products = ref<Product[] | null>(null);
const orders = ref<Order[] | null>(null);
const error = ref("");
const success = ref("");
const busy = ref(false);

// 商品表单
const editingId = ref<number | null>(null);
const name = ref("");
const description = ref("");
const price = ref("0");
const currency = ref("CNY");
const category = ref("");
const sort = ref("0");
const active = ref(true);
const stock = ref("-1");
const deliveryCmd = ref("");
const retryingOrderId = ref<number | null>(null);

// 发货
const deliverOrderId = ref<number | null>(null);
const delivery = ref("");

// 经济插件配置
const eco = ref<EconomyConfigView | null>(null);
const ecoPlayer = ref("");
const ecoTestOut = ref<string | null>(null);
const ecoBusy = ref(false);

async function loadEconomy() {
  try {
    eco.value = await api<EconomyConfigView>("/shop/admin/economy");
  } catch (e) {
    error.value = e instanceof Error ? e.message : "经济配置加载失败";
    if (eco.value === null) eco.value = { enabled: false, currency_name: "金币", balance_cmd: "", deduct_cmd: "", give_cmd: "" };
  }
}

async function loadProducts() {
  try {
    products.value = await api<Product[]>("/shop/admin/products");
  } catch (e) {
    error.value = e instanceof Error ? e.message : "加载失败";
  }
}

async function loadOrders() {
  try {
    orders.value = await api<Order[]>("/shop/admin/orders");
  } catch (e) {
    error.value = e instanceof Error ? e.message : "加载失败";
  }
}

onMounted(() => {
  void loadProducts();
  void loadOrders();
  void loadEconomy();
});

function startCreate() {
  editingId.value = null;
  name.value = "";
  description.value = "";
  price.value = "0";
  currency.value = "CNY";
  category.value = "";
  sort.value = "0";
  active.value = true;
  stock.value = "-1";
  deliveryCmd.value = "";
}

function startEdit(p: Product) {
  editingId.value = p.id;
  name.value = p.name;
  description.value = p.description;
  price.value = String(p.price);
  currency.value = p.currency;
  category.value = p.category;
  sort.value = String(p.sort);
  active.value = p.active === 1;
  stock.value = String(p.stock ?? -1);
  deliveryCmd.value = p.delivery_cmd ?? "";
}

async function saveProduct() {
  error.value = "";
  success.value = "";
  busy.value = true;
  try {
    const body = {
      name: name.value.trim(),
      description: description.value.trim(),
      price: Number(price.value),
      currency: currency.value,
      category: category.value.trim(),
      sort: Number(sort.value),
      active: active.value,
      stock: Number.isFinite(Number(stock.value)) ? Math.trunc(Number(stock.value)) : -1,
      delivery_cmd: deliveryCmd.value.trim(),
    };
    if (editingId.value) {
      await api(`/shop/admin/product/${editingId.value}/update`, { method: "POST", body: JSON.stringify(body) });
      success.value = "商品已更新";
    } else {
      await api("/shop/admin/product", { method: "POST", body: JSON.stringify(body) });
      success.value = "商品已创建";
      startCreate();
    }
    await loadProducts();
  } catch (err) {
    error.value = err instanceof Error ? err.message : "保存失败";
  } finally {
    busy.value = false;
  }
}

async function removeProduct(p: Product) {
  if (!window.confirm(`确认删除商品「${p.name}」？`)) return;
  error.value = "";
  success.value = "";
  try {
    await api(`/shop/admin/product/${p.id}/delete`, { method: "POST" });
    if (editingId.value === p.id) startCreate();
    await loadProducts();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "删除失败";
  }
}

async function toggleActive(p: Product) {
  error.value = "";
  try {
    await api(`/shop/admin/product/${p.id}/update`, {
      method: "POST",
      body: JSON.stringify({
        name: p.name,
        description: p.description,
        price: p.price,
        currency: p.currency,
        category: p.category,
        sort: p.sort,
        active: p.active !== 1,
        stock: p.stock,
        delivery_cmd: p.delivery_cmd,
      }),
    });
    await loadProducts();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "操作失败";
  }
}

async function deliver() {
  if (!deliverOrderId.value) return;
  error.value = "";
  success.value = "";
  busy.value = true;
  try {
    await api(`/shop/admin/order/${deliverOrderId.value}/deliver`, { method: "POST", body: JSON.stringify({ delivery: delivery.value.trim() }) });
    success.value = "订单已标记完成";
    deliverOrderId.value = null;
    delivery.value = "";
    await loadOrders();
  } catch (err) {
    error.value = err instanceof Error ? err.message : "发货失败";
  } finally {
    busy.value = false;
  }
}

async function retryDelivery(o: Order) {
  error.value = "";
  success.value = "";
  retryingOrderId.value = o.id;
  try {
    const r = await api<{ delivered: boolean; delivery_status: string; delivery_log: string }>(`/shop/admin/order/${o.id}/retry-delivery`, { method: "POST" });
    if (r.delivered) {
      success.value = `订单 ${o.order_no} 自动发货成功`;
    } else {
      error.value = `自动发货失败：${r.delivery_log || "请检查 RCON 配置与玩家在线状态"}`;
    }
    await loadOrders();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "重试失败";
  } finally {
    retryingOrderId.value = null;
  }
}

async function confirmPayment(o: Order) {
  error.value = "";
  success.value = "";
  confirmingOrderId.value = o.id;
  try {
    await api("/pay/verify", { method: "POST", body: JSON.stringify({ order_no: o.order_no }) });
    success.value = "已确认收款";
    await loadOrders();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "确认收款失败";
  } finally {
    confirmingOrderId.value = null;
  }
}

async function copyOrderNo(orderNo: string) {
  try {
    await navigator.clipboard.writeText(orderNo);
    copiedOrderNo.value = orderNo;
    window.setTimeout(() => {
      copiedOrderNo.value = copiedOrderNo.value === orderNo ? null : copiedOrderNo.value;
    }, 1500);
  } catch {
    error.value = "复制失败，请手动复制订单号";
  }
}

// 商品筛选
const productKeyword = ref("");
const productCategoryFilter = ref("all");
const productStatusFilter = ref<ProductStatusFilter>("all");

// 订单筛选
const orderKeyword = ref("");
const orderStatusFilter = ref<OrderStatusFilter>("all");
const copiedOrderNo = ref<string | null>(null);
const confirmingOrderId = ref<number | null>(null);

const productCategories = computed(() =>
  Array.from(new Set((products.value ?? []).map((p) => p.category).filter((c): c is string => !!c))),
);

const filteredProducts = computed(() =>
  (products.value ?? []).filter((p) => {
    if (productCategoryFilter.value !== "all" && p.category !== productCategoryFilter.value) return false;
    if (productStatusFilter.value === "active" && p.active !== 1) return false;
    if (productStatusFilter.value === "inactive" && p.active !== 0) return false;
    const kw = productKeyword.value.trim().toLowerCase();
    return !kw || `${p.name} ${p.category ?? ""}`.toLowerCase().includes(kw);
  }),
);

const filteredOrders = computed(() =>
  (orders.value ?? []).filter((o) => {
    if (orderStatusFilter.value !== "all" && o.status !== orderStatusFilter.value) return false;
    const kw = orderKeyword.value.trim().toLowerCase();
    return !kw || `${o.order_no} ${o.product_name ?? ""} ${o.username ?? ""}`.toLowerCase().includes(kw);
  }),
);

const settledOrders = computed(() => (orders.value ?? []).filter((o) => o.status === "paid" || o.status === "completed"));
const revenue = computed(() => settledOrders.value.reduce((sum, o) => sum + Number(o.total || 0), 0));
const revenueCurrencies = computed(() => Array.from(new Set(settledOrders.value.map((o) => o.currency).filter(Boolean))));
const revenueCurrency = computed(() => (revenueCurrencies.value.length === 1 ? revenueCurrencies.value[0] : "CNY"));
const revenueMixed = computed(() => revenueCurrencies.value.length > 1);

async function saveEconomy() {
  if (!eco.value) return;
  error.value = "";
  success.value = "";
  ecoBusy.value = true;
  try {
    const saved = await api<EconomyConfigView>("/shop/admin/economy", {
      method: "POST",
      body: JSON.stringify({
        enabled: eco.value.enabled,
        currency_name: eco.value.currency_name,
        balance_cmd: eco.value.balance_cmd,
        deduct_cmd: eco.value.deduct_cmd,
        give_cmd: eco.value.give_cmd,
      }),
    });
    eco.value = saved;
    success.value = "经济插件配置已保存";
  } catch (err) {
    error.value = err instanceof Error ? err.message : "保存失败";
  } finally {
    ecoBusy.value = false;
  }
}

async function testEconomy() {
  if (!eco.value) return;
  error.value = "";
  ecoTestOut.value = null;
  ecoBusy.value = true;
  try {
    const r = await api<{ output: string; balance: number | null; parsed: boolean }>("/shop/admin/economy/test", {
      method: "POST",
      body: JSON.stringify({ balance_cmd: eco.value.balance_cmd, player: ecoPlayer.value.trim() }),
    });
    ecoTestOut.value = r.parsed
      ? `解析成功：余额 = ${r.balance} ${eco.value.currency_name}\n原始输出：${r.output}`
      : `已执行但无法解析余额数字\n原始输出：${r.output}`;
  } catch (err) {
    ecoTestOut.value = `测试失败：${err instanceof Error ? err.message : "未知错误"}`;
  } finally {
    ecoBusy.value = false;
  }
}

function setEcoField<K extends keyof EconomyConfigView>(key: K, value: EconomyConfigView[K]) {
  if (!eco.value) return;
  eco.value = { ...eco.value, [key]: value };
}

function onEcoEnabled(e: Event) {
  setEcoField("enabled", (e.target as HTMLInputElement).checked);
}

const tabs: { key: Tab; label: string }[] = [
  { key: "products", label: "商品管理" },
  { key: "orders", label: "订单管理" },
  { key: "economy", label: "经济插件" },
];
</script>

<template>
  <PageHeader title="商城管理" desc="商品上下架、订单收款与发货、经济插件对接" />

  <div class="flex gap-2 mb-6 p-1 bg-slate-50 rounded-[12px] w-fit">
    <button
      v-for="t in tabs"
      :key="t.key"
      type="button"
      @click="tab = t.key"
      class="px-6 py-2 rounded-[8px] text-[0.88rem] font-semibold transition-all cursor-pointer"
      :class="tab === t.key ? 'bg-accent-emerald/90 text-white' : 'text-slate-500 hover:text-slate-800'"
    >
      {{ t.label }}
    </button>
  </div>

  <SwitchFade :switch-key="tab">
    <!-- 统计卡（图13/14/15） -->
    <div v-if="tab === 'products'" class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
      <div
        v-for="c in [
          { label: '商品总数', value: products?.length ?? 0, tone: 'green' },
          { label: '已上架', value: (products ?? []).filter((p) => p.active === 1).length, tone: 'blue' },
          { label: '已下架', value: (products ?? []).filter((p) => p.active === 0).length, tone: 'slate' },
          { label: '总订单', value: orders?.length ?? 0, tone: 'amber' },
        ]"
        :key="c.label"
        :class="`stat-card sc-${c.tone} rounded-[16px] p-4`"
      >
        <div class="text-[0.82rem] font-medium">{{ c.label }}</div>
        <div class="text-[1.8rem] font-extrabold mt-1">{{ c.value }}</div>
      </div>
    </div>
    <div v-else class="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-5 gap-4 mb-6">
      <div
        v-for="c in [
          { label: '全部订单', value: String(orders?.length ?? 0), tone: 'green', hint: '' },
          { label: '待支付', value: String((orders ?? []).filter((o) => o.status === 'pending').length), tone: 'amber', hint: '' },
          { label: '待发货', value: String((orders ?? []).filter((o) => o.status === 'paid').length), tone: 'pink', hint: '' },
          { label: '已完成', value: String((orders ?? []).filter((o) => o.status === 'completed').length), tone: 'blue', hint: '' },
          { label: '总成交额', value: `${revenue.toFixed(2)} ${revenueCurrency}`, tone: 'slate', hint: revenueMixed ? '混合币种，仅统计展示' : '已支付 / 已完成订单' },
        ]"
        :key="c.label"
        :class="`stat-card sc-${c.tone} rounded-[16px] p-4`"
      >
        <div class="text-[0.82rem] font-medium">{{ c.label }}</div>
        <div class="mt-1 font-extrabold" :class="c.label === '总成交额' ? 'text-[1.55rem]' : 'text-[1.8rem]'">{{ c.value }}</div>
        <div v-if="c.hint" class="text-[0.72rem] opacity-70 mt-1">{{ c.hint }}</div>
      </div>
    </div>

    <ErrorNote :message="error" />
    <SuccessNote :message="success" />

    <template v-if="tab === 'products'">
      <Card class="mb-6">
        <h3 class="text-[1.05rem] font-bold text-slate-800 mb-4">{{ editingId ? `编辑商品 #${editingId}` : "新增商品" }}</h3>
        <form class="flex flex-col gap-4" @submit.prevent="saveProduct">
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="商品名">
              <Input v-model="name" maxlength="100" required />
            </Field>
            <div class="grid grid-cols-2 gap-4">
              <Field label="价格">
                <Input v-model="price" type="number" step="0.01" min="0" required />
                <div class="flex flex-wrap gap-2 mt-1">
                  <button
                    v-for="v in [9.9, 19.9, 29.9, 49.9, 99]"
                    :key="v"
                    type="button"
                    @click="price = String(v)"
                    class="px-2 py-1 rounded-[8px] text-[0.75rem] font-semibold border cursor-pointer transition-colors"
                    :class="Number(price) === v ? 'bg-emerald-50 border-emerald-300 text-emerald-700' : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'"
                  >
                    {{ v }}
                  </button>
                </div>
              </Field>
              <Field label="货币">
                <Select v-model="currency">
                  <option value="CNY">CNY</option>
                  <option value="USD">USD</option>
                  <option value="JPY">JPY</option>
                </Select>
              </Field>
            </div>
            <Field label="分类">
              <Input v-model="category" placeholder="如 会员 / 道具" maxlength="50" list="shop-product-categories" />
              <datalist id="shop-product-categories">
                <option v-for="c in productCategories" :key="c" :value="c" />
              </datalist>
            </Field>
            <div class="grid grid-cols-2 gap-4">
              <Field label="排序（小在前）">
                <Input v-model="sort" type="number" />
              </Field>
              <Field label="状态">
                <Select :model-value="active ? '1' : '0'" @update:model-value="(v) => (active = v === '1')">
                  <option value="1">上架</option>
                  <option value="0">下架</option>
                </Select>
              </Field>
            </div>
            <Field label="库存" hint="-1 表示不限量；下单即占用，取消/超时自动归还">
              <Input v-model="stock" type="number" min="-1" />
            </Field>
            <Field label="自动发货指令" hint="留空则手动发货；支持 {player} {qty} {order_no} {product} {amount}">
              <Input v-model="deliveryCmd" maxlength="500" placeholder="give {player} diamond {qty}" />
            </Field>
          </div>
          <Field label="描述">
            <TextArea v-model="description" maxlength="2000" />
          </Field>
          <div class="flex gap-2">
            <Btn type="submit" :disabled="busy">{{ busy ? "保存中..." : "保存" }}</Btn>
            <Btn v-if="editingId" type="button" variant="ghost" @click="startCreate">取消编辑</Btn>
          </div>
        </form>
      </Card>

      <Card>
        <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h3 class="text-[1.05rem] font-bold text-slate-800">商品列表</h3>
          <div class="flex flex-wrap items-center gap-2">
            <div class="w-[150px]">
              <Select v-model="productCategoryFilter">
                <option value="all">全部分类</option>
                <option v-for="c in productCategories" :key="c" :value="c">{{ c }}</option>
              </Select>
            </div>
            <div class="w-[120px]">
              <Select :model-value="productStatusFilter" @update:model-value="(v) => (productStatusFilter = v as ProductStatusFilter)">
                <option value="all">全部状态</option>
                <option value="active">上架</option>
                <option value="inactive">下架</option>
              </Select>
            </div>
            <input
              v-model="productKeyword"
              placeholder="搜索商品名称 / 分类..."
              class="w-full sm:w-[240px] bg-slate-50 border border-slate-200 rounded-[12px] px-4 py-2 text-[0.88rem] text-slate-800 focus:outline-none focus:border-[#3b82f6] placeholder:text-slate-400"
            />
          </div>
        </div>
        <Empty v-if="products === null" text="加载中..." />
        <Empty v-else-if="products.length === 0" text="还没有商品" />
        <Empty v-else-if="filteredProducts.length === 0" text="没有符合条件的商品" />
        <div v-else class="overflow-x-auto">
          <table class="w-full text-[0.88rem]">
            <thead>
              <tr class="text-left text-slate-500 text-[0.8rem] border-b border-slate-200">
                <th class="py-3 pr-3">ID</th>
                <th class="py-3 pr-3">名称</th>
                <th class="py-3 pr-3">价格</th>
                <th class="py-3 pr-3">分类</th>
                <th class="py-3 pr-3">库存</th>
                <th class="py-3 pr-3">自动发货</th>
                <th class="py-3 pr-3">排序</th>
                <th class="py-3 pr-3">状态</th>
                <th class="py-3">操作</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-white/10">
              <tr
                v-for="(p, i) in filteredProducts"
                :key="p.id"
                class="hover:bg-slate-50 hm-enter"
                :style="{ animationDelay: Math.min(i, 12) * 20 + 'ms' }"
              >
                <td class="py-3 pr-3 font-mono text-slate-500">{{ p.id }}</td>
                <td class="py-3 pr-3 font-medium text-slate-800">{{ p.name }}</td>
                <td class="py-3 pr-3 text-slate-600">{{ p.price }} {{ p.currency }}</td>
                <td class="py-3 pr-3 text-slate-500">{{ p.category || "-" }}</td>
                <td class="py-3 pr-3">
                  <span v-if="p.stock === -1" class="text-slate-400">不限</span>
                  <Badge v-else-if="p.stock === 0" color="red">售罄</Badge>
                  <span v-else :class="p.stock <= 5 ? 'text-amber-600 font-semibold' : 'text-slate-600'">{{ p.stock }}</span>
                </td>
                <td class="py-3 pr-3">
                  <Badge v-if="p.delivery_cmd" color="blue">已配置</Badge>
                  <span v-else class="text-slate-400">手动</span>
                </td>
                <td class="py-3 pr-3 text-slate-500">{{ p.sort }}</td>
                <td class="py-3 pr-3">
                  <Badge v-if="p.active === 1" color="green">上架</Badge>
                  <Badge v-else color="gray">下架</Badge>
                </td>
                <td class="py-3">
                  <div class="flex flex-wrap gap-2">
                    <Btn size="sm" variant="ghost" @click="startEdit(p)">编辑</Btn>
                    <Btn size="sm" variant="ghost" @click="toggleActive(p)">{{ p.active === 1 ? "下架" : "上架" }}</Btn>
                    <Btn size="sm" variant="danger" @click="removeProduct(p)">删除</Btn>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </Card>
    </template>

    <Card v-else-if="tab === 'economy'">
      <div class="flex items-center justify-between mb-1">
        <h3 class="text-[1.05rem] font-bold text-slate-800">经济插件对接</h3>
        <Badge v-if="eco?.enabled" color="green">已启用</Badge>
        <Badge v-else color="gray">未启用</Badge>
      </div>
      <p class="text-[0.82rem] text-slate-500 mb-4">
        通过 RCON 对接服务器内任意经济插件（EssentialsX / PlayerPoints / Vault 等）。玩家下单时自动查询余额并扣款，订单直接进入「已支付」。
      </p>
      <Empty v-if="eco === null" text="加载中..." />
      <div v-else class="flex flex-col gap-4">
        <label class="flex items-center gap-3 cursor-pointer w-fit">
          <input
            type="checkbox"
            :checked="eco.enabled"
            @change="onEcoEnabled"
            class="w-4 h-4 accent-emerald-600"
          />
          <span class="text-[0.9rem] font-medium text-slate-700">启用游戏币支付</span>
        </label>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="游戏币名称" hint="展示给用户，如：金币 / 点券">
            <Input :model-value="eco.currency_name" maxlength="20" @update:model-value="(v) => setEcoField('currency_name', v)" />
          </Field>
        </div>
        <Field label="余额查询指令" hint="必须包含 {player} 占位符。示例：eco get {player}（EssentialsX）/ points me（PlayerPoints）">
          <Input :model-value="eco.balance_cmd" maxlength="200" placeholder="eco get {player}" @update:model-value="(v) => setEcoField('balance_cmd', v)" />
        </Field>
        <Field label="扣款指令" hint="必须包含 {player} 和 {amount}。示例：eco take {player} {amount} / points take {player} {amount}">
          <Input :model-value="eco.deduct_cmd" maxlength="200" placeholder="eco take {player} {amount}" @update:model-value="(v) => setEcoField('deduct_cmd', v)" />
        </Field>
        <Field label="发放指令" hint="积分兑换游戏币时使用，必须包含 {player} 和 {amount}。示例：eco give {player} {amount}">
          <Input :model-value="eco.give_cmd" maxlength="200" placeholder="eco give {player} {amount}" @update:model-value="(v) => setEcoField('give_cmd', v)" />
        </Field>
        <div class="border-t border-slate-200 pt-4">
          <Field label="连通性测试" hint="对指定在线玩家执行一次余额查询，验证指令与输出解析是否正常">
            <div class="flex gap-2">
              <Input v-model="ecoPlayer" placeholder="测试玩家名（需在线）" maxlength="40" />
              <Btn type="button" variant="ghost" @click="testEconomy" :disabled="ecoBusy || !ecoPlayer.trim()">测试</Btn>
            </div>
          </Field>
          <pre v-if="ecoTestOut" class="mt-3 p-3 bg-slate-50 rounded-[12px] text-[0.78rem] text-slate-600 whitespace-pre-wrap break-all max-h-[180px] overflow-auto">{{ ecoTestOut }}</pre>
        </div>
        <div class="flex gap-2">
          <Btn @click="saveEconomy" :disabled="ecoBusy">{{ ecoBusy ? "保存中..." : "保存配置" }}</Btn>
        </div>
        <p class="text-[0.78rem] text-slate-500">
          前提：在「服务器监控」中为服务器填写 RCON 地址与密码（页面使用第一台已配置 RCON 密码的服务器）；玩家通过入服申请或微软绑定关联游戏 ID。
        </p>
      </div>
    </Card>

    <Card v-else>
      <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h3 class="text-[1.05rem] font-bold text-slate-800">订单列表</h3>
        <div class="flex flex-wrap items-center gap-2">
          <div class="w-[130px]">
            <Select :model-value="orderStatusFilter" @update:model-value="(v) => (orderStatusFilter = v as OrderStatusFilter)">
              <option value="all">全部状态</option>
              <option value="pending">待支付</option>
              <option value="paid">待发货</option>
              <option value="completed">已完成</option>
              <option value="cancelled">已取消</option>
            </Select>
          </div>
          <input
            v-model="orderKeyword"
            placeholder="搜索订单号 / 商品名 / 用户名..."
            class="w-full sm:w-[260px] bg-slate-50 border border-slate-200 rounded-[12px] px-4 py-2 text-[0.88rem] text-slate-800 focus:outline-none focus:border-[#3b82f6] placeholder:text-slate-400"
          />
        </div>
      </div>
      <Empty v-if="orders === null" text="加载中..." />
      <Empty v-else-if="orders.length === 0" text="暂无订单" />
      <Empty v-else-if="filteredOrders.length === 0" text="没有符合条件的订单" />
      <div v-else class="overflow-x-auto">
        <table class="w-full text-[0.88rem]">
          <thead>
            <tr class="text-left text-slate-500 text-[0.8rem] border-b border-slate-200">
              <th class="py-3 pr-3">订单号</th>
              <th class="py-3 pr-3">商品</th>
              <th class="py-3 pr-3">买家</th>
              <th class="py-3 pr-3">金额</th>
              <th class="py-3 pr-3">支付方式</th>
              <th class="py-3 pr-3">状态</th>
              <th class="py-3 pr-3">发货</th>
              <th class="py-3 pr-3">时间</th>
              <th class="py-3">操作</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-white/10">
            <tr
              v-for="(o, i) in filteredOrders"
              :key="o.id"
              class="hover:bg-slate-50 hm-enter"
              :style="{ animationDelay: Math.min(i, 12) * 20 + 'ms' }"
            >
              <td class="py-3 pr-3 font-mono text-slate-500 text-[0.8rem]">{{ o.order_no }}</td>
              <td class="py-3 pr-3 text-slate-800">{{ o.product_name }} × {{ o.qty }}</td>
              <td class="py-3 pr-3 text-slate-500">
                {{ o.username }}
                <span v-if="o.mc_name" class="block text-[0.72rem] text-slate-400">游戏名：{{ o.mc_name }}</span>
              </td>
              <td class="py-3 pr-3 text-slate-600">{{ o.total }} {{ o.currency }}</td>
              <td class="py-3 pr-3 text-slate-500">{{ providerLabel(o.provider) }}</td>
              <td class="py-3 pr-3"><StatusBadge :status="o.status" /></td>
              <td class="py-3 pr-3">
                <template v-if="o.delivery_status && DELIVERY_LABELS[o.delivery_status]">
                  <div class="flex flex-col gap-1 items-start">
                    <Badge :color="DELIVERY_LABELS[o.delivery_status].color">{{ DELIVERY_LABELS[o.delivery_status].label }}</Badge>
                    <span v-if="o.delivery_status === 'failed' || o.delivery_status === 'exhausted'" class="text-[0.72rem] text-slate-400">
                      重试 {{ o.delivery_attempts ?? 0 }} 次{{ o.next_retry_at ? ` · 下次 ${fmtTime(o.next_retry_at)}` : "" }}
                    </span>
                  </div>
                </template>
                <span v-else class="text-slate-400">—</span>
              </td>
              <td class="py-3 pr-3 text-slate-500">{{ fmtTime(o.created_at) }}</td>
              <td class="py-3">
                <div class="flex flex-wrap items-center gap-2">
                  <Btn v-if="o.status === 'pending'" size="sm" @click="confirmPayment(o)" :disabled="confirmingOrderId === o.id">
                    {{ confirmingOrderId === o.id ? "确认中..." : "确认收款" }}
                  </Btn>
                  <Btn v-if="o.status === 'paid'" size="sm" variant="ghost" @click="deliverOrderId = o.id; delivery = ''">发货</Btn>
                  <Btn
                    v-if="o.status === 'paid' && (o.delivery_status === 'failed' || o.delivery_status === 'exhausted')"
                    size="sm"
                    variant="subtle"
                    @click="retryDelivery(o)"
                    :disabled="retryingOrderId === o.id"
                  >
                    {{ retryingOrderId === o.id ? "重试中..." : "重试自动发货" }}
                  </Btn>
                  <span v-if="o.status === 'completed'" class="text-[0.78rem] text-slate-500 truncate max-w-[140px] inline-block align-middle">{{ o.delivery || "已发货" }}</span>
                  <Btn size="sm" variant="subtle" @click="copyOrderNo(o.order_no)">
                    {{ copiedOrderNo === o.order_no ? "已复制" : "复制订单号" }}
                  </Btn>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <form v-if="deliverOrderId !== null" class="mt-6 border-t border-slate-200 pt-4" @submit.prevent="deliver">
        <Field :label="`订单 #${deliverOrderId} 发货信息`" hint="填写发放方式/信息，提交后订单标记为已完成">
          <TextArea v-model="delivery" placeholder="如：已发放 100 金币至玩家 Steve_01" maxlength="2000" required />
        </Field>
        <div class="mt-3 flex gap-2">
          <Btn type="submit" :disabled="busy">{{ busy ? "提交中..." : "确认发货" }}</Btn>
          <Btn type="button" variant="ghost" @click="deliverOrderId = null">取消</Btn>
        </div>
      </form>
    </Card>
  </SwitchFade>
</template>
