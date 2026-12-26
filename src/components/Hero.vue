<script setup lang="ts">
import CopyIP from "@/components/CopyIP.vue";
import ScrollFadeUp from "@/components/ScrollFadeUp.vue";
import ServerStatus from "@/components/ServerStatus.vue";
import { useSiteContent } from "@/stores/site";

const content = useSiteContent();
</script>

<template>
  <header
    id="home"
    class="hero relative h-screen w-full bg-cover bg-center flex items-center overflow-hidden"
    :style="{ backgroundImage: `url('${content.hero.bg_image}')` }"
  >
    <div class="absolute inset-0 bg-black/45" />
    <!-- 背景层：细网格 + 低透明度绿色光晕 -->
    <div class="hero-glow absolute inset-0 pointer-events-none" aria-hidden="true" />
    <!-- 浮动方块粒子（贴合 MC 主题） -->
    <div v-if="content.mc.motion.hero_cubes" class="hero-floating" aria-hidden="true">
      <span class="hero-cube hero-cube-1" />
      <span class="hero-cube hero-cube-2" />
      <span class="hero-cube hero-cube-3" />
      <span class="hero-cube hero-cube-4" />
      <span class="hero-cube hero-cube-5" />
      <span class="hero-cube hero-cube-6" />
      <span class="hero-cube hero-cube-7" />
      <span class="hero-cube hero-cube-8" />
    </div>
    <div class="container-mc w-full flex pt-16 relative z-[2]">
      <div class="hero-content max-w-[650px]">
        <ScrollFadeUp>
          <div class="hero-badge inline-flex items-center gap-2 bg-white/5 border-l-[3px] border-white px-4 py-2 text-[0.85rem] text-white mb-4 font-bold uppercase tracking-wider">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path
                d="M13 2L3 14H12L11 22L21 10H12L13 2Z"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
            {{ content.site.hero_badge }}
          </div>
        </ScrollFadeUp>

        <ScrollFadeUp :delay="200">
          <ServerStatus variant="hero" />
        </ScrollFadeUp>

        <ScrollFadeUp :delay="300">
          <h1 class="text-[clamp(2.4rem,7vw,4.6rem)] leading-[1.05] font-black mb-6 tracking-tight text-white">
            欢迎来到<span class="text-rainbow"> {{ content.site.hero_title }}</span>
          </h1>
        </ScrollFadeUp>

        <ScrollFadeUp :delay="400">
          <p class="hero-subtitle text-[clamp(1rem,2vw,1.2rem)] text-white/90 mb-12 max-w-[520px] border-l-2 border-white/50 pl-4">
            {{ content.site.hero_subtitle }}
          </p>
        </ScrollFadeUp>

        <ScrollFadeUp :delay="500">
          <div class="hero-features flex gap-6 mb-12 flex-wrap">
            <div
              v-for="(feat, i) in content.site.hero_features"
              :key="i"
              class="h-feature flex items-center gap-2 text-white text-[0.95rem] font-semibold bg-white/5 px-4 py-2 rounded-lg border border-white/10 backdrop-blur-md transition-all duration-300 hover:bg-white/15 hover:border-white/30"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-accent-emerald">
                <path d="M20 6L9 17L4 12" />
              </svg>
              {{ feat }}
            </div>
          </div>
        </ScrollFadeUp>

        <ScrollFadeUp :delay="600">
          <div class="hero-buttons flex gap-6 mb-16 flex-wrap items-center">
            <CopyIP :ip="content.site.server_ip" />
            <span class="hidden">{{ content.site.server_ip }}</span>
            <a
              href="#community"
              class="btn btn-secondary hm-press inline-flex items-center justify-center gap-3 px-8 py-4 rounded-xl font-bold text-[1.05rem] cursor-pointer transition-all duration-300 border bg-white/5 text-white border-white/10 backdrop-blur-md hover:bg-white/15 hover:border-white hover:-translate-y-1 hover:shadow-[0_8px_20px_rgba(0,0,0,0.28)] uppercase tracking-wider"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M4 4H20V20H4V4Z" />
                <path d="M4 9H20" />
              </svg>
              加入社区
            </a>
          </div>
        </ScrollFadeUp>
      </div>
    </div>
  </header>
</template>
