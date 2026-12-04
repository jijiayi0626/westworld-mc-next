// 把 fuxsto-design-pro 的自包含样式复制到 public/css，
// 以普通 <link> 方式按分区加载，避免被项目 Tailwind 3 的 PostCSS 处理。
//
// 库产物基于 Tailwind 4 的 @layer 组织；项目 Tailwind 3 的 preflight 是未分层样式，
// 未分层规则优先级高于任何 @layer，会压掉组件的内边距与描边。
// 因此这里把 @layer 外壳摊平，保持原有声明顺序，让库样式作为普通样式在 preflight 之后生效。
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import postcss from "postcss";
import { transform } from "esbuild";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const src = resolve(root, "node_modules/fuxsto-design-pro/dist/styles.css");
const dest = resolve(root, "public/css/fuxsto.css");

const parsed = postcss.parse(readFileSync(src, "utf8"));
// 替换会改变树结构，循环到没有 @layer 为止，避免漏掉嵌套层
for (let guard = 0; guard < 20; guard++) {
  const layers = [];
  parsed.walkAtRules("layer", (at) => layers.push(at));
  if (layers.length === 0) break;
  for (const at of layers) {
    if (at.nodes && at.nodes.length > 0) at.replaceWith(at.nodes);
    else at.remove();
  }
}

mkdirSync(dirname(dest), { recursive: true });
// 压缩后再落盘：减少后台首屏需要解析的 CSS 体积
const { code } = await transform(parsed.toString(), { loader: "css", minify: true, target: "es2020" });
writeFileSync(dest, code);
console.log("[vendor] fuxsto.css 已同步（已摊平 @layer 并压缩）");
