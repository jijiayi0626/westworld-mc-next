<script setup lang="ts">
import { fmtSize, isImageAttachment, type TicketAttachment } from "./ticket-attachments";

defineProps<{ items: TicketAttachment[] }>();
</script>

<template>
  <div v-if="items && items.length" class="flex flex-wrap gap-2 mt-2">
    <a
      v-for="a in items"
      :key="a.key"
      :href="a.url"
      target="_blank"
      rel="noreferrer"
      class="group block border border-slate-200 rounded-lg overflow-hidden bg-white hover:border-emerald-300 transition-colors"
      :title="a.name"
    >
      <img v-if="isImageAttachment(a)" :src="a.url" :alt="a.name" loading="lazy" class="w-24 h-24 object-cover" />
      <span v-else class="flex flex-col items-center justify-center w-24 h-24 px-1 text-center gap-1">
        <span class="text-[0.68rem] font-bold text-slate-500">{{ a.key.toLowerCase().endsWith(".zip") ? "ZIP" : "PDF" }}</span>
        <span class="text-[0.66rem] text-slate-600 line-clamp-2 break-all">{{ a.name }}</span>
        <span class="text-[0.62rem] text-slate-400">{{ fmtSize(a.size) }}</span>
      </span>
    </a>
  </div>
</template>
