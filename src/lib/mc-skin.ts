/**
 * 纯 Canvas 2D 软件光栅化的 Minecraft 皮肤 3D 渲染器（正交投影 + 深度缓冲 + 最近邻 UV 采样）。
 * 不需要 WebGL / three.js，只在旋转交互时按 requestAnimationFrame 绘制单帧。
 * 算法参考并改写自 Lorely-Wiki（MIT License, Copyright (c) 2026 PuddingKC）的 src/skin-model.js。
 */

const radians = Math.PI / 180;

type Vec3 = [number, number, number];

export interface SkinTexture {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export type SkinModelMode = "auto" | "classic" | "slim";

export interface SkinLayout {
  legacy: boolean;
  slim: boolean;
  scale: number;
}

interface Face {
  corners: [number, number, number, number, number, number, number];
  tex: [number, number, number, number];
  winding: number;
}

interface SkinBox {
  points: Vec3[];
  faces: [number, number, number, number, number, number, number, number?][];
  mirror: boolean;
  outer: boolean;
}

export function validSkinSize(width: number, height: number): boolean {
  return width > 0 && width % 64 === 0 && (width === height * 2 || width === height);
}

/** 解析皮肤布局：64×32 为旧版宽臂；新版按左右臂指定条带是否全透明自动识别细臂（Alex） */
export function skinLayout({ width, height, data }: SkinTexture, model: SkinModelMode = "auto"): SkinLayout {
  const scale = width / 64;
  const legacy = width === height * 2;
  const empty = (x: number, y: number) => {
    for (let row = y * scale; row < (y + 12) * scale; row++) {
      for (let col = x * scale; col < (x + 2) * scale; col++) {
        if (data[(row * width + col) * 4 + 3]) return false;
      }
    }
    return true;
  };
  const slim = !legacy && (model === "slim" || (model === "auto" && empty(54, 20) && empty(46, 52)));
  return { legacy, slim, scale };
}

function makeModel({ legacy, slim }: SkinLayout): SkinBox[] {
  const arm = slim ? 3 : 4;
  const boxes: SkinBox[] = [];
  function part(
    w: number, h: number, d: number,
    x: number, y: number, pivot: number,
    swing: number, spread: number,
    base: [number, number], overlay: false | [number, number],
    mirror = false,
  ) {
    const a = swing * radians;
    const b = spread * radians;
    for (const outer of [false, true]) {
      if (outer && !overlay) continue;
      // 外套层向外膨胀：头部高 8 膨 0.5 像素，其余膨 0.25 像素
      const grow = outer ? (h === 8 ? 0.5 : 0.25) : 0;
      const points: Vec3[] = Array.from({ length: 8 }, (_, i) => {
        const dx = ((i & 1) ? 1 : -1) * (w / 2 + grow) * (mirror ? -1 : 1);
        const dy = ((i & 2) ? 1 : -1) * (h / 2 + grow) + pivot;
        const dz = ((i & 4) ? 1 : -1) * (d / 2 + grow);
        const sy = dy * Math.cos(a) - dz * Math.sin(a);
        return [
          x + dx * Math.cos(b) - sy * Math.sin(b),
          y - pivot + dx * Math.sin(b) + sy * Math.cos(b),
          dy * Math.sin(a) + dz * Math.cos(a),
        ];
      });
      const [u, v] = (outer ? overlay : base) as [number, number];
      const faces: SkinBox["faces"] = [
        [4, 5, 6, u + d, v + d, w, h],                 // front
        [1, 0, 3, u + 2 * d + w, v + d, w, h],         // back
        [0, 4, 2, u, v + d, d, h],                     // left
        [5, 1, 7, u + d + w, v + d, d, h],             // right
        [0, 1, 4, u + d, v, w, d],                     // top
        [2, 3, 6, u + d + w, v, w, d, -1],             // bottom (反向顶点序)
      ];
      boxes.push({ points, faces, mirror, outer });
    }
  }
  part(8, 8, 8, 0, -12, 0, 0, 0, [0, 0], [32, 0]);
  part(8, 12, 4, 0, -2, 0, 0, 0, [16, 16], !legacy && [16, 32]);
  for (const side of [-1, 1]) {
    const left = side === 1;
    const mirror = legacy && left;
    part(arm, 12, 4, side * (4 + arm / 2), -2, 4, side * 8, -side * 7,
      left && !legacy ? [32, 48] : [40, 16], !legacy && (left ? [48, 48] : [40, 32]), mirror);
    part(4, 12, 4, side * 2, 10, 6, -side * 10, -side * 2,
      left && !legacy ? [16, 48] : [0, 16], !legacy && (left ? [0, 48] : [0, 32]), mirror);
  }
  // 先画内层再画外层，配合深度缓冲避免透明外层闪烁
  return boxes.sort((a, b) => Number(a.outer) - Number(b.outer));
}

export type SkinRenderFn = (yaw: number, pitch: number, layers: boolean) => void;

export function skinRenderer(
  context: CanvasRenderingContext2D,
  texture: SkinTexture,
  layout: SkinLayout,
): SkinRenderFn {
  const { width, height } = context.canvas;
  const frame = context.createImageData(width, height);
  const pixels = frame.data;
  const depth = new Float32Array(width * height);
  const boxes = makeModel(layout);
  const { scale } = layout;
  const unit = height / 38;
  const source = texture.data;

  function drawFace(a: Vec3, b: Vec3, c: Vec3, u: number, v: number, w: number, h: number, winding: number) {
    const [x, y, z] = a as Vec3;
    const bx = b[0] - x, by = b[1] - y, bz = b[2] - z;
    const cx = c[0] - x, cy = c[1] - y, cz = c[2] - z;
    const area = bx * cy - by * cx;
    // 背面剔除
    if (area * winding < 0.001) return;
    // 来自左上方的平行光（与相机角度无关）
    const nx = by * cz - bz * cy, ny = bz * cx - bx * cz;
    const light = 0.76 + winding * (0.24 * area - 0.13 * ny - 0.09 * nx) / Math.hypot(nx, ny, area);
    const x0 = Math.max(0, Math.floor(x + Math.min(0, bx) + Math.min(0, cx)));
    const x1 = Math.min(width, Math.ceil(x + Math.max(0, bx) + Math.max(0, cx)));
    const y0 = Math.max(0, Math.floor(y + Math.min(0, by) + Math.min(0, cy)));
    const y1 = Math.min(height, Math.ceil(y + Math.max(0, by) + Math.max(0, cy)));
    for (let j = y0; j < y1; j++) {
      for (let i = x0; i < x1; i++) {
        const dx = i + 0.5 - x, dy = j + 0.5 - y;
        const s = (dx * cy - dy * cx) / area;
        const t = (dy * bx - dx * by) / area;
        if (s < 0 || s >= 1 || t < 0 || t >= 1) continue;
        const distance = z + s * bz + t * cz;
        const index = j * width + i;
        if (distance <= (depth[index] as number)) continue;
        const offset = 4 * (Math.floor((v + t * h) * scale) * texture.width + Math.floor((u + s * w) * scale));
        const alpha = (source[offset + 3] ?? 0) / 255;
        if (!alpha) continue;
        depth[index] = distance;
        const dest = index * 4;
        const behind = (1 - alpha) * (pixels[dest + 3] ?? 0) / 255;
        for (let k = 0; k < 3; k++) {
          pixels[dest + k] = ((source[offset + k] ?? 0) * light * alpha + (pixels[dest + k] ?? 0) * behind) / (alpha + behind);
        }
        pixels[dest + 3] = 255 * (alpha + behind);
      }
    }
  }

  return (yaw: number, pitch: number, layers: boolean) => {
    const a = yaw * radians, b = pitch * radians;
    const project = ([x, y, z]: Vec3): Vec3 => {
      const side = x * Math.cos(a) + z * Math.sin(a);
      const front = z * Math.cos(a) - x * Math.sin(a);
      return [
        width / 2 + side * unit,
        height / 2 + (y * Math.cos(b) - front * Math.sin(b)) * unit,
        (y * Math.sin(b) + front * Math.cos(b)) * unit,
      ];
    };
    pixels.fill(0);
    depth.fill(-Infinity);
    for (const box of boxes) {
      if (box.outer && !layers) continue;
      const points = box.points.map(project);
      for (const [i, j, k, u, v, w, h, sign = 1] of box.faces) {
        drawFace(points[i] as Vec3, points[j] as Vec3, points[k] as Vec3, u as number, v as number, w as number, h as number, (box.mirror ? -sign : sign) as number);
      }
    }
    context.putImageData(frame, 0, 0);
  };
}
