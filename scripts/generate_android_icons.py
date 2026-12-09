#!/usr/bin/env python3
"""Regenerate FC Arena VS Android launcher icons and splash screens
from the high-resolution lossless logo already in the repo.

Source: public/pwa-1024x1024.png (1024x1024 lossless PNG)
Output: android/app/src/main/res/mipmap-*/ic_launcher*.png (15 files)
        android/app/src/main/res/drawable*/splash.png (11 files)

Run from the repo root, after `npx cap sync android` and before the
Gradle build, e.g. in .github/workflows/build-apk.yml:

    python3 -m pip install --break-system-packages Pillow
    python3 scripts/generate_android_icons.py

Requires: Pillow (pip install Pillow)
"""
import os
import sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOURCE = os.path.join(ROOT, "public", "pwa-1024x1024.png")
FALLBACK_SOURCE = os.path.join(ROOT, "public", "fc_arena_icon.jpg")
RES = os.path.join(ROOT, "android", "app", "src", "main", "res")

# density -> legacy launcher icon size in px (48dp)
LAUNCHER_SIZES = {
    "mdpi": 48,
    "hdpi": 72,
    "xhdpi": 96,
    "xxhdpi": 144,
    "xxxhdpi": 192,
}

# density -> adaptive foreground size in px (108dp)
ADAPTIVE_SIZES = {
    "mdpi": 108,
    "hdpi": 162,
    "xhdpi": 216,
    "xxhdpi": 324,
    "xxxhdpi": 432,
}

# (folder, width, height) for splash screens
SPLASHES = [
    ("drawable", 480, 320),
    ("drawable-land-mdpi", 480, 320),
    ("drawable-land-hdpi", 800, 480),
    ("drawable-land-xhdpi", 1280, 720),
    ("drawable-land-xxhdpi", 1600, 960),
    ("drawable-land-xxxhdpi", 1920, 1280),
    ("drawable-port-mdpi", 320, 480),
    ("drawable-port-hdpi", 480, 800),
    ("drawable-port-xhdpi", 720, 1280),
    ("drawable-port-xxhdpi", 960, 1600),
    ("drawable-port-xxxhdpi", 1280, 1920),
]

WHITE = (255, 255, 255)


def load_source():
    path = SOURCE if os.path.exists(SOURCE) else FALLBACK_SOURCE
    if not os.path.exists(path):
        sys.exit(f"Source logo not found: {SOURCE}")
    img = Image.open(path)
    if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
        rgba = img.convert("RGBA")
        bg = Image.new("RGBA", rgba.size, WHITE + (255,))
        return Image.alpha_composite(bg, rgba).convert("RGB"), path
    return img.convert("RGB"), path


def extract_crisp_logo(img):
    """Convert black-on-white logo into a tight-cropped anti-aliased RGBA asset."""
    gray = img.convert("L")
    alpha = gray.point(
        lambda v: 0 if v >= 250 else (255 if v <= 15 else round((250 - v) * 255 / 235))
    )
    bbox = alpha.getbbox()
    if bbox:
        alpha = alpha.crop(bbox)
    black = Image.new("L", alpha.size, 0)
    return Image.merge("RGBA", (black, black, black, alpha))


def fitted(img, target_w):
    """Resize logo so its width is target_w, keeping aspect ratio with Lanczos."""
    w, h = img.size
    target_h = max(1, round(h * target_w / w))
    return img.resize((target_w, target_h), Image.LANCZOS)


def paste_centred_on_white(canvas, logo):
    x = (canvas.size[0] - logo.size[0]) // 2
    y = (canvas.size[1] - logo.size[1]) // 2
    canvas.paste(logo, (x, y), logo)
    return canvas


def main():
    raw_img, src_path = load_source()
    logo = extract_crisp_logo(raw_img)
    written = []

    for density, size in LAUNCHER_SIZES.items():
        folder = os.path.join(RES, f"mipmap-{density}")
        os.makedirs(folder, exist_ok=True)

        # Standard & round launcher icon (48dp): tight-cropped logo at 78% width.
        launcher = Image.new("RGB", (size, size), WHITE)
        paste_centred_on_white(launcher, fitted(logo, round(size * 0.78)))
        launcher.save(os.path.join(folder, "ic_launcher.png"), optimize=True)
        launcher.save(os.path.join(folder, "ic_launcher_round.png"), optimize=True)
        written += ["ic_launcher.png", "ic_launcher_round.png"]

        # Adaptive-icon foreground (108dp): logo at 54% width (fits inside 66dp safe zone).
        fg_size = ADAPTIVE_SIZES[density]
        fg = Image.new("RGBA", (fg_size, fg_size), (0, 0, 0, 0))
        fg_logo = fitted(logo, round(fg_size * 0.54))
        x = (fg_size - fg_logo.size[0]) // 2
        y = (fg_size - fg_logo.size[1]) // 2
        fg.paste(fg_logo, (x, y))
        fg.save(os.path.join(folder, "ic_launcher_foreground.png"), optimize=True)
        written.append("ic_launcher_foreground.png")

    for folder, w, h in SPLASHES:
        path = os.path.join(RES, folder)
        os.makedirs(path, exist_ok=True)
        splash = Image.new("RGB", (w, h), WHITE)
        paste_centred_on_white(splash, fitted(logo, round(min(w, h) * 0.48)))
        splash.save(os.path.join(path, "splash.png"), optimize=True)
        written.append("splash.png")

    print(f"Generated {len(written)} crisp icon/splash files from {src_path}")


if __name__ == "__main__":
    main()
