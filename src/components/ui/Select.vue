<script lang="ts">
import { defineComponent, h, useAttrs, type PropType } from "vue";
import { Select as FxSelect } from "fuxsto-design-pro/select";

type OptionItem = { label: string; value: string; disabled?: boolean };

function textOf(node: any): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (typeof node === "object" && node.children != null) {
    if (typeof node.children === "string") return node.children;
    if (Array.isArray(node.children)) return node.children.map(textOf).join("");
  }
  return "";
}

/** 把 <option> 插槽收集成组件库需要的 options；保留原有页面写法 */
function collectOptions(nodes: any, out: OptionItem[] = []): OptionItem[] {
  if (nodes == null) return out;
  const list = Array.isArray(nodes) ? nodes : [nodes];
  for (const node of list) {
    if (!node || typeof node !== "object") continue;
    if (node.type === "option") {
      const props = (node.props ?? {}) as Record<string, unknown>;
      const label = textOf(node.children).trim();
      const value = props.value !== undefined ? String(props.value) : label;
      out.push({ label, value, disabled: props.disabled === "" || props.disabled === true });
      continue;
    }
    if (node.children != null) collectOptions(node.children, out);
  }
  return out;
}

export default defineComponent({
  name: "UiSelect",
  inheritAttrs: false,
  props: {
    modelValue: { type: [String, Number] as PropType<string | number>, default: undefined },
  },
  emits: ["update:modelValue"],
  setup(props, { slots, emit }) {
    const attrs = useAttrs();
    let cache: OptionItem[] = [];
    let cacheKey = "";
    const options = () => {
      const next = collectOptions(slots.default?.() ?? []);
      const key = JSON.stringify(next);
      if (key !== cacheKey) {
        cacheKey = key;
        cache = next;
      }
      return cache;
    };
    return () =>
      h(FxSelect, {
        ...attrs,
        modelValue: props.modelValue ?? "",
        options: options(),
        "onUpdate:modelValue": (value: unknown) => emit("update:modelValue", String(value ?? "")),
      });
  },
});
</script>
