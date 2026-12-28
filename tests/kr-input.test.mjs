import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const inputModule = require("../frontend/kr-input.js");
const { KRInput } = inputModule;

// kr-input（#2 フェーズ1）: tapAdapter の契約を固定する。
// 実要素ではなく addEventListener / removeEventListener を持つスタブで検証する。

function fakeEl() {
  const listeners = new Map(); // type -> Set<fn>
  return {
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      if (listeners.has(type)) listeners.get(type).delete(fn);
    },
    listenerCount(type) {
      return listeners.has(type) ? listeners.get(type).size : 0;
    },
    dispatch(type, ev) {
      for (const fn of [...(listeners.get(type) || [])]) fn(ev);
    },
  };
}

describe("KRInput の freeze", () => {
  it("公開オブジェクト自体が freeze され、再代入で差し替えられない", () => {
    expect(Object.isFrozen(KRInput)).toBe(true);
    const start = KRInput.start;
    const tapAdapter = KRInput.tapAdapter;
    const inTauri = KRInput.inTauri;
    try { KRInput.start = () => {}; } catch { /* 凍結による例外は想定内 */ }
    try { KRInput.tapAdapter = () => {}; } catch { /* 同上 */ }
    try { KRInput.inTauri = !inTauri; } catch { /* 同上 */ }
    expect(KRInput.start).toBe(start);
    expect(KRInput.tapAdapter).toBe(tapAdapter);
    expect(KRInput.inTauri).toBe(inTauri);
  });
});

describe("KRInput.start（Web keydown の key 転送 #9）", () => {
  // Web 経路は root（= モジュール公開オブジェクト）へ addEventListener するので、
  // そこへスタブを差して dispatch を再現する。テスト後は必ず剥がす。
  const listeners = new Map();
  beforeEach(() => {
    inputModule.addEventListener = (type, fn) => listeners.set(type, fn);
  });
  afterEach(() => {
    listeners.clear();
    delete inputModule.addEventListener;
  });

  it("keydown で handler に code と生成文字 key が渡る", async () => {
    const handler = vi.fn();
    await KRInput.start(handler);
    const ev = { code: "Digit1", key: "!", repeat: false, preventDefault: vi.fn() };
    listeners.get("keydown")(ev);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ code: "Digit1", key: "!", down: true });
  });

  it("keyup では key を付けず { code, down: false } を渡す", async () => {
    const handler = vi.fn();
    await KRInput.start(handler);
    listeners.get("keyup")({ code: "Digit1", key: "!" });
    expect(handler).toHaveBeenCalledWith({ code: "Digit1", down: false });
  });
});

describe("KRInput.tapAdapter", () => {
  it("各 el の pointerdown で preventDefault し、handler({ piece, down: true, tap: true }) を呼ぶ", () => {
    const snareEl = fakeEl();
    const kickEl = fakeEl();
    const handler = vi.fn();
    KRInput.tapAdapter(
      [{ piece: "snare", el: snareEl }, { piece: "kick", el: kickEl }],
      handler,
    );

    const ev1 = { preventDefault: vi.fn() };
    snareEl.dispatch("pointerdown", ev1);
    expect(ev1.preventDefault).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ piece: "snare", down: true, tap: true });

    const ev2 = { preventDefault: vi.fn() };
    kickEl.dispatch("pointerdown", ev2);
    expect(ev2.preventDefault).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledTimes(2);
    expect(handler).toHaveBeenLastCalledWith({ piece: "kick", down: true, tap: true });
  });

  it("pointerdown 以外のイベントでは発火しない", () => {
    const el = fakeEl();
    const handler = vi.fn();
    KRInput.tapAdapter([{ piece: "snare", el }], handler);
    el.dispatch("pointerup", { preventDefault: vi.fn() });
    el.dispatch("click", { preventDefault: vi.fn() });
    expect(handler).not.toHaveBeenCalled();
  });

  it("戻り値の解除関数を呼ぶとリスナが外れ、それ以上発火しない", () => {
    const el = fakeEl();
    const handler = vi.fn();
    const off = KRInput.tapAdapter([{ piece: "snare", el }], handler);
    expect(typeof off).toBe("function");
    expect(el.listenerCount("pointerdown")).toBe(1);

    el.dispatch("pointerdown", { preventDefault: vi.fn() });
    expect(handler).toHaveBeenCalledTimes(1);

    off();
    expect(el.listenerCount("pointerdown")).toBe(0);
    el.dispatch("pointerdown", { preventDefault: vi.fn() });
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
