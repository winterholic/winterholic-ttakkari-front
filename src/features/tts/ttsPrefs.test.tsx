import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { resetTtsPrefsCache, setTtsPrefs, TTS_PREFS_KEY, useTtsPrefs } from "./ttsPrefs";

beforeEach(() => { localStorage.clear(); resetTtsPrefsCache(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); resetTtsPrefsCache(); });

it("shares one storage listener and keeps all voice settings subscribers in sync", () => {
  const add = vi.spyOn(window, "addEventListener");
  const remove = vi.spyOn(window, "removeEventListener");
  const a = renderHook(useTtsPrefs);
  const b = renderHook(useTtsPrefs);
  expect(add.mock.calls.filter(([type]) => type === "storage")).toHaveLength(1);
  act(() => { setTtsPrefs({ voiceOutput: true, speed: 1.2 }); });
  expect(a.result.current).toMatchObject({ voiceOutput: true, speed: 1.2 });
  expect(b.result.current).toBe(a.result.current);
  act(() => {
    localStorage.setItem(TTS_PREFS_KEY, JSON.stringify({ voiceOutput: false, speed: 0.8 }));
    window.dispatchEvent(new StorageEvent("storage", { key: TTS_PREFS_KEY }));
  });
  expect(a.result.current).toMatchObject({ voiceOutput: false, speed: 0.8 });
  expect(b.result.current).toBe(a.result.current);
  a.unmount();
  expect(remove.mock.calls.filter(([type]) => type === "storage")).toHaveLength(0);
  b.unmount();
  expect(remove.mock.calls.filter(([type]) => type === "storage")).toHaveLength(1);
});
