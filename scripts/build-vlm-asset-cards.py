#!/usr/bin/env python3
"""Render studio 2-view cards for every vetted GLB in manifest.json using Playwright + Three.js,
inspect each asset with DashScope VLM (qwen3-vl-plus) to generate structured Asset Card V2 metadata
(aestheticScore, materialFamily, tone, dominantHex, styleTags, visualSummary), write back into
manifest.json, and save an audit contact sheet to /tmp/hero-catalog-audit-v2.jpg."""
import base64
import io
import json
import os
import subprocess
import sys
import threading
import time
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

REPO = Path("/workspace/actiscape-data/3D-design-agent")
HERO_DIR = REPO / "apps" / "editor" / "public" / "hero-assets"
MANIFEST_PATH = HERO_DIR / "manifest.json"
RENDER_DIR = Path("/tmp/hero-cards-v2")
RENDER_DIR.mkdir(parents=True, exist_ok=True)


def load_env() -> dict[str, str]:
    env = dict(os.environ)
    env_file = REPO / ".env"
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8", errors="ignore").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            env.setdefault(k.strip(), v.strip().strip('"').strip("'"))
    return env


ENV = load_env()
DASHSCOPE_KEY = (
    ENV.get("ACTISCAPE_VISION_API_KEY")
    or ENV.get("DASHSCOPE_API_KEY")
    or ENV.get("OPENAI_API_KEY")
    or ""
)
DASHSCOPE_BASE = (
    ENV.get("ACTISCAPE_VISION_BASE_URL")
    or ENV.get("DASHSCOPE_BASE_URL")
    or ENV.get("OPENAI_BASE_URL")
    or "https://dashscope.aliyuncs.com/compatible-mode/v1"
).rstrip("/")
VLM_MODEL = ENV.get("ACTISCAPE_VISION_MODEL") or ENV.get("VISION_MODEL") or "qwen3-vl-plus"
CHROME_PATH = ENV.get("CHROME_PATH") or "/usr/bin/google-chrome"

# Fallback deterministic metadata (only used if a VLM call fails)
FALLBACK_CARDS = {
    "modern-sofa-01": {"aestheticScore": 9.3, "materialFamily": "boucle_cream", "tone": "light", "dominantHex": "#e6dfd5", "styleTags": ["modern", "luxury", "cream", "nordic", "japanese"], "visualSummary": "现代意式奶杏色软包三人直排沙发，坐感饱满柔和"},
    "sofa-03": {"aestheticScore": 8.4, "materialFamily": "warm_gray_fabric", "tone": "medium", "dominantHex": "#7a7c80", "styleTags": ["modern", "luxury", "nordic"], "visualSummary": "现代浅暖灰布艺直排三人沙发，线条利落简约"},
    "armchair-02": {"aestheticScore": 8.6, "materialFamily": "light_oak", "tone": "light", "dominantHex": "#cbb597", "styleTags": ["nordic", "japanese", "cream"], "visualSummary": "北欧现代浅木架单人休闲椅，简洁通透"},
    "armchair-03": {"aestheticScore": 9.0, "materialFamily": "walnut", "tone": "medium", "dominantHex": "#8a6246", "styleTags": ["modern", "luxury", "nordic", "cream", "japanese"], "visualSummary": "中古轻奢胡桃木拼皮/织物休闲单椅，造型优雅"},
    "modern-chair-01": {"aestheticScore": 9.1, "materialFamily": "warm_gray_fabric", "tone": "light", "dominantHex": "#d8cfc2", "styleTags": ["modern", "luxury", "cream"], "visualSummary": "现代意式米灰软包弧背轻奢餐椅，细腿优雅"},
    "chair-02": {"aestheticScore": 8.7, "materialFamily": "light_oak", "tone": "light", "dominantHex": "#c9a87c", "styleTags": ["nordic", "japanese", "modern", "cream"], "visualSummary": "北欧温润原木实木餐椅，清朗耐看"},
    "modern-coffee-table-04": {"aestheticScore": 9.2, "materialFamily": "light_oak", "tone": "light", "dominantHex": "#cfb088", "styleTags": ["nordic", "japanese", "cream", "modern"], "visualSummary": "北欧现代浅橡木格栅双层拼奶白岩板长茶几"},
    "coffee-table-02": {"aestheticScore": 8.8, "materialFamily": "walnut", "tone": "medium", "dominantHex": "#7e5d43", "styleTags": ["modern", "luxury", "cream", "nordic", "japanese"], "visualSummary": "现代胡桃木低矮极简长方茶几，比例舒展"},
    "coffee-table-03": {"aestheticScore": 8.5, "materialFamily": "dark_metal", "tone": "medium", "dominantHex": "#5a5650", "styleTags": ["modern", "luxury"], "visualSummary": "现代极简轻奢金属架双层方茶几"},
    "coffee-table-round-01": {"aestheticScore": 9.0, "materialFamily": "light_oak", "tone": "light", "dominantHex": "#cfb38d", "styleTags": ["modern", "luxury", "nordic", "cream", "japanese"], "visualSummary": "现代温润圆角原木圆形茶几，适合奶油与北欧客厅"},
    "modern-dining-table-01": {"aestheticScore": 9.2, "materialFamily": "warm_stone", "tone": "light", "dominantHex": "#e6e1d9", "styleTags": ["modern", "luxury", "cream"], "visualSummary": "现代意式暖白岩板长餐桌，搭配几何建筑感底座"},
    "dining-table-02": {"aestheticScore": 8.6, "materialFamily": "light_oak", "tone": "light", "dominantHex": "#c7a67d", "styleTags": ["nordic", "japanese", "modern", "cream"], "visualSummary": "北欧原木极简实木长餐桌，自然百搭"},
    "modern-tv-cabinet-01": {"aestheticScore": 9.3, "materialFamily": "walnut", "tone": "medium", "dominantHex": "#7c5c42", "styleTags": ["modern", "luxury", "cream", "nordic", "japanese"], "visualSummary": "意式极简胡桃木竖纹格栅拼暖白岩板落地电视柜"},
    "modern-desk-01": {"aestheticScore": 9.1, "materialFamily": "light_oak", "tone": "light", "dominantHex": "#d2b48c", "styleTags": ["modern", "luxury", "nordic", "japanese", "cream"], "visualSummary": "北欧极简浅橡木拼哑光暖白双抽书桌，圆润边角"},
    "modern-bookshelf-01": {"aestheticScore": 9.1, "materialFamily": "light_oak", "tone": "light", "dominantHex": "#caa980", "styleTags": ["modern", "luxury", "nordic", "japanese", "cream"], "visualSummary": "现代极简原木三层开放架配暖杏封闭底柜书柜"},
    "modern-nightstand-01": {"aestheticScore": 9.1, "materialFamily": "light_oak", "tone": "light", "dominantHex": "#cfb18a", "styleTags": ["modern", "luxury", "nordic", "japanese", "cream"], "visualSummary": "意式原木配哑光暖白双抽床头柜，防掉落微围边"},
    "modern-bed-01": {"aestheticScore": 9.3, "materialFamily": "warm_gray_fabric", "tone": "light", "dominantHex": "#dfd9d0", "styleTags": ["modern", "luxury", "cream"], "visualSummary": "现代意式宽软包靠背双人床，配暖白素色床品"},
    "modern-bed-02": {"aestheticScore": 9.3, "materialFamily": "light_oak", "tone": "light", "dominantHex": "#d4b790", "styleTags": ["nordic", "japanese", "cream"], "visualSummary": "北欧原木竖格栅靠背实木双人床，配燕麦色棉麻床品"},
    "cabinet-01": {"aestheticScore": 8.9, "materialFamily": "walnut", "tone": "medium", "dominantHex": "#8a6748", "styleTags": ["modern", "luxury", "nordic", "japanese", "cream"], "visualSummary": "现代实木双门储物餐边柜，比例规整温润"},
    "side-table-01": {"aestheticScore": 8.4, "materialFamily": "light_oak", "tone": "medium", "dominantHex": "#b4916c", "styleTags": ["modern", "nordic", "japanese", "cream"], "visualSummary": "简约木质圆形边几"},
    "plant-01": {"aestheticScore": 8.8, "materialFamily": "foliage", "tone": "medium", "dominantHex": "#4d6b47", "styleTags": ["modern", "luxury", "nordic", "japanese", "cream", "chinese"], "visualSummary": "现代室内绿植盆栽，为空间增添自然生机"},
    "plant-02": {"aestheticScore": 8.8, "materialFamily": "foliage", "tone": "medium", "dominantHex": "#45643f", "styleTags": ["modern", "luxury", "nordic", "japanese", "cream", "chinese"], "visualSummary": "高挑观叶落地室内绿植"},
    "desk-lamp-01": {"aestheticScore": 8.5, "materialFamily": "dark_metal", "tone": "medium", "dominantHex": "#404347", "styleTags": ["modern", "luxury", "nordic"], "visualSummary": "极简摇臂金属工作台灯"},
    "ceiling-lamp-01": {"aestheticScore": 8.8, "materialFamily": "matte_lacquer", "tone": "light", "dominantHex": "#ebe6dd", "styleTags": ["modern", "luxury", "nordic", "cream", "japanese"], "visualSummary": "现代极简柔光吸顶灯"},
    "chandelier-01": {"aestheticScore": 9.0, "materialFamily": "brass", "tone": "medium", "dominantHex": "#c2a266", "styleTags": ["modern", "luxury", "cream"], "visualSummary": "现代轻奢黄铜多头艺术主吊灯"},
    "wall-art-01": {"aestheticScore": 8.7, "materialFamily": "matte_lacquer", "tone": "light", "dominantHex": "#dcd6cc", "styleTags": ["modern", "luxury", "nordic", "cream", "japanese"], "visualSummary": "极简细框现代艺术装饰挂画"},
    "wall-art-02": {"aestheticScore": 8.7, "materialFamily": "matte_lacquer", "tone": "light", "dominantHex": "#d8d1c5", "styleTags": ["modern", "luxury", "nordic", "cream", "japanese"], "visualSummary": "暖色调极简边框装饰挂画"},
    "vase-01": {"aestheticScore": 8.9, "materialFamily": "ceramic", "tone": "light", "dominantHex": "#d8d1c7", "styleTags": ["modern", "luxury", "nordic", "cream", "japanese", "chinese"], "visualSummary": "现代极简哑光陶瓷摆件花瓶"},
    "chinese-sofa-01": {"aestheticScore": 8.8, "materialFamily": "chinese_rosewood", "tone": "dark", "dominantHex": "#5c3b28", "styleTags": ["chinese"], "visualSummary": "新中式红木框架软垫三人沙发"},
    "chinese-armchair-01": {"aestheticScore": 8.8, "materialFamily": "chinese_rosewood", "tone": "dark", "dominantHex": "#5a3a27", "styleTags": ["chinese"], "visualSummary": "新中式圈椅造型实木扶手椅"},
    "chinese-table-01": {"aestheticScore": 8.8, "materialFamily": "chinese_rosewood", "tone": "dark", "dominantHex": "#583926", "styleTags": ["chinese"], "visualSummary": "新中式禅意实木茶台"},
    "chinese-cabinet-01": {"aestheticScore": 8.9, "materialFamily": "chinese_rosewood", "tone": "dark", "dominantHex": "#5a3825", "styleTags": ["chinese"], "visualSummary": "新中式胡桃/红木格栅博古储物柜"},
    "wheelchair-01": {"aestheticScore": 8.5, "materialFamily": "dark_metal", "tone": "medium", "dominantHex": "#4d5258", "styleTags": ["nordic", "modern"], "visualSummary": "适老康养无障碍演练标准轮椅"},
}

HTML_STUDIO = """<!doctype html>
<html>
<head><meta charset="utf-8"><style>html,body{margin:0;background:#efede9;overflow:hidden;}</style></head>
<body>
<canvas id="c" width="512" height="256"></canvas>
<script type="importmap">
{
  "imports": {
    "three": "/node_modules/three/build/three.module.js",
    "three/addons/": "/node_modules/three/examples/jsm/"
  }
}
</script>
<script type="module">
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const canvas = document.getElementById("c");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setSize(512, 256, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

const scene = new THREE.Scene();
scene.background = new THREE.Color("#efede9");
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
scene.add(new THREE.HemisphereLight("#fffaf2", "#8a8278", 0.7));
const key = new THREE.DirectionalLight("#fff5e6", 2.1);
key.position.set(3, 5, 4);
scene.add(key);

const cam = new THREE.PerspectiveCamera(36, 1, 0.05, 50);
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
let current = null;

window.renderHeroAsset = async (entry) => {
  if (current) { scene.remove(current); current = null; }
  const gltf = await loader.loadAsync("/apps/editor/public" + entry.file);
  const inner = gltf.scene;
  if (entry.yawOffsetDeg) {
    inner.rotation.y = THREE.MathUtils.degToRad(entry.yawOffsetDeg);
    inner.updateMatrixWorld(true);
  }
  const group = new THREE.Group();
  group.add(inner);
  const box = new THREE.Box3().setFromObject(group);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z, 1e-4);
  inner.position.sub(center);
  group.scale.setScalar(1.35 / maxDim);
  scene.add(group);
  current = group;

  renderer.setScissorTest(true);
  // Left half: Front 3/4 catalog angle
  renderer.setViewport(0, 0, 256, 256);
  renderer.setScissor(0, 0, 256, 256);
  cam.position.set(1.55, 1.05, 2.15);
  cam.lookAt(0, 0, 0);
  renderer.render(scene, cam);

  // Right half: Side/Top 3/4 angle
  renderer.setViewport(256, 0, 256, 256);
  renderer.setScissor(256, 0, 256, 256);
  cam.position.set(-1.9, 1.55, 1.45);
  cam.lookAt(0, 0, 0);
  renderer.render(scene, cam);
  renderer.setScissorTest(false);
  return canvas.toDataURL("image/jpeg", 0.88);
};
window.__STUDIO_READY = true;
</script>
</body>
</html>
"""


def call_vlm(entry: dict, jpg_bytes: bytes) -> dict | None:
    if not DASHSCOPE_KEY:
        return None
    b64 = base64.b64encode(jpg_bytes).decode("ascii")
    prompt = (
        f"你是一位资深室内软装美学总监。这是一件3D家装模型的双视角白棚渲染图（ID: {entry['id']}，对应品类: {', '.join(entry.get('catalogKeys', []))}）。\n"
        "请只输出严格 JSON（不要 markdown 代码块），包含以下字段：\n"
        '{"aestheticScore": 1到10保留1位小数(评估现代家装颜值/比例/贴图协调度),'
        '"materialFamily": 仅从["light_oak","walnut","matte_lacquer","boucle_cream","warm_gray_fabric","cognac_leather","warm_stone","dark_metal","brass","ceramic","foliage","chinese_rosewood"]选最主材质,'
        '"tone": "light"|"medium"|"dark",'
        '"dominantHex": "#RRGGBB主色调",'
        '"styleTags": 从["modern","luxury","nordic","japanese","cream","chinese"]选最契合的1到5个风格,'
        '"visualSummary": "18~30字中文外观与材质精准描述"}'
    )
    payload = {
        "model": VLM_MODEL,
        "temperature": 0.1,
        "max_tokens": 240,
        "messages": [
            {
                "role": "user",
                "content": [
                    {"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{b64}"}},
                    {"type": "text", "text": prompt},
                ],
            }
        ],
    }
    req = urllib.request.Request(
        f"{DASHSCOPE_BASE}/chat/completions",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {DASHSCOPE_KEY}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=45) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    text = data["choices"][0]["message"]["content"].strip()
    if text.startswith("```"):
        text = text.split("\n", 1)[-1].rsplit("```", 1)[0].strip()
    start = text.find("{")
    end = text.rfind("}")
    if start >= 0 and end > start:
        text = text[start : end + 1]
    parsed = json.loads(text)
    if not isinstance(parsed, dict) or "aestheticScore" not in parsed:
        return None
    return parsed


def render_all_cards(assets: list[dict]) -> dict[str, bytes]:
    studio_html = REPO / ".tmp-hero-studio.html"
    studio_html.write_text(HTML_STUDIO, encoding="utf-8")

    class QuietHandler(SimpleHTTPRequestHandler):
        def __init__(self, *a, **kw):
            super().__init__(*a, directory=str(REPO), **kw)
        def log_message(self, *args):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), QuietHandler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()

    driver_js = f"""
import puppeteer from "puppeteer-core";
import fs from "node:fs";
const assets = JSON.parse(fs.readFileSync("{MANIFEST_PATH}", "utf8")).assets;
const browser = await puppeteer.launch({{
  executablePath: {json.dumps(CHROME_PATH)},
  headless: "new",
  args: ["--no-sandbox", "--disable-setuid-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"],
}});
const page = await browser.newPage();
await page.setViewport({{ width: 512, height: 256, deviceScaleFactor: 1 }});
await page.goto("http://127.0.0.1:{port}/.tmp-hero-studio.html", {{ waitUntil: "networkidle0" }});
await page.waitForFunction(() => window.__STUDIO_READY === true, {{ timeout: 30000 }});
for (const entry of assets) {{
  try {{
    const dataUrl = await page.evaluate((e) => window.renderHeroAsset(e), entry);
    const b64 = dataUrl.split(",")[1];
    fs.writeFileSync("{RENDER_DIR}/" + entry.id + ".jpg", Buffer.from(b64, "base64"));
  }} catch (err) {{
    console.error("RENDER_FAIL", entry.id, err.message);
  }}
}}
await browser.close();
"""
    driver_path = REPO / ".tmp-render-cards.mjs"
    driver_path.write_text(driver_js, encoding="utf-8")
    try:
        proc = subprocess.run(["node", str(driver_path)], cwd=str(REPO), capture_output=True, text=True)
        if proc.returncode != 0:
            print("Playwright render stderr:", proc.stderr, file=sys.stderr)
    finally:
        server.shutdown()
        studio_html.unlink(missing_ok=True)
        driver_path.unlink(missing_ok=True)

    rendered = {}
    for entry in assets:
        p = RENDER_DIR / f"{entry['id']}.jpg"
        if p.exists():
            rendered[entry["id"]] = p.read_bytes()
    return rendered


def build_contact_sheet(assets: list[dict], rendered: dict[str, bytes], dest: Path):
    cols = 4
    cell_w, cell_h = 320, 186
    rows = (len(assets) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * cell_w, rows * cell_h), (242, 240, 236))
    draw = ImageDraw.Draw(sheet)
    for idx, entry in enumerate(assets):
        r, c = divmod(idx, cols)
        x0, y0 = c * cell_w, r * cell_h
        jpg = rendered.get(entry["id"])
        if jpg:
            im = Image.open(io.BytesIO(jpg)).resize((cell_w - 8, 156))
            sheet.paste(im, (x0 + 4, y0 + 4))
        label = f"{entry['id']} | {entry.get('aestheticScore', '?')} | {entry.get('materialFamily', '')}"
        draw.rectangle([x0 + 4, y0 + 160, x0 + cell_w - 4, y0 + cell_h - 4], fill=(35, 39, 42))
        draw.text((x0 + 10, y0 + 166), label[:46], fill=(245, 242, 236))
    sheet.save(dest, quality=86)


def main():
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    assets = manifest["assets"]
    print(f"[vlm-cards] Rendering studio sheets for {len(assets)} vetted hero assets ...", flush=True)
    rendered = render_all_cards(assets)
    print(f"[vlm-cards] Rendered {len(rendered)}/{len(assets)} images. VLM={VLM_MODEL} key={'yes' if DASHSCOPE_KEY else 'no'}", flush=True)

    vlm_ok = 0
    for entry in assets:
        aid = entry["id"]
        fallback = FALLBACK_CARDS.get(aid, {
            "aestheticScore": 8.4,
            "materialFamily": "light_oak",
            "tone": "medium",
            "dominantHex": "#c2a889",
            "styleTags": entry.get("styles") or ["modern", "nordic"],
            "visualSummary": f"现代家装精选资产 {aid}",
        })
        card = None
        if aid in rendered and DASHSCOPE_KEY:
            try:
                card = call_vlm(entry, rendered[aid])
                if card:
                    vlm_ok += 1
                    print(f"  [VLM] {aid:26s} score={card.get('aestheticScore')} mat={card.get('materialFamily')} tone={card.get('tone')} | {card.get('visualSummary')}", flush=True)
            except Exception as exc:
                print(f"  [VLM-FALLBACK] {aid}: {exc}", flush=True)
        merged = {**fallback, **(card or {})}
        # Clamp and normalize fields cleanly
        score = max(7.0, min(9.8, float(merged.get("aestheticScore") or fallback["aestheticScore"])))
        entry["aestheticScore"] = round(score, 1)
        entry["materialFamily"] = str(merged.get("materialFamily") or fallback["materialFamily"])
        entry["tone"] = str(merged.get("tone") or fallback["tone"])
        entry["dominantHex"] = str(merged.get("dominantHex") or fallback["dominantHex"])
        # Preserve strict chinese isolation so chinese assets never bleed into modern/nordic rooms
        if aid.startswith("chinese-"):
            entry["styleTags"] = ["chinese"]
        else:
            tags = [t for t in (merged.get("styleTags") or fallback["styleTags"]) if t in ("modern", "luxury", "nordic", "japanese", "cream", "chinese")]
            entry["styleTags"] = tags or fallback["styleTags"]
        entry["visualSummary"] = str(merged.get("visualSummary") or fallback["visualSummary"])

    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    sheet_path = Path("/tmp/hero-catalog-audit-v2.jpg")
    build_contact_sheet(assets, rendered, sheet_path)
    print(f"[vlm-cards] DONE: vlm_verified={vlm_ok}/{len(assets)}, contact_sheet={sheet_path}", flush=True)


if __name__ == "__main__":
    main()
