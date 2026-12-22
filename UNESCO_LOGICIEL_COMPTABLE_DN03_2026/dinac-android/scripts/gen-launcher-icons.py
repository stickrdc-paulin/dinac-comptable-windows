"""Génère des icônes launcher DINAC (lisibles dans le tiroir d'apps)."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1] / "android" / "app" / "src" / "main" / "res"
BG = (42, 74, 107, 255)  # --accent web DINAC
FG = (255, 255, 255, 255)
SIZES = {
    "mipmap-mdpi": 48,
    "mipmap-hdpi": 72,
    "mipmap-xhdpi": 96,
    "mipmap-xxhdpi": 144,
    "mipmap-xxxhdpi": 192,
}
FG_SIZES = {
    "mipmap-mdpi": 108,
    "mipmap-hdpi": 162,
    "mipmap-xhdpi": 216,
    "mipmap-xxhdpi": 324,
    "mipmap-xxxhdpi": 432,
}


def load_font(size: int):
    candidates = [
        r"C:\Windows\Fonts\segoeuib.ttf",
        r"C:\Windows\Fonts\arialbd.ttf",
        r"C:\Windows\Fonts\arial.ttf",
    ]
    for p in candidates:
        if Path(p).exists():
            return ImageFont.truetype(p, size=size)
    return ImageFont.load_default()


def make_icon(size: int, rounded: bool = True) -> Image.Image:
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    margin = max(1, size // 16)
    box = [margin, margin, size - margin - 1, size - margin - 1]
    radius = size // 5 if rounded else 0
    draw.rounded_rectangle(box, radius=radius, fill=BG)
    # Marque courte très lisible
    font = load_font(max(14, int(size * 0.28)))
    text = "DINAC"
    bbox = draw.textbbox((0, 0), text, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    x = (size - tw) / 2 - bbox[0]
    y = (size - th) / 2 - bbox[1] - size * 0.02
    draw.text((x, y), text, font=font, fill=FG)
    # Petite barre d'accent
    bar_h = max(2, size // 28)
    bar_w = int(size * 0.42)
    bx = (size - bar_w) // 2
    by = int(size * 0.72)
    draw.rounded_rectangle([bx, by, bx + bar_w, by + bar_h], radius=bar_h // 2, fill=(232, 238, 244, 255))
    return img


def make_foreground(size: int) -> Image.Image:
    """Foreground adaptive (safe zone ~66%)."""
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    font = load_font(max(18, int(size * 0.22)))
    text = "DINAC"
    bbox = draw.textbbox((0, 0), text, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    x = (size - tw) / 2 - bbox[0]
    y = (size - th) / 2 - bbox[1]
    draw.text((x, y), text, font=font, fill=BG)
    return img


def main():
    for folder, size in SIZES.items():
        d = ROOT / folder
        d.mkdir(parents=True, exist_ok=True)
        icon = make_icon(size, rounded=True)
        icon.save(d / "ic_launcher.png")
        icon.save(d / "ic_launcher_round.png")
        print("wrote", d / "ic_launcher.png", size)

    for folder, size in FG_SIZES.items():
        d = ROOT / folder
        d.mkdir(parents=True, exist_ok=True)
        fg = make_foreground(size)
        fg.save(d / "ic_launcher_foreground.png")
        print("wrote", d / "ic_launcher_foreground.png", size)

    # Adaptive background color
    (ROOT / "values" / "ic_launcher_background.xml").write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n'
        "<resources>\n"
        '    <color name="ic_launcher_background">#2A4A6B</color>\n'
        "</resources>\n",
        encoding="utf-8",
    )
    print("OK icons")


if __name__ == "__main__":
    main()
