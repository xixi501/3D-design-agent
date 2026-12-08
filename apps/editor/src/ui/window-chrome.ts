/**
 * Unified Desktop Studio Window Chrome & Resizable Side Rails (V13)
 * - Zero continuous RAF loops (pure pointer event driven)
 * - Supports Maximize/Restore fullscreen toggle, header drag-move, and SE corner drag-resize
 * - Supports Left/Right side rail drag-to-resize (260px - 540px) synced via CSS custom properties
 */

let chromeStyleInjected = false;

export function ensureWindowChromeStyles() {
  if (chromeStyleInjected || document.getElementById("actiscape-window-chrome-style")) {
    chromeStyleInjected = true;
    return;
  }
  chromeStyleInjected = true;
  const style = document.createElement("style");
  style.id = "actiscape-window-chrome-style";
  style.textContent = `
    .as-studio-modal {
      position: relative !important;
      display: flex;
      flex-direction: column;
      box-sizing: border-box;
      transition: box-shadow 0.18s ease;
    }
    .as-studio-modal.is-maximized {
      position: fixed !important;
      inset: 10px !important;
      width: calc(100vw - 20px) !important;
      height: calc(100vh - 20px) !important;
      max-width: none !important;
      max-height: none !important;
      margin: 0 !important;
      transform: none !important;
      border-radius: 16px !important;
    }
    .as-studio-modal.is-dragging,
    .as-studio-modal.is-resizing {
      user-select: none !important;
      transition: none !important;
    }
    .as-win-controls {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }
    .as-win-btn {
      width: 34px;
      height: 34px;
      border-radius: 10px;
      border: 1px solid #d8d3c8;
      background: #ffffff;
      color: #3f3f46;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      padding: 0;
      font-size: 16px;
      line-height: 1;
      transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
    }
    .as-win-btn:hover {
      background: #f1f5f9;
      color: #0f172a;
      border-color: rgba(15, 23, 42, 0.25);
    }
    .as-resize-handle {
      position: absolute;
      right: 3px;
      bottom: 3px;
      width: 18px;
      height: 18px;
      cursor: nwse-resize;
      z-index: 40;
      display: flex;
      align-items: flex-end;
      justify-content: flex-end;
      padding: 3px;
      opacity: 0.45;
      transition: opacity 0.15s ease;
    }
    .as-resize-handle:hover { opacity: 0.95; }
    .as-studio-modal.is-maximized .as-resize-handle { display: none; }
    .as-resize-handle::after {
      content: "";
      width: 10px;
      height: 10px;
      border-right: 2px solid #64748b;
      border-bottom: 2px solid #64748b;
      border-bottom-right-radius: 3px;
    }
    .as-drag-header {
      cursor: grab;
    }
    .as-drag-header:active {
      cursor: grabbing;
    }
    .as-studio-modal.is-maximized .as-drag-header {
      cursor: default;
    }
    /* Side rail drag splitter */
    .as-rail-resizer {
      position: absolute;
      top: 16px;
      bottom: 16px;
      width: 8px;
      z-index: 60;
      cursor: col-resize;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .as-rail-resizer.side-left { right: -4px; }
    .as-rail-resizer.side-right { left: -4px; }
    .as-rail-resizer::after {
      content: "";
      width: 3px;
      height: 44px;
      border-radius: 999px;
      background: rgba(15, 118, 110, 0);
      transition: background 0.16s ease, height 0.16s ease;
    }
    .as-rail-resizer:hover::after,
    .as-rail-resizer.active::after {
      background: rgba(140, 90, 60, 0.45);
      height: 76px;
    }
  `;
  document.head.appendChild(style);
}

const MAXIMIZE_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>`;
const RESTORE_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg>`;

export interface EnhanceModalOptions {
  headerEl: HTMLElement | null;
  closeBtnEl?: HTMLElement | null;
  minWidth?: number;
  minHeight?: number;
  storageKey?: string;
}

export function enhanceStudioModal(modalEl: HTMLElement, opts: EnhanceModalOptions) {
  ensureWindowChromeStyles();
  modalEl.classList.add("as-studio-modal");
  const minW = opts.minWidth ?? 640;
  const minH = opts.minHeight ?? 480;

  // Avoid double-binding if re-rendered inside same modal shell
  let maxBtn = modalEl.querySelector<HTMLButtonElement>("[data-as-maximize]");
  if (!maxBtn && opts.closeBtnEl && opts.closeBtnEl.parentElement) {
    let hostParent = opts.closeBtnEl.parentElement;
    if (hostParent === opts.headerEl && !hostParent.classList.contains("as-win-controls")) {
      const wrap = document.createElement("div");
      wrap.className = "as-win-controls";
      hostParent.insertBefore(wrap, opts.closeBtnEl);
      wrap.appendChild(opts.closeBtnEl);
      hostParent = wrap;
    }
    maxBtn = document.createElement("button");
    maxBtn.type = "button";
    maxBtn.className = "as-win-btn";
    maxBtn.dataset.asMaximize = "1";
    maxBtn.title = "全屏最大化 / 还原窗口";
    maxBtn.setAttribute("aria-label", "全屏最大化或还原");
    maxBtn.innerHTML = modalEl.classList.contains("is-maximized") ? RESTORE_SVG : MAXIMIZE_SVG;
    hostParent.insertBefore(maxBtn, opts.closeBtnEl);
  }

  const syncMaxIcon = () => {
    if (!maxBtn) return;
    const isMax = modalEl.classList.contains("is-maximized");
    maxBtn.innerHTML = isMax ? RESTORE_SVG : MAXIMIZE_SVG;
    maxBtn.title = isMax ? "还原窗口大小" : "全屏最大化";
  };

  const toggleMaximize = () => {
    modalEl.classList.toggle("is-maximized");
    if (modalEl.classList.contains("is-maximized")) {
      modalEl.style.left = "";
      modalEl.style.top = "";
    }
    syncMaxIcon();
  };

  if (maxBtn) {
    maxBtn.onclick = (e) => {
      e.stopPropagation();
      toggleMaximize();
    };
  }

  // Header drag-move + double-click maximize
  const header = opts.headerEl;
  if (header && !header.dataset.asDragBound) {
    header.dataset.asDragBound = "1";
    header.classList.add("as-drag-header");
    header.addEventListener("dblclick", (e) => {
      const target = e.target as HTMLElement;
      if (target.closest("button, input, select, a, summary, details, label, [contenteditable='true']")) return;
      toggleMaximize();
    });
    header.addEventListener("pointerdown", (e) => {
      if (modalEl.classList.contains("is-maximized")) return;
      const target = e.target as HTMLElement;
      if (target.closest("button, input, select, a, summary, details, label, [contenteditable='true']")) return;
      if (e.button !== 0) return;
      const rect = modalEl.getBoundingClientRect();
      const startX = e.clientX;
      const startY = e.clientY;
      modalEl.style.position = "fixed";
      modalEl.style.left = `${rect.left}px`;
      modalEl.style.top = `${rect.top}px`;
      modalEl.style.width = `${rect.width}px`;
      modalEl.style.height = `${rect.height}px`;
      modalEl.style.margin = "0";
      modalEl.classList.add("is-dragging");
      const onMove = (mv: PointerEvent) => {
        const nx = Math.max(8, Math.min(window.innerWidth - 120, rect.left + (mv.clientX - startX)));
        const ny = Math.max(8, Math.min(window.innerHeight - 60, rect.top + (mv.clientY - startY)));
        modalEl.style.left = `${nx}px`;
        modalEl.style.top = `${ny}px`;
      };
      const onUp = () => {
        modalEl.classList.remove("is-dragging");
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    });
  }

  // Bottom-right corner resize handle
  let handle = modalEl.querySelector<HTMLDivElement>(".as-resize-handle");
  if (!handle) {
    handle = document.createElement("div");
    handle.className = "as-resize-handle";
    handle.title = "拖拽调整窗口尺寸";
    modalEl.appendChild(handle);
    handle.addEventListener("pointerdown", (e) => {
      if (modalEl.classList.contains("is-maximized")) return;
      e.preventDefault();
      e.stopPropagation();
      const rect = modalEl.getBoundingClientRect();
      const startX = e.clientX;
      const startY = e.clientY;
      modalEl.style.position = "fixed";
      modalEl.style.left = `${rect.left}px`;
      modalEl.style.top = `${rect.top}px`;
      modalEl.style.width = `${rect.width}px`;
      modalEl.style.height = `${rect.height}px`;
      modalEl.style.maxWidth = "none";
      modalEl.style.maxHeight = "none";
      modalEl.style.margin = "0";
      modalEl.classList.add("is-resizing");
      const onMove = (mv: PointerEvent) => {
        const nw = Math.max(minW, Math.min(window.innerWidth - rect.left - 8, rect.width + (mv.clientX - startX)));
        const nh = Math.max(minH, Math.min(window.innerHeight - rect.top - 8, rect.height + (mv.clientY - startY)));
        modalEl.style.width = `${Math.round(nw)}px`;
        modalEl.style.height = `${Math.round(nh)}px`;
      };
      const onUp = () => {
        modalEl.classList.remove("is-resizing");
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    });
  }
}

export function enableRailResizer(
  railEl: HTMLElement | null,
  side: "left" | "right",
  cssVar: string,
  storageKey: string,
  minW = 260,
  maxW = 540,
  onResize?: () => void,
) {
  if (!railEl) return;
  ensureWindowChromeStyles();
  const saved = Number(localStorage.getItem(storageKey));
  if (Number.isFinite(saved) && saved >= minW && saved <= maxW) {
    document.documentElement.style.setProperty(cssVar, `${Math.round(saved)}px`);
  }
  if (railEl.querySelector(`.as-rail-resizer.side-${side}`)) return;
  const grip = document.createElement("div");
  grip.className = `as-rail-resizer side-${side}`;
  grip.title = "左右拖拽调整侧边栏宽度（双击恢复默认）";
  railEl.appendChild(grip);

  grip.addEventListener("dblclick", () => {
    const def = side === "left" ? 320 : 324;
    document.documentElement.style.setProperty(cssVar, `${def}px`);
    localStorage.setItem(storageKey, String(def));
    onResize?.();
  });

  grip.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const startX = e.clientX;
    const startW = railEl.getBoundingClientRect().width;
    grip.classList.add("active");
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    const onMove = (mv: PointerEvent) => {
      const dx = mv.clientX - startX;
      const raw = side === "left" ? startW + dx : startW - dx;
      const clamped = Math.round(Math.max(minW, Math.min(maxW, raw)));
      document.documentElement.style.setProperty(cssVar, `${clamped}px`);
      onResize?.();
    };
    const onUp = () => {
      grip.classList.remove("active");
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      const curW = Math.round(railEl.getBoundingClientRect().width);
      localStorage.setItem(storageKey, String(curW));
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      onResize?.();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  });
}
