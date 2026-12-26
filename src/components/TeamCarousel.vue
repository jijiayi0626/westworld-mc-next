<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import ScrollFadeUp from "@/components/ScrollFadeUp.vue";
import { useSiteContent } from "@/stores/site";
import { thumbUrl } from "@/lib/image";

const CARD_W = 280;
const GAP = 32;
const SPEED = 52;

const content = useSiteContent();
const members = computed(() => content.team.members);
const items = computed(() => [...members.value, ...members.value]);
const loopWidth = computed(() => Math.max(members.value.length * (CARD_W + GAP), 1));
const dragging = ref(false);

const containerRef = ref<HTMLDivElement | null>(null);
const wrapperRef = ref<HTMLDivElement | null>(null);
let pos = 0;
let autoOn = true;
let draggingFlag = false;
let startX = 0;
let startPos = 0;
let rafId = 0;

function loopPos(p: number) {
  while (p > 0) p -= loopWidth.value;
  while (p <= -loopWidth.value) p += loopWidth.value;
  return p;
}

function applyPos(p: number) {
  if (wrapperRef.value) {
    wrapperRef.value.style.transform = `translate3d(${p}px,0,0)`;
  }
}

function onDocPointerDown(e: PointerEvent) {
  if (containerRef.value && !containerRef.value.contains(e.target as Node)) {
    autoOn = true;
  }
}

onMounted(() => {
  let last = performance.now();
  const tick = (now: number) => {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (autoOn) {
      pos = loopPos(pos - SPEED * dt);
      applyPos(pos);
    }
    rafId = requestAnimationFrame(tick);
  };
  rafId = requestAnimationFrame(tick);
  document.addEventListener("pointerdown", onDocPointerDown, true);
});

onBeforeUnmount(() => {
  if (rafId) cancelAnimationFrame(rafId);
  document.removeEventListener("pointerdown", onDocPointerDown, true);
});

function onPointerDown(e: PointerEvent) {
  if (e.button !== 0) return;
  autoOn = false;
  draggingFlag = true;
  dragging.value = true;
  startX = e.clientX;
  startPos = pos;
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
}

function onPointerMove(e: PointerEvent) {
  if (!draggingFlag) return;
  const dx = e.clientX - startX;
  pos = loopPos(startPos + dx);
  applyPos(pos);
}

function endDrag(e: PointerEvent) {
  if (!draggingFlag) return;
  draggingFlag = false;
  dragging.value = false;
  (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
}
</script>

<template>
  <section
    id="team"
    class="team-section relative bg-bg-dark bg-fixed bg-cover bg-center overflow-hidden py-24"
    :style="{ backgroundImage: `url('${content.team.bg_image}')` }"
  >
    <div class="container-mc relative z-[2]">
      <ScrollFadeUp>
        <div class="section-header mb-12 text-center">
          <h2 class="section-title text-[clamp(1.8rem,4vw,2.5rem)] font-extrabold text-white mb-3">
            {{ content.team.title }}
          </h2>
          <p class="section-subtitle text-[1.1rem] text-white/80 max-w-[600px] mx-auto">
            {{ content.team.subtitle }}
          </p>
        </div>
      </ScrollFadeUp>

      <div
        ref="containerRef"
        :class="[
          'team-carousel-container max-w-full mt-12 relative py-4 select-none',
          dragging ? 'cursor-grabbing' : 'cursor-grab',
        ]"
        style="touch-action: pan-y"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="endDrag"
        @pointercancel="endDrag"
      >
        <div
          ref="wrapperRef"
          class="team-carousel-wrapper flex gap-8 w-max"
          style="will-change: transform"
        >
          <div
            v-for="(member, i) in items"
            :key="i"
            :aria-hidden="i >= members.length ? 'true' : undefined"
            :inert="i >= members.length ? true : undefined"
            :class="[
              'team-card flex-[0_0_280px] w-[280px] min-w-0 bg-white/[0.06] backdrop-blur-glass border border-white/10 rounded-3xl px-8 py-8 text-center transition-all duration-300 flex flex-col items-center relative overflow-hidden hover:-translate-y-2 hover:bg-white/[0.1] hover:border-white/25 hover:shadow-[0_16px_40px_rgba(0,0,0,0.36)] group',
              i >= members.length ? 'team-card-clone' : '',
            ]"
          >
            <div class="relative z-[1] team-avatar w-[104px] h-[104px] rounded-full mb-4 overflow-hidden border border-accent-emerald/40 shadow-[0_8px_24px_rgba(0,0,0,0.3)] transition-all duration-300 group-hover:border-emerald-400 group-hover:scale-105">
              <img
                :src="thumbUrl(member.avatar, 320)"
                :alt="`${member.name}头像`"
                loading="lazy"
                draggable="false"
                class="w-full h-full object-cover"
              />
            </div>
            <h3 class="relative z-[1] team-name text-[1.5rem] text-white mb-2">{{ member.name }}</h3>
            <p class="relative z-[1] team-role text-[0.9rem] text-accent-emerald tracking-wider mb-4 font-semibold">
              {{ member.role }}
            </p>
            <p class="relative z-[1] team-desc text-[0.95rem] text-white/70 leading-relaxed">
              {{ member.desc }}
            </p>
            <a
              :href="member.contact_href"
              class="relative z-[1] team-contact-btn inline-block mt-5 px-6 py-2 bg-white text-bg-dark font-bold no-underline rounded-lg transition-all duration-300 opacity-0 translate-y-2 animate-fade-in-up-btn shadow-[0_4px_8px_rgba(0,0,0,0.16)] hover:-translate-y-1 hover:scale-105 hover:shadow-[0_8px_20px_rgba(0,0,0,0.28)] hover:bg-primary-hover"
            >
              联系我
            </a>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
