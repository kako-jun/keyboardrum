import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";

// demo/（Issue #17 ブラウザ版デモサイト）の静的検証。
// 既存の settings-ui.test.mjs と同じ流儀（readFileSync＋正規表現/文字列照合）で固定する。
// テスト ID の接頭辞: DM-A=コピー一致 / DM-B=共通シェルの純粋性 / DM-C=index.html の静的構造 /
// DM-D=shell.js のタブ挙動（静的） / DM-E=app.js の結線 / DM-F=app.css・デザイン / DM-G=文案・README。
// ブラウザ実機が要る観点（タブ切替の実際の描画、スイッチ連動の見た目、クリック試聴、
// @media の実効等）はこの静的テストの対象外。実機確認は別途 Playwright で実施済み
// （ページエラー0、タブ切替、スイッチ連動、クリック試聴）。

const read = rel => readFileSync(new URL(rel, import.meta.url), "utf8");
const demoHtml = read("../demo/index.html");
const demoAppJs = read("../demo/app.js");
const demoAppCss = read("../demo/app.css");
const demoShellCss = read("../demo/shell.css");
const demoShellJs = read("../demo/shell.js");
const demoSettingsCss = read("../demo/settings.css");
const demoReadme = read("../demo/README.md");
const demoKrCore = read("../demo/kr-core.js");
const frontSettingsHtml = read("../frontend/settings.html");
const frontSettingsCss = read("../frontend/settings.css");
const frontSettingsJs = read("../frontend/app-settings.js");
const design = read("../DESIGN.md");

// id を持つ開始タグを 1 つ取り出す
function tagWithId(source, id) {
  const m = source.match(new RegExp(`<[^>]*\\bid="${id}"[^>]*>`));
  return m ? m[0] : "";
}
function attr(tag, name) {
  const m = tag.match(new RegExp(`\\b${name}="([^"]*)"`));
  return m ? m[1] : null;
}
// 指定 CSS 内でセレクタの宣言ブロック（最初の { ... }）を取り出す
function cssBlockIn(css, selector) {
  const i = css.indexOf(selector + " {");
  if (i < 0) return "";
  const start = css.indexOf("{", i);
  const end = css.indexOf("}", start);
  return css.slice(start + 1, end);
}
// パネル section の開始タグから </section> までを取り出す
function panelHtml(source, id) {
  const start = source.indexOf(`id="${id}"`);
  if (start < 0) return "";
  const end = source.indexOf("</section>", start);
  return source.slice(start, end);
}
// KRCore.ZONES のパーツ名一覧（kr-core.js の ZONES 定義から抽出）
function zonePieces(krCore) {
  const start = krCore.indexOf("const ZONES = {");
  const end = krCore.indexOf("};", start);
  const block = krCore.slice(start, end);
  return [...block.matchAll(/^\s+(\w+):\s*\{/gm)].map(m => m[1]);
}

describe("コピー一致（demo/ のコピーファイルと frontend/ 原本）", () => {
  it("DM-A2: demo/kr-core.js が frontend/kr-core.js と完全一致する", () => {
    expect(demoKrCore).toBe(read("../frontend/kr-core.js"));
  });

  it("DM-A3: demo/kr-audio.js が frontend/kr-audio.js と完全一致する", () => {
    expect(read("../demo/kr-audio.js")).toBe(read("../frontend/kr-audio.js"));
  });

  it("DM-A4: demo/settings.css は冒頭コピー注記（3行）を除き frontend/settings.css と完全一致し、注記文言も固定されている", () => {
    const lines = demoSettingsCss.split("\n");
    expect(lines.slice(0, 3)).toEqual([
      "/* コピー: このファイルは frontend/settings.css のコピーです（本物の設定画面の見た目をそのまま使うため）。",
      " * 本体（frontend/settings.css）を直したら、このコピーも追随させてください。",
      " * デモへの埋め込みに必要な調整はこのファイルを書き換えず、demo/app.css 側の上書きで行います。 */",
    ]);
    expect(lines.slice(3).join("\n")).toBe(frontSettingsCss);
  });

  it("DM-A5: settings.css 冒頭注記に「コピーである／本体を直したら追随／調整は app.css で上書き」の3要素がある", () => {
    const note = demoSettingsCss.split("\n").slice(0, 3).join("\n");
    expect(note).toContain("コピーです");
    expect(note).toContain("本体（frontend/settings.css）を直したら");
    expect(note).toContain("追随");
    expect(note).toContain("demo/app.css");
    expect(note).toContain("上書き");
  });
});

describe("共通シェルの純粋性（shell.css / shell.js）", () => {
  it("DM-B1: shell.css に keyboardrum 固有の色値が直書きされておらず、色は --demo-* 変数経由である", () => {
    // 16進数カラーの直書きが無い（中立な rgba(255,255,255,…) 等の共通値だけが残る）
    expect(demoShellCss).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    // ZONES の楽器色が 1 つも混入していない
    for (const color of demoKrCore.match(/#[0-9a-fA-F]{6}/g) || []) {
      expect(demoShellCss).not.toContain(color);
    }
    expect(demoShellCss).not.toContain("#ffb14a");
    // アプリ固有色は変数経由で受け取る
    for (const v of ["--demo-accent", "--demo-text", "--demo-muted", "--demo-surface", "--demo-line"]) {
      expect(demoShellCss).toContain(`var(${v}`);
    }
  });

  it("DM-B2: shell.js に固有前提（アプリ名・パネル id・タブ名・kr. キー）が無く、汎用セレクタで動く", () => {
    expect(demoShellJs).toContain('querySelectorAll(".settings-tab[data-tab-target]")');
    expect(demoShellJs).not.toContain("keyboardrum");
    expect(demoShellJs).not.toContain("panel-keyboard");
    expect(demoShellJs).not.toContain("panel-sound");
    expect(demoShellJs).not.toContain("tab-keyboard");
    expect(demoShellJs).not.toContain("キーボード");
    expect(demoShellJs).not.toContain("サウンド");
    expect(demoShellJs).not.toContain("kr.");
    // タブ件数の決め打ちが無い
    expect(demoShellJs).not.toMatch(/tabs\.length\s*===?\s*\d/);
  });

  it("DM-B3: shell.css が参照する --demo-* 変数の集合と app.css の :root が定義する集合が一致する", () => {
    const referenced = [...new Set([...demoShellCss.matchAll(/var\(\s*(--demo-[a-z-]+)/g)].map(m => m[1]))].sort();
    const rootBlock = cssBlockIn(demoAppCss, ":root");
    const defined = [...new Set([...rootBlock.matchAll(/(--demo-[a-z-]+)\s*:/g)].map(m => m[1]))].sort();
    expect(referenced.length).toBeGreaterThan(0);
    expect(defined).toEqual(referenced);
  });

  it("DM-B4: shell.css のパネル骨格値が DESIGN.md 共通値と一致する（角丸18px／影／blur(16px)／padding 24px）", () => {
    const panel = cssBlockIn(demoShellCss, ".demo-panel");
    expect(panel).toContain("border-radius: 18px;");
    expect(panel).toContain("box-shadow: 0 20px 50px rgba(0, 0, 0, .5);");
    expect(panel).toContain("backdrop-filter: blur(16px);");
    expect(panel).toContain("padding: 24px;");
    // DESIGN.md 側にも同じ共通値が書かれていること
    expect(design).toContain("パネル 18px");
    expect(design).toContain("`0 20px 50px rgba(0,0,0,.5)`");
    expect(design).toContain("blur(16px)");
    expect(design).toContain("| 24px | パネルの内側余白");
  });

  it("DM-B5: shell.css のタブ体裁が DESIGN.md と一致する（角丸8px／枠0.4／選択中0.22＋600／0.8rem）", () => {
    const tabs = cssBlockIn(demoShellCss, ".settings-tabs");
    expect(tabs).toContain("border: 1px solid rgba(255, 255, 255, 0.4);");
    expect(tabs).toContain("border-radius: 8px;");
    expect(cssBlockIn(demoShellCss, ".settings-tab")).toContain("font-size: 0.8rem;");
    const selected = cssBlockIn(demoShellCss, '.settings-tab[aria-selected="true"]');
    expect(selected).toContain("background: rgba(255, 255, 255, 0.22);");
    expect(selected).toContain("font-weight: 600;");
    expect(design).toContain("角丸 8px");
    expect(design).toContain("rgba(255,255,255,0.4)");
    expect(design).toContain("rgba(255,255,255,0.22)");
    expect(design).toContain("0.8rem");
  });

  it("DM-B6: shell.css と settings.css の二重定義が矛盾せず、[hidden]{display:none!important} が両方にある", () => {
    for (const css of [demoShellCss, demoSettingsCss]) {
      expect(cssBlockIn(css, "[hidden]")).toContain("display: none !important;");
      expect(css).toContain(".settings-tabs {");
      expect(css).toContain(".settings-tab {");
    }
    // [hidden] の宣言自体が両ファイルで同一であること
    expect(cssBlockIn(demoShellCss, "[hidden]").trim()).toBe(cssBlockIn(demoSettingsCss, "[hidden]").trim());
  });
});

describe("demo/index.html の静的構造", () => {
  it("DM-C1: タブ2個・tablist/tab/tabpanel の構成と id の並びが frontend/settings.html と同構成である", () => {
    expect(demoHtml.match(/role="tab"/g)).toHaveLength(2);
    expect(demoHtml).toContain('role="tablist"');
    expect(demoHtml.match(/role="tabpanel"/g)).toHaveLength(2);
    const ids = (src, re) => [...src.matchAll(re)].map(m => m[1]);
    expect(ids(demoHtml, /id="(tab-[^"]+)"/g)).toEqual(ids(frontSettingsHtml, /id="(tab-[^"]+)"/g));
    expect(ids(demoHtml, /id="(panel-[^"]+)"/g)).toEqual(ids(frontSettingsHtml, /id="(panel-[^"]+)"/g));
  });

  it("DM-C2: 各タブの aria-controls＝data-tab-target、各パネルの aria-labelledby が相互一致する", () => {
    for (const tabId of ["tab-keyboard", "tab-sound"]) {
      const tab = tagWithId(demoHtml, tabId);
      const panelId = attr(tab, "aria-controls");
      expect(panelId).toBeTruthy();
      expect(attr(tab, "data-tab-target")).toBe(panelId);
      const panel = tagWithId(demoHtml, panelId);
      expect(panel).not.toBe("");
      expect(attr(panel, "aria-labelledby")).toBe(tabId);
    }
  });

  it("DM-C3: 初期状態は tab-keyboard 選択・tab-sound 未選択＋tabindex=\"-1\"", () => {
    const kb = tagWithId(demoHtml, "tab-keyboard");
    const sound = tagWithId(demoHtml, "tab-sound");
    expect(attr(kb, "aria-selected")).toBe("true");
    expect(attr(sound, "aria-selected")).toBe("false");
    expect(attr(sound, "tabindex")).toBe("-1");
  });

  it("DM-C4: 初期状態で panel-sound にのみ hidden がある", () => {
    expect(tagWithId(demoHtml, "panel-sound")).toMatch(/\bhidden\b/);
    expect(tagWithId(demoHtml, "panel-keyboard")).not.toMatch(/\bhidden\b/);
  });

  it("DM-C5: #notices が tablist より前にあり、.notice.info（見出し＋本文）が直書きされ、閉じるボタンが無い", () => {
    expect(demoHtml.indexOf('id="notices"')).toBeLessThan(demoHtml.indexOf('role="tablist"'));
    const notices = demoHtml.slice(demoHtml.indexOf('id="notices"'), demoHtml.indexOf('role="tablist"'));
    expect(notices).toContain('class="notice info"');
    expect(notices).toMatch(/<strong>[^<]+<\/strong>/);
    expect(notices).toMatch(/<span>[^<]+<\/span>/);
    expect(notices).not.toContain("<button");
  });

  it("DM-C6: .note.privacy が両パネルの外・.body 末尾にあり、文言が本物と同一である", () => {
    const textOf = src => {
      const m = src.match(/<p class="note privacy">([^<]*)<\/p>/);
      return m ? m[1] : null;
    };
    expect(textOf(demoHtml)).not.toBeNull();
    expect(textOf(demoHtml)).toBe(textOf(frontSettingsHtml));
    expect(textOf(demoHtml)).toContain("保存も送信もしません");
    const privacy = demoHtml.indexOf('class="note privacy"');
    const panelSoundEnd = demoHtml.indexOf("</section>", demoHtml.indexOf('id="panel-sound"'));
    expect(privacy).toBeGreaterThan(panelSoundEnd);
    // プライバシー注記より後ろにパネル（section）が無い＝本文の末尾にある
    expect(demoHtml.slice(privacy)).not.toContain("<section");
  });

  it("DM-C7: パネル内に h2 が無い", () => {
    expect(panelHtml(demoHtml, "panel-keyboard")).not.toContain("<h2");
    expect(panelHtml(demoHtml, "panel-sound")).not.toContain("<h2");
  });

  it("DM-C8: 音量の初期表示が 100% で、裸の 100 が残っていない", () => {
    const tag = demoHtml.match(/<span[^>]*\bid="volume-value"[^>]*>([^<]*)<\/span>/);
    expect(tag).not.toBeNull();
    expect(tag[1]).toBe("100%");
    expect(demoHtml).not.toContain(">100</span>");
  });

  it("DM-C9: script 読込順が kr-core.js → kr-audio.js → shell.js → app.js で各1回だけである", () => {
    const srcs = [...demoHtml.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
    expect(srcs).toEqual(["kr-core.js", "kr-audio.js", "shell.js", "app.js"]);
  });

  it("DM-C10: link 読込順が shell.css → settings.css → app.css である", () => {
    const hrefs = [...demoHtml.matchAll(/<link rel="stylesheet" href="([^"]+)" \/>/g)].map(m => m[1]);
    expect(hrefs).toEqual(["shell.css", "settings.css", "app.css"]);
  });

  it("DM-C11: 相対パス参照のみで、外部リソースは GitHub への a href だけである", () => {
    const refs = [...demoHtml.matchAll(/(?:src|href)="([^"]+)"/g)].map(m => m[1]);
    expect(refs.length).toBeGreaterThan(0);
    const external = refs.filter(r => r.includes("://") || r.startsWith("/"));
    expect(external).toEqual(["https://github.com/kako-jun/keyboardrum"]);
    // script / link は全て相対パス
    for (const r of [...demoHtml.matchAll(/<(?:script|link)[^>]*(?:src|href)="([^"]+)"/g)].map(m => m[1])) {
      expect(r).not.toContain("://");
      expect(r.startsWith("/")).toBe(false);
    }
  });

  it("DM-C12: <html lang=\"ja\"> と viewport meta がある", () => {
    expect(demoHtml).toContain('<html lang="ja">');
    expect(demoHtml).toContain('<meta name="viewport" content="width=device-width, initial-scale=1.0" />');
  });
});

describe("shell.js のタブ挙動（静的）", () => {
  const selectTabBody = demoShellJs.slice(
    demoShellJs.indexOf("function selectTab"),
    demoShellJs.indexOf("tabs.forEach")
  );

  it("DM-D1: ArrowRight/ArrowLeft/Home/End の4分岐がある", () => {
    for (const key of ["ArrowRight", "ArrowLeft", "Home", "End"]) {
      expect(demoShellJs).toContain(`e.key === "${key}"`);
    }
  });

  it("DM-D2: ラップ計算 (index + 1) % tabs.length と (index - 1 + tabs.length) % tabs.length がある", () => {
    expect(demoShellJs).toContain("(index + 1) % tabs.length");
    expect(demoShellJs).toContain("(index - 1 + tabs.length) % tabs.length");
  });

  it("DM-D3: selectTab が aria-selected・tabIndex・panel.hidden の3点を切り替える", () => {
    expect(selectTabBody).toContain('setAttribute("aria-selected"');
    expect(selectTabBody).toContain(".tabIndex");
    expect(selectTabBody).toContain(".hidden =");
  });

  it("DM-D4: 対象パネル欠落時の早期 return ガードが切替ループより前にある", () => {
    const guard = "if (!document.getElementById(tab.dataset.tabTarget)) return;";
    expect(selectTabBody).toContain(guard);
    expect(selectTabBody.indexOf(guard)).toBeLessThan(selectTabBody.indexOf("for (const other of tabs)"));
  });

  it("DM-D5: 初期化が aria-selected=\"true\" 優先＋先頭 fallback で、タブ0個ガードがある", () => {
    expect(demoShellJs).toContain('tabs.find(t => t.getAttribute("aria-selected") === "true") || tabs[0]');
    expect(demoShellJs).toContain("if (tabs.length) selectTab(");
  });
});

describe("app.js の結線", () => {
  it("DM-E1: VOLUME_KEY が \"kr.volume\" で frontend 側の定義と一致する", () => {
    const keyOf = src => {
      const m = src.match(/const VOLUME_KEY = "([^"]+)";/);
      return m ? m[1] : null;
    };
    expect(keyOf(demoAppJs)).toBe("kr.volume");
    expect(keyOf(demoAppJs)).toBe(keyOf(frontSettingsJs));
  });

  it("DM-E2: 音量表示への代入（初期＋input ハンドラ）の両方に + \"%\" がある", () => {
    const assignments = demoAppJs.match(/\$\("volume-value"\)\.textContent = vol\.value \+ "%";/g) || [];
    expect(assignments.length).toBe(2);
  });

  it("DM-E3: 音量の保存が数値文字列で % を含まない", () => {
    const saveLine = demoAppJs.split("\n").find(l => l.includes("localStorage.setItem(VOLUME_KEY, String(v))"));
    expect(saveLine).toBeDefined();
    expect(saveLine).not.toContain("%");
  });

  it("DM-E4: 音量初期化に clamp があり、clamp で変わった場合のみ書き戻す条件がある", () => {
    expect(demoAppJs).toContain("Math.min(1, Math.max(0, savedVol))");
    expect(demoAppJs).toContain(
      "if (!Number.isNaN(savedVol) && initial !== savedVol) localStorage.setItem(VOLUME_KEY, String(initial));"
    );
  });

  it("DM-E5: ENABLED_KEY が \"kr.enabled\"、初期値判定が !== \"0\"、保存が \"1\"/\"0\" の2値のみである", () => {
    expect(demoAppJs).toContain('const ENABLED_KEY = "kr.enabled";');
    expect(demoAppJs).toContain('localStorage.getItem(ENABLED_KEY) !== "0"');
    expect(demoAppJs).toContain('localStorage.setItem(ENABLED_KEY, enabled ? "1" : "0")');
  });

  it("DM-E6: 状態描画がチェック状態・ピル文言（動作中/一時停止中）・クラス（ok/off）を enabled と連動させる", () => {
    const body = demoAppJs.slice(demoAppJs.indexOf("function renderState"), demoAppJs.indexOf('addEventListener("change"'));
    expect(body).toContain('$("enabled").checked = enabled;');
    expect(body).toContain('pill.textContent = enabled ? "動作中" : "一時停止中";');
    expect(body).toContain('pill.className = "pill " + (enabled ? "ok" : "off");');
  });

  it("DM-E7: keydown で e.repeat を最初に return し、PREVENT 集合が Space/Backspace/Arrow×4 の6要素で Tab を含まない", () => {
    const body = demoAppJs.slice(demoAppJs.indexOf('addEventListener("keydown"'), demoAppJs.indexOf('addEventListener("keyup"'));
    const repeatGuard = body.indexOf("if (e.repeat) return;");
    expect(repeatGuard).toBeGreaterThan(-1);
    // ハンドラ内で発音・点灯やフォーム優先の判定より前に return すること（＝最初に捨てる）
    expect(repeatGuard).toBeLessThan(body.indexOf("flash("));
    expect(repeatGuard).toBeLessThan(body.indexOf('t.id === "volume"'));
    const setMatch = demoAppJs.match(/const PREVENT = new Set\(\[([^\]]*)\]\)/);
    expect(setMatch).not.toBeNull();
    const members = [...setMatch[1].matchAll(/"([^"]+)"/g)].map(m => m[1]);
    expect(new Set(members)).toEqual(new Set(["Space", "Backspace", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]));
    expect(members).not.toContain("Tab");
  });

  it("DM-E8: フォーム優先の2条件が発音処理より前に return する", () => {
    const body = demoAppJs.slice(demoAppJs.indexOf('addEventListener("keydown"'), demoAppJs.indexOf('addEventListener("keyup"'));
    const volumeNav = body.indexOf('t.id === "volume"');
    const formKeys = body.indexOf('t.tagName === "BUTTON"');
    const press = body.indexOf("filter.press(");
    expect(volumeNav).toBeGreaterThan(-1);
    expect(formKeys).toBeGreaterThan(-1);
    expect(body).toContain('e.code === "Space" || e.code === "Enter"');
    expect(body).toContain('t.tagName === "INPUT"');
    expect(body).toContain('t.tagName === "A"');
    expect(volumeNav).toBeLessThan(press);
    expect(formKeys).toBeLessThan(press);
  });

  it("DM-E9: 発音が createHitFilter の press/release 経由で、keydown=press・keyup=release が対になっている", () => {
    expect(demoAppJs).toContain("createHitFilter");
    expect(demoAppJs).toContain("const filter = createHitFilter();");
    const down = demoAppJs.slice(demoAppJs.indexOf('addEventListener("keydown"'), demoAppJs.indexOf('addEventListener("keyup"'));
    expect(down).toContain("filter.press(e.code)");
    const up = demoAppJs.slice(demoAppJs.indexOf('addEventListener("keyup"'));
    expect(up).toContain("filter.release(e.code)");
  });

  it("DM-E10: キー図クリック（pointerdown）は closest(\".key\") ガードを持ち、enabled ゲートが無い", () => {
    const body = demoAppJs.slice(demoAppJs.indexOf('addEventListener("pointerdown"'), demoAppJs.indexOf('addEventListener("keydown"'));
    expect(body).toContain('e.target.closest(".key")');
    expect(body).toContain("if (!k) return;");
    expect(body).toContain("KRAudio.play(k.dataset.piece)");
    // 試聴はスイッチ無関係（修正済みの確定仕様）なので enabled を参照しない
    expect(body).not.toContain("enabled");
  });

  it("DM-E11: キー図・凡例の生成が KRCore の LAYOUT_MAIN/LAYOUT_NAV/ZONES/pieceFor 経由で、割当表・色表の直書き複製が無い", () => {
    expect(demoAppJs).toContain("LAYOUT_MAIN");
    expect(demoAppJs).toContain("LAYOUT_NAV");
    expect(demoAppJs).toContain("pieceFor(code)");
    expect(demoAppJs).toContain("ZONES[piece]");
    // 楽器色・キー割当の直書き複製が無いこと
    expect(demoAppJs).not.toMatch(/#[0-9a-fA-F]{6}\b/);
    expect(demoAppJs).not.toMatch(/"Key[A-Z]"/);
  });

  it("DM-E12: LEGEND_ORDER の要素が ZONES のキー集合と過不足なく一致する", () => {
    const m = demoAppJs.match(/const LEGEND_ORDER = \[([^\]]*)\]/);
    expect(m).not.toBeNull();
    const order = [...m[1].matchAll(/"([^"]+)"/g)].map(x => x[1]);
    expect([...order].sort()).toEqual(zonePieces(demoKrCore).sort());
    expect(order.length).toBe(new Set(order).size);
  });

  it("DM-E13: 打鍵内容の保存・送信・console 出力が無く、保存キーは kr.volume／kr.enabled の2つだけである", () => {
    expect(demoAppJs).not.toContain("console.");
    expect(demoAppJs).not.toContain("fetch(");
    expect(demoAppJs).not.toContain("XMLHttpRequest");
    expect(demoAppJs).not.toContain("sendBeacon");
    const setKeys = [...new Set([...demoAppJs.matchAll(/localStorage\.setItem\((\w+),/g)].map(m => m[1]))].sort();
    expect(setKeys).toEqual(["ENABLED_KEY", "VOLUME_KEY"]);
    const getKeys = [...new Set([...demoAppJs.matchAll(/localStorage\.getItem\((\w+)\)/g)].map(m => m[1]))].sort();
    expect(getKeys).toEqual(["ENABLED_KEY", "VOLUME_KEY"]);
  });
});

describe("app.css／デザイン", () => {
  it("DM-F1: app.css の --demo-* 実値が DESIGN.md の keyboardrum 配色（本体トークン）と一致する", () => {
    const root = cssBlockIn(demoAppCss, ":root");
    const valueOf = (css, name) => {
      const m = css.match(new RegExp(`${name}:\\s*([^;]+);`));
      return m ? m[1].trim() : null;
    };
    // アクセント＝本体の --amber（ステージ照明の琥珀 #ffb14a）
    expect(valueOf(root, "--demo-accent")).toBe("#ffb14a");
    expect(valueOf(root, "--demo-accent")).toBe(valueOf(frontSettingsCss, "--amber"));
    // 本文色＝本体の --text
    expect(valueOf(root, "--demo-text")).toBe(valueOf(frontSettingsCss, "--text"));
    // パネル地＝本体 .panel の background、枠＝本体 .panel の border 色
    const panel = cssBlockIn(frontSettingsCss, ".panel");
    expect(valueOf(root, "--demo-surface")).toBe(panel.match(/background:\s*([^;]+);/)[1].trim());
    expect(valueOf(root, "--demo-line")).toBe(panel.match(/border:\s*1px solid ([^;]+);/)[1].trim());
  });

  it("DM-F2: app.css が settings.css を書き換えず上書きで調整している（埋め込み用の打消し規則がある）", () => {
    expect(cssBlockIn(demoAppCss, ".demo-shell .panel")).toContain("max-width: none;");
    expect(cssBlockIn(demoAppCss, ".demo-panel .notice")).toContain("margin-bottom: 0;");
  });

  it("DM-F3: @media (max-width: 640px) の上書きがある（実効確認はブラウザ必須）", () => {
    // ここでは規則の存在だけを固定する。640px 以下での実際の余白の効きは静的には検証できない
    expect(demoAppCss).toContain("@media (max-width: 640px)");
    const media = demoAppCss.slice(demoAppCss.indexOf("@media (max-width: 640px)"));
    expect(media).toContain("body { padding: 16px; }");
  });
});

describe("文案・README との一致", () => {
  it("DM-G1: README のファイル構成に挙げたファイルが実在し、demo/ の実在ファイルが README に漏れなく載っている", () => {
    const actual = readdirSync(new URL("../demo/", import.meta.url)).sort();
    const mentioned = [...new Set(
      [...demoReadme.matchAll(/`([^`/]+\.(?:css|js|html))`/g)].map(m => m[1])
    )].sort();
    // README に挙げたファイルは全て実在する
    for (const name of mentioned) expect(actual).toContain(name);
    // 実在ファイル（README 自身を除く）は全て README に載っている
    expect(mentioned).toEqual(actual.filter(name => name !== "README.md"));
  });

  it("DM-G2: README の共通／固有の分類と実態が一致する（shell.* が共通、app.* が固有、settings.css・kr-* がコピー）", () => {
    const common = demoReadme.slice(demoReadme.indexOf("### 共通部分"), demoReadme.indexOf("### 固有部分"));
    expect(common).toContain("`shell.css`");
    expect(common).toContain("`shell.js`");
    const own = demoReadme.slice(demoReadme.indexOf("### 固有部分"), demoReadme.indexOf("## 追随ルール"));
    expect(own).toContain("`app.css`");
    expect(own).toContain("`app.js`");
    const lineWith = name => own.split("\n").find(l => l.includes(name)) || "";
    expect(lineWith("`settings.css`")).toContain("コピー");
    expect(lineWith("`kr-core.js`")).toContain("コピー");
    expect(lineWith("`kr-audio.js`")).toContain("コピー");
  });

  it("DM-G4: 案内セクションの割当表が全10パーツをカバーする（8行・タム行がハイ／フロアを担い、ハイハット（ペダル）・オープンハットを含む）", () => {
    const parts = [...demoHtml.matchAll(/<span class="demo-mapping-part">([^<]*)<\/span>/g)].map(m => m[1]);
    expect(parts).toHaveLength(8);
    expect(parts).toContain("ハイハット（ペダル）");
    expect(parts).toContain("オープンハット");
    expect(parts).toContain("タム");
    // ZONES は10パーツ。表の8行＋「割り当ての無いキーはクロススティック」の説明で全パーツをカバーする
    expect(zonePieces(demoKrCore)).toHaveLength(10);
    for (const part of ["キック（足）", "スネア", "ハイハット", "ライド", "クラッシュ"]) {
      expect(parts).toContain(part);
    }
    expect(demoHtml).toContain("クロススティック");
  });

  it("DM-G5: README に kr.enabled がデモ用キーである旨の記述がある", () => {
    const line = demoReadme.split("\n").find(l => l.includes("kr.enabled"));
    expect(line).toBeDefined();
    expect(line).toContain("デモ用");
  });
});
