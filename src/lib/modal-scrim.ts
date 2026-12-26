/**
 * 模态弹层的「空间紧身」背景联动：
 * 打开弹层时给 html 加 cm-open，页面主体（#app）轻微缩小；
 * 关闭或下拽时移除 / 调整，让背景与前景保持联动。
 */
export interface ModalOriginRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

let openCount = 0;
let originTimer = 0;

function appElement(): HTMLElement | null {
  return document.getElementById("app");
}

export function acquireModalScrim(): void {
  openCount += 1;
  if (openCount > 1) return;
  const root = document.documentElement;
  // 以当前可视区域中心作为缩放原点，滚动后打开也不会突然偏移
  const y = Math.round(window.scrollY + window.innerHeight / 2);
  root.style.setProperty("--cm-origin-y", `${y}px`);
  if (originTimer) {
    window.clearTimeout(originTimer);
    originTimer = 0;
  }
  root.classList.add("cm-open");
}

export function releaseModalScrim(): void {
  if (openCount === 0) return;
  openCount -= 1;
  if (openCount > 0) return;
  const root = document.documentElement;
  root.classList.remove("cm-open");
  root.classList.remove("cm-dragging");
  const app = appElement();
  if (app) app.style.transform = "";
  // 等背景回弹动画结束后再清掉缩放原点
  originTimer = window.setTimeout(() => {
    originTimer = 0;
    if (openCount === 0) root.style.removeProperty("--cm-origin-y");
  }, 320);
}

/** 下拽关闭过程中，按拖拽进度实时还原背景（progress: 0=完全打开，1=完全关闭） */
export function setModalScrimProgress(progress: number): void {
  if (openCount === 0) return;
  const app = appElement();
  if (!app) return;
  const p = Math.min(1, Math.max(0, progress));
  app.style.transform = `scale(${0.96 + 0.04 * p})`;
}

/** 清除下拽时的内联缩放，交回 CSS 类控制（用于松手回弹） */
export function clearModalScrimOverride(): void {
  const app = appElement();
  if (app) app.style.transform = "";
}
