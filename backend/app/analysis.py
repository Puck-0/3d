"""Basic LOCAL image checks (Pillow only). This is NOT AI analysis: it cannot
identify the object, materials or hidden geometry. AI analysis is a later phase."""
import io
from PIL import Image, ImageFilter, ImageStat


def analyze(data: bytes) -> dict:
    img = Image.open(io.BytesIO(data))
    w, h = img.size
    has_alpha = img.mode in ("RGBA", "LA", "PA") or "transparency" in img.info
    # Transparent pixels are NOT black: judge colors/brightness only on the visible (opaque) pixels.
    rgba = img.convert("RGBA")
    small_rgba = rgba.copy()
    small_rgba.thumbnail((160, 160))
    visible = [p[:3] for p in small_rgba.getdata() if p[3] >= 32]
    if has_alpha and len(visible) >= 16:
        rgb = Image.new("RGB", (len(visible), 1))
        rgb.putdata(visible)
        small = rgb
    else:
        small = img.convert("RGB")
        small.thumbnail((160, 160))
    pal = small.quantize(colors=5, method=Image.Quantize.MEDIANCUT)
    counts = sorted(pal.getcolors() or [], reverse=True)
    palette = pal.getpalette() or []
    total = sum(c for c, _ in counts) or 1
    colors = []
    for c, idx in counts[:5]:
        r, g, b = palette[idx * 3: idx * 3 + 3]
        colors.append({"hex": f"#{r:02x}{g:02x}{b:02x}", "share": round(c / total, 2)})

    brightness = ImageStat.Stat(small.convert("L")).mean[0]
    # Sharpness: composite over mid-gray so a transparent background adds no fake edges or darkness.
    flat = Image.new("RGBA", small_rgba.size, (128, 128, 128, 255))
    flat.alpha_composite(small_rgba)
    edge_var = ImageStat.Stat(flat.convert("L").filter(ImageFilter.FIND_EDGES)).var[0]

    warnings = []
    if min(w, h) < 512:
        warnings.append("Low resolution. Use at least 1024 px on the short side for best detail.")
    if brightness < 45:
        warnings.append("Image is very dark. Textures may come out muddy.")
    if brightness > 220:
        warnings.append("Image is very bright. Highlights can bake into the texture.")
    if edge_var < 40:
        warnings.append("Image looks soft or blurry. Retake it with sharper focus.")
    return {
        "kind": "local-basic",
        "aspect": round(w / h, 2),
        "dominant_colors": colors,
        "brightness": round(brightness),
        "has_transparency": has_alpha,
        "warnings": warnings,
    }
