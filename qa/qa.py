#!/usr/bin/env python3
"""
QA harness for the Rayu 3D Mascot Studio (avatar-3d).

Runs the page in headless Google Chrome (Playwright), verifies WebGL rendering,
captures UI + turnaround + per-action proof frames, diffs consecutive action frames
to prove motion, checks every action's pose is distinct, and records a real WebM
through the same MediaRecorder path the "Record WebM" button uses.

Usage:  python3 qa/qa.py [url]        (default http://127.0.0.1:8787/)
Outputs: qa/*.png, qa/rayu-wave-512.webm, qa/qa_report.json, qa/actions_diff.json
"""
import base64, json, os, subprocess, sys, time, urllib.request
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8787/"
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
FFPROBE = "/opt/homebrew/bin/ffprobe"
FFMPEG = "/opt/homebrew/bin/ffmpeg"


def ensure_server(url, port=8787):
    try:
        urllib.request.urlopen(url, timeout=2).read(64)
        return None
    except Exception:
        proc = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"], cwd=str(ROOT),
                                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        time.sleep(1.0)
        return proc


def sheet(images, labels, out_path, cols, tile_w, tile_h, bg=(240, 247, 253), label_h=30):
    rows = (len(images) + cols - 1) // cols
    sh = Image.new("RGB", (cols * tile_w, rows * (tile_h + label_h)), bg)
    dr = ImageDraw.Draw(sh)
    for k, (im, lab) in enumerate(zip(images, labels)):
        x, y = (k % cols) * tile_w, (k // cols) * (tile_h + label_h)
        sh.paste(im.resize((tile_w, tile_h), Image.LANCZOS), (x, y + label_h))
        dr.rectangle([x, y, x + tile_w - 1, y + label_h - 1], fill=(11, 18, 56))
        dr.text((x + 8, y + 9), lab, fill=(180, 236, 250))
    sh.save(out_path)


def main():
    server = ensure_server(URL)
    report = {"url": URL, "checks": {}, "console_errors": []}
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=CHROME, headless=True,
                                    args=["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--hide-scrollbars"])
        page = browser.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
        logs = []
        page.on("console", lambda m: logs.append((m.type, m.text)) if m.type in ("error", "warning") else None)
        page.on("pageerror", lambda e: logs.append(("pageerror", str(e))))
        page.on("requestfailed", lambda r: logs.append(("requestfailed", f"{r.url} {r.failure}")))
        page.goto(URL, wait_until="load")
        page.wait_for_function("window.__mascot && window.__mascot.actions", timeout=30000)

        # ---------- 1. WebGL + API sanity ----------
        info = page.evaluate("""() => ({
            actions: window.__mascot.actions(),
            info: window.__mascot.rendererInfo(),
            gl: (() => { const gl = window.__mascot.renderer.getContext(); return { version: gl.getParameter(gl.VERSION), vendor: gl.getParameter(gl.VENDOR) }; })(),
            domButtons: document.querySelectorAll('.act').length,
            gl2: window.__mascot.renderer.capabilities.isWebGL2,
        })""")
        actions = info["actions"]
        report["webgl"] = info["info"]
        report["webgl"]["gl"] = info["gl"]
        report["webgl"]["webgl2"] = info["gl2"]
        report["action_count"] = len(actions)
        report["dom_action_buttons"] = info["domButtons"]
        report["checks"]["webgl_rendered"] = info["info"]["calls"] > 50 and info["info"]["triangles"] > 10000
        report["checks"]["27_actions"] = len(actions) == 27 and info["domButtons"] == 27
        print(f"[1] WebGL {info['gl']['version']} · {info['info']['calls']} draw calls · {info['info']['triangles']} tris · {len(actions)} actions")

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
        print(f"[2] UI screenshots saved · click → nowTitle = {now_title!r}")

        # ---------- 3. turnaround sheet (4 angles + close-up) ----------
        el = page.query_selector("#stage")
        views = [("front", "Front"), ("q34", "3/4 view"), ("left", "Side (tail)"), ("back", "Back"), ("closeup", "Close-up")]
        turn_imgs, turn_labels = [], []
        for v, lab in views:
            page.evaluate(f"window.__mascot.setView('{v}'); window.__mascot.setAction('idle'); window.__mascot.seek(0);")
            time.sleep(0.15)
            fp = HERE / f"turn_{v}.png"
            el.screenshot(path=str(fp))
            turn_imgs.append(Image.open(fp).convert("RGB"))
            turn_labels.append(f"RAYU 3D · {lab}")
        sheet(turn_imgs, turn_labels, str(HERE / "turnaround_sheet.png"), cols=3, tile_w=520, tile_h=333)
        print("[3] turnaround_sheet.png")

        # ---------- 4. per-action frames, motion diff, distinctness ----------
        page.evaluate("window.__mascot.setCamera(0.45, 2.06, 7.6, 0, 1.70, 0); window.__mascot.setBackground('light');")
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
            results.append({"id": aid, "title": a["title"], "dur": dur, "motion_diff": [round(d01, 2), round(d12, 2)]})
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
        sheet(gsheet, [f"{a['icon']} {a['title']}  ·  {a['dur']}s" for a in actions], str(HERE / "actions_sheet.png"), cols=7, tile_w=252, tile_h=161)
        motion_ok = all(min(r["motion_diff"]) > 1.0 for r in results)
        report["checks"]["every_action_moves"] = motion_ok
        report["min_motion_diff"] = round(min(min(r["motion_diff"]) for r in results), 2)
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
        report["webm"] = {"path": str(webm_path), "mime": rec["mime"], "bytes": webm_path.stat().st_size, "stream": stream, "format": fmt}
        # decode a middle frame as PNG proof
        subprocess.run([FFMPEG, "-y", "-loglevel", "error", "-ss", "0.8", "-i", str(webm_path), "-frames:v", "1", str(HERE / "webm_frame.png")], capture_output=True)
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
