<script setup lang="ts">
import { onMounted, ref } from "vue";
import { api } from "@/lib/api";
import { Badge, Btn, Empty, ErrorNote, Field, Input, PageHeader, Select, SuccessNote } from "@/components/ui";
import SettingsStack from "@/components/admin-settings/SettingsStack.vue";
import SettingsGroup from "@/components/admin-settings/SettingsGroup.vue";
import SettingRow from "@/components/admin-settings/SettingRow.vue";

interface ChatConfig {
  enabled: boolean;
  welcome: string;
  max_text: number;
  max_image_mb: number;
  group_create: "all" | "admin";
  show_announcements: boolean;
  show_chat: boolean;
}

interface AdminRoom {
  id: number;
  kind: string;
  name: string;
  avatar: string;
  notice: string;
  owner_name: string | null;
  member_count: number;
  message_count: number;
  created_at: string;
}

const KIND_LABEL: Record<string, string> = {
  community: "社区群",
  group: "群聊",
  dm: "私信",
};

const chatCfg = ref<ChatConfig | null>(null);
const chatForm = ref<ChatConfig>({
  enabled: true,
  welcome: "",
  max_text: 400,
  max_image_mb: 4,
  group_create: "all",
  show_announcements: true,
  show_chat: true,
});
const chatBusy = ref(false);
const error = ref("");
const success = ref("");

const rooms = ref<AdminRoom[] | null>(null);
const roomBusy = ref(0);

async function load() {
  try {
    const chat = await api<ChatConfig>("/admin/chat-config");
    chatCfg.value = chat;
    chatForm.value = {
      enabled: chat.enabled,
      welcome: chat.welcome,
      max_text: chat.max_text,
      max_image_mb: chat.max_image_mb,
      group_create: chat.group_create === "admin" ? "admin" : "all",
      show_announcements: chat.show_announcements !== false,
      show_chat: chat.show_chat !== false,
    };
    const roomData = await api<{ rooms: AdminRoom[] }>("/chat/admin/rooms");
    rooms.value = roomData.rooms;
  } catch (e) {
    error.value = e instanceof Error ? e.message : "加载失败";
    rooms.value = [];
  }
}

onMounted(() => {
  void load();
});

async function saveChat() {
  error.value = "";
  success.value = "";
  chatBusy.value = true;
  try {
    const saved = await api<ChatConfig>("/admin/chat-config", {
      method: "POST",
      body: JSON.stringify(chatForm.value),
    });
    chatCfg.value = saved;
    success.value = "社区配置已保存";
  } catch (e) {
    error.value = e instanceof Error ? e.message : "社区配置保存失败";
  } finally {
    chatBusy.value = false;
  }
}

async function deleteRoom(room: AdminRoom) {
  if (!window.confirm(`确定删除「${room.name || KIND_LABEL[room.kind] || "会话"}」吗？消息记录将一并清除。`)) {
    return;
  }
  roomBusy.value = room.id;
  error.value = "";
  success.value = "";
  try {
    await api(`/chat/admin/rooms/${room.id}/delete`, { method: "POST" });
    success.value = "会话已删除";
    await load();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "删除失败";
  } finally {
    roomBusy.value = 0;
  }
}

function setGroupCreate(v: string | number | null) {
  chatForm.value.group_create = v === "admin" ? "admin" : "all";
}
</script>

<template>
  <div>
    <PageHeader title="社区与聊天" desc="社区开关、群聊创建权限、消息限制与群组管理" />

    <ErrorNote :message="error" />
    <SuccessNote :message="success" />

    <SettingsStack>
      <SettingsGroup
        title="社区与聊天室"
        desc="控制社区群、群聊与私信的整体开关、发送限制，以及普通玩家能否自行创建群聊，保存后即时生效。"
      >
        <template v-if="chatCfg" #aside>
          <Badge :color="chatCfg.enabled ? 'green' : 'gray'">{{ chatCfg.enabled ? "已启用" : "已关闭" }}</Badge>
        </template>
        <Empty v-if="chatCfg === null" text="加载中..." />
        <form v-else class="settings-form" @submit.prevent="saveChat">
          <SettingRow label="启用社区消息" hint="关闭后用户只能浏览动态">
            <input v-model="chatForm.enabled" type="checkbox" class="w-4 h-4 accent-emerald-500" />
          </SettingRow>
          <SettingRow label="显示公告">
            <input v-model="chatForm.show_announcements" type="checkbox" class="w-4 h-4 accent-emerald-500" />
          </SettingRow>
          <SettingRow label="显示社区消息">
            <input v-model="chatForm.show_chat" type="checkbox" class="w-4 h-4 accent-emerald-500" />
          </SettingRow>

          <Field label="社区群公告" hint="显示在社区群消息区顶部，留空不显示，最长 200 字">
            <Input v-model="chatForm.welcome" :maxlength="200" placeholder="如：欢迎来到西域社区，文明发言，禁止刷屏与广告。" />
          </Field>

          <Field label="谁可以创建群聊" hint="选择「仅管理员」后，普通玩家只能加入已有群聊">
            <Select :model-value="chatForm.group_create" @update:model-value="setGroupCreate">
              <option value="all">所有注册玩家</option>
              <option value="admin">仅管理员</option>
            </Select>
          </Field>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="单条消息字数上限" hint="20 - 1000 字">
              <Input
                type="number"
                :min="20"
                :max="1000"
                :model-value="chatForm.max_text"
                @update:model-value="(v) => (chatForm.max_text = Number(v) || 400)"
              />
            </Field>
            <Field label="单张图片大小上限（MB）" hint="1 - 8 MB">
              <Input
                type="number"
                :min="1"
                :max="8"
                :model-value="chatForm.max_image_mb"
                @update:model-value="(v) => (chatForm.max_image_mb = Number(v) || 4)"
              />
            </Field>
          </div>

          <div>
            <Btn type="submit" :disabled="chatBusy">{{ chatBusy ? "保存中..." : "保存设置" }}</Btn>
          </div>
        </form>
      </SettingsGroup>

      <SettingsGroup
        title="群聊管理"
        desc="查看全部会话（包含社区群与私信），可删除违规群聊；社区群固定保留，不可删除。"
      >
        <template #aside>
          <Badge color="gray">{{ rooms ? `${rooms.filter((r) => r.kind === "group").length} 个群聊` : "…" }}</Badge>
        </template>
        <Empty v-if="rooms === null" text="加载中..." />
        <Empty v-else-if="rooms.length === 0" text="暂无会话" />
        <div v-else class="overflow-x-auto">
          <table class="w-full min-w-[640px] text-left text-[0.85rem]">
            <thead>
              <tr class="border-b border-slate-200 text-slate-500">
                <th class="py-2 pr-3 font-medium">名称</th>
                <th class="py-2 pr-3 font-medium">类型</th>
                <th class="py-2 pr-3 font-medium">成员</th>
                <th class="py-2 pr-3 font-medium">消息</th>
                <th class="py-2 pr-3 font-medium">群主</th>
                <th class="py-2 pr-3 font-medium">创建时间</th>
                <th class="py-2 text-right font-medium">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="room in rooms" :key="room.id" class="border-b border-slate-100 last:border-0">
                <td class="py-3 pr-3">
                  <div class="flex items-center gap-2">
                    <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[0.7rem] font-bold text-slate-500">
                      {{ (room.name || KIND_LABEL[room.kind] || "会").slice(0, 1) }}
                    </span>
                    <span class="max-w-[180px] truncate font-medium text-slate-700">
                      {{ room.name || `${KIND_LABEL[room.kind] || "会话"} #${room.id}` }}
                    </span>
                  </div>
                </td>
                <td class="py-3 pr-3">
                  <Badge :color="room.kind === 'community' ? 'green' : room.kind === 'dm' ? 'gray' : 'blue'">
                    {{ KIND_LABEL[room.kind] || room.kind }}
                  </Badge>
                </td>
                <td class="py-3 pr-3 text-slate-500">{{ room.member_count }}</td>
                <td class="py-3 pr-3 text-slate-500">{{ room.message_count }}</td>
                <td class="py-3 pr-3 text-slate-500">{{ room.owner_name || "—" }}</td>
                <td class="py-3 pr-3 text-slate-500">{{ room.created_at }}</td>
                <td class="py-3 text-right">
                  <span v-if="room.kind === 'community'" class="text-[0.78rem] text-slate-300">固定保留</span>
                  <Btn v-else variant="danger" size="sm" :disabled="roomBusy === room.id" @click="deleteRoom(room)">
                    {{ roomBusy === room.id ? "删除中" : "删除" }}
                  </Btn>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </SettingsGroup>
    </SettingsStack>
  </div>
</template>
