<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from "vue";
import { api } from "@/lib/api";
import { Btn, Card, Empty, PageHeader, fmtTime } from "@/components/ui";

interface Convo {
  id: number;
  title: string;
  status: string;
  created_at: string;
  messages: number;
}

interface Message {
  id: number;
  role: string;
  content: string;
  created_at: string;
  model?: string;
}

interface ModelOption {
  model: string;
  label: string;
  provider_name: string;
  is_default: boolean;
}

const convos = ref<Convo[] | null>(null);
const current = ref<number | null>(null);
const messages = ref<Message[] | null>(null);
const input = ref("");
const busy = ref(false);
const error = ref("");
const convosError = ref("");
const bottomRef = ref<HTMLDivElement | null>(null);

// 多模型选择：读取后台配置的可用模型，记住玩家上次选择
const MODEL_STORAGE_KEY = "ww_ai_selected_model";
const modelOptions = ref<ModelOption[]>([]);
const selectedModel = ref("");
const aiEnabled = ref(true);

async function loadModels() {
  try {
    const d = await api<{ models: ModelOption[]; default_model: string; ai_enabled: boolean }>("/ai/models");
    modelOptions.value = d.models || [];
    aiEnabled.value = d.ai_enabled !== false;
    const saved = localStorage.getItem(MODEL_STORAGE_KEY) || "";
    if (saved && modelOptions.value.some((m) => m.model === saved)) {
      selectedModel.value = saved;
    } else {
      selectedModel.value = d.default_model || modelOptions.value[0]?.model || "";
    }
  } catch {
    modelOptions.value = [];
  }
}

function onModelChange() {
  if (selectedModel.value) localStorage.setItem(MODEL_STORAGE_KEY, selectedModel.value);
}

async function loadConvos() {
  try {
    convos.value = await api<Convo[]>("/ai/conversations");
    convosError.value = "";
  } catch (e) {
    convosError.value = e instanceof Error ? e.message : "加载失败";
    if (convos.value === null) convos.value = [];
  }
}

onMounted(() => {
  void loadConvos();
  void loadModels();
});

watch(messages, async () => {
  await nextTick();
  bottomRef.value?.scrollIntoView({ behavior: "smooth" });
});

async function openConvo(id: number) {
  error.value = "";
  try {
    const msgs = await api<Message[]>(`/ai/conversations/${id}`);
    current.value = id;
    messages.value = msgs;
  } catch (e) {
    error.value = e instanceof Error ? e.message : "加载失败";
  }
}

function newConvo() {
  current.value = null;
  messages.value = [];
  error.value = "";
}

async function send() {
  const content = input.value.trim();
  if (!content || busy.value) return;
  error.value = "";
  busy.value = true;
  input.value = "";
  messages.value = [...(messages.value || []), { id: Date.now(), role: "user", content, created_at: "" }];
  try {
    const data = await api<{ conversation_id: number; reply: string; model?: string }>("/ai/chat", {
      method: "POST",
      body: JSON.stringify({
        content,
        conversation_id: current.value ?? undefined,
        model: selectedModel.value || undefined,
      }),
    });
    messages.value = [
      ...(messages.value || []),
      { id: Date.now() + 1, role: "assistant", content: data.reply, created_at: "", model: data.model },
    ];
    current.value = data.conversation_id;
    await loadConvos();
  } catch (err) {
    error.value = err instanceof Error ? err.message : "发送失败";
    messages.value = (messages.value || []).slice(0, -1);
  } finally {
    busy.value = false;
  }
}

async function delConvo(id: number) {
  try {
    await api(`/ai/conversations/${id}/delete`, { method: "POST" });
    if (current.value === id) newConvo();
    await loadConvos();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "删除失败";
  }
}
</script>

<template>
  <div>
    <PageHeader title="AI 助手" desc="咨询服务器玩法、申请、规则等问题">
      <template #right>
        <div class="flex items-center gap-2 flex-wrap">
          <select
            v-if="modelOptions.length > 1"
            v-model="selectedModel"
            aria-label="选择 AI 模型"
            class="bg-white border border-slate-200 rounded-[10px] px-3 py-2 text-[0.84rem] font-mono text-slate-700 focus:outline-none focus:border-emerald-500 cursor-pointer max-w-[240px]"
            @change="onModelChange"
          >
            <option v-for="m in modelOptions" :key="m.model" :value="m.model">{{ m.label }}（{{ m.provider_name }}）</option>
          </select>
          <Btn :variant="current === null ? 'ghost' : 'primary'" @click="newConvo">新对话</Btn>
        </div>
      </template>
    </PageHeader>

    <div class="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-6 items-start">
      <!-- 会话列表 -->
      <Card class="h-fit">
        <h3 class="text-[0.9rem] font-bold text-slate-600 mb-3">历史会话</h3>
        <Empty v-if="convos === null" text="加载中..." />
        <div v-else-if="convosError && convos.length === 0" class="flex flex-col items-center gap-2 py-6 text-center">
          <p class="text-[0.82rem] text-slate-500">{{ convosError }}</p>
          <Btn variant="ghost" size="sm" @click="loadConvos()">重新加载</Btn>
        </div>
        <Empty v-else-if="convos.length === 0" text="暂无会话" />
        <div v-else class="flex flex-col gap-1">
          <div v-for="c in convos" :key="c.id" class="flex items-center gap-1">
            <button
              type="button"
              class="flex-1 text-left px-3 py-2 rounded-[8px] text-[0.85rem] transition-colors cursor-pointer truncate"
              :class="current === c.id ? 'bg-emerald-50 text-emerald-700' : 'text-slate-600 hover:bg-slate-100'"
              @click="openConvo(c.id)"
            >
              {{ c.title }}
              <span class="block text-[0.7rem] mt-1 tabular-nums" :class="current === c.id ? 'text-emerald-600' : 'text-slate-500'">{{ fmtTime(c.created_at) }} · {{ c.messages }} 条</span>
            </button>
            <button
              type="button"
              class="text-slate-500 hover:text-red-600 p-1 cursor-pointer"
              aria-label="删除会话"
              @click="delConvo(c.id)"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
      </Card>

      <!-- 聊天区 -->
      <Card class="flex flex-col h-[560px]">
        <div class="flex-1 overflow-y-auto pr-1 flex flex-col gap-3">
          <div v-if="error" class="px-3 py-2 text-[0.82rem] text-red-600 bg-red-50 border border-red-200 rounded-[8px]">{{ error }}</div>
          <div v-if="!messages || messages.length === 0" class="flex-1 flex flex-col items-center justify-center text-center gap-3">
            <div class="w-16 h-16 rounded-[16px] bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
              <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M12 2a4 4 0 0 1 4 4h1a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3h1a4 4 0 0 1 4-4z" />
                <path d="M9 12v.01" />
                <path d="M15 12v.01" />
                <path d="M9.5 16h5" />
              </svg>
            </div>
            <p class="text-slate-500 text-[0.9rem] max-w-[320px]">
              你好，我是西域之光 AI 助手。可以问我服务器玩法、如何入服、地址版本等问题。
            </p>
          </div>
          <template v-else>
            <div
              v-for="m in messages"
              :key="m.id"
              class="max-w-[85%] flex flex-col"
              :class="m.role === 'user' ? 'self-end items-end' : 'self-start items-start'"
            >
              <div
                class="px-4 py-3 rounded-[12px] text-[0.9rem] leading-relaxed whitespace-pre-wrap w-full"
                :class="m.role === 'user'
                  ? 'bg-emerald-50 border border-emerald-200 text-slate-800'
                  : 'bg-slate-50 border border-slate-200 text-slate-700'"
              >
                {{ m.content }}
              </div>
              <span v-if="m.role === 'assistant' && m.model" class="text-[0.7rem] text-slate-400 font-mono mt-1 px-1">{{ m.model }}</span>
            </div>
          </template>
          <div v-if="busy" class="self-start px-4 py-3 rounded-[12px] bg-slate-50 border border-slate-200 text-slate-500 text-[0.85rem]">
            AI 思考中...
          </div>
          <div ref="bottomRef" />
        </div>

        <form class="mt-4 flex gap-3" @submit.prevent="send">
          <input
            v-model="input"
            placeholder="输入你的问题..."
            :maxlength="4000"
            class="flex-1 bg-white border border-slate-200 rounded-[12px] px-4 py-3 text-slate-800 text-[0.95rem] transition-colors duration-150 focus:outline-none focus:border-emerald-500 focus:bg-white"
          />
          <Btn type="submit" :disabled="busy || !input.trim()">{{ busy ? "..." : "发送" }}</Btn>
        </form>
      </Card>
    </div>
  </div>
</template>
