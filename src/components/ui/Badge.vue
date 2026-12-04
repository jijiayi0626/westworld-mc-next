<script lang="ts">
import { defineComponent, h, type PropType } from "vue";
import { Badge as FxBadge } from "fuxsto-design-pro/badge";

type BadgeColor = "green" | "red" | "yellow" | "blue" | "gray";

const MAP: Record<BadgeColor, "success" | "destructive" | "warning" | "info" | "secondary"> = {
  green: "success",
  red: "destructive",
  yellow: "warning",
  blue: "info",
  gray: "secondary",
};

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

export default defineComponent({
  name: "UiBadge",
  props: {
    color: { type: String as PropType<BadgeColor>, default: "gray" },
  },
  setup(props, { slots }) {
    // FxBadge 的默认插槽是锚定内容；徽标文字必须走 value，否则只会渲染一个空圆点
    return () => {
      const text = textOf(slots.default?.()).trim();
      return h(FxBadge, {
        value: text || undefined,
        variant: MAP[props.color] ?? "secondary",
        size: "sm",
      });
    };
  },
});
</script>
