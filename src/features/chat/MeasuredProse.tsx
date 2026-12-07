import { useEffect, useRef, useState } from "react";
import { AppMarkdown } from "../markdown/AppMarkdown";
import type { AppMarkdownProps } from "../markdown/AppMarkdown";

const OVERSCAN = 1600;
type Notice = (entry: IntersectionObserverEntry | null) => void;
type Pool = { targets: Map<Element, Notice>; observer: IntersectionObserver; dispose: () => void };
const pools = new WeakMap<Element, Pool>();

// One persistent observer per actual scroll container, not the document viewport.
// Width and font changes invalidate every retained size; never reuse a guessed height.
function observe(root: HTMLElement, el: HTMLElement, notify: Notice): () => void {
  let pool = pools.get(root);
  if (!pool) {
    const targets = new Map<Element, Notice>();
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) targets.get(entry.target)?.(entry);
    }, { root, rootMargin: `${OVERSCAN}px 0px` });
    const invalidate = () => { for (const callback of targets.values()) callback(null); };
    let width = root.clientWidth;
    const resize = new ResizeObserver(() => {
      if (root.clientWidth === width) return;
      width = root.clientWidth;
      invalidate();
    });
    resize.observe(root);
    const fonts = document.fonts;
    fonts?.addEventListener("loading", invalidate);
    fonts?.addEventListener("loadingdone", invalidate);
    fonts?.addEventListener("loadingerror", invalidate);
    window.addEventListener("resize", invalidate);
    pool = { targets, observer, dispose: () => {
      observer.disconnect();
      resize.disconnect();
      fonts?.removeEventListener("loading", invalidate);
      fonts?.removeEventListener("loadingdone", invalidate);
      fonts?.removeEventListener("loadingerror", invalidate);
      window.removeEventListener("resize", invalidate);
    } };
    pools.set(root, pool);
  }
  const owner = pool;
  owner.targets.set(el, notify);
  owner.observer.observe(el);
  return () => {
    owner.targets.delete(el);
    owner.observer.unobserve(el);
    if (!owner.targets.size) {
      owner.dispose();
      if (pools.get(root) === owner) pools.delete(root);
    }
  };
}

// Do not remove controls, file links, external links, media, or selected text.
// Only static completed Markdown is a candidate; the article, actions, TTS,
// event queries and task cards never unmount as part of this experiment.
export function canParkProse(el: HTMLElement): boolean {
  if (el.contains(document.activeElement) || el.querySelector("a, button, input, select, textarea, details, img, video, audio, iframe, [tabindex], [contenteditable]")) return false;
  const selection = window.getSelection();
  if (selection && !selection.isCollapsed) {
    for (let i = 0; i < selection.rangeCount; i++) {
      if (selection.getRangeAt(i).intersectsNode(el)) return false;
    }
  }
  return document.fonts?.status !== "loading";
}

/** Experimental only. Outer article/anchor remains the same DOM node.
 * Never enable by default until keyboard navigation, find-in-page, accessibility,
 * resize, restoration and real-device behavior have a separate acceptance gate.
 */
export function MeasuredProse(props: AppMarkdownProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [parked, setParked] = useState<{ text: string; height: number } | null>(null);
  const text = props.children;
  const snapshot = parked?.text === text ? parked : null;
  if (parked && !snapshot) setParked(null);

  useEffect(() => {
    const el = ref.current;
    const root = el?.closest<HTMLElement>(".tk-thread");
    if (!el || !root || typeof IntersectionObserver === "undefined" || typeof ResizeObserver === "undefined") return;
    let eligible = true;
    return observe(root, el, entry => {
      if (!entry) {
        // Restore on width/font change; wait until near again before parking.
        eligible = false;
        setParked(null);
        return;
      }
      if (entry.isIntersecting) {
        eligible = true;
        setParked(null);
        return;
      }
      if (!eligible || el.hasAttribute("data-prose-parked") || !canParkProse(el)) return;
      const rect = el.getBoundingClientRect();
      const viewport = root.getBoundingClientRect();
      // Recheck against current layout: IO notifications can lag a fast swipe.
      if (rect.bottom >= viewport.top - OVERSCAN && rect.top <= viewport.bottom + OVERSCAN) return;
      if (rect.width <= 0 || rect.height <= 0 || !Number.isFinite(rect.height)) return;
      setParked({ text, height: rect.height });
    });
  }, [text]);

  return (
    <div ref={ref} className="tk-prose tk-prose--compact" data-measured-prose="" data-prose-parked={snapshot ? "" : undefined}
      style={snapshot ? { height: snapshot.height, boxSizing: "border-box" } : undefined}>
      {!snapshot && <AppMarkdown {...props} />}
    </div>
  );
}
