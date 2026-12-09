#!/usr/bin/env python3
"""Regenerate FC Arena VS Android launcher icons and splash screens
from the current black-and-white logo already in the repo.

Source: public/pwa-1024x1024.png (the current logo, already used by the web app)
Output: android/app/src/main/res/mipmap-*/ic_launcher*.png (15 files)
        android/app/src/main/res/drawable*/splash.png (11 files)

Why this exists: the GitHub App connection cannot upload binary PNG files,
and the GitHub web sign-in path failed, so the 26 replacement PNGs generated
on 2026-11-29 could not be uploaded. Generating them at APK build time from
the logo that is already in the repo needs no sign-in and no binary upload.

Sizing matches the 26 files generated on 2026-11-29 (verified from those
files: launcher logo 87.5% of the icon size, foreground 61.5%, splash
54% of the shorter side), so the APK icon looks the same as the files
already prepared for manual upload.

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
SOURCE = os.path.join(ROOT, "public", "fc_arena_icon.jpg")
RES = os.path.join(ROOT, "android", "app", "src", "main", "res")

# density -> launcher icon size in px
DENSITIES = {
    "mdpi": 48,
    "hdpi": 72,
    "xhdpi": 96,
    "xxhdpi": 144,
    "xxxhdpi": 192,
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
    if not os.path.exists(SOURCE):
        sys.exit(f"Source logo not found: {SOURCE}")
    img = Image.open(SOURCE)
    if img.mode not in ("RGB", "RGBA"):
        img = img.convert("RGBA")
    return img


def fitted(img, target_w):
    """Resize the square source so its width is target_w, keeping aspect."""
    w, h = img.size
    return img.resize((target_w, round(h * target_w / w)), Image.LANCZOS)


def white_background(img):
    """Composite onto white (for launcher icons and splash screens)."""
    if img.mode == "RGBA":
        bg = Image.new("RGBA", img.size, WHITE + (255,))
        return Image.alpha_composite(bg, img).convert("RGB")
    return img.convert("RGB")


def transparent_white(img):
    """Turn near-white background transparent (for adaptive-icon foreground).

    The source logo is black on white; the foreground must be transparent
    outside the logo. If the source already has an alpha channel, keep it.
    """
    img = img.convert("RGBA")
    if img.getchannel("A").getextrema() != (255, 255):
        return img
    px = img.load()
    w, h = img.size
    for y in range(h):
        for x in range(w):
            r, g, b, _a = px[x, y]
            if r > 245 and g > 245 and b > 245:
                px[x, y] = (r, g, b, 0)
    return img


def paste_centred(canvas, logo):
    x = (canvas.size[0] - logo.size[0]) // 2
    y = (canvas.size[1] - logo.size[1]) // 2
    if logo.mode == "RGBA":
        canvas.paste(logo, (x, y), logo)
    else:
        canvas.paste(logo, (x, y))
    return canvas


def main():
    src = load_source()
    written = []

    for density, size in DENSITIES.items():
        folder = os.path.join(RES, f"mipmap-{density}")
        os.makedirs(folder, exist_ok=True)

        # Standard launcher icon: logo on white, 87.5% of the icon size.
        launcher = Image.new("RGB", (size, size), WHITE)
        logo = white_background(fitted(src, round(size * 0.875)))
        paste_centred(launcher, logo)
        launcher.save(os.path.join(folder, "ic_launcher.png"))
        # Round icon: same image (matches the files generated on 2026-11-29).
        launcher.save(os.path.join(folder, "ic_launcher_round.png"))
        written += ["ic_launcher.png", "ic_launcher_round.png"]

        # Adaptive-icon foreground: transparent, logo 61.5% of the icon size.
        fg = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        fg_logo = transparent_white(fitted(src, round(size * 0.615)))
        paste_centred(fg, fg_logo)
        fg.save(os.path.join(folder, "ic_launcher_foreground.png"))
        written.append("ic_launcher_foreground.png")

    for folder, w, h in SPLASHES:
        path = os.path.join(RES, folder)
        os.makedirs(path, exist_ok=True)
        splash = Image.new("RGB", (w, h), WHITE)
        # Logo width 54% of the shorter side, centred.
        logo = white_background(fitted(src, round(min(w, h) * 0.54)))
        paste_centred(splash, logo)
        splash.save(os.path.join(path, "splash.png"))
        written.append("splash.png")

    print(f"Generated {len(written)} files from {SOURCE}")


if __name__ == "__main__":
    main()
