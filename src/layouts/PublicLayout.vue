<script setup lang="ts">
import { computed } from "vue";
import { RouterView } from "vue-router";
import { useFrontTheme } from "@/stores/theme";
import { themeDef } from "@/themes/registry";

const theme = useFrontTheme();
const active = computed(() => (theme.slots.includes(theme.theme) ? theme.theme : theme.slots[0] || "v1"));
const layout = computed(() => themeDef(active.value).Layout);
</script>

<template>
  <component :is="layout">
    <RouterView />
  </component>
</template>
