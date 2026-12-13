<script setup lang="ts">
import type { CommunityView } from "@/components/community/shared";

withDefaults(defineProps<{ name: CommunityView; size?: number }>(), { size: 18 });
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    aria-hidden="true"
  >
    <template v-if="name === 'feed'">
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path d="M8 9h8M8 13h8M8 17h5" stroke-linecap="round" />
    </template>
    <template v-else-if="name === 'notifications'">
      <path d="M6 9a6 6 0 1112 0c0 4 1.5 5.5 2 6H4c.5-.5 2-2 2-6z" stroke-linejoin="round" />
      <path d="M10 19a2 2 0 004 0" stroke-linecap="round" />
    </template>
    <template v-else-if="name === 'messages'">
      <path d="M4 6.5h16a1 1 0 011 1v8a1 1 0 01-1 1h-7l-4 3v-3H4a1 1 0 01-1-1v-8a1 1 0 011-1z" stroke-linejoin="round" />
      <path d="M8 10.5h8M8 13.5h5" stroke-linecap="round" />
    </template>
    <template v-else>
      <circle cx="10" cy="8" r="3.2" />
      <path d="M4 19a6 6 0 0112 0" stroke-linecap="round" />
      <path d="M18 8v6M15 11h6" stroke-linecap="round" />
    </template>
  </svg>
</template>
