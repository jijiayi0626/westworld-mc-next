<script setup lang="ts">
import type { Me } from "@/stores/auth";
import ChatPanel from "@/components/chat/ChatPanel.vue";

defineProps<{
  roomId: number;
  me: Me;
  onBack?: () => void;
  fallbackName?: string;
}>();
</script>

<template>
  <div class="flex h-[calc(100vh-190px)] min-h-[520px] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0f1826]/70">
    <ChatPanel
      class="min-h-0 flex-1"
      theme="dark"
      :room-id="roomId"
      :me="me"
      :fallback-name="fallbackName"
      :on-back="onBack"
    />
  </div>
</template>
