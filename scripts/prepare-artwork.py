"""Render the nabnab mark, canvas points and Windows icons."""
from pathlib import Path
import json
from PIL import Image, ImageDraw

root = Path(__file__).resolve().parent.parent
master_size = 512
render_size = master_size * 3
unit = render_size // 64
silver = "#E9EBEF"

# Two folded planes form the N. The clearance between them survives the 16 px icon.
left_fold = [(8, 17), (20, 8), (40, 23), (40, 34),
             (24, 22), (24, 55), (8, 55)]
right_fold = [(46, 12), (51, 12), (56, 17), (56, 48), (49, 55),
              (41, 55), (28, 45), (28, 34), (44, 46), (44, 14)]


def polygon(draw, coordinates, color):
    draw.polygon([(x * unit, y * unit) for x, y in coordinates], fill=color)


mark = Image.new("RGBA", (render_size, render_size))
draw = ImageDraw.Draw(mark)
polygon(draw, left_fold, silver)
polygon(draw, right_fold, silver)
image = mark.resize((master_size, master_size), Image.Resampling.LANCZOS)
image.save(root / "public/emblem.png", optimize=True)

tile = Image.new("RGBA", mark.size)
draw = ImageDraw.Draw(tile)
draw.rounded_rectangle((24, 24, render_size - 25, render_size - 25),
                       radius=300, fill="#13161B", outline="#383D46", width=8)
tile.alpha_composite(mark)
logo = tile.resize((master_size, master_size), Image.Resampling.LANCZOS)
logo.save(root / "public/logo.png", optimize=True)

alpha = image.getchannel("A")
points = []
for y in range(12, 500, 3):
    for x in range(12, 500, 3):
        a = alpha.getpixel((x, y))
        if a < 140:
            continue
        edge = any(alpha.getpixel((x + dx, y + dy)) < 100 for dx, dy in [(2,0),(-2,0),(0,2),(0,-2)])
        if edge or (x // 3 + y // 3) % 3 == 0:
            points.append([round((x - 256) / 256, 4), round((y - 256) / 256, 4), int(edge)])
(root / "src/emblem-points.json").write_text(json.dumps(points, separators=(",", ":")), encoding="utf-8")
icons = root / "src-tauri/icons"
icons.mkdir(exist_ok=True)
for size in (32, 128):
    logo.resize((size, size), Image.Resampling.LANCZOS).save(icons / f"{size}x{size}.png", optimize=True)
logo.save(icons / "icon.ico", sizes=[(16,16),(24,24),(32,32),(48,48),(64,64),(128,128),(256,256)])
for size in (16, 32, 48, 128):
    logo.resize((size, size), Image.Resampling.LANCZOS).save(root / f"browser-extension/icon-{size}.png", optimize=True)
print(f"Prepared {len(points)} emblem points and Windows icons.")

