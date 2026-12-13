<script setup lang="ts">
import { onMounted, ref } from "vue";

withDefaults(defineProps<{ size?: number; label?: string }>(), { size: 36, label: "西" });

const src = ref("/png/favicon-rounded.png");
const failed = ref(false);

// 多个 SiteMark 实例共用一次请求，避免页头、登录卡、页脚重复打接口
let cached: string | null = null;
let pending: Promise<string> | null = null;

function loadFavicon(): Promise<string> {
  if (cached) return Promise.resolve(cached);
  if (!pending) {
    pending = fetch("/api/content/favicon")
      .then((res) => res.json() as Promise<{ code: number; data?: { url?: string } }>)
      .then((body) => {
        cached = body.code === 0 ? String(body.data?.url || "") : "";
        return cached;
      })
      .catch(() => "")
      .finally(() => {
        pending = null;
      });
  }
  return pending;
}

onMounted(async () => {
  const url = await loadFavicon();
  if (url) src.value = url;
});
</script>

<template>
  <span
    class="site-mark"
    :style="{ width: `${size}px`, height: `${size}px`, borderRadius: `${Math.max(8, Math.round(size / 3))}px` }"
  >
    <img
      v-if="!failed"
      :src="src"
      alt="站点图标"
      loading="eager"
      decoding="async"
      @error="failed = true"
    />
    <span v-else class="site-mark__fallback" :style="{ fontSize: `${Math.round(size * 0.42)}px` }">
      {{ label }}
    </span>
  </span>
</template>

<style scoped>
.site-mark {
  display: inline-grid;
  flex-shrink: 0;
  place-items: center;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(255, 255, 255, 0.06);
}
.site-mark img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.site-mark__fallback {
  font-weight: 700;
  color: rgba(255, 255, 255, 0.72);
}
</style>
