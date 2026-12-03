"""icon-source.png から Tauri 用アイコン一式を生成する（縮小のみ・拡大しない）。

実行: uv run --with pillow python3 scripts/gen_app_icon.py
"""
from pathlib import Path

from PIL import Image, ImageDraw

ICONS = Path(__file__).resolve().parent.parent / "src-tauri" / "icons"
SRC = ICONS / "icon-source.png"


def down(img, size):
    assert size <= img.width, "拡大は禁止"
    return img.resize((size, size), Image.LANCZOS)


def squircle_mac(src):
    """macOS 用: 824px 角に縮め、角丸(半径22.5%)でマスクして 1024 キャンバスへ。"""
    inner = 824
    art = down(src, inner)
    # マスクは 4 倍で描いて縮小しエッジを滑らかにする
    k = 4
    mask = Image.new("L", (inner * k, inner * k), 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        (0, 0, inner * k - 1, inner * k - 1), radius=int(inner * k * 0.225), fill=255
    )
    mask = mask.resize((inner, inner), Image.LANCZOS)
    art.putalpha(mask)
    canvas = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
    canvas.paste(art, ((1024 - inner) // 2,) * 2, art)
    return canvas


def main():
    src = Image.open(SRC).convert("RGBA")
    full = down(src, 1024)
    full.save(ICONS / "icon.png")
    for name, size in {
        "32x32.png": 32, "128x128.png": 128, "128x128@2x.png": 256,
        "Square30x30Logo.png": 30, "Square44x44Logo.png": 44,
        "Square71x71Logo.png": 71, "Square89x89Logo.png": 89,
        "Square107x107Logo.png": 107, "Square142x142Logo.png": 142,
        "Square150x150Logo.png": 150, "Square284x284Logo.png": 284,
        "Square310x310Logo.png": 310, "StoreLogo.png": 50,
    }.items():
        down(src, size).save(ICONS / name)
    # ICO: 256 から各サイズを縮小して格納
    full.resize((256, 256), Image.LANCZOS).save(
        ICONS / "icon.ico",
        sizes=[(s, s) for s in (16, 24, 32, 48, 64, 128, 256)],
    )
    # ICNS: macOS 用マスク済み 1024 から（ic07〜ic14 を含める）
    squircle_mac(src).save(ICONS / "icon.icns")


if __name__ == "__main__":
    main()
