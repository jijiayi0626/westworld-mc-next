/**
 * Minecraft 富文本（MOTD / 物品附魔与 lore）解析。
 * 参考并改写自 Lorely-Wiki（MIT License, Copyright (c) 2026 PuddingKC）的 src/minecraft-text.js。
 * 输出结构化 run 数组，由 Vue 渲染纯文本节点与内联样式，不拼接 HTML，杜绝 XSS。
 */

export interface McTextRun {
  text: string;
  color?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
}

interface StyleState {
  color?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
}

const javaColors: Record<string, string> = {
  "0": "#000000", "1": "#0000aa", "2": "#00aa00", "3": "#00aaaa",
  "4": "#aa0000", "5": "#aa00aa", "6": "#ffaa00", "7": "#aaaaaa",
  "8": "#555555", "9": "#5555ff", a: "#55ff55", b: "#55ffff",
  c: "#ff5555", d: "#ff55ff", e: "#ffff55", f: "#ffffff",
};
const bedrockColors: Record<string, string> = {
  ...javaColors, g: "#ddd605", h: "#e3d4d1", i: "#cecaca", j: "#443a3b",
  m: "#971607", n: "#b4684d", p: "#deb12d", q: "#47a036", s: "#2cbaa8",
  t: "#21497b", u: "#9a5cc6", v: "#eb7114",
};
const effects: Record<string, keyof StyleState> = { l: "bold", m: "strike", n: "underline", o: "italic" };

const named = new Map<string, string>(
  [
    "black", "dark_blue", "dark_green", "dark_aqua", "dark_red", "dark_purple", "gold", "gray",
    "dark_gray", "blue", "green", "aqua", "red", "light_purple", "yellow", "white",
  ].map((name, i) => [name, javaColors[i.toString(16)] as string]),
);
const decorations = new Map<string, "bold" | "italic" | "underline" | "strike">([
  ["bold", "bold"], ["b", "bold"], ["italic", "italic"], ["i", "italic"], ["em", "italic"],
  ["underlined", "underline"], ["u", "underline"], ["strikethrough", "strike"], ["st", "strike"],
]);

const hex = /^#[\da-f]{6}$/i;
function colorOf(value: string): string | undefined {
  return hex.test(value) ? value.toLowerCase() : named.get(value.replace("grey", "gray"));
}

function interpolate(colors: string[], position: number): string {
  const index = Math.floor(position);
  const start = colors[index % colors.length] as string;
  const end = colors[(index + 1) % colors.length] as string;
  if (index === position) return start;
  const parts = [1, 3, 5].map((offset) => {
    const a = parseInt(start.slice(offset, offset + 2), 16);
    const b = parseInt(end.slice(offset, offset + 2), 16);
    return Math.round(a + (b - a) * (position - index)).toString(16).padStart(2, "0");
  });
  return "#" + parts.join("");
}

const spectrum = ["#ff0000", "#ffff00", "#00ff00", "#00ffff", "#0000ff", "#ff00ff"];

type Painter = (i: number, n: number) => string;

function colorEffect(name: string, args: string[]): string | Painter | undefined {
  const list = [...args];
  if (name === "rainbow") {
    const value = list[0] ?? "";
    if (list.length > 1 || !/^!?(?:[+-]?\d+)?$/.test(value)) return undefined;
    const reverse = value.startsWith("!");
    const phase = Number(reverse ? value.slice(1) : value);
    if (!Number.isSafeInteger(phase)) return undefined;
    const offset = (((phase % 10) + 10) % 10) / 10;
    return (i, n) => interpolate(spectrum, 6 * ((reverse ? n - 1 - i : i) / n + offset));
  }
  const last = list[list.length - 1] ?? "";
  const phase = /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(last) ? Number(list.pop()) : 0;
  const colors = list.length ? list.map(colorOf) : ["#ffffff", "#000000"];
  if (Math.abs(phase) > 1 || colors.length < 2 || colors.some((c) => !c)) return undefined;
  if (phase < 0) colors.reverse();
  const offset = phase < 0 ? 1 + phase : phase;
  const paint: Painter = (i, n) =>
    interpolate(colors as string[], (offset + i / Math.max(1, n - 1)) * (colors.length - 1));
  return name === "transition" ? paint(0, 1) : paint;
}

interface InternalRun extends McTextRun {
  paint?: Painter;
}

function tagStyle(name: string, args: string[]): Partial<StyleState> | undefined {
  const decoration = decorations.get(name.replace(/^!/, ""));
  if (decoration) {
    if (args.length > 1 || (args.length && !["true", "false"].includes(args[0] as string))) return undefined;
    return { [decoration]: !name.startsWith("!") && args[0] !== "false" } as Partial<StyleState>;
  }
  if (["gradient", "rainbow", "transition"].includes(name)) {
    const effect = colorEffect(name, args);
    if (typeof effect === "string") return { color: effect };
    if (effect) return { paint: effect } as unknown as Partial<StyleState>;
    return undefined;
  }
  const color =
    ["color", "colour", "c"].includes(name) && args.length === 1
      ? colorOf(args[0] as string)
      : !args.length
        ? colorOf(name)
        : undefined;
  return color ? { color } : undefined;
}

const codes = /([§&])(?:x(?:\1[\da-f]){6}|#[\da-f]{6}|[\da-v])/gi;
const tags = /\\[<\\§&]|<\/?[!#]?[\w-]+(?::(?:[^<>"'\n]|"[^"\n]*"|'[^'\n]*')*)?\/?>/;
const tokens = new RegExp(tags.source + "|" + codes.source, "gi");

export function parseMinecraftText(text: string, edition: "java" | "bedrock" = "java", miniMessage = false): McTextRun[] {
  if (!text) return [];
  const bedrock = edition === "bedrock";
  const colors = bedrock ? bedrockColors : javaColors;
  const runs: InternalRun[] = [];
  const stack: { name: string; raw: string; style: StyleState }[] = [];
  let style: StyleState & { paint?: Painter } = {};
  let start = 0;
  let ampersand = false;

  for (const match of text.matchAll(miniMessage ? tokens : codes)) {
    const token = match[0];
    const marker = match[1];
    const index = match.index ?? 0;
    let next: StyleState & { paint?: Painter } = { ...style };
    let literal: string | undefined;
    if (marker) {
      const code = (token[1] ?? "").toLowerCase();
      const color = code === "x" ? "#" + token.slice(2).replaceAll(marker, "") : code === "#" ? token.slice(1) : colors[code];
      if (!color && !effects[code] && code !== "r") continue;
      if (marker === "&") {
        // 避免把 R&D、HTML 实体或 URL 参数里的 & 当作颜色码
        const inWord = /[a-z0-9]/i.test(text[index - 1] || "");
        if (inWord && (!ampersand || (code !== "r" && !/\S/.test(text[index + token.length] || "")))) continue;
        if (/^&[\w-]+[;=]/.test(text.slice(index))) continue;
        ampersand = true;
      }
      if (color) next = { color, ...(bedrock ? (style.bold || style.italic ? { bold: style.bold, italic: style.italic } : {}) : {}) };
      else if (code === "r") {
        stack.length = 0;
        next = {};
      } else if (effects[code]) {
        next = { ...style, [effects[code] as keyof StyleState]: true };
      }
    } else if (token[0] === "\\") {
      literal = token[1];
    } else {
      const closing = token[1] === "/";
      const selfClosing = token.endsWith("/>");
      const raw = token
        .slice(closing ? 2 : 1, selfClosing ? -2 : -1)
        .toLowerCase()
        .split(":")
        .map((part) => part.replace(/^(["'])(.*)\1$/, "$2"));
      const name = raw[0] as string;
      const args = raw.slice(1);
      if (closing) {
        let matchIdx = -1;
        for (let i = stack.length - 1; i >= 0; i--) {
          if (stack[i]?.name === name) {
            matchIdx = i;
            break;
          }
        }
        if (matchIdx < 0) continue;
        next = { ...(stack[matchIdx]?.style ?? {}) };
        stack.length = matchIdx;
      } else if (raw.join(":") === "newline" || name === "br") {
        literal = "\n";
      } else if (name === "reset") {
        stack.length = 0;
        next = {};
      } else {
        const change = tagStyle(name, args);
        if (!change || stack.length >= 64) continue;
        if (!selfClosing) {
          stack.push({ name, raw: raw.join(":"), style: { ...style } });
          next = { ...style, ...change };
        }
      }
    }
    if (index > start) runs.push({ text: text.slice(start, index), ...style });
    if (literal) runs.push({ text: literal, ...style });
    style = next;
    start = index + token.length;
  }
  if (start < text.length) runs.push({ text: text.slice(start), ...style });

  // 渐变跨 run 统一计算位置
  const result: InternalRun[] = [];
  for (const run of runs) {
    const paint = (run as StyleState & { paint?: Painter }).paint;
    if (!paint) {
      result.push(run);
      continue;
    }
    const chars = Array.from(run.text);
    chars.forEach((ch, idx) => {
      result.push({ ...run, text: ch, color: paint(idx, chars.length) });
    });
  }
  return result.map(({ paint: _p, ...rest }) => rest);
}

export function parseMotdRuns(text: string, edition: "java" | "bedrock" = "java"): McTextRun[] {
  // 只有明显包含 MiniMessage 标签时才开启标签解析，防止把普通 "<TNT>" 当标签吞掉
  const mini = /<(?:[a-z_]{2,}|[#!]|[a-z]:)/i.test(text);
  return parseMinecraftText(text, edition, mini);
}
