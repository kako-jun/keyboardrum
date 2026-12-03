# keyboardrum

Your keyboard zones become a drum kit. As you type — in prose, in code — each key
fires a drum hit, so ordinary typing turns into a beat. Space is the kick (foot),
the left home row is the snare, the right home row is the hi-hat, and so on.

> **keyboard** + **drum**, welded at the shared `d`.

日本語: タイプするたびにドラムが鳴る常駐楽器。キーボードの「手の領域」がドラムキットに
割り当てられていて、普通に文章やコードを打つだけで「どんどんどん」とビートになる。

## いま試す（ビルド不要・ブラウザ）

```sh
npm run dev   # 静的配信。表示される Local / Network の URL をブラウザで開く
```

- ローカルなら `http://localhost:1420`。
- **リモート開発（SSH 等）**なら、表示される **Network** の URL（`http://<dev-host>:1420`）を手元のブラウザで開く。
  Web Audio もキー入力も手元側で動くので、音は手元のスピーカーから鳴る。
- 単に `frontend/index.html` をブラウザで直接開いてもよい（ローカルのみ）。

ブラウザのウィンドウにフォーカスした状態でタイプすると鳴ります（Web 版はフォーカス専用）。設定画面（キー図）は `/settings.html` でブラウザからも見られます。

## 常駐版（デスクトップ・Tauri）

タスクトレイ（macOS はメニューバー）に常駐し、**どのアプリにフォーカスがあっても**打鍵でドラムが鳴ります。
起動時はウィンドウなし。トレイのメニューから「設定を開く」「一時停止／再開」「終了」。

```sh
npm install
npm run tauri:dev     # 開発起動
npm run tauri:build   # 配布用ビルド
```

- **設定窓**：キーボードを図示し、どのキーがどの楽器に当たっているかを色分けで表示（凡例つき）。キーを押す／クリックするとその音が鳴ります。音量とオンオフ（一時停止と連動）。割り当ての変更はまだできません（表示のみ）。
- アプリアイコンは `src-tauri/icons/`（原画 `icon-source.png` と出典は同 README）。再生成は `uv run --with pillow python3 scripts/gen_app_icon.py`。

### プライバシー

**打鍵の内容（何を打ったか）は保存も送信もしません。** 取り出すのは「どのキー位置が押された／離された」だけで、
それを使って音を鳴らし、設定窓のキー図を光らせるだけです。ログにも残さず、ネットワーク通信は一切しません。

### OS ごとの権限・制約

| OS | 必要なこと・制約 |
| --- | --- |
| **macOS** | 初回に「入力監視」（環境によっては「アクセシビリティ」）の許可が必要。システム設定 › プライバシーとセキュリティ で keyboardrum を許可。許可が無い間は設定窓に案内を出し続け、許可されると自動で有効になる（反映されなければ再起動）。 |
| **Windows** | キー入力を拾うために低レベルフックを使うため、一部のウイルス対策ソフトが警告・誤検知することがある（打鍵は保存・送信しない）。 |
| **Linux** | **X11 セッション**が前提（XRecord）。Wayland ではセキュリティ上すべてのキーを拾えず、XWayland で動くアプリの打鍵しか鳴らない（設定窓に警告を出す）。X11 のディスプレイが無い環境では動かない。 |

- キー配列：設定窓の図は **US 配列の物理キー位置**が基準です。JIS 固有キー（¥・ろ・変換 等）やテンキーは図に出ませんが、押せば「クロススティック」で鳴ります。
- トレイが表示されない Linux デスクトップ（GNOME 等）では、AppIndicator 拡張が必要な場合があります。

### テスト・CI

```sh
npm run lint && npm test              # JS: eslint / vitest（キー割り当て・発音フィルタ・キー図）
cd src-tauri && cargo clippy && cargo test   # Rust: キー変換表 ほか
```

CI（`.github/workflows/ci.yml`）は ubuntu / macOS / Windows で `cargo check`・clippy・test と、JS の lint・test を回します。

## 領域マッピング（実機ドラムキット準拠）

記号はドラム譜の慣習（● 打面 / × シンバル・ハット / ○ オープンハット / ⊗ クロススティック）。
実機どおり **ハイハット=左・ライド=右**。**どの物理キーも鳴る**（未マップは ⊗ にフォールバック）。

| 実機の位置 | パーツ | 記号 | キー |
|---|---|---|---|
| 足 | キック | ● | `Space` |
| 左ホーム | スネア | ● | `A S D F G` |
| 左上 | ハイハット（左手） | × | `Q W E R T` |
| 左端・足 | ハイハット（ペダル） | × | `Tab Caps LShift LCtrl LAlt LWin` |
| 左下 | ハイタム | ● | `Z X C V B` `↑` |
| 右ホーム | ライド（右手） | × | `H J K L ;` |
| 右下 | フロアタム | ● | `N M , . /` `↓` |
| 右端 | オープンハット | ○ | `[ ] \ '` |
| 右上・数字・Esc・F行・端 | クラッシュ | × | `Y U I O P` `Enter` `1`–`0` `Esc` `F1`–`F12` `RShift/RCtrl/RAlt` |
| ナビ | クロススティック | ⊗ | `Delete Home End PgUp PgDn ← →` |

## 発音ロジック

- **異なるパーツの同時押し → 両方鳴る**（ポリフォニック）
- **同一パーツに当たるキーを2つ同時 → 1回だけ**（同一パーツの合流, ~14ms 窓）
- **長押しのオートリピートは無視**（1押下＝1打）

## いまの状態

- 音は**手続き合成（Web Audio）の仮ドラム**。ライセンス無縁で即発音するため。
  本命は**生ドラム（AVL Drumkits 等のアコースティック・サンプル）＋ラウンドロビン**に差し替え。
- **Web 版はフォーカス専用**、**常駐版**（上記）はグローバルキーフックで全アプリで鳴る（第1段）。
  Web 版・常駐版は同じ `frontend/` と同じ割り当て表（`kr-core.js` の `ZONES`）を使う。

詳細仕様は [DESIGN.md](./DESIGN.md)。
