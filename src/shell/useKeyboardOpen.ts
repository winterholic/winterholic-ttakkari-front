import { useEffect } from "react";

const TEXT_INPUT = /^(text|search|email|url|tel|password|number|date|datetime-local|month|time|week)$/;
const VIEWPORT_HEIGHT = "--tk-_keyboard-viewport-height";

export function isTextEntry(el: Element | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable || el.tagName === "TEXTAREA") return true;
  return el instanceof HTMLInputElement && TEXT_INPUT.test(el.type);
}

/** 확대/축소나 작은 주소창 변화가 아닌 실제 큰 visual viewport 축소만 셸 높이에 반영한다. */
export function keyboardViewportHeight(layoutHeight: number, visualHeight: number, scale: number): number | null {
  if (!Number.isFinite(visualHeight) || visualHeight <= 0 || !Number.isFinite(scale) || Math.abs(scale - 1) > 0.02) return null;
  return layoutHeight - visualHeight >= 100 ? Math.floor(visualHeight) : null;
}

/**
 * 포커스 기반 탭바 숨김을 유지하고, iOS Safari/PWA에서 키보드가 layout viewport가
 * 아니라 visual viewport만 줄이는 경우 실제 보이는 높이를 셸과 모달에 전달한다.
 */
export function useKeyboardOpen() {
  useEffect(() => {
    const root = document.documentElement;
    const viewport = window.visualViewport;
    let timer = 0;
    const syncViewport = () => {
      const height = viewport && isTextEntry(document.activeElement)
        ? keyboardViewportHeight(window.innerHeight, viewport.height, viewport.scale)
        : null;
      if (height != null) root.style.setProperty(VIEWPORT_HEIGHT, `${height}px`);
      else root.style.removeProperty(VIEWPORT_HEIGHT);
    };
    const sync = () => {
      window.clearTimeout(timer);
      if (isTextEntry(document.activeElement)) {
        root.dataset.kbd = "";
        syncViewport();
      } else {
        timer = window.setTimeout(() => {
          if (isTextEntry(document.activeElement)) return;
          delete root.dataset.kbd;
          root.style.removeProperty(VIEWPORT_HEIGHT);
        }, 120);
      }
    };
    document.addEventListener("focusin", sync);
    document.addEventListener("focusout", sync);
    window.addEventListener("resize", syncViewport);
    viewport?.addEventListener("resize", syncViewport);
    sync();
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("focusin", sync);
      document.removeEventListener("focusout", sync);
      window.removeEventListener("resize", syncViewport);
      viewport?.removeEventListener("resize", syncViewport);
      delete root.dataset.kbd;
      root.style.removeProperty(VIEWPORT_HEIGHT);
    };
  }, []);
}
