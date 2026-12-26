import { Hono } from "hono";
import type { AppEnv } from "../lib/auth";

// 静态资源代理：/static/* -> R2 bucket（图片等大文件，避免打入 Worker bundle）
const MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".pdf": "application/pdf",
  ".zip": "application/zip",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".css": "text/css",
  ".js": "text/javascript",
  ".json": "application/json",
  ".txt": "text/plain",
};

// 缩略图变换：仅允许对公开前缀内的图片按宽度生成 WebP（Cloudflare Images binding）
const THUMB_WIDTHS = new Set([320, 480, 640, 800, 1200]);
const THUMB_MIMES = new Set(["image/png", "image/jpeg", "image/webp"]);
// 每个 Worker 实例内的内存缓存（Document/Worker 级），减少同一图片的重复变换
const thumbCache = new Map<string, Response>();

type ImageTransform = { width?: number; height?: number };
type ImageOutput = { format: "image/webp"; quality?: number };
type ImageResult = { response(): Response };
type ImagesBinding = {
  input(stream: ReadableStream): {
    transform(opts: ImageTransform): {
      output(opts: ImageOutput): Promise<ImageResult>;
    };
  };
};

const app = new Hono<AppEnv>();

// 挂载于 /static 前缀下，子路由匹配去前缀后的路径，用完整 req.path 提取 key
/** 仅允许公开资源前缀；backups/ 等私有对象不得经此路由暴露 */
const PUBLIC_PREFIXES = ["uploads/", "assets/", "png/", "egg/", "gallery/", "team/"];

// 缩略图：/static/t/<width>/<原 /static/ 下的 key>，例如 /static/t/480/gallery/7.0/x.png
// 结果附带与 Worker 一致的 immutable 缓存头；需要 IMAGES 绑定（Cloudflare Images 免费额度 5000 次/月）
// 相册图优先生成期预生成的 /gallery-thumbs/<width>/<key>.webp（302，不占 Images 额度）；
// 其余（团队头像、特色图标等）走 IMAGES 按需变换，失败或无绑定时回退原图
app.get("/t/:width/*", async (c) => {
  const width = Number(c.req.param("width"));
  if (!THUMB_WIDTHS.has(width)) return c.notFound();
  const tail = c.req.path.replace(/^\/static\/t\/\d+\//, "");
  if (!tail || tail.includes("..")) return c.notFound();
  if (!PUBLIC_PREFIXES.some((p) => tail.startsWith(p))) return c.notFound();
  const ext = tail.slice(tail.lastIndexOf(".")).toLowerCase();
  const originType = MIME[ext] || "";
  if (!["gallery/", "team/", "egg/", "png/"].some((p) => tail.startsWith(p))) return c.notFound();
  if (!THUMB_MIMES.has(originType)) return c.notFound();

  const accept = c.req.header("accept") || "";
  const images = (c.env as unknown as { IMAGES?: ImagesBinding }).IMAGES;
  const cacheKey = `${width}:${tail}`;
  const cached = thumbCache.get(cacheKey);
  if (cached) return cached.clone();

  // ① 构建期预生成的静态缩略图（/gallery-thumbs/<width>/<key>.webp）：直接 302，不占 Images 变换额度
  const prebuilt = `/gallery-thumbs/${width}/${tail.replace(/\.(png|jpe?g|webp)$/i, ".webp")}`;
  if (tail.startsWith("gallery/")) {
    const head = await c.env.ASSETS?.head(prebuilt.replace(/^\//, ""));
    if (head) return c.redirect(prebuilt, 302);
  }

  // ② 浏览器支持 WebP 才用缩略图；否则回退原图
  if (!/image\/webp/i.test(accept)) return c.redirect(`/static/${tail}`, 302);

  // ③ 运行时按需变换（Images binding）一次生成后放内存缓存，后续请求不再重复变换
  // 没有绑定或原图不存在时直接回退原图，不阻断页面（头像/图标不会因此裂图）
  if (!images) {
    console.error("[thumb] IMAGES binding missing");
    return c.redirect(`/static/${tail}`, 302);
  }
  const obj = await c.env.ASSETS?.get(tail);
  if (!obj) return c.notFound();
  try {
    const result = await images
      .input(obj.body as ReadableStream)
      .transform({ width })
      .output({ format: "image/webp", quality: 72 });
    const res = result.response();
    if (!res.ok || !res.body) return c.notFound();
    const out = new Response(res.body, {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "public, max-age=31536000, immutable",
        "Vary": "Accept",
        "ETag": `t-${width}-${obj.httpEtag}`,
      },
    });
    if (thumbCache.size > 240) thumbCache.delete(thumbCache.keys().next().value as string);
    thumbCache.set(cacheKey, out.clone());
    return out;
  } catch (err) {
    // 变换失败（额度用尽/格式异常等）时退回原图，不阻断页面
    console.error("[thumb] images transform failed:", err instanceof Error ? err.message : err);
    return c.redirect(`/static/${tail}`, 302);
  }
});

app.get("/*", async (c) => {
  const key = c.req.path.replace(/^\/static\//, "");
  if (!key || key.includes("..")) return c.notFound();
  if (!PUBLIC_PREFIXES.some((p) => key.startsWith(p))) return c.notFound();
  const obj = await c.env.ASSETS?.get(key);
  if (!obj) return c.notFound();
  const ext = key.slice(key.lastIndexOf(".")).toLowerCase();
  const type = MIME[ext] || "application/octet-stream";
  const headers: Record<string, string> = {
    "Content-Type": type,
    "Cache-Control": "public, max-age=31536000, immutable",
    "ETag": obj.httpEtag,
  };
  // 压缩包/Office 文档强制下载，避免浏览器直接打开
  if ([".zip", ".doc", ".docx", ".xls", ".xlsx"].includes(ext)) {
    const filename = key.split("/").pop() || "download";
    headers["Content-Disposition"] = `attachment; filename="${filename.replace(/[^\w.\-]/g, "_")}"`;
  }
  if (c.req.method === "HEAD") return new Response(null, { headers });
  return new Response(obj.body, { headers });
});

export default app;
