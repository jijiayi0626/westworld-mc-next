<script setup lang="ts">
import { Card as FxCard } from "fuxsto-design-pro/card";
</script>

<template>
  <FxCard padding="lg" radius="card" shadow="sm" :animate="false">
    <slot />
  </FxCard>
</template>
