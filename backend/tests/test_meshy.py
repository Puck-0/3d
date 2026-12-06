import asyncio, httpx, pytest
from pathlib import Path
from conftest import png_bytes
from app.providers.base import ImageInput, ProviderError
from app.providers.meshy import MeshyProvider
from app.schemas import GenSettings


def provider(handler):
    p = MeshyProvider()
    p.http = httpx.AsyncClient(transport=httpx.MockTransport(handler), base_url="https://api.meshy.ai")
    return p


def images(tmp_path: Path, views):
    out = []
    for i, v in enumerate(views):
        f = tmp_path / f"{i}.png"; f.write_bytes(png_bytes())
        out.append(ImageInput(f, v, "image/png"))
    return out


def test_single_image_uses_image_to_3d(tmp_path):
    path, body = provider(None).build_payload(images(tmp_path, ["front"]), GenSettings())
    assert path == "/openapi/v2/image-to-3d"
    assert body["image_url"].startswith("data:image/png;base64,") and "image_urls" not in body
    assert body["texture_model"] == "meshy-7" and body["target_formats"] == ["glb"]


def test_multi_image_puts_front_view_first(tmp_path):
    imgs = images(tmp_path, ["back", "front", "left"])
    front_uri = "data:image/png;base64," + __import__("base64").b64encode(imgs[1].path.read_bytes()).decode()
    path, body = provider(None).build_payload(imgs, GenSettings())
    assert path == "/openapi/v2/multi-image-to-3d"
    assert len(body["image_urls"]) == 3 and body["image_urls"][0] == front_uri


@pytest.mark.parametrize("profile,remesh,poly", [("high", False, None), ("balanced", True, 30000), ("realtime", True, 10000)])
def test_quality_profiles_map_to_remesh_settings(tmp_path, profile, remesh, poly):
    _, body = provider(None).build_payload(images(tmp_path, ["front"]), GenSettings(quality_profile=profile))
    assert body["should_remesh"] is remesh and body.get("target_polycount") == poly


def run(coro):
    return asyncio.run(coro)


def test_create_task_returns_id_and_credits(tmp_path):
    p = provider(lambda r: httpx.Response(202, json={"id": "abc", "consumed_credits": 30}))
    created = run(p.create_task(images(tmp_path, ["front"]), GenSettings()))
    assert created.id == "abc" and created.consumed_credits == 30


@pytest.mark.parametrize("status,needle,retryable", [(401, "API key", False), (402, "credits", False), (403, "moderation", False), (429, "rate limit", True), (503, "503", True)])
def test_error_mapping(tmp_path, status, needle, retryable):
    p = provider(lambda r: httpx.Response(status, json={"message": "x"}))
    with pytest.raises(ProviderError) as e:
        run(p.create_task(images(tmp_path, ["front"]), GenSettings()))
    assert needle.lower() in e.value.message.lower() and e.value.retryable is retryable


def test_get_task_parses_success_and_failure():
    ok = {"status": "SUCCEEDED", "progress": 100, "consumed_credits": 30, "task_error": None,
          "output": {"model_urls": {"glb": "https://a/m.glb"}, "thumbnail_url": "https://a/t.png",
                     "texture_urls": [{"base_color": "https://a/c.png", "normal": None}]}}
    st = run(provider(lambda r: httpx.Response(200, json=ok)).get_task("t"))
    assert st.status == "succeeded" and st.model_urls["glb"].endswith(".glb") and st.texture_urls[0]["normal"] is None
    bad = {"status": "FAILED", "progress": 40, "task_error": {"message": "image unusable"}, "output": None}
    st = run(provider(lambda r: httpx.Response(200, json=bad)).get_task("t"))
    assert st.status == "failed" and st.error == "image unusable"


def test_unknown_status_is_treated_as_running():
    st = run(provider(lambda r: httpx.Response(200, json={"status": "SOMETHING_NEW", "progress": 5})).get_task("t"))
    assert st.status == "running"
