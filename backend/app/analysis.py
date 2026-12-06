"""Basic LOCAL image checks (Pillow only). This is NOT AI analysis: it cannot
identify the object, materials or hidden geometry. AI analysis is a later phase."""
import io
from PIL import Image, ImageFilter, ImageStat


def analyze(data: bytes) -> dict:
    img = Image.open(io.BytesIO(data))
    w, h = img.size
    rgb = img.convert("RGB")
    small = rgb.copy()
    small.thumbnail((160, 160))
    pal = small.quantize(colors=5, method=Image.Quantize.MEDIANCUT)
    counts = sorted(pal.getcolors() or [], reverse=True)
    palette = pal.getpalette() or []
    total = sum(c for c, _ in counts) or 1
    colors = []
    for c, idx in counts[:5]:
        r, g, b = palette[idx * 3: idx * 3 + 3]
        colors.append({"hex": f"#{r:02x}{g:02x}{b:02x}", "share": round(c / total, 2)})

    gray = small.convert("L")
    brightness = ImageStat.Stat(gray).mean[0]
    edge_var = ImageStat.Stat(gray.filter(ImageFilter.FIND_EDGES)).var[0]

    warnings = []
    if min(w, h) < 512:
        warnings.append("Low resolution. Use at least 1024 px on the short side for best detail.")
    if brightness < 45:
        warnings.append("Image is very dark. Textures may come out muddy.")
    if brightness > 220:
        warnings.append("Image is very bright. Highlights can bake into the texture.")
    if edge_var < 40:
        warnings.append("Image looks soft or blurry. Retake it with sharper focus.")
    has_alpha = img.mode in ("RGBA", "LA") or "transparency" in img.info
    return {
        "kind": "local-basic",
        "aspect": round(w / h, 2),
        "dominant_colors": colors,
        "brightness": round(brightness),
        "has_transparency": has_alpha,
        "warnings": warnings,
    }
