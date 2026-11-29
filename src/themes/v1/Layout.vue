<script setup lang="ts">
import Navbar from "@/components/Navbar.vue";
import Footer from "@/components/Footer.vue";
</script>

<template>
  <div class="front-shell" data-front="v1">
    <Navbar />
  </div>
  <main class="front-main">
    <slot />
  </main>
  <div class="front-shell" data-front="v1">
    <Footer />
  </div>
</template>
