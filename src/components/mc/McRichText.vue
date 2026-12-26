<script setup lang="ts">
import { computed } from "vue";
import { parseMinecraftText, parseMotdRuns, type McTextRun } from "@/lib/mc-text";

const props = withDefaults(
  defineProps<{
    text: string;
    edition?: "java" | "bedrock";
    /** 不传时自动检测是否含 MiniMessage 标签 */
    mini?: boolean;
  }>(),
  { edition: "java", mini: undefined },
);

const runs = computed<McTextRun[]>(() =>
  props.mini === undefined ? parseMotdRuns(props.text, props.edition) : parseMinecraftText(props.text, props.edition, props.mini),
);

function styleOf(r: McTextRun): Record<string, string> {
  const s: Record<string, string> = {};
  if (r.color) s.color = r.color;
  if (r.bold) s.fontWeight = "700";
  if (r.italic) s.fontStyle = "italic";
  if (r.underline || r.strike) {
    s.textDecoration = [r.underline ? "underline" : "", r.strike ? "line-through" : ""].filter(Boolean).join(" ");
  }
  return s;
}
</script>

<template>
  <span class="whitespace-pre-wrap"><span v-for="(r, i) in runs" :key="i" :style="styleOf(r)">{{ r.text }}</span></span>
</template>
