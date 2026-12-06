"""Render the nabnab mark, icons and optional GitHub artwork."""
from argparse import ArgumentParser
from pathlib import Path
import json
from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parent.parent
master_size = 512
render_size = master_size * 3
unit = render_size // 64
silver = "#E9EBEF"

# Use the same 3:4 slope on both folds, with a full pixel of clearance at 16 px.
left_fold = [(8, 17), (20, 8), (40, 23), (40, 34),
             (24, 22), (24, 56), (8, 56)]
right_fold = [(48, 12), (51, 12), (56, 17), (56, 48), (48, 56),
              (40, 56), (28, 47), (28, 36), (44, 48), (44, 16)]


def polygon(draw, coordinates, color):
    draw.polygon([(x * unit, y * unit) for x, y in coordinates], fill=color)


def github_cover(mark, height, font_path):
    width = 1280
    poster = Image.new("RGB", (width, height), "#090A0C")
    draw = ImageDraw.Draw(poster)
    for depth in (0, 1, 2):
        x = 746 + 86 * depth
        y = height // 2 - 60 + 56 * depth
        shape = [(x, y), (x + 405, y - 304), (x + 546, y - 198),
                 (x + 546, y + 38), (x + 141, y + 342), (x, y + 236)]
        mask = Image.new("L", poster.size)
        ImageDraw.Draw(mask).polygon(shape, fill=255)
        plane = Image.new("RGB", poster.size)
        lighting = ImageDraw.Draw(plane)
        for row in range(height):
            light = int(10 + 26 * max(0, 1 - abs(row - y + 60) / 220)) + 3 * depth
            lighting.line((0, row, width, row), fill=(light, light + 2, light + 6))
        poster.paste(plane, mask=mask)
        draw.line(shape + [shape[0]], fill="#292D34", width=2)
        draw.line(shape[:2], fill=(75 + 15 * depth, 81 + 15 * depth, 90 + 15 * depth), width=2)

    # Echo Home's character field at the edge of the artwork.
    for y in range(24, height, 12):
        for x in range(696, width, 12):
            if (x + 3 * y) % 29 < 11:
                continue
            level = min(21, (x - 696) // 22)
            red, green, blue = poster.getpixel((x, y))
            draw.point((x, y), fill=(red + level, green + level, blue + level))

    y = (height - 180) // 2
    badge = mark.resize((112, 112), Image.Resampling.LANCZOS)
    poster.paste(badge, (80, y - 14), badge)
    draw.text((212, y + 35), "nabnab", font=ImageFont.truetype(font_path, 88),
              fill=silver, anchor="lm")
    draw.text((94, y + 112), "Download, organize, and play.", font=ImageFont.truetype(font_path, 31),
              fill=silver, anchor="lt")
    regular_font = font_path.with_name("segoeui.ttf")
    draw.text((94, y + 155), "A local workspace for media and documents.",
              font=ImageFont.truetype(regular_font, 24), fill="#AEB4BF", anchor="lt")
    return poster


parser = ArgumentParser(description=__doc__)
parser.add_argument("--brand-font-dir", type=Path, help="Folder with Segoe UI fonts for the GitHub artwork")
args = parser.parse_args()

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
if args.brand_font_dir:
    bold_font = args.brand_font_dir / "segoeuib.ttf"
    github_cover(image, 480, bold_font).save(root / "docs/brand/github-banner.webp", quality=88, method=6)
    github_cover(image, 640, bold_font).save(root / "docs/brand/github-social-preview.jpg", quality=90, optimize=True)
print(f"Prepared {len(points)} emblem points and Windows icons.")

