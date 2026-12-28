import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { SUPPORTED_LOCALES, FALLBACK_LOCALE, LANG_KEY, LOCALE_NAMES, MESSAGES, normalizeLocale, resolveLocale, messagesFor } =
  require("../frontend/kr-i18n.js");
const { ZONES } = require("../frontend/kr-core.js");

const html = readFileSync(new URL("../frontend/settings.html", import.meta.url), "utf8");
const js = readFileSync(new URL("../frontend/app-settings.js", import.meta.url), "utf8");

// テスト ID の接頭辞: L=ロケール解決 / M=辞書の完全性 / W=結線（HTML・JS の静的側面）

describe("ロケール解決（優先順位: 保存済み → 自動認識 → フォールバック）", () => {
  it("L1: 保存済みの選択が自動認識より優先される", () => {
    expect(resolveLocale({ saved: "en", languages: ["ja-JP"] })).toBe("en");
    expect(resolveLocale({ saved: "ja", languages: ["en-US"] })).toBe("ja");
  });

  it("L2: 保存済みが地域タグ付きでも主タグで解決される", () => {
    expect(resolveLocale({ saved: "ja-JP", languages: ["en"] })).toBe("ja");
  });

  it("L3: 保存済みが未対応言語なら自動認識に落ちる", () => {
    expect(resolveLocale({ saved: "fr", languages: ["ja-JP", "en"] })).toBe("ja");
    expect(resolveLocale({ saved: "", languages: ["en-US"] })).toBe("en");
    expect(resolveLocale({ saved: null, languages: ["ja"] })).toBe("ja");
  });

  it("L4: 自動認識はリストの順に最初の対応言語を採る", () => {
    expect(resolveLocale({ saved: null, languages: ["fr-FR", "en-GB", "ja"] })).toBe("en");
    expect(resolveLocale({ saved: null, languages: ["ja-JP"] })).toBe("ja");
    expect(resolveLocale({ saved: null, languages: ["EN-us"] })).toBe("en");
  });

  it("L5: どれも対応しなければフォールバックになる", () => {
    expect(resolveLocale({ saved: null, languages: ["fr", "de-DE"] })).toBe(FALLBACK_LOCALE);
    expect(resolveLocale({ saved: null, languages: [] })).toBe(FALLBACK_LOCALE);
    expect(resolveLocale({})).toBe(FALLBACK_LOCALE);
    expect(resolveLocale()).toBe(FALLBACK_LOCALE);
  });

  it("L6: normalizeLocale は主タグ・大小文字を正規化し、未対応は null", () => {
    expect(normalizeLocale("ja-JP")).toBe("ja");
    expect(normalizeLocale("JA")).toBe("ja");
    expect(normalizeLocale("en_US")).toBeNull(); // 区切りは "-" のみ（navigator のタグ形式）
    expect(normalizeLocale("fr")).toBeNull();
    expect(normalizeLocale("")).toBeNull();
    expect(normalizeLocale(null)).toBeNull();
    expect(normalizeLocale(undefined)).toBeNull();
  });
});

describe("辞書の完全性（言語追加は辞書追加だけで済むことの担保）", () => {
  it("M1: MESSAGES と LOCALE_NAMES のキーは SUPPORTED_LOCALES と一致する", () => {
    expect(Object.keys(MESSAGES).sort()).toEqual([...SUPPORTED_LOCALES].sort());
    expect(Object.keys(LOCALE_NAMES).sort()).toEqual([...SUPPORTED_LOCALES].sort());
    expect(SUPPORTED_LOCALES).toContain(FALLBACK_LOCALE);
  });

  it("M2: 全ロケールでキー集合が完全に一致する（zones を含む）", () => {
    const flat = (obj, prefix = "") =>
      Object.entries(obj).flatMap(([k, v]) =>
        v && typeof v === "object" ? flat(v, `${prefix}${k}.`) : [`${prefix}${k}`]
      ).sort();
    const reference = flat(MESSAGES[SUPPORTED_LOCALES[0]]);
    for (const locale of SUPPORTED_LOCALES) {
      expect(flat(MESSAGES[locale]), `${locale} のキー集合`).toEqual(reference);
    }
  });

  it("M3: 全ての文言が空でない文字列で、zones は ZONES の全パーツを網羅する", () => {
    for (const locale of SUPPORTED_LOCALES) {
      const m = MESSAGES[locale];
      for (const [key, value] of Object.entries(m)) {
        if (key === "zones") continue;
        expect(typeof value, `${locale}.${key}`).toBe("string");
        expect(value.length, `${locale}.${key}`).toBeGreaterThan(0);
      }
      expect(Object.keys(m.zones).sort()).toEqual(Object.keys(ZONES).sort());
      for (const piece of Object.keys(ZONES)) {
        expect(m.zones[piece].length, `${locale}.zones.${piece}`).toBeGreaterThan(0);
      }
    }
  });

  it("M4: ja の zones は ZONES.label（日本語の正本）と一致する", () => {
    for (const [piece, z] of Object.entries(ZONES)) {
      expect(MESSAGES.ja.zones[piece]).toBe(z.label);
    }
  });

  it("M5: ja の主要文言が従来の UI 文言と一致する（移し替え時の脱字・改変の検出）", () => {
    expect(MESSAGES.ja.settings).toBe("設定");
    expect(MESSAGES.ja.tabKeyboard).toBe("キーボード");
    expect(MESSAGES.ja.tabSound).toBe("サウンド");
    expect(MESSAGES.ja.enabledLabel).toBe("ドラムを鳴らす");
    expect(MESSAGES.ja.volumeLabel).toBe("音量");
    expect(MESSAGES.ja.keyboardNote).toContain("割り当ての変更はまだできません");
    expect(MESSAGES.ja.privacyNote).toContain("保存しません");
    expect(MESSAGES.ja.privacyNote).toContain("音声合成に渡して読み上げます");
    expect(MESSAGES.ja.privacyNote).toContain("ネットワーク音声");
    // 読み上げだけでなくドラム＋読み上げ（both）にも同じことが起きると読めること
    expect(MESSAGES.ja.privacyNote).toContain("読み上げを含むモード（読み上げ／ドラム＋読み上げ）");
    expect(MESSAGES.en.privacyNote).toContain("never saved");
    expect(MESSAGES.en.privacyNote).toContain("network voice");
    expect(MESSAGES.en.privacyNote).toContain("modes that include speech (speech / drums + speech)");
    expect(MESSAGES.ja.noticePermissionTitle).toBe("権限が必要です（macOS）");
    expect(MESSAGES.ja.webNoteTitle).toBe("ブラウザで開いています");
    expect(MESSAGES.ja.webNoteBody).toContain("フォーカスがある間だけ鳴ります");
    expect(MESSAGES.ja.webNoteBody).toContain("デスクトップ版（常駐）");
    expect(MESSAGES.ja.pillRunning).toBe("動作中");
    expect(MESSAGES.ja.pillPaused).toBe("一時停止中");
    expect(MESSAGES.ja.pillUnsupported).toBe("動作不可");
  });

  it("M6: messagesFor は未知のロケールでフォールバック辞書を返す", () => {
    expect(messagesFor("fr")).toBe(MESSAGES[FALLBACK_LOCALE]);
    expect(messagesFor("ja")).toBe(MESSAGES.ja);
  });
});

describe("結線（settings.html / app-settings.js）", () => {
  it("W1: kr-i18n.js が app-settings.js より前に読み込まれる", () => {
    expect(html.indexOf('src="kr-i18n.js"')).toBeGreaterThan(-1);
    expect(html.indexOf('src="kr-i18n.js"')).toBeLessThan(html.indexOf('src="app-settings.js"'));
  });

  it("W2: 言語セレクト #lang があり、選択肢は JS が辞書から生成する（静的に埋め込まない）", () => {
    const tag = html.match(/<select[^>]*\bid="lang"[^>]*>/);
    expect(tag).not.toBeNull();
    expect(tag[0]).toContain('data-locale-aria-label-key="languageLabel"');
    expect(html).not.toContain("<option");
    expect(js).toContain("KRI18n.SUPPORTED_LOCALES");
    expect(js).toContain("KRI18n.LOCALE_NAMES");
  });

  it("W3: HTML が使う data-locale-key / data-locale-aria-label-key は全て辞書に存在する", () => {
    const keys = [...html.matchAll(/data-locale-key="([^"]+)"/g)].map(m => m[1]);
    const ariaKeys = [...html.matchAll(/data-locale-aria-label-key="([^"]+)"/g)].map(m => m[1]);
    expect(keys.length).toBeGreaterThan(0);
    for (const key of [...keys, ...ariaKeys]) {
      for (const locale of SUPPORTED_LOCALES) {
        expect(typeof MESSAGES[locale][key], `${locale}.${key}`).toBe("string");
      }
    }
    // 主要な静的文言はキー経由になっていること
    for (const key of ["settings", "tabKeyboard", "tabSound", "keyboardNote", "layoutNote", "enabledLabel", "volumeLabel", "privacyNote"]) {
      expect(keys).toContain(key);
    }
    expect(ariaKeys).toContain("tabsLabel");
    expect(ariaKeys).toContain("languageLabel");
  });

  it("W4: 初期ロケールは保存値＋自動認識で解決し、切替時に kr.lang へ保存する", () => {
    expect(LANG_KEY).toBe("kr.lang");
    expect(js).toContain("const LANG_KEY = KRI18n.LANG_KEY;");
    expect(js).toContain("KRI18n.resolveLocale({");
    expect(js).toContain("localStorage.getItem(LANG_KEY)");
    expect(js).toContain("navigator.languages");
    expect(js).toContain("localStorage.setItem(LANG_KEY, locale)");
  });

  it("W5: 適用は data-locale-key の走査＋動的文言の再構築で行う（medroa と同じ方式）", () => {
    expect(js).toContain('querySelectorAll("[data-locale-key]")');
    expect(js).toContain('querySelectorAll("[data-locale-aria-label-key]")');
    expect(js).toContain("document.documentElement.lang = locale");
    expect(js).toContain("applyLocale();");
  });

  it("W6: 案内・ピルの日本語文言は app-settings.js に直書きされず辞書側にある", () => {
    for (const s of ["権限が必要です（macOS）", "ブラウザで開いています", "このページにフォーカスがある間だけ鳴ります", "キー入力の監視を開始しています"]) {
      expect(js).not.toContain(s);
    }
    expect(js).toContain('t("noticePermissionTitle")');
    expect(js).toContain('t("pillRunning")');
  });

  it("W7: Web 版の説明は設定窓に出さない（案内なし・ピルは運用状態のみ・旧ブラウザ用キーは辞書にも無い）", () => {
    // 設定窓は Web 説明のキー（旧 noticeBrowser / pillBrowser と移設先の webNote）を一切参照しない
    expect(js).not.toContain("pillBrowser");
    expect(js).not.toContain("noticeBrowser");
    expect(js).not.toContain("webNote");
    for (const locale of SUPPORTED_LOCALES) {
      expect(MESSAGES[locale]).not.toHaveProperty("pillBrowser");
      expect(MESSAGES[locale]).not.toHaveProperty("noticeBrowserTitle");
      expect(MESSAGES[locale]).not.toHaveProperty("noticeBrowserBody");
    }
    // render() の Web 分岐は案内を出さず、ピルはローカル版と同じ pillPaused / pillRunning を出す
    const start = js.indexOf("if (!T) {");
    expect(start).toBeGreaterThan(-1);
    const webBranch = js.slice(start, js.indexOf("} else {", start));
    expect(webBranch).not.toContain("appendChild");
    expect(webBranch).toContain('t("pillPaused")');
    expect(webBranch).toContain('t("pillRunning")');
  });
});
