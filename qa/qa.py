#!/usr/bin/env python3
"""
QA harness for the Rayu 3D Mascot Studio.

Runs the page in headless Chrome (Playwright), waits for the 3D model, checks its rig and
the WebGL numbers, the look while it loads and the message when it cannot load, captures
UI + phone + turnaround + per-action proof frames, diffs action frames to prove motion,
checks that every loop closes without a jump and that every pose is distinct, and exports
a real WebM and a real PNG still and looks at their transparency.

Usage:  python3 qa/qa.py [url]        (default http://127.0.0.1:8787/)
        CHROME=/path/to/chrome FFMPEG=... FFPROBE=... if they are somewhere else
Outputs: qa/*.png, qa/rayu-wave-512.webm, qa/qa_report.json, qa/actions_diff.json
"""
import base64, io, json, os, shutil, subprocess, sys, time, urllib.request
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8787/"
CHROME = os.environ.get("CHROME", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
FFPROBE = os.environ.get("FFPROBE") or shutil.which("ffprobe") or "/opt/homebrew/bin/ffprobe"
FFMPEG = os.environ.get("FFMPEG") or shutil.which("ffmpeg") or "/opt/homebrew/bin/ffmpeg"
READY = "window.__mascot && document.body.classList.contains('ready')"

# How far the pose at the end of a loop is from its start, compared with the largest ordinary step inside the loop
# (joint angles in radians, positions in units, face shapes 0-1; the largest difference counts).
SEAM_JS = """(id) => {
  const m = window.__mascot, dur = m.actions().find((a) => a.id === id).dur, n = 60, eps = 1e-4;
  const pose = (t) => { m.seek(t); return m.rig.poseNodes.map((b) => [b.quaternion.clone(), b.position.clone()]).concat([[[...m.rig.faceWeights]]]); };
  const gap = (a, b) => Math.max(...a.map((x, i) => Array.isArray(x[0]) ? Math.max(...x[0].map((v, k) => Math.abs(v - b[i][0][k])))
    : Math.max(2 * Math.acos(Math.min(1, Math.abs(x[0].dot(b[i][0])))), x[1].distanceTo(b[i][1]))));
  m.setAction(id);
  const first = pose(0);
  let last = first, step = 0;
  for (let i = 1; i < n; i++) { const p = pose((dur * i) / n); step = Math.max(step, gap(last, p)); last = p; }
  return { step, seam: gap(pose(dur - eps), first) };
}"""


def ensure_server(url, port=8787):
    try:
        urllib.request.urlopen(url, timeout=2).read(64)
        return None
    except Exception:
        proc = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"], cwd=str(ROOT),
                                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        time.sleep(1.0)
        return proc


def middle(im, ratio):
    """The middle of a picture, cut to width : height = ratio."""
    w = min(im.width, round(im.height * ratio))
    x = (im.width - w) // 2
    return im.crop((x, 0, x + w, im.height))


def label_font(size):
    for f in ("/System/Library/Fonts/HelveticaNeue.ttc", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "C:/Windows/Fonts/arialbd.ttf"):
        try:
            return ImageFont.truetype(f, size, index=1 if f.endswith(".ttc") else 0)
        except OSError:
            pass
    return ImageFont.load_default(size)


def sheet(images, labels, out_path, cols, tile_w, tile_h, label_h=44):
    """Contact sheet: every picture with its name under it."""
    rows = (len(images) + cols - 1) // cols
    sh = Image.new("RGB", (cols * tile_w, rows * (tile_h + label_h)), (255, 255, 255))
    dr, font = ImageDraw.Draw(sh), label_font(17)
    for k, (im, lab) in enumerate(zip(images, labels)):
        x, y = (k % cols) * tile_w, (k // cols) * (tile_h + label_h)
        sh.paste(middle(im, tile_w / tile_h).resize((tile_w, tile_h), Image.LANCZOS), (x, y))
        dr.rectangle([x + 1, y + tile_h, x + tile_w - 2, y + tile_h + label_h - 6], fill=(19, 33, 74))
        dr.text((x + tile_w / 2, y + tile_h + (label_h - 6) / 2), lab, fill=(235, 246, 255), font=font, anchor="mm")
    sh.save(out_path, optimize=True)


def main():
    server = ensure_server(URL)
    report = {"url": URL, "checks": {}, "console_errors": []}
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=CHROME if os.path.exists(CHROME) else None, headless=True,
                                    args=["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--hide-scrollbars"])

        # ---------- 0. the look while the model is on its way, and when it does not arrive ----------
        page = browser.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
        held = []
        page.route("**/*.glb", lambda r: held.append(r))
        page.goto(URL, wait_until="load")
        time.sleep(1.2)
        page.screenshot(path=str(HERE / "ui_loading.png"))
        waiting = page.evaluate("getComputedStyle(document.querySelector('.loading')).visibility") == "visible" and len(held) == 1
        held[0].abort()
        page.wait_for_selector(".loading.failed", timeout=5000)
        report["checks"]["loading_look_and_error"] = waiting and page.is_visible(".loading-error")
        page.close()
        print("[0] ui_loading.png")

        page = browser.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
        logs = []
        page.on("console", lambda m: logs.append((m.type, m.text)) if m.type in ("error", "warning") else None)
        page.on("pageerror", lambda e: logs.append(("pageerror", str(e))))
        page.on("requestfailed", lambda r: logs.append(("requestfailed", f"{r.url} {r.failure}")))
        page.goto(URL, wait_until="load")
        page.wait_for_function(READY, timeout=30000)
        report["load"] = page.evaluate("""() => { const e = performance.getEntriesByType('resource').find((r) => r.name.endsWith('.glb'));
            return { model_bytes: e.decodedBodySize, model_ms: Math.round(e.duration), ready_ms: Math.round(performance.now()) }; }""")

        # ---------- 1. WebGL + API + rig sanity ----------
        info = page.evaluate("""() => ({
            actions: window.__mascot.actions(),
            info: window.__mascot.rendererInfo(),
            gl: (() => { const gl = window.__mascot.renderer.getContext(); return { version: gl.getParameter(gl.VERSION), vendor: gl.getParameter(gl.VENDOR) }; })(),
            domButtons: document.querySelectorAll('.act').length,
            gl2: window.__mascot.renderer.capabilities.isWebGL2,
            rig: (() => { const r = { skinned: 0, bones: 0, shapes: window.__mascot.rig.shapes.length, triangles: 0 };
                window.__mascot.scene.traverse((o) => { if (o.isSkinnedMesh && !o.name.endsWith('_ink')) { r.skinned++; r.bones = o.skeleton.bones.length; r.triangles += o.geometry.index.count / 3; } });
                return r; })(),
        })""")
        actions = info["actions"]
        report["webgl"] = info["info"]
        report["webgl"]["gl"] = info["gl"]
        report["webgl"]["webgl2"] = info["gl2"]
        report["action_count"] = len(actions)
        report["dom_action_buttons"] = info["domButtons"]
        report["model"] = info["rig"]
        report["checks"]["webgl_rendered"] = 4 <= info["info"]["calls"] < 100 and info["info"]["triangles"] > 50000
        report["checks"]["rigged_model"] = info["rig"]["skinned"] == 2 and info["rig"]["bones"] >= 50 and info["rig"]["shapes"] >= 12
        report["checks"]["27_actions"] = len(actions) == 27 and info["domButtons"] == 27
        print(f"[1] WebGL {info['gl']['version']} · {info['info']['calls']} draw calls · {info['info']['triangles']} tris · {len(actions)} actions · model {info['rig']} · {report['load']}")

        # ---------- 2. UI proof screenshots ----------
        time.sleep(1.0)
        page.evaluate("window.__mascot.setBackground('light'); window.__mascot.setView('hero'); window.__mascot.setAction('wave'); window.__mascot.play();")
        time.sleep(0.35)
        page.screenshot(path=str(HERE / "ui_hero_light.png"))
        page.evaluate("window.__mascot.setBackground('dark');")
        time.sleep(0.35)
        page.screenshot(path=str(HERE / "ui_hero_dark.png"))
        page.evaluate("window.__mascot.setBackground('light');")
        # verify a real DOM click switches the action
        page.click(".act[data-id='dance']")
        time.sleep(0.3)
        now_title = page.inner_text("#nowTitle")
        report["checks"]["ui_click_switches_action"] = "Dance" in now_title
        moved = page.evaluate("""() => { const bar = document.querySelector('#timeline'), head = () => window.__mascot.rig.head.quaternion.toArray();
            const at = (v) => { bar.value = v; bar.dispatchEvent(new Event('input')); bar.dispatchEvent(new Event('change')); return head(); };
            const a = at(100), b = at(350); return Math.max(...a.map((v, i) => Math.abs(v - b[i]))); }""")
        report["checks"]["timeline_moves_the_fox"] = moved > 0.01
        print(f"[2] UI screenshots saved · click → nowTitle = {now_title!r}")

        # a phone: same page, small and upright
        phone = browser.new_page(viewport={"width": 390, "height": 664}, device_scale_factor=2, is_mobile=True, has_touch=True)
        phone.on("pageerror", lambda e: logs.append(("pageerror", "phone: " + str(e))))
        phone.goto(URL, wait_until="load")
        phone.wait_for_function(READY, timeout=30000)
        time.sleep(0.8)
        phone.screenshot(path=str(HERE / "ui_phone.png"))
        report["checks"]["phone_no_sideways_scroll"] = phone.evaluate("document.documentElement.scrollWidth <= innerWidth")
        phone.close()

        # ---------- 3. turnaround sheet (4 angles + close-up) ----------
        page.add_style_tag(content=".stage-hud, .hud-btn { display: none !important; }")
        el = page.query_selector("#stage")
        views = [("front", "Front"), ("q34", "3/4 view"), ("left", "Side (tail)"), ("back", "Back"), ("closeup", "Close-up")]
        turn_imgs, turn_labels = [], []
        for v, lab in views:
            page.evaluate(f"window.__mascot.setView('{v}'); window.__mascot.setAction('idle'); window.__mascot.seek(0);")
            time.sleep(0.15)
            fp = HERE / f"turn_{v}.png"
            el.screenshot(path=str(fp))
            turn_imgs.append(Image.open(fp).convert("RGB"))
            turn_labels.append(lab)
        sheet(turn_imgs, turn_labels, str(HERE / "turnaround_sheet.png"), cols=5, tile_w=360, tile_h=420)
        print("[3] turnaround_sheet.png")

        # ---------- 4. per-action frames, motion diff, distinctness ----------
        page.evaluate("window.__mascot.setCamera(2.35, 2.15, 6.95, 0.06, 1.72, 0); window.__mascot.setBackground('light');")
        frames_dir = HERE / "_frames"
        frames_dir.mkdir(exist_ok=True)
        results, mids = [], []
        for a in actions:
            aid, dur = a["id"], a["dur"]
            shots = []
            for i, frac in enumerate([0.02, 0.35, 0.65]):
                t = round(dur * frac, 3)
                page.evaluate(f"window.__mascot.setAction('{aid}'); window.__mascot.seek({t});")
                time.sleep(0.1)
                fp = frames_dir / f"{aid}_{i}.png"
                el.screenshot(path=str(fp))
                shots.append(np.asarray(Image.open(fp).convert("RGB").resize((258, 165)), dtype=np.int16))
            d01 = float(np.abs(shots[0] - shots[1]).mean())
            d12 = float(np.abs(shots[1] - shots[2]).mean())
            seam = page.evaluate(SEAM_JS, aid)
            results.append({"id": aid, "title": a["title"], "dur": dur, "motion_diff": [round(d01, 2), round(d12, 2)],
                            "seam": round(seam["seam"], 4), "largest_step": round(seam["step"], 4)})
            mids.append((aid, shots[1]))
        # pairwise distinctness of mid-frame poses
        pair = []
        for i in range(len(mids)):
            for j in range(i + 1, len(mids)):
                pair.append((float(np.abs(mids[i][1] - mids[j][1]).mean()), mids[i][0], mids[j][0]))
        pair.sort()
        min_pair = pair[0]
        for r in results:
            r["min_pair_diff"] = round(min_pair[0], 2)
        (HERE / "actions_diff.json").write_text(json.dumps({"actions": results, "min_pair_diff": {"value": round(min_pair[0], 2), "pair": [min_pair[1], min_pair[2]]}}, indent=1))
        gsheet = []
        for a in actions:
            gsheet.append(Image.open(frames_dir / f"{a['id']}_1.png").convert("RGB"))
        sheet(gsheet, [f"{a['title']}  ·  {a['dur']}s" for a in actions], str(HERE / "actions_sheet.png"), cols=7, tile_w=300, tile_h=345)
        shutil.rmtree(frames_dir)
        motion_ok = all(min(r["motion_diff"]) > 1.0 for r in results)
        report["checks"]["every_action_moves"] = motion_ok
        report["min_motion_diff"] = round(min(min(r["motion_diff"]) for r in results), 2)
        report["checks"]["loops_close"] = all(r["seam"] <= max(0.004, 0.25 * r["largest_step"]) for r in results)
        report["worst_seam"] = max((r["seam"], r["id"]) for r in results)
        report["checks"]["actions_distinct_poses"] = min_pair[0] > 2.0
        report["min_pairwise_pose_diff"] = round(min_pair[0], 2)
        print(f"[4] actions_sheet.png · min motion diff = {report['min_motion_diff']} · min pairwise pose diff = {report['min_pairwise_pose_diff']} ({min_pair[1]} vs {min_pair[2]})")

        # ---------- 5. WebM recording through the real MediaRecorder path ----------
        rec = page.evaluate("""async () => {
            const r = await window.__mascot.recordAction('wave', { size: 512, loops: 1, background: 'checker' });
            const buf = new Uint8Array(await r.blob.arrayBuffer());
            let bin = ''; const chunk = 0x8000;
            for (let i = 0; i < buf.length; i += chunk) bin += String.fromCharCode.apply(null, buf.subarray(i, i + chunk));
            return { b64: btoa(bin), mime: r.mime, bytes: r.bytes, dur: r.dur, size: r.size };
        }""")
        webm_path = HERE / "rayu-wave-512.webm"
        webm_path.write_bytes(base64.b64decode(rec["b64"]))
        probe = subprocess.run([FFPROBE, "-v", "error", "-show_entries", "stream=codec_name,width,height,r_frame_rate:stream_tags=alpha_mode:format=duration,size", "-of", "json", str(webm_path)], capture_output=True, text=True)
        probe_obj = json.loads(probe.stdout or "{}")
        stream = (probe_obj.get("streams") or [{}])[0]
        fmt = probe_obj.get("format", {})
        report["webm"] = {"path": webm_path.relative_to(ROOT).as_posix(), "mime": rec["mime"], "bytes": webm_path.stat().st_size, "stream": stream, "format": fmt}
        # decode a middle frame as PNG proof
        subprocess.run([FFMPEG, "-y", "-loglevel", "error", "-c:v", "libvpx-vp9", "-i", str(webm_path), "-vf", "select=eq(n\\,22)", "-frames:v", "1", "-pix_fmt", "rgba", str(HERE / "webm_frame.png")], capture_output=True)
        fr = Image.open(HERE / "webm_frame.png").convert("RGBA")
        al = np.asarray(fr)[..., 3]
        report["webm"]["alpha"] = {"corner": int(al[4, 4]), "middle": int(al[256, 250])}
        report["checks"]["webm_transparent"] = al[4, 4] < 8 and al[256, 250] > 247
        yy, xx = np.mgrid[0:fr.height, 0:fr.width] // 32
        board = Image.fromarray(np.where(((xx + yy) % 2)[..., None], np.uint8([221, 230, 241]), np.uint8([244, 247, 251])).astype(np.uint8)).convert("RGBA")
        board.alpha_composite(fr)
        board.convert("RGB").save(HERE / "webm_frame_on_checker.png")

        # the PNG still, from the same function the button calls
        png = page.evaluate("""async () => { const m = window.__mascot; m.setView('hero'); m.setAction('wave'); m.seek(0.75);
            const u = new Uint8Array(await (await m.stillPng()).arrayBuffer()); let b = ''; for (let i = 0; i < u.length; i += 0x8000) b += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(b); }""")
        still = Image.open(io.BytesIO(base64.b64decode(png)))
        still.save(HERE / "png_still.png", optimize=True)
        al = np.asarray(still.convert("RGBA"))[..., 3]
        report["checks"]["png_still_transparent"] = still.size == (1024, 1024) and al[8, 8] == 0 and al[512, 500] == 255
        report["checks"]["webm_playable"] = webm_path.stat().st_size > 2000 and fmt.get("duration") is not None and float(fmt.get("duration", 0)) > 1.0
        print(f"[5] webm: {fmt.get('size')} bytes · {stream.get('codec_name')} {stream.get('width')}x{stream.get('height')} @ {stream.get('r_frame_rate')} · dur {fmt.get('duration')}s · alpha={stream.get('tags', {}).get('alpha_mode')}")

        # ---------- 6. state restored after recording? ----------
        restored = page.evaluate("({cur: window.__mascot.current(), w: window.__mascot.camera.aspect > 1.2, bg: document.body.dataset.bg})")
        report["post_record_state"] = restored
        report["checks"]["state_restored_after_record"] = restored["w"] and restored["bg"] == "light"

        # ---------- 7. console cleanliness ----------
        real_errors = [l for l in logs if l[0] in ("error", "pageerror", "requestfailed")]
        report["console_errors"] = [f"[{t}] {m[:300]}" for t, m in real_errors]
        report["checks"]["no_console_errors"] = len(real_errors) == 0
        print(f"[7] console errors: {len(real_errors)}")
        for t, m in real_errors[:10]:
            print("    ", t, m[:240])

        report["checks"] = {k: bool(v) for k, v in report["checks"].items()}
        report["PASS"] = all(report["checks"].values())
        (HERE / "qa_report.json").write_text(json.dumps(report, indent=1))
        print("\nCHECKS:", json.dumps(report["checks"], indent=1))
        print("PASS =", report["PASS"])
        browser.close()
    if server:
        server.terminate()
    return 0 if report["PASS"] else 1


if __name__ == "__main__":
    sys.exit(main())
