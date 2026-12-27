# RAYU · Mascot Studio

Interactive WebGL avatar of the **Rayu fox mascot**: a real, rigged 3D model
([`assets/rayu.glb`](assets/rayu.glb)) made after
[`reference/rayu-mascot.png`](reference/rayu-mascot.png), with a **27-clip action library**
that mirrors the reaction vocabulary of the Telegram sticker pack in
[`stickers/utya-stickers-tgs.zip`](stickers/utya-stickers-tgs.zip) (plus the 110 extracted
`stickers/*.tgs`), and **preview, PNG stills and transparent WebM sticker export**.

Everything runs client-side: Three.js r160, GLTFLoader, OrbitControls, RoundedBoxGeometry and
the Rayu brand fonts are vendored under `vendor/` and `fonts/`. No build step, no server code — this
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
immutable caching for `vendor/`, one hour for `assets/`). Vercel serves `.js` as JavaScript by default, so the ES
module import map loads with no extra headers.

That's it — no environment variables, no build step, no backend.

## Controls

| Area | What it does |
| --- | --- |
| **Stage** | Drag = orbit · wheel/pinch = zoom · right-drag = pan. The clip bar above it shows the clip index, title, duration/sticker meta and the live timecode; the corner button resets the camera. |
| **Playback** | Play/Pause (`Space`), Restart, Previous/Next (`←` / `→`), timeline scrub with a live timecode |
| **Clip** | **Loop**, **Turntable** (auto-rotate), playback speed 0.5–2×; number keys `1–9` quick-pick |
| **Stage controls** | Background `Light` · `Dark` · `Alpha` (checkerboard — the canvas itself is transparent) and camera views `Hero` `Front` `¾` `Back` `Close-up` |
| **Action Library (right)** | 27 clips grouped *Friendly / Motion / Mood*. Click a row to play it; each row shows its index, duration + the sticker numbers it was inspired by. |
| **Export** | `Size` and `Loops` selects, `PNG still` (1024×1024, transparent) and the blue `Record WebM` button (512/720/1080 square, 1–3 loops, see below) |

## Action library (27 clips)

| # | id | Title | Dur | Sticker ref | What happens |
| --- | --- | --- | --- | --- | --- |
| 1 | `wave` | Hello · Wave | 1.90s | #85 #129 | Right paw up, palm out, double wave from the elbow; head tilt, tail wag |
| 2 | `idle` | Idle · Breathe | 3.60s | #91 #119 | Chest breathing, weight shift, ear twitches, lazy tail sway, layered blink |
| 3 | `nod` | Yes · Nod | 0.95s | #91 | Two crisp nods with a little knee dip, open eyes that stay on you, brows up |
| 4 | `shake` | No · Shake | 0.95s | #91 | Head shake + raised "stop" palm wagging, stern brows |
| 5 | `thumbsup` | OK · Thumbs Up | 1.60s | #85 | Thumb up in front of the chest, left hand on hip, a wink |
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
| 19 | `dizzy` | Dizzy | 2.00s | #115 | Circular head/torso roll, arms out for balance, eyes going round, three stars circle the head |
| 20 | `sad` | Sad · Rain | 2.80s | #118 | A small rain cloud follows the head, drops fall around the fox; drooped ears & tail, hanging arms, slow sigh |
| 21 | `cry` | Cry | 1.50s | #132 #136 | Fists rubbing the eyes, sobbing bounce, round tears spring off both cheeks |
| 22 | `panic` | Shock · Panic | 1.20s | #136 #103 | Arms thrown up, hops, trembling, wide eyes, bristled tail |
| 23 | `sleep` | Sleep | 3.20s | #171 #177 | Dozing on the spot, closed eyes, drooped ears, deep breaths, floating **Zzz** sprites |
| 24 | `shy` | Shy | 2.40s | #153 #134 | Fingertips together in front, toes turned in, blushing cheeks, head down |
| 25 | `think` | Hmm… Think | 2.60s | #114 | Index finger taps the chin, other arm folded, eyes glance up, toe taps |
| 26 | `eat` | Eat Noodles | 1.60s | #90 #104 #135 | Chopsticks lift noodles from the bowl to the mouth (2×/loop), other hand cradles the bowl |
| 27 | `point` | Look · Point | 2.00s | #85 | Arm points forward with two jabs, hand on hip, lean-in |

Things that appear only inside their clip live in `src/extras.js`: sunglasses, blush (part of
the paint shader), five hearts, "Zzz" letters, tears, the rain cloud, three stars and the
bowl of noodles with chopsticks. A **blink layer** runs on top of every clip (unless the clip
closes the eyes itself), and when you switch actions the pose glides into the new clip.

![All 27 actions](qa/actions_sheet.png)

## WebM export

`● Record WebM` (and `window.__mascot.recordAction(id, {size, loops, fps})`) records the
live WebGL canvas with `canvas.captureStream()` + `MediaRecorder`:

* Square framing is applied automatically (same height as on the stage),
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
* `PNG still` draws the frame at 2048×2048, scales it down to 1024×1024 and downloads `rayu-<action>-still.png`.

Proof from the last QA run: [`qa/rayu-wave-512.webm`](qa/rayu-wave-512.webm) —
VP9 512×512 @ 30 fps, ~450 KB, 1.90 s, `alpha_mode=1`;
frame on checkerboard → [`qa/webm_frame_on_checker.png`](qa/webm_frame_on_checker.png).

## The model

`assets/rayu.glb` is one glTF file (4.2 MB) with everything in it:

| | |
| --- | --- |
| Meshes | 2 skinned meshes (head, body), 63,064 triangles |
| Skeleton | 57 joints: spine, neck, head, jaw, hair, 2 per ear, eyes, shoulders, twist joints in both parts of the sleeve, wrists, 2 per finger, legs, feet, toes, 6 for the tail |
| Face | 13 shapes: blink left/right, happy, wide, squint, sad and stern eyes, brows up/down/sad/stern, smile, sad mouth — plus the jaw joint for the open mouth with teeth and tongue |
| Textures | 2 painted textures, 2048 × 2048 (one for the head, one for the body), soft contact shadows included |
| Drawing | 5 draw calls per frame (2 meshes × paint and ink, 1 ground shadow); clips with extras a few more |

The drawn look is made in `src/look.js`: a two-tone shader in the colours of the picture and
an ink outline (the same mesh once more, pushed outwards, only its back sides). The outline
keeps its width when you zoom and gets thinner in folds and at fur points.

![Front, side, back](qa/turnaround_sheet.png)

### Change it or build it again

The model is made by the Python scripts in [`model/`](model/), so every shape and colour can
be changed and built again — on a normal computer, without a GPU, in about two minutes and
with 6 GB of memory (tested with Python 3.12):

```bash
python3 -m venv .venv
.venv/bin/pip install -r model/requirements.txt
.venv/bin/python model/build.py                      # writes assets/rayu.glb
```

| I want to change … | Look in |
| --- | --- |
| colours, the badge, patterns on fur and clothes | `paint_head.py`, `paint_body.py`, `data/badge.png` |
| ears, hair, cheeks | `head.py` (delete `model/cache/` afterwards) |
| eyes, lids, brows, nose | `face_parts.py`, curves in `traced.py` |
| mouth, teeth, tongue | `mouth.py` |
| jacket | `jacket.py` (delete `model/cache/` afterwards) |
| legs, tail, hands, neck fur | `body_parts.py` |
| joints and how the skin follows them | `rig.py` |

Or open [`model/rayu.blend`](model/rayu.blend) (saved with Blender 5.3): the same model with its
skeleton, face shapes and an ink outline, ready to pose and render. After a new build,
`blender -b --factory-startup -P model/to_blend.py` makes the file again.

### How it was made

1. [FLUX.2 [klein] 4B](https://huggingface.co/black-forest-labs/FLUX.2-klein-4B) drew a model
   sheet from the reference picture: front, side, back, head, sneaker, badge.
2. [TripoSG](https://github.com/VAST-AI-Research/TripoSG) turned three of these pictures into rough
   sculpts: head, body with jacket, sneaker (`model/data/`).
3. The scripts do the rest: clean and symmetric shapes, new ears, fur, eyes, mouth, hands, legs
   and tail, the paint, the skeleton and the face shapes.

## Rig & animation system

```
root
└─ hips ── spine ── chest ── torso (breathing)
   │                 ├─ neck → head → jaw, hair, eyeL/R, earL/R → ear2L/R
   │                 └─ clavL → shoulderL → twistL → elbowL → foreL → wristL → fingers, thumb   (same for R)
   ├─ hipL → kneeL → ankleL → toeL                                                             (same for R)
   └─ tail1 → tail2 → … → tail6
```

* In `src/model.js` every joint gets a holder with its rest position, so **a joint at rest is
  all zeros** and an arm at zero hangs straight down. `resetRig()` puts everything back to zero
  each frame, then the clip's `update(t, rig, st)` poses the fox. Clips never leak into each other.
* Clips are plain data: `{ id, title, icon, group, dur, loop, refs, update(t, rig, st) }` in
  `src/actions.js`. Their small vocabulary is in `src/pose.js`: `stand()` (hips over planted
  feet), `torso()`, `look()`, `hand()`, `hang()`, `onHip()`, `wag()`, `ears()`, `kf()` (keyframes).
* `src/ik.js`: a clip says where a hand or a foot is, the arm or leg follows. `reach(rig, 'R',
  [x, y, z], { pole, hand })` puts a wrist at a point, `plant()` keeps a shoe on the ground and
  rolls it over heel and ball.
* `st.face` holds the face shapes (`smile`, `eyeHappy`, `browUp`, `jaw`, …), `st.look` the gaze,
  `st.eyeOpen` opens or closes the eyes. The blink layer runs on top.
* Playback is frame-rate independent (time accumulates in seconds, loops modulo `dur`).

## Repository layout

```
.
├─ index.html               # page shell + import map (this is the site root)
├─ styles.css               # brand-styled UI (Rayu fonts, light/dark/alpha themes)
├─ serve.sh                 # local http.server helper (serves repo root, port 8787)
├─ assets/                  # rayu.glb (the model), rayu-still.webp (shown while it loads)
├─ src/
│  ├─ main.js               # renderer, camera, UI, loading, WebM/PNG export, QA API
│  ├─ model.js              # loads the model, prepares the skeleton, resetRig()
│  ├─ look.js               # paint shader and ink outline
│  ├─ actions.js            # 27 clips + blink layer
│  ├─ pose.js, ik.js        # vocabulary of the clips, arms and legs that follow a target
│  ├─ extras.js, util.js    # sunglasses, hearts, rain cloud, noodles …
├─ model/                   # sources of the model: scripts, sculpts, Blender file
├─ vendor/                  # three.module.js (r160), GLTFLoader, OrbitControls, RoundedBoxGeometry
├─ fonts/                   # RayuCustom-Regular.woff, RayuCustom-Color.woff, KantumruyPro-Latin.woff2, KantumruyPro-Khmer.woff2 (brand fonts)
├─ qa/                      # proofs (see below) + qa.py harness
├─ reference/               # rayu-mascot.png — reference art the 3D model matches
├─ stickers/                # 110 Telegram .tgs stickers + utya-stickers-tgs.zip source pack
├─ vercel.json              # Vercel static hosting config
├─ .nojekyll                # GitHub Pages: skip Jekyll, serve files as-is
└─ .gitignore
```

`window.__mascot` automation API: `actions()`, `setAction(id)`, `seek(t)`, `play()`,
`pause()`, `setView(name)`, `setCamera(...)`, `setBackground(mode)`, `setAutoRotate(b)`,
`recordAction(id, {size, loops})`, `stillPng(size)`, `rendererInfo()`, `screenshot()`, `rig`,
`scene`, `state`.

## QA — how it was verified

```bash
python3 qa/qa.py            # starts http.server on :8787 if needed, drives headless Chrome
```

Last run (`qa/qa_report.json`): **PASS = true**

| Check | Result |
| --- | --- |
| Model arrives, two skinned meshes with one skeleton | ✅ 57 joints, 13 face shapes, 63,064 triangles |
| WebGL renders | ✅ WebGL 2.0, 5 draw calls, 126,130 triangles with outline |
| Look while loading, message when the model cannot be loaded | ✅ `ui_loading.png` |
| 27 actions in API **and** 27 DOM buttons | ✅ |
| Real click switches action (`#nowTitle` → "Dance") | ✅ |
| Dragging the timeline moves the fox | ✅ |
| Phone (390 × 664): whole fox visible, no sideways scrolling | ✅ `ui_phone.png` |
| Every action visibly moves (3 frames/action, mean abs pixel diff > 1.0) | ✅ min = **2.73** (`point`) |
| Every loop closes without a jump (end pose against start pose) | ✅ largest gap = **0.0025** (`cheer`) |
| Actions have distinct poses (pairwise mid-frame diff > 2.0) | ✅ min = **6.35** (`wave` vs `thumbsup`) |
| WebM via real MediaRecorder path, transparent | ✅ VP9 512×512, **1.90 s**, `alpha_mode=1`, corner 0, fox 255 |
| PNG still 1024×1024, transparent | ✅ `png_still.png` |
| State restored after recording (aspect, background, action) | ✅ |
| No console errors / page errors / failed requests | ✅ |

`assets/rayu.glb` also passes the Khronos glTF Validator with 0 errors and 0 warnings.

Proofs in `qa/`:

| File | Shows |
| --- | --- |
| `before_after.png` | reference picture, the first model, the model of today |
| `ui_hero_light.png`, `ui_hero_dark.png`, `ui_phone.png`, `ui_loading.png` | the page: light, dark, on a phone, while loading |
| `turnaround_sheet.png` (+ `turn_front/back/left/q34/closeup.png`) | front, ¾, side, back, close-up |
| `actions_sheet.png` | all 27 actions with name and length |
| `wave.gif` | the first clip, moving |
| `actions_diff.json` | per-action motion, loop gap + closest pose pair |
| `rayu-wave-512.webm`, `webm_frame.png`, `webm_frame_on_checker.png` | recorded transparent WebM and a decoded frame |
| `png_still.png` | what `PNG still` downloads |
| `qa_report.json` | machine-readable results of every check |

## Notes

* Actions are original procedural animations; the sticker numbers in the panel are the
  pack stickers whose reaction each clip mirrors (the zip is a mixed Telegram reaction pack).
* Tested with Playwright, without a window: Chrome (full QA run), and a shorter test in the engines
  of Safari (WebKit 27, iPhone size) and Firefox 162: model, actions, PNG and WebM export.
* Licences of what was used: Three.js, GLTFLoader and OrbitControls — MIT; TripoSG — MIT;
  FLUX.2 [klein] 4B — Apache 2.0. All of them allow commercial use.
