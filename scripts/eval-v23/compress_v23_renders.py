import json
from pathlib import Path
from PIL import Image

RAW_PATH = Path("test-results/eval-v23/prebake-raw-results.json")
MANIFEST_PATH = Path("apps/editor/public/showcase-renders/manifest.json")
RENDERS_ROOT = Path("apps/editor/public/showcase-renders")
THUMBS_ROOT = Path("apps/editor/public/showcase-thumbs")
DATA_AI_RENDERS = Path("data/ai-renders")

THUMBS_ROOT.mkdir(parents=True, exist_ok=True)
raw_list = json.loads(RAW_PATH.read_text(encoding="utf-8"))
manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))


def save_progressive_jpg(src_path: Path, dst_path: Path, max_w=1280, quality=84):
    im = Image.open(src_path).convert("RGB")
    if im.width > max_w:
        nh = int(im.height * (max_w / im.width))
        im = im.resize((max_w, nh), Image.LANCZOS)
    dst_path.parent.mkdir(parents=True, exist_ok=True)
    # Tune quality cleanly into 85-185 KB target band
    for q in (quality, 78, 72):
        im.save(dst_path, "JPEG", quality=q, optimize=True, progressive=True)
        if dst_path.stat().st_size <= 210_000:
            break
    return dst_path.stat().st_size


def save_cover_thumb(src_path: Path, dst_path: Path):
    im = Image.open(src_path).convert("RGB")
    # Center-crop to crisp 16:10 gallery cover (720x450)
    target_ratio = 16.0 / 10.0
    cur_ratio = im.width / max(1, im.height)
    if cur_ratio > target_ratio:
        nw = int(im.height * target_ratio)
        x0 = (im.width - nw) // 2
        im = im.crop((x0, 0, x0 + nw, im.height))
    else:
        nh = int(im.width / target_ratio)
        y0 = (im.height - nh) // 2
        im = im.crop((0, y0, im.width, y0 + nh))
    im = im.resize((720, 450), Image.LANCZOS)
    im.save(dst_path, "JPEG", quality=86, optimize=True, progressive=True)
    return dst_path.stat().st_size


for entry in raw_list:
    tid = entry["templateId"]
    fp = entry["fingerprint"]
    proj_id = entry["projectId"]
    hero_hint = entry.get("heroRoomHint", "")
    renders = entry.get("renders", [])
    if not renders:
        print(f"[WARN] {tid}: 0 renders found!")
        continue

    out_dir = RENDERS_ROOT / tid
    out_dir.mkdir(parents=True, exist_ok=True)
    packed = []
    hero_after_src = None

    for idx, rec in enumerate(renders):
        rid = rec.get("renderId", f"r{idx}")
        b_name = Path(rec.get("beforeUrl", "")).name
        a_name = Path(rec.get("afterUrl", "")).name
        src_b = DATA_AI_RENDERS / proj_id / b_name
        src_a = DATA_AI_RENDERS / proj_id / a_name
        if not src_a.exists() or not src_b.exists():
            print(f"  [SKIP] missing file for {tid}/{rid}: {src_b.exists()} / {src_a.exists()}")
            continue

        dst_b = out_dir / f"{idx:02d}-{rid}-before.jpg"
        dst_a = out_dir / f"{idx:02d}-{rid}-after.jpg"
        sz_b = save_progressive_jpg(src_b, dst_b)
        sz_a = save_progressive_jpg(src_a, dst_a)

        clean_rec = dict(rec)
        clean_rec["cached"] = True
        clean_rec["beforeUrl"] = f"/showcase-renders/{tid}/{dst_b.name}"
        clean_rec["afterUrl"] = f"/showcase-renders/{tid}/{dst_a.name}"
        if clean_rec.get("shotLabel"):
            clean_rec["shotLabel"] = str(clean_rec["shotLabel"]).replace("·", "｜")
        packed.append(clean_rec)

        rname = str(rec.get("roomName") or rec.get("shotLabel") or "")
        if hero_hint and hero_hint in rname and rec.get("cameraMode") == "room_interior":
            hero_after_src = src_a
        elif hero_after_src is None and rec.get("cameraMode") == "room_interior":
            hero_after_src = src_a
        print(f"  [{tid}] #{idx:02d} {rname} | before={sz_b//1024}KB after={sz_a//1024}KB")

    if hero_after_src is None and packed:
        first_a = out_dir / Path(packed[0]["afterUrl"]).name
        hero_after_src = first_a

    if hero_after_src and hero_after_src.exists():
        thumb_path = THUMBS_ROOT / f"{tid}.jpg"
        tsz = save_cover_thumb(hero_after_src, thumb_path)
        print(f"  -> Saved cover thumb: {thumb_path} ({tsz//1024} KB)")

    if packed:
        manifest[fp] = packed
        print(f"  -> Registered manifest[{fp}] with {len(packed)} pre-baked progressive JPG shots.")

MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
print("Updated showcase-renders/manifest.json cleanly!")
