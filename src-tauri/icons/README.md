# アプリアイコン

`icon-source.png`（1254x1254）が原画。他は `scripts/gen_app_icon.py` が原画から縮小のみで生成した派生物（手編集しない）。

再生成: `uv run --with pillow python3 scripts/gen_app_icon.py`

## 原画の出典

imagegen（gpt-image-2, quality high, 1024x1024 を指定したが、ツールの出力は 1254x1254 RGB）で生成した絵を採用。生成プロンプト本体:

```text
App icon artwork for a typing-drum app, square 1024x1024. Photorealistic product-photography render, dark charcoal-navy background with soft studio lighting and a subtle reflection on the surface. Subject: one single mechanical keyboard keycap that is ALSO a drum: its top surface is a real drum head (taut cream-white drumhead with a polished chrome rim hoop and small chrome tension lugs around it), and the keycap's side walls form the drum shell in GLOSSY DEEP RED LACQUER (metallic red sparkle finish). Two realistic natural-wood drumsticks CROSSED in an X lying across the top of the drumhead, exactly like crossed sticks resting on a drum, the bead tips visible near the lower part of the head. Camera: slightly raised three-quarter front view, looking down at about 35 degrees. The keycap shell is a nearly straight-walled drum shell that is only slightly wider at the base than at the head (like a real keycap), seen with the near side lower in the frame. CRITICAL PERSPECTIVE RULE: use correct, natural linear perspective - parts that are farther from the camera (the top of the image / the back edge) must look NARROWER and smaller than parts nearer to the camera (the bottom of the image / the front edge). The overall silhouette must be symmetric and must NEVER widen toward the top or back; the back edge of the drum must not appear wider than the front edge. The circular drumhead is a clean ellipse (wider than tall) with the far half of the rim slightly smaller in apparent scale than the near half. Only ONE keycap, no keyboard, no cymbal, no text, no letters on the key, no border, no frame. The subject is centered and fills about 78 percent of the width with about 11 percent empty margin on every side.
```
