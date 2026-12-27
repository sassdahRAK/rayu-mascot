# RAYU · 3D Mascot Studio

Interactive WebGL avatar of the **Rayu fox mascot**, modelled procedurally to match
[`reference/rayu-mascot.png`](reference/rayu-mascot.png), with a **27-clip action library**
that mirrors the reaction vocabulary of the Telegram sticker pack in
[`stickers/utya-stickers-tgs.zip`](stickers/utya-stickers-tgs.zip) (plus the 110 extracted
`stickers/*.tgs`), and **preview, PNG stills and transparent WebM sticker export**.

Everything runs client-side: Three.js r160, OrbitControls, RoundedBoxGeometry and the Rayu
brand fonts are vendored under `vendor/` and `fonts/`. No build step, no server code — this
repository **is** the static site (the studio lives at the repo root).

![hero](qa/ui_hero_light.png)

---

## Quick start (local preview)

```bash
./serve.sh                 # → http://127.0.0.1:8787/   (python3 http.server, serves repo root)
# or
python3 -m http.server 8000   # → http://127.0.0.1:8000/  (run from repo root)
```

Open the URL in Chrome / Safari / Firefox (WebGL 2).

> `file://` will not work because the page uses ES modules + an import map; serve it over
> `http://` (locally or via any static host).

## Deploy it yourself

### Option A — GitHub Pages (free, one toggle)

1. Open **https://github.com/sassdahRAK/rayu-mascot/settings/pages**
2. **Build and deployment → Source**: `Deploy from a branch`
3. **Branch**: `main` · folder `/ (root)` → **Save**
4. Wait ~1 minute → site is live at **https://sassdahRAK.github.io/rayu-mascot/**

All asset paths are relative (`./src/…`, `./vendor/…`, `./fonts/…`), so the project
subpath `/rayu-mascot/` works out of the box. `.nojekyll` is committed so GitHub Pages
serves `vendor/`, `src/` and every other folder as-is (no Jekyll processing).

### Option B — Vercel (free, import repo)

1. Go to **https://vercel.com/new** → **Import Git Repository** → `sassdahRAK/rayu-mascot`
2. **Framework Preset**: `Other` · **Root Directory**: `./` · **Build Command**: *(leave empty)* · **Output Directory**: `./`
3. **Deploy**

[`vercel.json`](vercel.json) is already configured for static hosting (`cleanUrls`,
immutable caching for `vendor/`). Vercel serves `.js` as JavaScript by default, so the ES
module import map loads with no extra headers.

That's it — no environment variables, no build step, no backend.

## Controls

| Area | What it does |
| --- | --- |
| **Canvas** | Drag = orbit · wheel/pinch = zoom · right-drag = pan |
| **Action panel (right)** | 27 clips grouped *Friendly / Motion / Mood*. Click to play. Each row shows duration + the sticker numbers it was inspired by. |
| **Transport** | Play/Pause (`Space`), Restart (`↺`), Previous/Next (`←` / `→`), timeline scrub, **Loop**, **Turntable** (auto-rotate), playback speed 0.5–2×, number keys `1–9` quick-pick |
| **Background** | `Light` · `Dark` · `Alpha` (checkerboard — the canvas itself is transparent) |
| **Camera views** | `Hero` `Front` `¾` `Back` `Close-up` + the `⌂` reset button |
| **Export** | `PNG still` (1024×1024, transparent) and `● Record WebM` (512/720/1080 square, 1–3 loops, see below) |

## Action library (27 clips)

| # | id | Title | Dur | Sticker ref | What happens |
| --- | --- | --- | --- | --- | --- |
| 1 | `wave` | Hello · Wave | 1.90s | #85 #129 | Right paw up, palm out, double wave from the elbow; head tilt, tail wag |
| 2 | `idle` | Idle · Breathe | 3.60s | #91 #119 | Chest breathing, weight shift, ear twitches, lazy tail sway, layered blink |
| 3 | `nod` | Yes · Nod | 0.95s | #91 | Two crisp nods with a little knee dip |
| 4 | `shake` | No · Shake | 0.95s | #91 | Head shake + raised "stop" palm wagging, stern brows |
| 5 | `thumbsup` | OK · Thumbs Up | 1.60s | #85 | Fist pump in front of chest, left hand on hip, sway |
| 6 | `clap` | Clap | 0.90s | #91 #160 | Both paws clap in front of the chest (2×/loop), bouncy squash |
| 7 | `cheer` | Cheer · Hooray | 1.10s | #160 | Both arms overhead pumping, hops on the spot |
| 8 | `love` | Send Love | 2.60s | #72 #134 | Paws up beside cheeks, five 3D hearts float up and drift out |
| 9 | `jump` | Jump for Joy | 1.25s | #160 | Anticipation crouch → leap with tucked legs & V-arms → squash landing |
| 10 | `dance` | Dance | 2.40s | #160 #87 | Hip sway + bounce, alternating arm pumps, leg bends, tail whip |
| 11 | `run` | Run | 0.72s | #80 | Run cycle in place: legs, opposite arm swing, forward lean, streaming tail |
| 12 | `walk` | Walk | 1.15s | #80 | Relaxed walk cycle with weight shift |
| 13 | `spin` | Spin | 1.50s | #160 | 360° eased spin on tiptoe, arms out, tail trailing |
| 14 | `stretch` | Wake-Up Stretch | 2.80s | #119 | Arms reach overhead, back arch, eyes closed, side sway, relax |
| 15 | `peek` | Peek-a-Boo | 2.20s | #129 #130 | Paws cover the eyes → fling open wide, eyes pop, side-to-side wiggle |
| 16 | `sit` | Sit & Rest | 3.20s | #152 #145 #156 | Drops to the floor, legs stretched forward, hands resting, slow breathing |
| 17 | `laugh` | LOL · Laugh | 1.20s | #96 #157 | Doubled over, hands on belly, 4 belly bounces per loop, squint eyes |
| 18 | `cool` | Cool Shades | 2.80s | #114 | Sunglasses appear; right hand adjusts them, left hand on hip, groove |
| 19 | `dizzy` | Dizzy | 2.00s | #115 | Circular head/torso roll, flailing arms, spinning eyes, swirling tail |
| 20 | `sad` | Sad · Rain | 2.80s | #118 | Drooped ears & tail, hanging arms, slow sigh, sad brows |
| 21 | `cry` | Cry | 1.50s | #132 #136 | Fists rubbing the eyes, sobbing bounce, head shake |
| 22 | `panic` | Shock · Panic | 1.20s | #136 #103 | Arms thrown up, hops, trembling, wide eyes, bristled tail |
| 23 | `sleep` | Sleep | 3.20s | #171 #177 | Dozing on the spot, closed eyes, drooped ears, deep breaths, floating **Zzz** sprites |
| 24 | `shy` | Shy | 2.40s | #153 #134 | Hands clasped in front, toes turned in, blush decals appear, head down |
| 25 | `think` | Hmm… Think | 2.60s | #114 | Fist taps chin, other arm folded, eyes glance up, toe taps |
| 26 | `eat` | Eat Noodles | 1.60s | #90 #104 #135 | Hand brings food to the mouth and back (2×/loop), other hand cradles the bowl |
| 27 | `point` | Look · Point | 2.00s | #85 | Arm points forward with two jabs, hand on hip, lean-in |

Extras that appear only inside their clip are plain scene objects: `extras.shades`
(sunglasses), `extras.blush`, `extras.hearts` (5 extruded hearts) and `extras.zzz`
(3 sprite letters). A **blink layer** runs on top of every clip (unless the clip sets
`eyeOpen ≤ 0.25`, e.g. sleep/cry/cool/laugh), plus a tiny breathing offset.

## WebM export

`● Record WebM` (and `window.__mascot.recordAction(id, {size, loops, fps})`) records the
live WebGL canvas with `canvas.captureStream()` + `MediaRecorder`:

* Square framing is applied automatically (camera pulled back to fit the 1:1 frame),
  512×512 (Telegram video-sticker size), 720×720 or 1080×1080.
* Codec: VP9 (`video/webm;codecs=vp9`, falls back to VP8).
* **Transparency is preserved** (`alpha_mode=1` in the WebM — verified by decoding with
  `ffmpeg -c:v libvpx-vp9`: corner alpha 0, character alpha 255), independent of the
  background chosen in the UI.
* Chrome's `MediaRecorder` omits the WebM `Duration` element, so the page patches the EBML
  `Segment > Info > Duration` field after recording (small self-contained function in
  `src/main.js`) — exported clips report `1.90s` etc. instead of "infinite".
* Recording plays the current action once (or 1–3 loops) in real time, stops itself, and
  triggers a download named `rayu-<action>-<size>.webm`.
* `PNG still` re-renders at 1024×1024 (square framing) and downloads `rayu-<action>-still.png`.

Proof from the last QA run: [`qa/rayu-wave-512.webm`](qa/rayu-wave-512.webm) —
VP9 512×512 @ 30 fps, ~433 KB, 1.90 s, `alpha_mode=1`;
frame on checkerboard → [`qa/webm_frame_on_checker.png`](qa/webm_frame_on_checker.png).

## Model — design match against `reference/rayu-mascot.png`

Procedurally built from primitives in `src/model.js` (376 draw calls / ~193k triangles,
no textures except two canvas-generated ones: toon ramp + blob shadow):

* **Head** — big white skull, cyan/blue two-tone iris eyes with highlights & dark rims,
  navy eyebrows, dark-navy nose, smile + philtrum tubes, muzzle/jaw, **three swept cheek
  tufts per side** in white → cyan → blue vertex gradients, top hair swoosh, **triangular
  ears** with deep-blue gradient back/rim, white front shell, bright cyan inner blade on
  the character-left ear and pale-grey inner on the right (asymmetric like the art), inner
  tuft wisps.
* **Hoodie** — navy rounded-box body, **bright-blue upper-chest chevron panels** (vertex
  gradient), silver zipper + pull, **cyan ribbed hem** with navy blocks, pocket welts,
  thick collar bars with teal inner lining and a hood bulge behind the neck, fluffy white
  chest fur, white shoulder panels, **fox-head shield badge** on the left chest (white
  shield border, blue field, cyan swoosh, white fox silhouette + ears + snout + eye).
* **Arms** — navy sleeves, cyan bicep band + elbow patch, **ribbed cyan cuffs**, white
  forearm fur, **fingerless navy gloves** (wristband, cyan plates, knuckle guard, exposed
  white fingertips + thumb).
* **Legs** — white baggy pants, **cyan→blue flame markings** on both outer hips/thighs,
  blue lower-leg "burn" zone with jagged cyan flame tips, ankle joints.
* **Sneakers** — chunky white soles with **teal outsoles**, teal toe bumper, heel counter
  + teal heel tab, padded navy ankle collar, tongue + 3 laces, blue side swooshes + instep
  strap.
* **Tail** — 5-joint chain solved so it sweeps back → character-left → curls up to shoulder
  height: deep-blue base → blue → cyan mid → **white fluffy tip**, plus 10 gradient fur
  tufts along the outer edge.
* **Shading** — `MeshToonMaterial` with a 4-band `DataTexture` ramp + **inverted-hull
  outlines** (normal-extrusion `ShaderMaterial`, per-mesh thickness) to echo the 2D sticker
  line art. Soft radial blob shadow grounds the character on any background.
* Palette: navy `#1b2c64`, blue `#1d74e8`, cyan `#30c7e8` / teal `#2bd2dc`, ice white
  `#f7fbff`, outline ink `#0b1537` (brand set: `#0b1238`, `#1d74e8`, `#30c7e8`).

## Rig & animation system

```
root (whole-body mover / spin)
└─ hips ── spine ── torso
   │        ├─ neck → head → earL/R, eyeL/R, browL/R, blush, shades
   │        ├─ shoulderL → elbowL → wristL (hand)
   │        └─ shoulderR → elbowR → wristR (hand)
   ├─ hipL → kneeL → ankleL → shoeL        (same for R)
   └─ tail1 → tail2 → tail3 → tail4 → tail5
```

* Every non-mesh node snapshots its rest transform (`userData.rest`); `resetRig()` restores
  all joints each frame, then the active clip's `update(t, rig, state)` layers rotations /
  positions on top (additive), so clips never leak state into each other.
* Clips are plain data: `{ id, title, icon, group, dur, loop, refs, update(t, rig, st) }`
  in `src/actions.js` — helpers `kf()` (eased keyframes, loops), `squat()/bendLeg()`
  (planted feet), `tailWave()`, and solved arm poses.
* `st.eyeOpen` lets a clip override the blink layer; `resetRig()` also hides clip extras.
* Playback is frame-rate independent (time accumulates in seconds, loops modulo `dur`).

## Repository layout

```
.
├─ index.html               # page shell + import map (this is the site root)
├─ styles.css               # brand-styled UI (Rayu fonts, light/dark/alpha themes)
├─ serve.sh                 # local http.server helper (serves repo root, port 8787)
├─ src/
│  ├─ util.js               # palette, toon ramp, outline hull, geometry builders, gradients
│  ├─ model.js              # the fox: ~190 meshes, rig, extras, resetRig()
│  ├─ actions.js            # 27 clips + helpers + blink layer
│  └─ main.js               # renderer, lights, OrbitControls, UI, WebM/PNG export, QA API
├─ vendor/                  # three.module.js (r160), controls/OrbitControls.js, RoundedBoxGeometry.js
├─ fonts/                   # Rayu-Regular.woff, RayuCustom-Regular.woff
├─ qa/                      # proofs (see below) + qa.py harness
├─ reference/               # rayu-mascot.png — reference art the 3D model matches
├─ stickers/                # 110 Telegram .tgs stickers + utya-stickers-tgs.zip source pack
├─ vercel.json              # Vercel static hosting config
├─ .nojekyll                # GitHub Pages: skip Jekyll, serve files as-is
└─ .gitignore
```

`window.__mascot` automation API: `actions()`, `setAction(id)`, `seek(t)`, `play()`,
`pause()`, `setView(name)`, `setCamera(...)`, `setBackground(mode)`, `setAutoRotate(b)`,
`recordAction(id, {size, loops})`, `rendererInfo()`, `screenshot()`, `rig`, `scene`, `state`.

## QA — how it was verified

```bash
python3.14 qa/qa.py         # starts http.server on :8787 if needed, drives headless Chrome
```

Last run (`qa/qa_report.json`): **PASS = true**

| Check | Result |
| --- | --- |
| WebGL renders | WebGL 2.0, 376 draw calls, 192,918 triangles, 0 console errors/warnings |
| 27 actions in API **and** 27 DOM buttons | ✅ |
| Real click switches action (`#nowTitle` → "Dance") | ✅ |
| Every action visibly moves (3 frames/action, mean abs pixel diff > 1.0) | ✅ min = **1.11** (`nod`) … 16.3 (`jump`) |
| Actions have distinct poses (pairwise mid-frame diff > 2.0) | ✅ min = **5.41** (`idle` vs `nod`) |
| WebM via real MediaRecorder path | ✅ 433 KB, VP9 512×512, 30 fps, **1.90 s**, `alpha_mode=1` |
| State restored after recording (aspect, background, action) | ✅ |
| No console errors / page errors / failed requests | ✅ |

Proofs in `qa/`:

| File | Shows |
| --- | --- |
| `ui_hero_light.png`, `ui_hero_dark.png` | full studio UI, light & dark stage |
| `turnaround_sheet.png` (+ `turn_front/back/left/q34/closeup.png`) | front, ¾, side (tail), back, close-up |
| `actions_sheet.png` | 27 mid-action frames with titles/durations |
| `actions_diff.json` | per-action motion diffs + closest pose pair |
| `rayu-wave-512.webm` | recorded 512×512 transparent WebM (the export a button click downloads) |
| `webm_frame.png`, `webm_frame_on_checker.png` | decoded WebM frame with alpha |
| `qa_report.json` | machine-readable results of every check |

## Notes

* Actions are original procedural animations; the sticker numbers in the panel are the
  pack stickers whose reaction each clip mirrors (the zip is a mixed Telegram reaction pack).
* Tested in Chrome 143 headless (ANGLE/Metal GPU) via Playwright; the page uses
  standard WebGL2 + MediaRecorder APIs available in current desktop browsers.
