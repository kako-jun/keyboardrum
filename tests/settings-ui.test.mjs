import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../frontend/settings.html", import.meta.url), "utf8");
const js = readFileSync(new URL("../frontend/app-settings.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../frontend/settings.css", import.meta.url), "utf8");
const design = readFileSync(new URL("../DESIGN.md", import.meta.url), "utf8");

// テスト ID の接頭辞: V=音量 / S=タブ構造 / T-static=タブ挙動の静的側面 / C=CSS / D=新規仕様 / DS=DESIGN 同期

// id を持つ開始タグを 1 つ取り出す
function tagWithId(source, id) {
  const m = source.match(new RegExp(`<[^>]*\\bid="${id}"[^>]*>`));
  return m ? m[0] : "";
}
function attr(tag, name) {
  const m = tag.match(new RegExp(`\\b${name}="([^"]*)"`));
  return m ? m[1] : null;
}
// セレクタの宣言ブロック（最初の { ... }）を取り出す
function cssBlock(selector) {
  // ".settings-tab" が ".settings-tabs" に部分一致しないよう、後ろに " {" が続く出現を探す
  const i = css.indexOf(selector + " {");
  if (i < 0) return "";
  const start = css.indexOf("{", i);
  const end = css.indexOf("}", start);
  return css.slice(start + 1, end);
}
// パネル section の開始タグから </section> までを取り出す
function panelHtml(id) {
  const start = html.indexOf(`id="${id}"`);
  if (start < 0) return "";
  const end = html.indexOf("</section>", start);
  return html.slice(start, end);
}

describe("音量%表示", () => {
  it("V1: 静的HTMLの音量初期表示が 100% で、裸の 100 が残っていない", () => {
    const tag = html.match(/<span[^>]*\bid="volume-value"[^>]*>([^<]*)<\/span>/);
    expect(tag).not.toBeNull();
    expect(tag[1]).toBe("100%");
    expect(html).not.toContain(">100</span>");
  });

  it("V2: app-settings.js の初期表示と input ハンドラの両方に + \"%\" がある", () => {
    const assignments = js.match(/\$\("volume-value"\)\.textContent = vol\.value \+ "%";/g) || [];
    // 初期表示の 1 箇所と input ハンドラ内の 1 箇所で計 2 箇所あること（片方の付け忘れ検出）
    expect(assignments.length).toBe(2);
  });

  // 回帰観点: % 表示化に伴い、保存・送信の値まで % 付き文字列化されていないことの確認
  it("V3: 保存と kr-volume 送信は % 付き文字列でなく数値のままである", () => {
    expect(js).toContain('const VOLUME_KEY = "kr.volume";');
    expect(js).toContain("localStorage.setItem(VOLUME_KEY, String(v))");
    expect(js).toContain('T.event.emit("kr-volume", { volume: v })');
    const saveLine = js.split("\n").find(l => l.includes("localStorage.setItem(VOLUME_KEY, String(v))"));
    const emitLine = js.split("\n").find(l => l.includes('"kr-volume"'));
    expect(saveLine).not.toContain("%");
    expect(emitLine).not.toContain("%");
  });
});

describe("タブの静的構造（settings.html）", () => {
  it("S1: タブが2つで role=tab、親が role=tablist、パネルが role=tabpanel", () => {
    expect(html.match(/role="tab"/g)).toHaveLength(2);
    expect(html).toContain('role="tablist"');
    expect(html.match(/role="tabpanel"/g)).toHaveLength(2);
  });

  it("S2: 各タブの aria-controls と各パネルの aria-labelledby が相互に一致し、data-tab-target も aria-controls と一致する", () => {
    for (const tabId of ["tab-keyboard", "tab-sound"]) {
      const tab = tagWithId(html, tabId);
      const panelId = attr(tab, "aria-controls");
      expect(panelId).toBeTruthy();
      // JS（selectTab）は data-tab-target でパネルを引くため、切替先と ARIA の指す先が一致すること
      expect(attr(tab, "data-tab-target")).toBe(panelId);
      const panel = tagWithId(html, panelId);
      expect(panel).not.toBe("");
      expect(attr(panel, "aria-labelledby")).toBe(tabId);
    }
  });

  it("S3: 初期状態はキーボードタブが選択中、サウンドタブが未選択で tabindex=-1", () => {
    const kb = tagWithId(html, "tab-keyboard");
    const sound = tagWithId(html, "tab-sound");
    expect(attr(kb, "aria-selected")).toBe("true");
    expect(attr(sound, "aria-selected")).toBe("false");
    expect(attr(sound, "tabindex")).toBe("-1");
  });

  it("S4: 初期状態は panel-sound に hidden があり、panel-keyboard に無い", () => {
    expect(tagWithId(html, "panel-sound")).toMatch(/\bhidden\b/);
    expect(tagWithId(html, "panel-keyboard")).not.toMatch(/\bhidden\b/);
  });

  it("S5: #notices はタブリストより前にあり、.privacy 注記は両パネルの外・末尾にある", () => {
    expect(html.indexOf('id="notices"')).toBeLessThan(html.indexOf('role="tablist"'));
    const privacy = html.indexOf('class="note privacy"');
    expect(html).toContain("保存しません");
    expect(html).toContain("音声合成に渡して読み上げます");
    // 静的文言も辞書の privacyNote と同じく both（ドラム＋読み上げ）に言及すること
    expect(html).toContain("読み上げを含むモード（読み上げ／ドラム＋読み上げ）");
    expect(privacy).toBeGreaterThan(html.indexOf('id="panel-keyboard"'));
    expect(privacy).toBeGreaterThan(html.indexOf('id="panel-sound"'));
    // パネル内ではなく、panel-sound の </section> より後（タブ外・末尾）にある
    expect(privacy).toBeGreaterThan(html.indexOf("</section>", html.indexOf('id="panel-sound"')));
  });

  it("S6: パネル内に h2 が残っていない", () => {
    expect(panelHtml("panel-keyboard")).not.toContain("<h2");
    expect(panelHtml("panel-sound")).not.toContain("<h2");
  });
});

describe("タブ挙動の静的側面（app-settings.js のコード構造）", () => {
  it("T-static-1: ArrowRight / ArrowLeft / Home / End の4キーの分岐が全てある", () => {
    for (const key of ["ArrowRight", "ArrowLeft", "Home", "End"]) {
      expect(js).toContain(`e.key === "${key}"`);
    }
  });

  it("T-static-2: ラップ計算に剰余と + tabs.length（負数化防止）が含まれている", () => {
    expect(js).toContain("(index + 1) % tabs.length");
    expect(js).toContain("(index - 1 + tabs.length) % tabs.length");
  });

  it("T-static-3: selectTab が aria-selected・tabIndex・panel.hidden の3点を切り替えている", () => {
    const body = js.slice(js.indexOf("function selectTab"), js.indexOf("tabs.forEach"));
    expect(body).toContain('setAttribute("aria-selected"');
    expect(body).toContain(".tabIndex");
    expect(body).toContain(".hidden =");
  });
});

describe("CSS（settings.css）", () => {
  it("C1: --u は clamp(26px, 3.7vw, 42px) で、旧値 28px / 4.1vw が残っていない", () => {
    const m = css.match(/--u:\s*([^;]+);/);
    expect(m).not.toBeNull();
    expect(m[1].trim()).toBe("clamp(26px, 3.7vw, 42px)");
    expect(m[1]).not.toContain("28px");
    expect(m[1]).not.toContain("4.1vw");
  });

  it("C2: [hidden] { display: none !important; } があり、section の display:flex に hidden が負けない", () => {
    expect(cssBlock("[hidden]")).toContain("display: none !important;");
  });

  it("C3: .range-value の min-width は 4ch（3ch でない）", () => {
    const block = cssBlock(".range-value");
    expect(block).toContain("min-width: 4ch;");
    expect(block).not.toContain("min-width: 3ch");
  });

  it("C4: .body の gap は 16px（20px でない）", () => {
    const block = cssBlock(".body");
    expect(block).toContain("gap: 16px;");
    expect(block).not.toContain("gap: 20px");
  });

  it("C5: 選択中タブの地色・太さとタブ枠の角丸・枠色が DESIGN.md の記述と一致する", () => {
    const selected = cssBlock('.settings-tab[aria-selected="true"]');
    expect(selected).toContain("background: rgba(255, 255, 255, 0.22);");
    expect(selected).toContain("font-weight: 600;");
    const tabs = cssBlock(".settings-tabs");
    expect(tabs).toContain("border-radius: 8px;");
    expect(tabs).toContain("border: 1px solid rgba(255, 255, 255, 0.4);");
    // DESIGN.md 側にも同じ値が書かれていること
    expect(design).toContain("rgba(255,255,255,0.22)");
    expect(design).toContain("rgba(255,255,255,0.4)");
  });

  // CSS の clamp() の実際の描画挙動は検証しておらず、抽出した引数でテスト側が再現計算した算術上の境界を固定するだけ
  it("C6: CSS から抽出した clamp 引数の算術上の境界値（描画挙動ではなく値の固定として検証）（702→26 / 703→26.01 / 1135→41.995 / 1136→42）", () => {
    const m = css.match(/--u:\s*clamp\(([\d.]+)px,\s*([\d.]+)vw,\s*([\d.]+)px\)/);
    expect(m).not.toBeNull();
    const [min, vwRate, max] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const clamp = vw => Math.min(max, Math.max(min, (vwRate * vw) / 100));
    expect(clamp(702)).toBeCloseTo(26, 5);
    expect(clamp(703)).toBeCloseTo(26.011, 5);
    expect(clamp(1135)).toBeCloseTo(41.995, 5);
    expect(clamp(1136)).toBeCloseTo(42, 5);
  });
});

describe("新規仕様の静的検証（app-settings.js）", () => {
  it("D1: 音量初期化に 0〜1 の clamp があり、clamp で変わった場合に localStorage へ書き戻す", () => {
    expect(js).toContain("Math.min(1, Math.max(0, savedVol))");
    expect(js).toContain(
      "if (!Number.isNaN(savedVol) && initial !== savedVol) localStorage.setItem(VOLUME_KEY, String(initial));"
    );
  });

  it("D2: selectTab に対象パネルが無い場合の早期 return ガードが切替処理より前にある", () => {
    const body = js.slice(js.indexOf("function selectTab"), js.indexOf("tabs.forEach"));
    const guard = "if (!document.getElementById(tab.dataset.tabTarget)) return;";
    expect(body).toContain(guard);
    expect(body.indexOf(guard)).toBeLessThan(body.indexOf("for (const other of tabs)"));
  });
});

describe("DESIGN.md の同期", () => {
  it("DS1: タブ骨格と「16px | 本文の要素間」があり、旧記述（20px の表行・セクション間）が残っていない", () => {
    expect(design).toContain("**タブ**（設定グループの切替）");
    expect(design).toContain("全グループを縦に積まない");
    expect(design).toContain("| 16px | 本文の要素間");
    expect(design).not.toContain("| 20px |");
    expect(design).not.toContain("セクション間");
  });

  it("DS2: DESIGN.md のタブ体裁の値（8px／0.4枠／選択中0.22地＋600／0.8rem／矢印キー）が CSS 実装値と一致する", () => {
    // DESIGN.md 側の記述
    expect(design).toContain("角丸 8px");
    expect(design).toContain("rgba(255,255,255,0.4)");
    expect(design).toContain("rgba(255,255,255,0.22)");
    expect(design).toContain("0.8rem");
    expect(design).toContain("矢印キー");
    // CSS 側の実装値が同じであること
    expect(cssBlock(".settings-tabs")).toContain("border-radius: 8px;");
    expect(cssBlock(".settings-tabs")).toContain("rgba(255, 255, 255, 0.4)");
    expect(cssBlock('.settings-tab[aria-selected="true"]')).toContain("rgba(255, 255, 255, 0.22)");
    expect(cssBlock('.settings-tab[aria-selected="true"]')).toContain("font-weight: 600;");
    expect(cssBlock(".settings-tab")).toContain("font-size: 0.8rem;");
  });
});
