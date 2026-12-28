/* keyboardrum の言語辞書（設定窓が正本の利用先。トップページの Web 案内 webNote* もここから出す）。
 * 文言の単一の真実はここの MESSAGES。言語を増やすときは MESSAGES と LOCALE_NAMES に
 * 1 言語分を足すだけでよい（キー集合が全言語で一致することはテストで担保する）。
 * 楽器名は zones（パーツ名キー）。KRKit.ZONES.label（kr-kit.js が正本。kr-core は再公開）が
 * 日本語の正本として残り、設定窓の表示はこちらを優先する（Web 版メイン窓は ZONES.label を使う）。
 * 解決の優先順位は兄弟アプリ medroa と同じ考え方:
 *   保存済みの選択 → 自動認識（OS／ブラウザの言語リストの先頭の対応言語） → フォールバック。
 * Tauri の WebView でも navigator.languages は OS の言語設定を反映する。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.KRI18n = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const SUPPORTED_LOCALES = ["ja", "en"];
  const FALLBACK_LOCALE = "en";
  const LANG_KEY = "kr.lang";
  // セレクトに出す言語名は各言語自身の表記（翻訳しない）
  const LOCALE_NAMES = { ja: "日本語", en: "English" };

  const MESSAGES = {
    ja: {
      settings: "設定",
      navBack: "← トップ",
      tabsLabel: "設定のグループ",
      tabKeyboard: "キーボード",
      tabSound: "サウンド",
      keyboardNote: "どのキーがどの楽器に当たっているかの一覧です（割り当ての変更はまだできません）。キーを押す／クリックすると、その音が鳴ります。",
      layoutNote: "キー配列は US 配列の物理キー位置が基準です。図に無いキー（テンキー・JIS 固有キー等）も鳴り、「クロススティック」になります。",
      enabledLabel: "ドラムを鳴らす",
      volumeLabel: "音量",
      grooveLabel: "グルーヴロック（量子化）",
      bpmLabel: "BPM（テンポ）",
      grooveNote: "オンにすると、打鍵が BPM の16分音符のグリッドに吸着して鳴ります。オフでは打った瞬間に鳴ります（生モード）。設定画面のプレビューは常に打った瞬間に鳴ります。",
      outputLabel: "出力モード",
      outputDrum: "ドラム",
      outputSpeech: "読み上げ",
      outputBoth: "ドラム＋読み上げ",
      languageLabel: "言語",
      privacyNote: "打鍵の内容（どの文字を打ったか）は保存しません。ドラムだけのモードでは、押されたキーの位置から音を鳴らすだけで、通信もしません。読み上げを含むモード（読み上げ／ドラム＋読み上げ）ではキーの名前を OS／ブラウザの音声合成に渡して読み上げます。その音声がネットワーク音声の環境では、読み上げ文字列がブラウザから外部へ送られることがあります。",
      pillPaused: "一時停止中",
      pillRunning: "動作中",
      pillPermission: "権限待ち",
      pillPartial: "一部のみ動作",
      pillUnsupported: "動作不可",
      pillError: "エラー",
      pillStarting: "起動中",
      webNoteTitle: "ブラウザで開いています",
      webNoteBody: "このページにフォーカスがある間だけ鳴ります。他のアプリで打っても鳴らすには、デスクトップ版（常駐）を使ってください。",
      webNoteLinkText: "デスクトップ版（常駐）",
      noticePermissionTitle: "権限が必要です（macOS）",
      noticePermissionBody: "システム設定 › プライバシーとセキュリティ › 「入力監視」（と「アクセシビリティ」）で keyboardrum を許可してください。許可すると自動で有効になります。反映されない時は、アプリを一度終了して起動し直してください。",
      noticeWaylandTitle: "Wayland セッションです",
      noticeWaylandBody: "X11 経由（XWayland）で動くアプリでの打鍵しか拾えません。すべてのアプリで鳴らすには、ログイン時に X11 セッションを選んでください。",
      noticeUnsupportedTitle: "キー入力を取得できません",
      noticeUnsupportedBody: "X11 のディスプレイ（DISPLAY）が見つかりません。X11 セッションで起動してください（Wayland のみの環境では動きません）。",
      noticeErrorTitle: "キーフックの開始に失敗しました",
      noticeStartingTitle: "起動中",
      noticeStartingBody: "キー入力の監視を開始しています。",
      zones: {
        hihat: "ハイハット (左手)",
        crash: "クラッシュ",
        snare: "スネア",
        ride: "ライド (右手)",
        tomHi: "ハイタム",
        tomFloor: "フロアタム",
        pedalHat: "ハイハット (足)",
        openhat: "オープンハット",
        rim: "クロススティック",
        kick: "キック (足)",
      },
    },
    en: {
      settings: "Settings",
      navBack: "← Top",
      tabsLabel: "Settings groups",
      tabKeyboard: "Keyboard",
      tabSound: "Sound",
      keyboardNote: "Which key is assigned to which instrument. (Assignments can't be changed yet.) Press a key, or click one, to hear its sound.",
      layoutNote: "Key positions are based on the US layout. Keys not shown in the diagram (numpad, JIS-specific keys, etc.) still play a sound — the cross stick.",
      enabledLabel: "Play drums",
      volumeLabel: "Volume",
      grooveLabel: "Groove lock (quantize)",
      bpmLabel: "BPM (tempo)",
      grooveNote: "When on, each keystroke snaps to a 16th-note grid at the BPM before it sounds. When off, it sounds the moment you press (live mode). Previews on this settings page always sound immediately.",
      outputLabel: "Output mode",
      outputDrum: "Drums",
      outputSpeech: "Speech",
      outputBoth: "Drums + speech",
      languageLabel: "Language",
      privacyNote: "What you type is never saved. In drums-only mode, only the positions of pressed keys are used to play sounds, with no network communication. In modes that include speech (speech / drums + speech), the key name is passed to your OS/browser speech synthesis to be read aloud; if that voice is a network voice, the spoken text may be sent out by the browser.",
      pillPaused: "Paused",
      pillRunning: "Running",
      pillPermission: "Needs permission",
      pillPartial: "Partially working",
      pillUnsupported: "Not working",
      pillError: "Error",
      pillStarting: "Starting",
      webNoteTitle: "Opened in a browser",
      webNoteBody: "Sounds play only while this page is focused. To hear drums while you type in other apps, use the desktop (resident) version.",
      webNoteLinkText: "desktop (resident) version",
      noticePermissionTitle: "Permission required (macOS)",
      noticePermissionBody: "Allow keyboardrum in System Settings › Privacy & Security › “Input Monitoring” (and “Accessibility”). It takes effect automatically once allowed. If nothing changes, quit the app and launch it again.",
      noticeWaylandTitle: "Wayland session",
      noticeWaylandBody: "Only keystrokes in apps running through X11 (XWayland) can be picked up. To play in every app, choose an X11 session when you log in.",
      noticeUnsupportedTitle: "Can't capture key input",
      noticeUnsupportedBody: "No X11 display (DISPLAY) was found. Start the app in an X11 session (it doesn't work in a Wayland-only environment).",
      noticeErrorTitle: "Failed to start the key hook",
      noticeStartingTitle: "Starting",
      noticeStartingBody: "Starting to watch key input.",
      zones: {
        hihat: "Hi-hat (left hand)",
        crash: "Crash",
        snare: "Snare",
        ride: "Ride (right hand)",
        tomHi: "High tom",
        tomFloor: "Floor tom",
        pedalHat: "Hi-hat (pedal)",
        openhat: "Open hi-hat",
        rim: "Cross stick",
        kick: "Kick (pedal)",
      },
    },
  };

  /** 言語タグ（"ja-JP" 等）→ 対応ロケール。主タグだけで判定し、未対応なら null。 */
  function normalizeLocale(tag) {
    if (typeof tag !== "string") return null;
    const primary = tag.trim().toLowerCase().split("-")[0];
    return SUPPORTED_LOCALES.includes(primary) ? primary : null;
  }

  /** 優先順位: 保存済み → 自動認識リストの順 → フォールバック。 */
  function resolveLocale({ saved, languages } = {}) {
    const fromSaved = normalizeLocale(saved);
    if (fromSaved) return fromSaved;
    for (const tag of languages || []) {
      const hit = normalizeLocale(tag);
      if (hit) return hit;
    }
    return FALLBACK_LOCALE;
  }

  function messagesFor(locale) {
    return MESSAGES[locale] || MESSAGES[FALLBACK_LOCALE];
  }

  return { SUPPORTED_LOCALES, FALLBACK_LOCALE, LANG_KEY, LOCALE_NAMES, MESSAGES, normalizeLocale, resolveLocale, messagesFor };
});
