import io
from PIL import Image
from app.analysis import analyze


def png(img):
    b = io.BytesIO(); img.save(b, "PNG"); return b.getvalue()


def test_transparent_background_is_not_counted_as_black():
    img = Image.new("RGBA", (800, 800), (0, 0, 0, 0))            # fully transparent background
    img.paste(Image.new("RGBA", (400, 400), (20, 120, 40, 255)), (200, 200))   # green object
    r = analyze(png(img))
    assert r["has_transparency"] is True
    assert r["dominant_colors"][0]["hex"] != "#000000"
    assert not any("very dark" in w for w in r["warnings"])


def test_opaque_image_still_flagged_when_really_dark():
    r = analyze(png(Image.new("RGB", (800, 800), (5, 5, 5))))
    assert r["has_transparency"] is False
    assert any("very dark" in w for w in r["warnings"])
