<script setup lang="ts">
import { reactive, ref } from "vue";
import ScrollFadeUp from "@/components/ScrollFadeUp.vue";
import Modal from "@/components/Modal.vue";
import { useSiteContent } from "@/stores/site";
import { galleryLocations } from "@/lib/content";
import { thumbSrcset, thumbUrl } from "@/lib/image";

interface GalleryItem {
  src: string;
  desc: string;
}

const content = useSiteContent();
const lightbox = ref<GalleryItem | null>(null);
const fullLoaded = ref(false);
const loaded = reactive<Record<number, boolean>>({});
let lightboxTimer = 0;

function markLoaded(i: number) {
  loaded[i] = true;
}

// 打开灯箱：先展示已缓存的原图，未加载完时显示缩略图占位并等原图
function openLightbox(img: GalleryItem) {
  window.clearTimeout(lightboxTimer);
  fullLoaded.value = false;
  lightbox.value = img;
}

function closeLightbox() {
  window.clearTimeout(lightboxTimer);
  lightbox.value = null;
  fullLoaded.value = false;
}

function onFullLoad() {
  fullLoaded.value = true;
  window.clearTimeout(lightboxTimer);
}
</script>

<template>
  <section
    id="gallery"
    class="gallery-grid-section relative bg-bg-dark bg-fixed bg-cover bg-center overflow-hidden py-24"
    :style="{ backgroundImage: `url('${content.gallery.bg_image}')` }"
  >
    <div class="absolute inset-0 z-[1] bg-bg-dark/55 backdrop-blur-[2px]" />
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

      <div class="columns-2 md:columns-3 lg:columns-4 gap-4 [column-fill:balance]">
        <figure
          v-for="(img, i) in content.gallery.items"
          :key="i"
          class="group break-inside-avoid mb-4 rounded-2xl overflow-hidden bg-white/5 border border-white/10 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_16px_32px_rgba(0,0,0,0.4)] hover:border-accent-emerald/40 cursor-zoom-in"
          @click="openLightbox(img)"
        >
          <div class="overflow-hidden relative aspect-[16/10] bg-slate-800/60">
            <img
              :src="thumbUrl(img.src, 480)"
              :srcset="thumbSrcset(img.src, [480, 800])"
              sizes="(min-width: 1024px) 300px, (min-width: 768px) 33vw, 50vw"
              :alt="img.desc"
              width="640"
              height="400"
              loading="lazy"
              decoding="async"
              class="absolute inset-0 w-full h-full object-cover opacity-0 transition-[transform,opacity] duration-500 ease-out group-hover:scale-[1.06]"
              :class="loaded[i] ? 'opacity-100' : ''"
              @load="markLoaded(i)"
            />
            <div class="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />
          </div>
          <figcaption class="px-3.5 py-3 text-[0.85rem] text-white/70 leading-relaxed">
            {{ img.desc }}
            <span
              v-if="galleryLocations[img.src]"
              class="inline-block ml-2 px-2 py-1 rounded-lg bg-accent-emerald/20 text-accent-emerald text-[0.75rem] font-semibold align-middle"
            >
              {{ galleryLocations[img.src] }}
            </span>
          </figcaption>
        </figure>
      </div>
    </div>

    <!-- 灯箱：点击放大查看 -->
    <Modal
      :open="!!lightbox"
      :on-close="closeLightbox"
      native
      overlay-class-name="z-[2000] bg-black/90 backdrop-blur-sm p-4 md:p-10 cursor-zoom-out"
      panel-class-name="max-w-full max-h-full flex flex-col gap-3"
      :label="lightbox?.desc || '图片预览'"
    >
      <template v-if="lightbox">
        <!-- 关闭键固定在视口右上角（相对 dialog 的 padding 内侧） -->
        <button
          type="button"
          class="absolute top-4 right-4 md:top-5 md:right-5 z-10 w-10 h-10 rounded-full bg-white/10 border border-white/20 text-white cursor-pointer flex items-center justify-center transition-colors hover:bg-white/25"
          aria-label="关闭预览"
          @click.stop="closeLightbox"
        >
          <svg viewBox="0 0 24 24" width="20" height="20">
            <path
              fill="currentColor"
              d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"
            />
          </svg>
        </button>
        <figure class="max-w-full max-h-full min-w-0 flex flex-col gap-3">
          <div class="relative flex items-center justify-center min-h-[200px]">
            <!-- 先显示缩略图，原图加载完成后淡入替换 -->
            <img
              v-if="!fullLoaded"
              :src="thumbUrl(lightbox.src, 1200)"
              alt=""
              aria-hidden="true"
              class="absolute max-w-full max-h-[74vh] md:max-h-[82vh] w-auto mx-auto object-contain rounded-xl blur-sm opacity-80"
            />
            <img
              :src="lightbox.src"
              :alt="lightbox.desc"
              decoding="async"
              class="relative max-w-full max-h-[74vh] md:max-h-[82vh] w-auto mx-auto object-contain rounded-xl shadow-[0_30px_80px_rgba(0,0,0,0.7)] transition-opacity duration-300"
              :class="fullLoaded ? 'opacity-100' : 'opacity-0'"
              @load="onFullLoad"
            />
            <span
              v-if="!fullLoaded"
              class="absolute bottom-3 right-3 inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/60 text-[0.8rem] text-white/80"
            >
              <span class="inline-block w-3 h-3 rounded-full border-2 border-white/30 border-t-emerald-400 animate-spin" />
              正在加载原图…
            </span>
          </div>
          <figcaption v-if="lightbox.desc" class="text-center text-white/80 text-[0.9rem]">
            {{ lightbox.desc }}
            <span
              v-if="galleryLocations[lightbox.src]"
              class="inline-block ml-2 px-2 py-1 rounded-lg bg-accent-emerald/20 text-accent-emerald text-[0.75rem] font-semibold align-middle"
            >
              {{ galleryLocations[lightbox.src] }}
            </span>
          </figcaption>
        </figure>
      </template>
    </Modal>
  </section>
</template>
