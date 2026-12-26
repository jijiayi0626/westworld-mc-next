<script setup lang="ts">
/**
 * SettingRow — 后台设置项行
 * 规范：名称与说明在左，开关或下拉控件在右；一项一行。
 * 令牌：间距 8/16/24，圆角 12，动效仅 background-color / transform，140–180ms，reduced-motion 关闭位移。
 */
withDefaults(
  defineProps<{
    label: string;
    hint?: string;
    toggle?: boolean;
    modelValue?: boolean;
  }>(),
  { hint: "", toggle: false, modelValue: false },
);
const emit = defineEmits<{ (e: "update:modelValue", v: boolean): void }>();
</script>

<template>
  <div class="flex items-center justify-between gap-4 py-1">
    <div class="min-w-0 flex flex-col gap-1">
      <span class="text-[0.9rem] font-medium text-slate-700">{{ label }}</span>
      <span v-if="hint" class="text-[0.8rem] text-slate-400 leading-relaxed">{{ hint }}</span>
    </div>
    <div class="flex-shrink-0 flex items-center justify-end">
      <button
        v-if="toggle"
        type="button"
        role="switch"
        :aria-checked="modelValue"
        :aria-label="label"
        class="sr-track relative inline-flex items-center w-11 h-6 rounded-full cursor-pointer"
        :class="modelValue ? 'sr-track-on' : 'sr-track-off'"
        @click="emit('update:modelValue', !modelValue)"
      >
        <span
          class="sr-thumb absolute left-0.5 top-0.5 w-5 h-5 rounded-full bg-white shadow-sm"
          :style="{ transform: modelValue ? 'translateX(20px)' : 'translateX(0)' }"
        />
      </button>
      <slot v-else />
    </div>
  </div>
</template>

<style scoped>
.sr-track {
  transition: background-color 140ms ease-out;
}
.sr-track-on {
  background-color: #10b981;
}
.sr-track-off {
  background-color: #cbd5e1;
}
.sr-thumb {
  transition: transform 180ms ease-out;
  will-change: transform;
}
@media (prefers-reduced-motion: reduce) {
  .sr-track,
  .sr-thumb {
    transition: none !important;
  }
}
</style>
