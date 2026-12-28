import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const { MESSAGES, SUPPORTED_LOCALES } = require("../frontend/kr-i18n.js");
const design = readFileSync(new URL("../DESIGN.md", import.meta.url), "utf8");
const indexHtml = readFileSync(new URL("../frontend/index.html", import.meta.url), "utf8");
const appWebJs = readFileSync(new URL("../frontend/app-web.js", import.meta.url), "utf8");

// トップページのランディング構成（#33）の担保。モック（承認済み提案）が構成と文言の正本。
describe("ランディング構成（#33）", () => {
  it("セクションがモックの順序で並ぶ（ヘッダ→ヒーロー→デモ→特徴→対象→比較→使い方→FAQ→最終CTA→フッタ）", () => {
    const markers = [
      "<header>",
      'class="hero"',
      'id="demo"',
      'id="features"',
      'id="who"',
      'id="compare"',
      'id="get"',
      'id="faq"',
      'class="final"',
      "<footer>",
    ];
    const pos = markers.map(m => indexHtml.indexOf(m));
    for (const [i, p] of pos.entries()) expect(p, markers[i]).toBeGreaterThan(-1);
    expect(pos).toEqual([...pos].sort((a, b) => a - b));
  });

  it("ヒーローは一言の価値提案を持ち、主CTAは #get（デスクトップ版の入手）へ複数回出る", () => {
    expect(indexHtml).toContain("打つたび、");
    const ctas = [...indexHtml.matchAll(/<a[^>]*href="#get"[^>]*>([^<]*)<\/a>/g)].map(m => m[1]);
    expect(ctas.length).toBeGreaterThanOrEqual(3);
    expect(ctas.some(t => t.includes("デスクトップ版を入手"))).toBe(true);
  });

  it("デモはキット（#kit）と hits/ticker を枠内に持ち、web-note はデモの直下にある", () => {
    const demoAt = indexHtml.indexOf('id="demo"');
    const kitAt = indexHtml.indexOf('id="kit"');
    const noteAt = indexHtml.indexOf('class="web-note"');
    const featuresAt = indexHtml.indexOf('id="features"');
    expect(kitAt).toBeGreaterThan(demoAt);
    expect(indexHtml).toContain('id="count"');
    expect(indexHtml).toContain('id="ticker"');
    expect(noteAt).toBeGreaterThan(kitAt);
    expect(noteAt).toBeLessThan(featuresAt);
  });

  it("設定画面と重複する内容をトップに出さない（割り当て一覧・記号配置説明・ヒント内割り当て説明）", () => {
    // ヘッダの記号・配置説明（旧 .sub）は無い
    expect(indexHtml).not.toContain("実機準拠の配置");
    expect(indexHtml).not.toContain("ドラム譜");
    // 開始ヒント内の割り当て説明は無い（主文だけ）
    expect(indexHtml).not.toContain("スペース=キック");
    expect(indexHtml).not.toContain("hint-sub");
    // ゾーンの割り当てキー一覧は HTML にも生成コードにも無い
    expect(indexHtml).not.toContain('class="keys"');
    expect(appWebJs).not.toContain("z.keys");
    expect(appWebJs).not.toContain("keys");
  });

  it("web-note 本文中のデスクトップ版は辞書のリンク文言で #get へのリンクになる", () => {
    for (const locale of SUPPORTED_LOCALES) {
      const m = MESSAGES[locale];
      expect(typeof m.webNoteLinkText, `${locale}.webNoteLinkText`).toBe("string");
      expect(m.webNoteLinkText.length).toBeGreaterThan(0);
      // リンク化は本文をリンク文言で割る方式なので、本文にリンク文言が含まれていることが前提
      expect(m.webNoteBody, `${locale}.webNoteBody`).toContain(m.webNoteLinkText);
    }
    expect(appWebJs).toContain("webNoteLinkText");
    expect(appWebJs).toContain('link.href = "#get"');
  });

  it("ページはスクロールするランディングであり、旧来の全面固定レイアウト（100vh・overflow hidden）ではない", () => {
    expect(indexHtml).not.toMatch(/html, body \{[^}]*overflow: hidden/);
    expect(indexHtml).not.toContain("height: 100%");
  });

  it("プライバシー文言は無条件の言い切りにせず、ドラムだけのモードへの限定と読み上げへの言及がある（#9）", () => {
    // ヒーローの meta・特徴カード・FAQ の3箇所とも、送信しない／通信しないはドラムだけのモードに限定する
    // meta は末尾の括弧書きまで含めて固定する（読み上げを含むモードでは送信の扱いが異なる旨の言及込み）
    expect(indexHtml).toContain("ドラムだけのモードでは打鍵の内容は保存・送信しません（読み上げを含むモードでは送信の扱いが異なります）");
    expect(indexHtml).toContain("ドラムだけのモードでは、打った内容は保存・送信・記録せず、ネットワーク通信も一切しません");
    // FAQ は保存だけが無条件で、送信・記録はドラムだけのモードへの限定が付く（privacyNote の書き分けに揃える）
    expect(indexHtml).toContain("文字の内容は保存しません。ドラムだけのモードでは、送信・記録もせず、ネットワーク通信もありません");
    // 読み上げを含むモードでは読み上げ文字列が外部へ送られうることへの言及は、特徴カードと FAQ で
    // 同一文のため、ファイル全体の toContain では片方が消えても通ってしまう。前後の文脈を含む
    // 箇所ごとに一意な文字列で固定し、片方だけ消えたら落ちる形にする
    expect(indexHtml).toContain("ネットワーク通信も一切しません。読み上げを含むモードでは、環境により読み上げ文字列が外部へ送られることがあります");
    expect(indexHtml).toContain("ネットワーク通信もありません（読み上げを含むモードでは、環境により読み上げ文字列が外部へ送られることがあります）");
    // DESIGN.md の製品像も実装（ローカル音声が無い環境ではネットワーク音声へ落ちる）より強く言わない
    expect(design).toContain("送られにくくする配慮");
    expect(design).not.toContain("送られないようにする配慮");
  });

  it("DESIGN.md: ランディング構成と「設定画面と重複する内容は置かない」が書いてある", () => {
    expect(design).toContain("ランディングページ");
    expect(design).toContain("設定画面と重複する内容は置かない");
    expect(design).toContain("割り当てキー一覧");
  });
});
