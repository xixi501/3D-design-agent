"""Full-auto synchronous long-tail 3D asset forge pipeline (Text -> DashScope T2I -> V100 Hunyuan3D-2 -> Node /api/assets).

Triggered ONLY when Asset Curator finds a user-explicitly-named long-tail object
with low/no confidence in the 298-item static catalog. Features:
- Persistent semantic cache lookup in Node `/api/assets` (0.1s hit on repeat concepts)
- DashScope `wanx2.1-t2i-turbo` pure-white studio 3/4 product photo synthesis
- Local Tesla V100 (`:3133`) GLB generation & scale calibration via Node `/api/assets/generate-from-image`
- Continuous SSE progress events via `store.event` so the frontend never drops connection
- Strict safety guardrails: max 2 forged items/task, 180s per-item budget, graceful fallback to catalog key on any failure
"""

from __future__ import annotations

import asyncio
import hashlib
import os
import re
import time
from pathlib import Path
from typing import Any

import httpx

from .catalog_search import search_catalog_semantic

MAX_FORGE_PER_TASK = 2
DEFAULT_FORGE_TIMEOUT_S = 180.0
_DASHSCOPE_T2I_URL = (
    "https://dashscope.aliyuncs.com/api/v1/services/aigc/text2image/image-synthesis"
)
_DASHSCOPE_TASK_URL = "https://dashscope.aliyuncs.com/api/v1/tasks/{task_id}"

_STYLE_VISUAL_HINTS: dict[str, str] = {
    "modern": "modern minimalist matte charcoal and warm walnut aesthetic",
    "luxury": "modern quiet luxury brushed brass and warm stone aesthetic",
    "nordic": "Scandinavian natural light oak and matte cream aesthetic",
    "japanese": "Japanese wabi-sabi natural wood and soft linen aesthetic",
    "cream": "soft warm cream and light oak rounded minimalist aesthetic",
    "chinese": "new Chinese dark walnut and warm ceramic aesthetic",
    "aging_care": "warm natural oak rounded safe ergonomic aesthetic",
}


def _load_dashscope_key() -> str:
    for var in ("ACTISCAPE_VISION_API_KEY", "DASHSCOPE_API_KEY"):
        val = (os.environ.get(var) or "").strip()
        if val:
            return val
    _here = Path(__file__).resolve()
    env_file = (_here.parents[3] if len(_here.parents) > 3 else _here.parents[1]) / ".env"
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8", errors="ignore").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            if k.strip() in ("ACTISCAPE_VISION_API_KEY", "DASHSCOPE_API_KEY"):
                cleaned = v.strip().strip('"').strip("'")
                if cleaned:
                    return cleaned
    return ""


def normalize_concept_name(name: str) -> str:
    return re.sub(r"[\s_\-·•()（）\[\]【】]+", "", (name or "").strip().casefold())


def forge_cache_tag(concept_name: str, category: str = "decor") -> str:
    norm = normalize_concept_name(concept_name)
    digest = hashlib.sha256(f"{norm}|{category.strip().lower()}".encode("utf-8")).hexdigest()[:8]
    return f"[forge:{digest}]"


def _auth_headers() -> dict[str, str]:
    token = (os.environ.get("ACTISCAPE_TOOL_TOKEN") or "").strip()
    return {"Authorization": f"Bearer {token}"} if token else {}


def _extract_assets_list(raw: Any) -> list[dict[str, Any]]:
    if isinstance(raw, list):
        return [a for a in raw if isinstance(a, dict)]
    if isinstance(raw, dict):
        for field in ("assets", "items", "data"):
            val = raw.get(field)
            if isinstance(val, list):
                return [a for a in val if isinstance(a, dict)]
    return []


async def find_cached_forged_asset(
    client: Any,
    concept_name: str,
    category: str = "decor",
) -> dict[str, Any] | None:
    """Check Node `/api/assets` for a previously forged asset matching this normalized concept."""
    try:
        raw = await client.request("/assets")
    except Exception:
        return None
    assets = _extract_assets_list(raw)
    target_norm = normalize_concept_name(concept_name)
    tag = forge_cache_tag(concept_name, category)
    for asset in reversed(assets):
        aid = asset.get("id") or asset.get("assetId")
        if not aid:
            continue
        aname = str(asset.get("name") or "")
        if tag in aname or (target_norm and normalize_concept_name(re.sub(r"\[forge:[0-9a-f]+\]", "", aname)) == target_norm):
            w = float(asset.get("w") or (asset.get("dimensions") or {}).get("w") or 0)
            d = float(asset.get("d") or (asset.get("dimensions") or {}).get("d") or 0)
            h = float(asset.get("h") or (asset.get("dimensions") or {}).get("h") or 0)
            if w > 0 and d > 0 and h > 0:
                return {
                    "assetId": str(aid),
                    "name": concept_name,
                    "w": round(w),
                    "d": round(d),
                    "h": round(h),
                    "cached": True,
                }
    return None


async def generate_studio_reference_image(
    english_visual_prompt: str,
    *,
    style_id: str | None = "modern",
    timeout_s: float = 55.0,
) -> bytes:
    """Call DashScope wanx2.1-t2i-turbo to synthesize a clean white-background 3/4 studio product image."""
    api_key = _load_dashscope_key()
    if not api_key:
        raise RuntimeError("缺少 DashScope 文生图密钥（ACTISCAPE_VISION_API_KEY）")

    style_hint = _STYLE_VISUAL_HINTS.get((style_id or "modern").lower(), _STYLE_VISUAL_HINTS["modern"])
    full_prompt = (
        f"Single isolated {english_visual_prompt.strip()}, {style_hint}, "
        "photorealistic studio product photography for 3D reconstruction, "
        "3/4 front-left isometric angle, pure solid white #FFFFFF background, "
        "soft even lighting, no cast floor shadows, centered with generous white margins, "
        "no text, no watermark, no extra background objects"
    )

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
        "X-DashScope-Async": "enable",
    }
    payload = {
        "model": os.environ.get("ACTISCAPE_T2I_MODEL", "wanx2.1-t2i-turbo"),
        "input": {"prompt": full_prompt},
        "parameters": {"size": "1024*1024", "n": 1},
    }

    deadline = time.monotonic() + timeout_s
    async with httpx.AsyncClient(timeout=30.0) as http:
        submit = await http.post(_DASHSCOPE_T2I_URL, headers=headers, json=payload)
        if not submit.is_success:
            raise RuntimeError(f"DashScope T2I 提交失败 HTTP {submit.status_code}: {submit.text[:240]}")
        submit_body = submit.json()
        task_id = (submit_body.get("output") or {}).get("task_id")
        if not task_id:
            raise RuntimeError(f"DashScope T2I 未返回 task_id: {submit_body}")

        poll_headers = {"Authorization": f"Bearer {api_key}"}
        image_url: str | None = None
        while time.monotonic() < deadline:
            await asyncio.sleep(2.0)
            poll = await http.get(_DASHSCOPE_TASK_URL.format(task_id=task_id), headers=poll_headers)
            if not poll.is_success:
                continue
            out = (poll.json() or {}).get("output") or {}
            status = str(out.get("task_status") or "").upper()
            if status == "SUCCEEDED":
                results = out.get("results") or []
                if results and results[0].get("url"):
                    image_url = str(results[0]["url"])
                    break
                raise RuntimeError(f"DashScope T2I 成功但缺少图片链接: {out}")
            if status in ("FAILED", "CANCELED", "UNKNOWN"):
                raise RuntimeError(f"DashScope T2I 失败 ({status}): {out.get('message') or out}")

        if not image_url:
            raise RuntimeError("DashScope T2I 生成超时")

        img_resp = await http.get(image_url)
        img_resp.raise_for_status()
        return img_resp.content


async def submit_image_to_v100_asset_service(
    service_base_url: str,
    image_bytes: bytes,
    *,
    concept_name: str,
    category: str,
    target_height_mm: int,
    timeout_s: float = 135.0,
    on_poll: Any = None,
) -> dict[str, Any]:
    """Upload the reference studio image to Node `/api/assets/generate-from-image` (backed by V100 `:3133`)."""
    base = service_base_url.rstrip("/")
    tag = forge_cache_tag(concept_name, category)
    stored_name = f"{concept_name} {tag}"
    headers = _auth_headers()
    deadline = time.monotonic() + timeout_s

    async with httpx.AsyncClient(timeout=45.0) as http:
        files = {"file": ("forge_ref.png", image_bytes, "image/png")}
        data = {
            "name": stored_name,
            "category": category or "decor",
            "targetHeightMm": str(max(80, min(2600, int(target_height_mm)))),
        }
        resp = await http.post(
            f"{base}/api/assets/generate-from-image",
            headers=headers,
            files=files,
            data=data,
        )
        if not resp.is_success:
            raise RuntimeError(f"Node 资产服务提交失败 HTTP {resp.status_code}: {resp.text[:240]}")
        body = resp.json()
        job = body.get("job") or {}
        asset = body.get("asset")

        if str(job.get("status") or "").lower() != "succeeded" or not asset:
            job_id = job.get("id")
            if not job_id:
                raise RuntimeError(f"Node 资产服务未返回 job.id: {body}")
            poll_count = 0
            while time.monotonic() < deadline:
                await asyncio.sleep(2.5)
                poll_count += 1
                jr = await http.get(f"{base}/api/assets/jobs/{job_id}", headers=headers)
                if not jr.is_success:
                    continue
                jbody = jr.json()
                jobj = jbody.get("job") or jbody
                st = str(jobj.get("status") or "").lower()
                if poll_count % 4 == 0 and on_poll is not None:
                    on_poll(st, poll_count)
                if st == "succeeded":
                    asset = jbody.get("asset") or jobj.get("asset")
                    asset_id = (asset or {}).get("id") or jobj.get("assetId")
                    if not asset and asset_id:
                        ar = await http.get(f"{base}/api/assets/{asset_id}", headers=headers)
                        if ar.is_success:
                            ab = ar.json()
                            asset = ab.get("asset") or ab
                    break
                if st in ("failed", "error", "cancelled"):
                    raise RuntimeError(f"V100 3D 建模失败: {jobj.get('error') or jobj}")
            else:
                raise RuntimeError("V100 3D 建模超时")

    if not isinstance(asset, dict) or not asset.get("id"):
        raise RuntimeError(f"资产入库完成但缺少有效 asset 对象: {asset}")

    dims = asset.get("dimensions") or {}
    w = float(asset.get("w") or dims.get("w") or 400)
    d = float(asset.get("d") or dims.get("d") or 350)
    h = float(asset.get("h") or dims.get("h") or target_height_mm)
    return {
        "assetId": str(asset["id"]),
        "name": concept_name,
        "w": max(60, min(3500, round(w))),
        "d": max(60, min(3500, round(d))),
        "h": max(50, min(2600, round(h))),
        "cached": False,
    }


async def forge_missing_assets(
    *,
    task: dict[str, Any],
    forge_requests: list[dict[str, Any]],
    catalogue: dict[str, dict[str, Any]],
    client: Any,
    store: Any,
    style_id: str | None = "modern",
    room_type: str | None = None,
    timeout_per_item_s: float = DEFAULT_FORGE_TIMEOUT_S,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Synchronously forge up to MAX_FORGE_PER_TASK missing long-tail 3D assets with cache & graceful fallback.

    Returns `(forged_assets, fallback_supplements)` where:
    - `forged_assets`: list of dicts ready for `scope.allowedAssets` + placement metadata (`placement`, `preferredHostKey`)
    - `fallback_supplements`: list of catalog fallback dicts when forging is skipped/fails
    """
    if not forge_requests:
        return [], []

    task_id = task["id"]
    forged_assets: list[dict[str, Any]] = []
    fallback_supplements: list[dict[str, Any]] = []
    seen_concepts: set[str] = set()

    for raw_req in forge_requests[:MAX_FORGE_PER_TASK]:
        concept = str(raw_req.get("conceptName") or "").strip()
        if not concept:
            continue
        norm = normalize_concept_name(concept)
        if norm in seen_concepts:
            continue
        seen_concepts.add(norm)

        category = str(raw_req.get("category") or "decor").strip()
        placement = "surface" if raw_req.get("placement") == "surface" else "floor"
        preferred_host = raw_req.get("preferredHostKey")
        fallback_key = str(raw_req.get("fallbackCatalogKey") or "tableVase")
        if fallback_key not in catalogue:
            fallback_key = "tableVase" if placement == "surface" else "sideTable"
        target_h = int(raw_req.get("targetHeightMm") or (380 if placement == "surface" else 900))
        eng_prompt = str(raw_req.get("englishVisualPrompt") or concept).strip()

        # Guardrail 1: never waste V100 forging if 298-item catalog ALREADY has a high-confidence match!
        check = search_catalog_semantic(
            concept, catalogue, room_type=room_type, style_id=style_id, limit=1
        )
        if check["matchConfidence"] == "high" and check["bestKey"]:
            store.event(
                task_id,
                "asset_forge_skipped_catalog_hit",
                {"concept": concept, "catalogKey": check["bestKey"]},
            )
            fallback_supplements.append(
                {
                    "key": check["bestKey"],
                    "count": 1,
                    "layer": "L2_core_device",
                    "preferredHostKey": preferred_host,
                    "reason": f"扩展目录已高置信命中「{concept}」，直接使用标准精模",
                }
            )
            continue

        t0 = time.monotonic()
        try:
            # Step 1: Persistent semantic cache check (0.1s hit!)
            cached = await find_cached_forged_asset(client, concept, category)
            if cached:
                store.event(
                    task_id,
                    "asset_forge_cache_hit",
                    {
                        "concept": concept,
                        "assetId": cached["assetId"],
                        "dimensions": {"w": cached["w"], "d": cached["d"], "h": cached["h"]},
                    },
                )
                forged_assets.append(
                    {
                        **cached,
                        "placement": placement,
                        "preferredHostKey": preferred_host,
                        "fallbackCatalogKey": fallback_key,
                    }
                )
                continue

            # Step 2: DashScope T2I white-background studio reference photo
            store.event(
                task_id,
                "asset_forge_progress",
                {
                    "concept": concept,
                    "stage": "generating_reference",
                    "message": f"正在为目录外物件「{concept}」绘制白底棚拍参考图…",
                },
            )
            ref_bytes = await generate_studio_reference_image(
                eng_prompt,
                style_id=style_id,
                timeout_s=min(55.0, timeout_per_item_s * 0.35),
            )

            # Step 3: Local Tesla V100 Hunyuan3D-2 GLB generation + calibration via Node service
            elapsed = time.monotonic() - t0
            rem = max(30.0, timeout_per_item_s - elapsed)
            store.event(
                task_id,
                "asset_forge_progress",
                {
                    "concept": concept,
                    "stage": "generating_3d_model",
                    "message": f"参考图已生成，正在调用本地 V100 实时锻造「{concept}」3D 模型…",
                },
            )

            def _emit_poll(st: str, count: int, _c: str = concept) -> None:
                store.event(
                    task_id,
                    "asset_forge_progress",
                    {
                        "concept": _c,
                        "stage": "generating_3d_model",
                        "status": st,
                        "poll": count,
                        "message": f"V100 正在建模生成「{_c}」GLB（约需 1–1.5 分钟）…",
                    },
                )

            service_base = getattr(client, "base", None) or os.environ.get(
                "ACTISCAPE_SCENE_URL", "http://127.0.0.1:3131"
            )
            forged = await submit_image_to_v100_asset_service(
                service_base,
                ref_bytes,
                concept_name=concept,
                category=category,
                target_height_mm=target_h,
                timeout_s=rem,
                on_poll=_emit_poll,
            )
            store.event(
                task_id,
                "asset_forge_succeeded",
                {
                    "concept": concept,
                    "assetId": forged["assetId"],
                    "elapsedSeconds": round(time.monotonic() - t0, 1),
                    "dimensions": {"w": forged["w"], "d": forged["d"], "h": forged["h"]},
                },
            )
            forged_assets.append(
                {
                    **forged,
                    "placement": placement,
                    "preferredHostKey": preferred_host,
                    "fallbackCatalogKey": fallback_key,
                }
            )
        except Exception as exc:
            store.event(
                task_id,
                "asset_forge_fallback",
                {
                    "concept": concept,
                    "fallbackCatalogKey": fallback_key,
                    "error": str(exc)[:300],
                    "elapsedSeconds": round(time.monotonic() - t0, 1),
                },
            )
            fallback_supplements.append(
                {
                    "key": fallback_key,
                    "count": 1,
                    "layer": "L3_decor",
                    "preferredHostKey": preferred_host,
                    "reason": f"实时锻造「{concept}」降级为目录替代件 {fallback_key}",
                }
            )

    return forged_assets, fallback_supplements
