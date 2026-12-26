#!/usr/bin/env python3
"""构建期生成相册缩略图：public/gallery/<rel> -> public/gallery-thumbs/<width>/gallery/<rel>.webp

用法：python3 scripts/build-gallery-thumbs.py
依赖：pip install pillow
缩略图很小（29 张 480px WebP 共约 0.4MB），随仓库提交；前端 <img srcset> 直接引用 /gallery-thumbs/<w>/gallery/...，
与 Worker /static/t/<w>/gallery/... 的 302 目标路径保持一致。
"""
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "public" / "gallery"
OUT = ROOT / "public" / "gallery-thumbs"
WIDTHS = (480, 800)
QUALITY = 72
EXTS = (".png", ".jpg", ".jpeg", ".webp")


def main():
    count = 0
    for f in sorted(SRC.rglob("*")):
        if not f.is_file() or f.suffix.lower() not in EXTS:
            continue
        rel = f.relative_to(SRC)
        im = ImageOps.exif_transpose(Image.open(f)).convert("RGB")
        for w in WIDTHS:
            dst = OUT / str(w) / "gallery" / rel.with_suffix(".webp")
            dst.parent.mkdir(parents=True, exist_ok=True)
            if im.width <= w:
                # 原图比目标宽度小：不放大，直接按原尺寸存一份 WebP
                im.save(dst, "WEBP", quality=QUALITY, method=4)
            else:
                h = round(im.height * w / im.width)
                im.resize((w, h), Image.LANCZOS).save(dst, "WEBP", quality=QUALITY, method=4)
            count += 1
    print(f"generated {count} thumbnails at {OUT}")


if __name__ == "__main__":
    main()
