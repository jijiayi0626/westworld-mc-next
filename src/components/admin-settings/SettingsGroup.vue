<script setup lang="ts">
defineProps<{ title: string; desc?: string }>();
</script>

<template>
  <section class="settings-group">
    <div class="settings-group__head">
      <div class="min-w-0">
        <h2 class="settings-group__title">{{ title }}</h2>
        <p v-if="desc" class="settings-group__desc">{{ desc }}</p>
      </div>
      <div v-if="$slots.aside" class="shrink-0">
        <slot name="aside" />
      </div>
    </div>
    <div class="settings-group__body">
      <slot />
    </div>
    <div v-if="$slots.actions" class="settings-group__actions">
      <slot name="actions" />
    </div>
  </section>
</template>
