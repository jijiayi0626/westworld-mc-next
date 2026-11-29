<script setup lang="ts">
defineOptions({ inheritAttrs: false });

defineProps<{ modelValue?: string | number | null }>();
const emit = defineEmits<{ (e: "update:modelValue", v: string): void }>();

function onInput(e: Event) {
  emit("update:modelValue", (e.target as HTMLTextAreaElement).value);
}
</script>

<template>
  <textarea
    v-bind="$attrs"
    :value="modelValue"
    class="w-full bg-white border border-slate-200 rounded-[12px] px-3.5 py-2.5 text-slate-800 text-[0.95rem] transition-colors duration-150 focus:outline-none focus:border-accent-emerald placeholder:text-slate-400 resize-y min-h-[96px]"
    @input="onInput"
  />
</template>
