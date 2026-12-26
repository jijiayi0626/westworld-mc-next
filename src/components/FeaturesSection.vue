<script setup lang="ts">
import ScrollFadeUp from "@/components/ScrollFadeUp.vue";
import { useSiteContent } from "@/stores/site";
import { thumbUrl } from "@/lib/image";

const content = useSiteContent();
</script>

<template>
  <section
    id="features"
    class="features-section relative bg-bg-dark bg-fixed bg-cover bg-center overflow-hidden py-24"
    :style="{ backgroundImage: `url('${content.features.bg_image}')` }"
  >
    <div class="container-mc relative z-[2]">
      <ScrollFadeUp>
        <div class="section-header mb-10 text-center">
          <h2 class="section-title text-[clamp(1.8rem,4vw,2.5rem)] font-extrabold text-white mb-3">
            {{ content.features.title }}
          </h2>
          <p class="section-subtitle text-[1.1rem] text-white/80 max-w-[600px] mx-auto">
            {{ content.features.subtitle }}
          </p>
        </div>
      </ScrollFadeUp>

      <div class="features-grid grid grid-cols-1 md:grid-cols-3 gap-8 mt-12">
        <ScrollFadeUp v-for="(feat, i) in content.features.items" :key="i" :delay="(i + 1) * 100">
          <div class="feature-card group relative bg-white/5 backdrop-blur-glass border border-white/10 rounded-2xl p-8 transition-all duration-300 flex flex-col items-center text-center overflow-hidden hover:-translate-y-2 hover:bg-white/10 hover:border-white/30 hover:shadow-[0_16px_40px_rgba(0,0,0,0.36)]">
            <div class="absolute top-0 left-0 right-0 h-[3px] bg-white/20 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
            <div class="feature-icon-wrapper w-[120px] h-[120px] flex items-center justify-center mb-6 transition-all duration-300 group-hover:rotate-[5deg] group-hover:scale-110">
              <div class="relative w-full h-full">
                <img
                  :src="thumbUrl(feat.icon, 320)"
                  :alt="feat.title"
                  width="120"
                  height="120"
                  loading="lazy"
                  decoding="async"
                  class="feature-icon relative w-full h-full object-contain transition-all duration-300 group-hover:drop-shadow-[0_8px_16px_rgba(0,0,0,0.3)]"
                />
              </div>
            </div>
            <h3 class="relative text-white text-xl font-bold mb-3">{{ feat.title }}</h3>
            <p class="relative text-white/70 leading-relaxed flex-1">{{ feat.desc }}</p>
          </div>
        </ScrollFadeUp>
      </div>
    </div>
  </section>
</template>
