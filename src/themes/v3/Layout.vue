<script setup lang="ts">
import NavV3 from "./Nav.vue";
import FooterV3 from "./FooterV3.vue";
</script>

<template>
  <div class="front-shell" data-front="v3">
    <NavV3 />
  </div>
  <main class="front-main m3-main">
    <slot />
  </main>
  <div class="front-shell" data-front="v3">
    <FooterV3 />
  </div>
</template>
