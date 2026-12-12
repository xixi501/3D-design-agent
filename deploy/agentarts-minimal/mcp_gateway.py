"""MCP gateway client for ActiScape tools on Huawei Cloud AgentArts.

Supports Huawei IAM Signature V11 (``V11-HMAC-SHA256`` with HKDF-SHA256 derived
signing key and ``X-Sdk-Content-Sha256: UNSIGNED-PAYLOAD``) with automatic 3-tier
credential resolution:
1. Explicit ``AGENTARTS_MCP_AK`` / ``SK`` (+ ``AGENTARTS_MCP_SECURITY_TOKEN``)
2. Standard SDK ``HUAWEICLOUD_SDK_AK`` / ``SK`` (+ ``HUAWEICLOUD_SDK_SECURITY_TOKEN``)
3. Huawei Cloud Runtime / ECS IAM Agency temporary STS metadata endpoint
   (``DefaultAgentArtsRuntimeAgency``), eliminating static AK/SK residency when
   agency metadata is reachable.
"""

from __future__ import annotations

import asyncio
import hashlib
import hmac
import json
import os
import re
import time
import uuid
from datetime import datetime, timezone
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import ProxyHandler, Request, build_opener, urlopen

DEFAULT_MCP_URL = (
    "https://actiscape-tools-defaultgw-gu2wkyrzha.cn-southwest-2.huaweicloud-agentarts.com/mcp"
)
DEFAULT_MCP_REGION = "cn-southwest-2"
DEFAULT_MCP_SERVICE = "agentarts"
TOOL_SCENE_CHECKS = "actiscape-scene_get_scene_checks"
TOOL_SAFETY_AUDIT = "actiscape-scene_run_safety_audit"
TOOL_NAME = TOOL_SCENE_CHECKS  # Backwards-compatible alias
METADATA_SECURITYKEY_URL = "http://169.254.169.254/openstack/latest/securitykey"

_AGENCY_CACHE: dict[str, str | float | None] = {
    "access": None,
    "secret": None,
    "token": None,
    "expires_at": 0.0,
}


def _hex_sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _infer_region(url: str) -> str:
    explicit = (
        os.environ.get("AGENTARTS_MCP_REGION")
        or os.environ.get("HUAWEICLOUD_REGION")
        or ""
    ).strip()
    if explicit:
        return explicit
    host = urlsplit(url).netloc
    match = re.search(r"\.([a-z]{2}-[a-z0-9-]+-\d+)\.", host)
    return match.group(1) if match else DEFAULT_MCP_REGION


def _canonical_uri(path: str) -> str:
    uri = path or "/"
    if not uri.startswith("/"):
        uri = "/" + uri
    if not uri.endswith("/"):
        uri = uri + "/"
    return uri


def _derive_v11_key(access: str, secret: str, info: str) -> bytes:
    """HKDF-SHA256 derived signing key matching Huawei Cloud DerivationAKSKSigner."""
    prk = hmac.new(
        access.encode("utf-8"), secret.encode("utf-8"), hashlib.sha256
    ).digest()
    okm = hmac.new(
        prk, info.encode("utf-8") + b"\x01", hashlib.sha256
    ).digest()
    return okm.hex().encode("utf-8")


def sign_v11(
    access: str,
    secret: str,
    method: str,
    url: str,
    body: bytes,
    token: str | None = None,
) -> dict[str, str]:
    """Build Huawei IAM V11 (V11-HMAC-SHA256 / HKDF-SHA256) headers for AgentArts MCP."""
    parts = urlsplit(url)
    host = parts.netloc
    uri = _canonical_uri(parts.path or "/")
    query = parts.query or ""
    now = datetime.now(timezone.utc)
    date = now.strftime("%Y%m%dT%H%M%SZ")
    day = now.strftime("%Y%m%d")
    region = _infer_region(url)
    service = (os.environ.get("AGENTARTS_MCP_SERVICE") or DEFAULT_MCP_SERVICE).strip()
    info = f"{day}/{region}/{service}"
    payload_hash = "UNSIGNED-PAYLOAD"

    headers = {
        "accept": "application/json, text/event-stream",
        "content-type": "application/json",
        "host": host,
        "x-sdk-content-sha256": payload_hash,
        "x-sdk-date": date,
    }
    if token:
        headers["x-security-token"] = token
    names = sorted(headers)
    canonical_headers = "".join(f"{name}:{headers[name]}\n" for name in names)
    signed = ";".join(names)
    canonical_request = "\n".join(
        [method.upper(), uri, query, canonical_headers, signed, payload_hash]
    )
    string_to_sign = "\n".join(
        [
            "V11-HMAC-SHA256",
            date,
            info,
            _hex_sha256(canonical_request.encode("utf-8")),
        ]
    )
    signing_key = _derive_v11_key(access, secret, info)
    signature = hmac.new(
        signing_key, string_to_sign.encode("utf-8"), hashlib.sha256
    ).hexdigest()
    out = {
        "Content-Type": "application/json",
        "Accept": "application/json, text/event-stream",
        "X-Sdk-Date": date,
        "X-Sdk-Content-Sha256": payload_hash,
        "Authorization": (
            f"V11-HMAC-SHA256 Credential={access}/{info}, SignedHeaders={signed}, Signature={signature}"
        ),
    }
    if token:
        out["X-Security-Token"] = token
    return out


def _agency_credentials() -> tuple[str, str, str | None]:
    now = time.time()
    if (
        _AGENCY_CACHE["access"]
        and _AGENCY_CACHE["secret"]
        and float(_AGENCY_CACHE["expires_at"] or 0.0) - now > 60.0
    ):
        return (
            str(_AGENCY_CACHE["access"]),
            str(_AGENCY_CACHE["secret"]),
            str(_AGENCY_CACHE["token"]) if _AGENCY_CACHE["token"] else None,
        )
    try:
        opener = build_opener(ProxyHandler({}))
        req = Request(METADATA_SECURITYKEY_URL, method="GET")
        with opener.open(req, timeout=1.5) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        cred = data.get("credential") or data
        ak = str(cred.get("access") or "").strip()
        sk = str(cred.get("secret") or "").strip()
        st = str(cred.get("securitytoken") or "").strip() or None
        exp_str = cred.get("expires_at")
        exp_ts = now + 600.0
        if isinstance(exp_str, str) and exp_str:
            try:
                exp_ts = datetime.fromisoformat(exp_str.replace("Z", "+00:00")).timestamp()
            except Exception:
                pass
        if ak and sk:
            _AGENCY_CACHE.update(access=ak, secret=sk, token=st, expires_at=exp_ts)
            return ak, sk, st
    except Exception:
        pass
    return "", "", None


def _credentials() -> tuple[str, str, str | None]:
    access = (
        os.environ.get("AGENTARTS_MCP_AK")
        or os.environ.get("HUAWEICLOUD_SDK_AK")
        or ""
    ).strip()
    secret = (
        os.environ.get("AGENTARTS_MCP_SK")
        or os.environ.get("HUAWEICLOUD_SDK_SK")
        or ""
    ).strip()
    token = (
        os.environ.get("AGENTARTS_MCP_SECURITY_TOKEN")
        or os.environ.get("HUAWEICLOUD_SDK_SECURITY_TOKEN")
        or None
    )
    if access and secret:
        return access, secret, token
    return _agency_credentials()


def mcp_url() -> str:
    return os.environ.get("AGENTARTS_MCP_URL", DEFAULT_MCP_URL).strip() or DEFAULT_MCP_URL


def _post(url: str, body: bytes, headers: dict[str, str], timeout: float) -> tuple[int, str, str]:
    request = Request(url, data=body, headers=headers, method="POST")
    try:
        with urlopen(request, timeout=timeout) as response:
            ct = response.headers.get("Content-Type", "")
            return response.status, ct, response.read().decode("utf-8", "replace")
    except HTTPError as exc:
        ct = exc.headers.get("Content-Type", "") if exc.headers else ""
        detail = exc.read().decode("utf-8", "replace") if exc.fp else str(exc)
        return exc.code, ct, detail


def _parse_mcp_payload(text: str, content_type: str = "") -> dict:
    raw = (text or "").strip()
    if "text/event-stream" in (content_type or "").lower() or raw.startswith("event:") or raw.startswith("data:"):
        for line in raw.splitlines():
            s = line.strip()
            if s.startswith("data:"):
                candidate = s[5:].strip()
                if candidate:
                    try:
                        return json.loads(candidate)
                    except Exception:
                        continue
        m = re.search(r"\{.*\}", raw, re.DOTALL)
        if m:
            return json.loads(m.group(0))
    return json.loads(raw)


def _extract(payload: dict) -> tuple[dict | None, str | None]:
    result = payload.get("result") or {}
    if result.get("isError"):
        content = result.get("content") or []
        text = " ".join(
            str(item.get("text", "")) for item in content if isinstance(item, dict)
        )
        return None, text or "MCP tool returned isError"
    structured = result.get("structuredContent")
    if isinstance(structured, dict):
        return structured, None
    for item in result.get("content") or []:
        if isinstance(item, dict) and item.get("type") == "text":
            try:
                return json.loads(item["text"]), None
            except Exception:
                return {"text": item.get("text")}, None
    return None, "MCP 响应缺少 structuredContent"


async def call_mcp_tool(
    tool_name: str,
    arguments: dict,
    timeout: float = 45.0,
) -> dict:
    """Generic JSON-RPC tools/call wrapper against the AgentArts MCP gateway."""
    started = time.monotonic()
    request_id = str(uuid.uuid4())
    access, secret, token = await asyncio.to_thread(_credentials)
    if not access or not secret:
        return {
            "ok": False,
            "request_id": request_id,
            "error": "missing_credentials",
            "message": "运行时缺少 IAM 凭据（环境变量或运行时委托均未提供可用 AK/SK）",
            "ms": 0,
        }
    body = json.dumps(
        {
            "jsonrpc": "2.0",
            "id": request_id,
            "method": "tools/call",
            "params": {
                "name": tool_name,
                "arguments": arguments,
            },
        },
        ensure_ascii=False,
    ).encode("utf-8")
    url = mcp_url()
    headers = sign_v11(access, secret, "POST", url, body, token)
    try:
        status, ct, text = await asyncio.to_thread(_post, url, body, headers, timeout)
    except Exception as exc:
        return {
            "ok": False,
            "request_id": request_id,
            "error": "transport_error",
            "message": f"{type(exc).__name__}: {exc}",
            "ms": int((time.monotonic() - started) * 1000),
        }
    ms = int((time.monotonic() - started) * 1000)
    if status != 200:
        return {
            "ok": False,
            "request_id": request_id,
            "error": f"http_{status}",
            "message": text[:300],
            "ms": ms,
        }
    try:
        payload = _parse_mcp_payload(text, ct)
    except Exception as exc:
        return {
            "ok": False,
            "request_id": request_id,
            "error": "bad_json",
            "message": str(exc),
            "ms": ms,
        }
    if payload.get("error"):
        return {
            "ok": False,
            "request_id": request_id,
            "error": "rpc_error",
            "message": json.dumps(payload["error"], ensure_ascii=False)[:300],
            "ms": ms,
        }
    structured, error = _extract(payload)
    if error:
        return {
            "ok": False,
            "request_id": request_id,
            "error": "tool_error",
            "message": error,
            "ms": ms,
        }
    return {
        "ok": True,
        "request_id": request_id,
        "data": structured or {},
        "ms": ms,
    }


async def call_scene_checks(project_id: str, timeout: float = 45.0) -> dict:
    """Call ``actiscape-scene_get_scene_checks`` through the MCP gateway."""
    res = await call_mcp_tool(
        TOOL_SCENE_CHECKS,
        {"path": {"id": project_id}},
        timeout=timeout,
    )
    if not res.get("ok"):
        return res
    structured = res.get("data") or {}
    issues = structured.get("issues") if isinstance(structured, dict) else None
    return {
        "ok": True,
        "request_id": res["request_id"],
        "revision": structured.get("revision") if isinstance(structured, dict) else None,
        "issues": issues if isinstance(issues, list) else [],
        "ms": res["ms"],
    }


async def run_safety_and_geometry_audit(
    project_id: str,
    seismic_intensity: int = 7,
    elderly_wheelchair: bool = True,
    radar_check: bool = True,
    timeout: float = 45.0,
) -> dict:
    """Call ``actiscape-scene_run_safety_audit`` through the Guiyang IAM V11 MCP gateway."""
    res = await call_mcp_tool(
        TOOL_SAFETY_AUDIT,
        {
            "path": {"id": project_id},
            "body": {
                "enabled": True,
                "elderlyWheelchair": elderly_wheelchair,
                "seismicIntensity": seismic_intensity,
                "radarCheck": radar_check,
            },
        },
        timeout=timeout,
    )
    if not res.get("ok"):
        return res
    structured = res.get("data") or {}
    return {
        "ok": True,
        "request_id": res["request_id"],
        "blockingCount": structured.get("blockingCount", 0) if isinstance(structured, dict) else 0,
        "combinedIssues": structured.get("combinedIssues", []) if isinstance(structured, dict) else [],
        "safetyAudit": structured.get("safetyAudit") if isinstance(structured, dict) else None,
        "ms": res["ms"],
    }

