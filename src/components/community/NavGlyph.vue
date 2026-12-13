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
    <template v-else-if="name === 'community'">
      <circle cx="9" cy="8" r="3" />
      <path d="M3.5 19a5.5 5.5 0 0111 0" stroke-linecap="round" />
      <circle cx="17" cy="9" r="2.2" />
      <path d="M15.5 13.5A4.5 4.5 0 0121 18" stroke-linecap="round" />
    </template>
    <template v-else-if="name === 'dms'">
      <path d="M5 6h14a1 1 0 011 1v9a1 1 0 01-1 1h-8l-4 3v-3H5a1 1 0 01-1-1V7a1 1 0 011-1z" stroke-linejoin="round" />
      <path d="M8 10h8M8 13h5" stroke-linecap="round" />
    </template>
    <template v-else-if="name === 'groups'">
      <rect x="4" y="6" width="16" height="13" rx="2" />
      <path d="M9 6V4M15 6V4" stroke-linecap="round" />
      <path d="M8 11h3v3H8zM14 11h2M14 15h2" stroke-linecap="round" />
    </template>
    <template v-else>
      <circle cx="10" cy="8" r="3.2" />
      <path d="M4 19a6 6 0 0112 0" stroke-linecap="round" />
      <path d="M18 8v6M15 11h6" stroke-linecap="round" />
    </template>
  </svg>
</template>
