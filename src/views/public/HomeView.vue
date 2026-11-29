<script setup lang="ts">
import { computed } from "vue";
import { useFrontTheme } from "@/stores/theme";
import { themeDef } from "@/themes/registry";

const theme = useFrontTheme();
const active = computed(() => (theme.slots.includes(theme.theme) ? theme.theme : theme.slots[0] || "v1"));
const home = computed(() => themeDef(active.value).Home);
</script>

<template>
  <component :is="home" />
</template>
