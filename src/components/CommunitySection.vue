<script setup lang="ts">
import { computed } from "vue";
import ScrollFadeUp from "@/components/ScrollFadeUp.vue";
import { useSiteContent } from "@/stores/site";

const content = useSiteContent();
const single = computed(() => content.community.groups.length === 1);
</script>

<template>
  <section
    id="community"
    class="community-section relative bg-bg-dark bg-fixed bg-cover bg-center overflow-hidden py-24 z-[1]"
    :style="{ backgroundImage: `url('${content.community.bg_image}')` }"
  >
    <div class="container-mc relative z-[2]">
      <ScrollFadeUp>
        <div class="section-header mb-10 text-center">
          <h2 class="section-title text-[clamp(1.8rem,4vw,2.5rem)] font-extrabold text-white mb-3">
            {{ content.community.title }}
          </h2>
          <p class="section-subtitle text-[1.1rem] text-white/80 max-w-[600px] mx-auto">
            {{ content.community.subtitle }}
          </p>
        </div>
      </ScrollFadeUp>

      <div class="community-grid grid grid-cols-1 sm:grid-cols-2 gap-8 max-w-[900px] mx-auto">
        <ScrollFadeUp v-for="(group, i) in content.community.groups" :key="i" :delay="(i + 1) * 100">
          <div
            :class="[
              'community-card group relative bg-white/5 backdrop-blur-glass px-8 py-8 rounded-3xl border border-white/10 shadow-glass text-center transition-all duration-300 flex flex-col items-center overflow-hidden hover:-translate-y-2 hover:shadow-[0_16px_40px_rgba(0,0,0,0.36)] hover:bg-white/[0.08] hover:border-white/30',
              single ? 'w-full' : '',
            ]"
          >
            <div class="absolute top-0 left-0 right-0 h-[3px] bg-white/20 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
            <div class="community-icon-wrapper w-20 h-20 flex items-center justify-center mb-5">
              <img
                :src="group.icon"
                :alt="group.title"
                loading="lazy"
                class="community-icon-img w-full h-full object-contain transition-all duration-300 group-hover:scale-110 group-hover:drop-shadow-[0_8px_16px_rgba(0,0,0,0.3)]"
              />
            </div>
            <h3 class="text-[1.5rem] mb-2 text-white">{{ group.title }}</h3>
            <p class="text-slate-300 mb-6 leading-relaxed">{{ group.desc }}</p>
            <div class="qr-placeholder w-[180px] h-[180px] rounded-lg flex flex-col items-center justify-center mb-6 relative overflow-hidden bg-white">
              <img
                :src="content.community.qr_image"
                :alt="`${group.title}二维码`"
                loading="lazy"
                class="qr-code absolute inset-0 w-full h-full object-contain p-1"
              />
              <span class="relative z-[1] text-bg-dark text-[0.85rem] font-bold bg-white/90 px-2 py-0.5 rounded mt-auto mb-1 shadow-sm">
                扫码加入{{ group.title }}
              </span>
            </div>
            <a
              :href="group.btn_href"
              :class="[
                'community-btn px-8 py-3 rounded-lg font-semibold no-underline transition-all duration-300 inline-block',
                group.btn_class === 'qq-btn'
                  ? 'bg-white text-bg-dark shadow-[0_4px_12px_rgba(0,0,0,0.28)] hover:bg-slate-100 hover:-translate-y-0.5 hover:shadow-[0_8px_20px_rgba(0,0,0,0.32)]'
                  : 'bg-emerald-500 text-white shadow-[0_4px_12px_rgba(16,185,129,0.3)] hover:bg-emerald-600 hover:-translate-y-0.5 hover:shadow-[0_8px_20px_rgba(16,185,129,0.34)]',
              ]"
            >
              {{ group.btn_text }}
            </a>
          </div>
        </ScrollFadeUp>
      </div>
    </div>
  </section>
</template>
