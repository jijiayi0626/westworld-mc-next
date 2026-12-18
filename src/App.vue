<script setup lang="ts">
import { RouterView } from "vue-router";
import CommandPalette from "@/components/CommandPalette.vue";
import BackToTop from "@/components/BackToTop.vue";
import OfflineBanner from "@/components/OfflineBanner.vue";
</script>

<template>
  <RouterView />
  <CommandPalette />
  <BackToTop />
  <OfflineBanner />
</template>
