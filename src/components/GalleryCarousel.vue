<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import ScrollFadeUp from "@/components/ScrollFadeUp.vue";
import { useSiteContent } from "@/stores/site";
import { galleryLocations } from "@/lib/content";
import { thumbUrl } from "@/lib/image";

const content = useSiteContent();
const index = ref(0);
const fading = ref(false);
const level = ref<"全部" | "6.0" | "7.0">("全部");
const location = ref<string | null>(null);

const versionOf = (src: string) => (src.includes("/gallery/6.0/") ? "6.0" : "7.0");
const locations = computed(() =>
  Array.from(
    new Set(content.gallery.items.map((g) => galleryLocations[g.src]).filter(Boolean) as string[]),
  ),
);
const mainTabs = ["全部", "6.0", "7.0"] as const;

const filtered = computed(() => {
  if (level.value === "全部") return content.gallery.items;
  if (level.value === "6.0") return content.gallery.items.filter((g) => versionOf(g.src) === "6.0");
  if (location.value) return content.gallery.items.filter((g) => galleryLocations[g.src] === location.value);
  return content.gallery.items.filter((g) => versionOf(g.src) === "7.0");
});

function go(dir: 1 | -1) {
  if (fading.value || filtered.value.length === 0) return;
  fading.value = true;
  setTimeout(() => {
    index.value = (index.value + dir + filtered.value.length) % filtered.value.length;
    fading.value = false;
  }, 300);
}

const safeIndex = computed(() =>
  filtered.value.length === 0 ? 0 : index.value % filtered.value.length,
);
const current = computed(() => filtered.value[safeIndex.value]);

// 键盘导航（左右方向键切换）
function onKey(e: KeyboardEvent) {
  if (e.key === "ArrowLeft") go(-1);
  else if (e.key === "ArrowRight") go(1);
}

onMounted(() => window.addEventListener("keydown", onKey));
onBeforeUnmount(() => window.removeEventListener("keydown", onKey));

function switchLevel(tab: "全部" | "6.0" | "7.0") {
  if (tab === level.value) return;
  fading.value = true;
  setTimeout(() => {
    level.value = tab;
    location.value = null;
    index.value = 0;
    fading.value = false;
  }, 300);
}

function switchLocation(loc: string | null) {
  if (loc === location.value) return;
  fading.value = true;
  setTimeout(() => {
    location.value = loc;
    index.value = 0;
    fading.value = false;
  }, 300);
}
</script>

<template>
  <section
    id="gallery"
    class="gallery-section relative bg-bg-dark bg-fixed bg-cover bg-center overflow-hidden py-24"
    :style="{ backgroundImage: `url('${content.gallery.bg_image}')` }"
  >
    <div class="container-mc relative z-[2]">
      <ScrollFadeUp>
        <div class="section-header mb-10 text-center">
          <h2 class="section-title text-[clamp(1.8rem,4vw,2.5rem)] font-extrabold text-white mb-3">
            {{ content.gallery.title }}
          </h2>
          <p class="section-subtitle text-[1.1rem] text-white/80 max-w-[600px] mx-auto">
            {{ content.gallery.subtitle }}
          </p>
        </div>
      </ScrollFadeUp>

      <ScrollFadeUp :delay="200">
        <div class="gallery-tabs flex flex-wrap justify-center gap-2.5 mb-4">
          <button
            v-for="tab in mainTabs"
            :key="tab"
            type="button"
            :class="[
              'px-5 py-2 rounded-2xl text-[0.9rem] font-semibold cursor-pointer border transition-all duration-300',
              level === tab
                ? 'bg-emerald-500 text-white border-accent-emerald shadow-[0_4px_14px_rgba(16,185,129,0.3)]'
                : 'bg-white/5 text-white/70 border-white/15 hover:bg-white/15 hover:text-white',
            ]"
            @click="switchLevel(tab)"
          >
            {{ tab }}
          </button>
        </div>
        <div v-if="level === '7.0'" class="gallery-location-tabs flex flex-wrap justify-center gap-2.5 mb-8">
          <button
            type="button"
            :class="[
              'px-4 py-2 rounded-xl text-[0.85rem] font-medium cursor-pointer border transition-all duration-300',
              location === null
                ? 'bg-white/90 text-bg-dark border-white'
                : 'bg-white/5 text-white/70 border-white/15 hover:bg-white/15 hover:text-white',
            ]"
            @click="switchLocation(null)"
          >
            全部地点
          </button>
          <button
            v-for="loc in locations"
            :key="loc"
            type="button"
            :class="[
              'px-4 py-2 rounded-xl text-[0.85rem] font-medium cursor-pointer border transition-all duration-300',
              location === loc
                ? 'bg-white/90 text-bg-dark border-white'
                : 'bg-white/5 text-white/70 border-white/15 hover:bg-white/15 hover:text-white',
            ]"
            @click="switchLocation(loc)"
          >
            {{ loc }}
          </button>
        </div>
      </ScrollFadeUp>

      <div class="gallery-carousel-container max-w-[1000px] mx-auto mt-4 relative">
        <div
          v-if="filtered.length === 0"
          class="w-full aspect-video rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center text-white/60 text-[1rem]"
        >
          暂无该分类下的截图
        </div>
        <div
          v-else
          class="gallery-carousel-wrapper w-full aspect-video rounded-2xl overflow-hidden bg-black shadow-[0_16px_40px_rgba(0,0,0,0.4)] relative border border-white/10"
        >
          <img
            :src="current ? thumbUrl(current.src, 1200) : ''"
            :alt="current?.desc || '游戏截图'"
            decoding="async"
            :class="[
              'gallery-active-image w-full h-full object-cover transition-opacity duration-300',
              fading ? 'opacity-0' : 'opacity-100',
            ]"
          />
        </div>

        <div class="gallery-controls flex justify-between items-center mt-5 px-2.5">
          <div class="gallery-text-content text-white/90 text-[1rem] max-w-[70%] leading-relaxed">
            <p>{{ current ? current.desc : "" }}{{ filtered.length > 0 ? `（${safeIndex + 1}/${filtered.length}）` : "" }}</p>
          </div>
          <div class="gallery-nav-buttons flex gap-4">
            <button
              type="button"
              class="nav-btn w-12 h-12 rounded-full bg-white/10 border border-white/20 text-white cursor-pointer flex items-center justify-center transition-all duration-300 backdrop-blur-sm hover:bg-white hover:text-bg-dark hover:scale-110 hover:shadow-[0_8px_16px_rgba(0,0,0,0.28)] active:scale-95"
              aria-label="上一张"
              @click="go(-1)"
            >
              <svg viewBox="0 0 24 24" width="24" height="24">
                <path fill="currentColor" d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" />
              </svg>
            </button>
            <button
              type="button"
              class="nav-btn w-12 h-12 rounded-full bg-white/10 border border-white/20 text-white cursor-pointer flex items-center justify-center transition-all duration-300 backdrop-blur-sm hover:bg-white hover:text-bg-dark hover:scale-110 hover:shadow-[0_8px_16px_rgba(0,0,0,0.28)] active:scale-95"
              aria-label="下一张"
              @click="go(1)"
            >
              <svg viewBox="0 0 24 24" width="24" height="24">
                <path fill="currentColor" d="M12 4l-1.41 1.41L16.17 11H4v2h12.17l-5.58 5.59L12 20l8-8z" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
