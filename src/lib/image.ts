// 图片地址工具：静态资源原图位于 /static/...，缩略图由 Worker /static/t/<width>/... 生成
export type ThumbWidth = 320 | 480 | 640 | 800 | 1200;

const THUMB_RE = /^\/static\/(.+)$/;
const THUMB_WIDTHS: ThumbWidth[] = [320, 480, 640, 800, 1200];
/** 构建期预生成（public/gallery-thumbs）的宽度档位 */
const PREBUILT_WIDTHS = new Set<ThumbWidth>([480, 800]);
/** 预生成缩略图是否可用（关闭时全部回退原图/运行时变换） */
const PREBUILT_THUMBS = true;

/** 生成指定宽度的 WebP 缩略图地址；非 /static 路径或不是可变换的图片时返回原地址 */
export function thumbUrl(src: string, width: ThumbWidth): string {
  if (!src) return src;
  const m = THUMB_RE.exec(src.split("?")[0] || "");
  if (!m) return src;
  const key = m[1];
  if (!/\.(png|jpe?g|webp)$/i.test(key)) return src;
  if (!/^(gallery|team|egg|png)\//.test(key)) return src;
  // 相册图：480/800 两档用构建期静态 WebP（零运行时开销）
  if (/^gallery\//.test(key) && PREBUILT_WIDTHS.has(width) && PREBUILT_THUMBS) {
    return `/gallery-thumbs/${width}/${key.replace(/\.(png|jpe?g|webp)$/i, ".webp")}`;
  }
  return `/static/t/${width}/${key}`;
}

/** 供 <img srcset> 使用：默认生成 480 / 800 两档 */
export function thumbSrcset(src: string, widths: ThumbWidth[] = [480, 800]): string {
  const list: string[] = [];
  for (const w of widths) {
    const u = thumbUrl(src, w);
    if (u !== src) list.push(`${u} ${w}w`);
  }
  return list.join(", ");
}

export const THUMB_WIDTH_LIST = THUMB_WIDTHS;
