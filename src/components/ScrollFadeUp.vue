<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";

const props = withDefaults(
  defineProps<{
    delay?: number;
    as?: string;
  }>(),
  { delay: 0, as: "div" },
);

const el = ref<HTMLElement | null>(null);
const revealed = ref(false);
let observer: IntersectionObserver | null = null;

const delayClass = computed(() => (props.delay > 0 ? `delay-${props.delay}` : ""));

onMounted(() => {
  if (!el.value) return;

  if (typeof IntersectionObserver === "undefined") {
    revealed.value = true;
    return;
  }

  observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          revealed.value = true;
          observer?.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.1, rootMargin: "0px 0px -50px 0px" },
  );

  observer.observe(el.value);
});

onBeforeUnmount(() => observer?.disconnect());
</script>

<template>
  <component
    :is="as"
    ref="el"
    :class="['scroll-fade-up', revealed ? 'revealed' : '', delayClass]"
  >
    <slot />
  </component>
</template>
