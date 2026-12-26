<script setup lang="ts">
/**
 * 3D 皮肤预览画布：纯 2D Canvas 软件渲染，零 WebGL/three.js 依赖。
 * 支持拖拽旋转、方向键旋转、Home 重置、外套层开关；交互参考 Lorely-Wiki skin-viewer.js（MIT License）。
 */
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { skinLayout, skinRenderer, validSkinSize, type SkinModelMode, type SkinRenderFn } from "@/lib/mc-skin";

const props = withDefaults(
  defineProps<{
    src: string;
    model?: SkinModelMode;
    name?: string;
  }>(),
  { model: "auto", name: "" },
);

const canvasEl = ref<HTMLCanvasElement | null>(null);
const stageEl = ref<HTMLElement | null>(null);
const status = ref<"loading" | "ready" | "error">("loading");
const errorMsg = ref("");
const modelLabel = ref("");
const layersOn = ref(true);
const shadowOpacity = ref(1);

let renderFn: SkinRenderFn | null = null;
const initial = { yaw: -24, pitch: -12 };
let yaw = initial.yaw;
let pitch = initial.pitch;
let rafId = 0;
let loadSeq = 0;
let drag: { id: number; x: number; y: number; yaw: number; pitch: number } | null = null;

function scheduleRender() {
  if (rafId) return;
  rafId = requestAnimationFrame(() => {
    rafId = 0;
    if (!renderFn || !stageEl.value) return;
    shadowOpacity.value = Math.min(1, Math.max(0, (35 - Math.abs(pitch)) / 15));
    renderFn(yaw, pitch, layersOn.value);
  });
}

function updateView(nextYaw: number, nextPitch: number) {
  yaw = ((nextYaw % 360) + 360) % 360;
  pitch = Math.max(-75, Math.min(75, nextPitch));
  scheduleRender();
}

function toggleLayer() {
  layersOn.value = !layersOn.value;
  scheduleRender();
}

function action(kind: string) {
  switch (kind) {
    case "layer": toggleLayer(); break;
    case "left": updateView(yaw - 30, pitch); break;
    case "right": updateView(yaw + 30, pitch); break;
    case "reset": updateView(initial.yaw, initial.pitch); break;
  }
}

function onKeydown(e: KeyboardEvent) {
  const map: Record<string, () => void> = {
    ArrowLeft: () => action("left"),
    ArrowRight: () => action("right"),
    Home: () => action("reset"),
    ArrowUp: () => updateView(yaw, pitch + 10),
    ArrowDown: () => updateView(yaw, pitch - 10),
  };
  const fn = map[e.key];
  if (!fn) return;
  e.preventDefault();
  fn();
}

function onPointerDown(e: PointerEvent) {
  if (status.value !== "ready" || !e.isPrimary || e.button !== 0) return;
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw, pitch };
}

function onPointerMove(e: PointerEvent) {
  if (!drag || drag.id !== e.pointerId) return;
  updateView(drag.yaw + (e.clientX - drag.x) * 1.2, drag.pitch - (e.clientY - drag.y) * 0.6);
}

function onPointerEnd(e: PointerEvent) {
  if (drag?.id === e.pointerId) drag = null;
}

async function loadTexture() {
  const mySeq = ++loadSeq;
  status.value = "loading";
  errorMsg.value = "";
  modelLabel.value = "";
  renderFn = null;
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.src = props.src;
    await img.decode();
    if (mySeq !== loadSeq) return;
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (!validSkinSize(w, h)) {
      status.value = "error";
      errorMsg.value = `皮肤尺寸为 ${w}×${h}，不符合要求：请使用 64×64、64×32 或等比例整数倍尺寸的 PNG。`;
      return;
    }
    const sheet = document.createElement("canvas");
    sheet.width = Math.min(w, 512);
    sheet.height = Math.round((sheet.width * h) / w);
    const sctx = sheet.getContext("2d");
    if (!sctx) throw new Error("无法创建画布上下文");
    sctx.imageSmoothingEnabled = false;
    sctx.drawImage(img, 0, 0, sheet.width, sheet.height);
    const tex = sctx.getImageData(0, 0, sheet.width, sheet.height);
    const layout = skinLayout(tex, props.model);
    modelLabel.value = layout.legacy ? "宽臂 · 旧版格式" : layout.slim ? "细臂 (Alex)" : "宽臂 (Steve)";
    layersOn.value = true;
    yaw = initial.yaw;
    pitch = initial.pitch;
    const ctx = canvasEl.value?.getContext("2d");
    if (!ctx) throw new Error("浏览器不支持 Canvas 2D");
    renderFn = skinRenderer(ctx, tex, layout);
    status.value = "ready";
    scheduleRender();
  } catch {
    if (mySeq !== loadSeq) return;
    status.value = "error";
    errorMsg.value = "无法读取该皮肤文件：请确认游戏 ID 存在（正版账号）或文件可访问。";
  }
}

onMounted(() => void loadTexture());
watch(() => [props.src, props.model] as const, () => void loadTexture());
onBeforeUnmount(() => {
  loadSeq++;
  if (rafId) cancelAnimationFrame(rafId);
});
</script>

<template>
  <figure class="mc-skin-card" data-model>
    <div
      ref="stageEl"
      class="skin-stage"
      :class="{ 'is-ready': status === 'ready' }"
      :style="{ '--shadow-opacity': shadowOpacity }"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerEnd"
      @pointercancel="onPointerEnd"
      @lostpointercapture="onPointerEnd"
    >
      <span v-if="status === 'loading'" class="skin-status">正在加载皮肤贴图…</span>
      <div v-else-if="status === 'error'" class="skin-error" role="alert">
        <p>{{ errorMsg }}</p>
      </div>
      <canvas
        ref="canvasEl"
        width="448"
        height="608"
        :class="{ hidden: status !== 'ready' }"
        :aria-label="`${props.name || '玩家'} 的 3D 皮肤模型，拖动或使用方向键旋转，Home 重置视角`"
        tabindex="0"
        @keydown="onKeydown"
      />
      <span v-if="status === 'ready'" class="skin-hint" aria-hidden="true">拖动旋转</span>
      <span class="skin-shadow" aria-hidden="true" />
    </div>
    <figcaption class="skin-caption">
      <div class="flex items-center gap-2 min-w-0">
        <strong class="text-white text-sm truncate">{{ props.name || "皮肤预览" }}</strong>
        <span v-if="modelLabel" class="text-[11px] text-white/50 shrink-0">{{ modelLabel }}</span>
      </div>
      <div v-if="status === 'ready'" class="skin-controls" role="group" aria-label="皮肤视图控制">
        <button type="button" :aria-pressed="layersOn" title="显示 / 隐藏外层（帽子、衣服外套）" class="skin-btn" @click="action('layer')">
          外层
        </button>
        <button type="button" title="向左旋转 30°" aria-label="向左旋转 30°" class="skin-btn" @click="action('left')">↶</button>
        <button type="button" title="向右旋转 30°" aria-label="向右旋转 30°" class="skin-btn" @click="action('right')">↷</button>
        <button type="button" title="重置视角" aria-label="重置视角" class="skin-btn" @click="action('reset')">重置</button>
      </div>
    </figcaption>
  </figure>
</template>

<style scoped>
.mc-skin-card {
  margin: 0;
  border-radius: 18px;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(15, 23, 42, 0.78);
}
.skin-stage {
  position: relative;
  display: grid;
  place-items: center;
  height: 340px;
  background:
    radial-gradient(circle, rgba(255, 255, 255, 0.1) 1px, transparent 1.3px) center / 18px 18px,
    radial-gradient(ellipse at center, rgba(16, 185, 129, 0.12), rgba(15, 23, 42, 0.96) 78%);
  user-select: none;
}
.skin-stage.is-ready {
  touch-action: pan-y pinch-zoom;
  cursor: grab;
}
.skin-stage.is-ready:active { cursor: grabbing; }
.skin-stage canvas {
  position: relative;
  z-index: 2;
  width: 220px;
  height: auto;
  outline: none;
}
.skin-stage canvas:focus-visible { filter: drop-shadow(0 0 0 2px rgba(52, 211, 153, 0.5)); border-radius: 8px; }
.skin-shadow {
  position: absolute;
  width: 132px;
  height: 24px;
  bottom: 28px;
  z-index: 1;
  pointer-events: none;
  opacity: var(--shadow-opacity, 1);
  background: radial-gradient(ellipse, rgba(0, 0, 0, 0.65), transparent 70%);
}
.skin-status { color: rgba(255, 255, 255, 0.6); font-size: 13px; }
.skin-error { padding: 24px; text-align: center; color: #fca5a5; font-size: 13px; line-height: 1.6; }
.skin-error p { margin: 0; }
.skin-hint {
  position: absolute;
  right: 14px;
  bottom: 12px;
  font-size: 11px;
  color: rgba(255, 255, 255, 0.45);
  pointer-events: none;
}
.skin-caption {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding: 12px 14px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
}
.skin-controls { display: flex; align-items: center; gap: 6px; margin-left: auto; }
.skin-btn {
  padding: 4px 9px;
  border-radius: 8px;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.78);
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.12);
  cursor: pointer;
  transition: background 0.15s;
}
.skin-btn:hover { background: rgba(255, 255, 255, 0.14); }
.skin-btn[aria-pressed="true"] {
  background: rgba(16, 185, 129, 0.2);
  border-color: rgba(16, 185, 129, 0.45);
  color: #34d399;
}
</style>
