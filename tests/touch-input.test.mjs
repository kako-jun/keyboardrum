import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
const html = readFileSync(new URL("../frontend/index.html", import.meta.url), "utf8");
const app = readFileSync(new URL("../frontend/app-web.js", import.meta.url), "utf8");

describe("タッチ入力（トップ画面）", () => {
  it("パネルは touch-action:none でスクロール・ダブルタップズームを止め、長押しメニュー/選択を抑止", () => {
    expect(html).toMatch(/\.kit, \.zone \{[^}]*touch-action: none/);
    expect(html).toMatch(/-webkit-touch-callout: none/);
    expect(html).toMatch(/\.kit, \.zone \{[^}]*user-select: none/);
  });
  it("hint はタッチ専用端末だけ「タップして叩く」に出し分け、キーボード文言は残す", () => {
    expect(html).toMatch(/@media \(hover: none\) and \(pointer: coarse\)/);
    expect(html).toContain("タップして叩く");
    expect(html).toContain("クリック / どれかキーを押して開始");
  });
  it("hint は縦積み・balance 折り返し・禁則・左右 padding を持つ", () => {
    expect(html).toMatch(/#hint \.hint-body \{[^}]*flex-direction: column/);
    expect(html).toMatch(/#hint \.hint-body \{[^}]*padding: 0 24px/);
    expect(html).toMatch(/text-wrap: balance/);
    expect(html).toMatch(/line-break: strict/);
  });
  it("各ゾーンの pointerdown と hint の pointerdown（unlock）を購読し、キーと同じ hit() を共有", () => {
    expect(app).toMatch(/addEventListener\("pointerdown"/);
    expect(app).toMatch(/hint\.addEventListener\("pointerdown"/);
    expect(app.match(/function hit\(/g)).toHaveLength(1);
    expect(app.match(/KRAudio\.play\(/g)).toHaveLength(1);
  });
});
