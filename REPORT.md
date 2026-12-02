# REPORT — Ziad Karama portfolio

**Live:** https://ziad-karama-portfolio.vercel.app
**Repo:** https://github.com/muhhammeddsayedd-prog/Ziad-Portfolio, branch `main` (latest commit in `git log`; deploys automatically on push)
**Vercel project:** `ziad-karama-portfolio`, created new in the *Muhammed Abdelrahman* team and connected to the GitHub repo. Pushes to `main` deploy to production; other branches get preview deployments (Vercel's Git default; not exercised, since no other branch was pushed). Build settings live in `vercel.json` (Vite, `npm run build`, `dist/`) and override the dashboard's "Other" preset.

## What was built
One page: **3D hero → Work → Services → About → Contact → Footer**. It's plain HTML/CSS/JS bundled with Vite, no framework.

| Part | Source | What changed |
|---|---|---|
| Hero | `ziad-karam-hero/index.html` | Same Three.js scene, speeds, turn curve, hover slow-down, label and morph timings. It's now a scrolling section (it was fixed, full-screen and locked scrolling). The cards show the **36 real pieces** instead of 12 mock projects, and clicking one plays the real video. It's re-skinned to the orange/Bricolage system, the name is "Ziad Karama", and the render loop pauses when it's off-screen. |
| Work | About file's "Sound on●" reels block | The 4 placeholders are replaced by all 36 pieces. Each card keeps its true aspect ratio (no crop or stretch) in a row-ordered masonry. Previews lazy-load and play muted only while visible. |
| Services, About, Contact, Footer | About file | Ported as-is: copy, scroll effects, marquee and Rewind. The dev-only "effect notes" toggle and the second (type) hero were dropped, as agreed. The phone is now a `tel:` link and Vimeo/LinkedIn open in a new tab. |
| Lightbox | hero's modal | One player shared by hero cards and Work cards. It plays the real video with sound and has play/pause, scrubbing, mute and fullscreen. It closes with Esc, the close button or a backdrop click; focus is trapped while open and returned afterwards. |
| Media | `LANDING PAGE VIDEOS/` | 36 pieces. The 16 masters were re-encoded to H.264 at CRF 23 (VMAF ≈ 96; 559 MB → 120 MB). The 20 already-web pieces were copied unchanged. Each piece also gets a 6 s preview, a poster and a hero thumbnail. Filenames are URL-safe and content-hashed, cached for a year as immutable. **Total: 184 MB.** The raw masters are not in git. |

The duplicate `Logo animation.gif` is shown once, as `marmar-logo`. The media script refuses to run if any source file isn't accounted for.

## Test results (Playwright 1.65: Chromium, Firefox, WebKit, iPhone 14, Pixel 7)
- **Local production build:** 76 passed, 0 failed.
- **Live Vercel URL:** 76 passed, 0 failed (same suite, `BASE_URL=https://ziad-karama-portfolio.vercel.app`).
- The 59 "skipped" are intentional scoping, not failures: data checks run once, desktop-only tests are skipped on phones, and so on.

What the suite covers:
- **Every source file maps to a piece on the page** (36/36, with the GIF↔MP4 duplicate asserted).
- All 144 media URLs return 200/206 with the right MIME type, and range requests return **206**.
- All 36 full videos load and play in Chromium, Firefox and WebKit.
- Posters show before playback; previews are lazy and pause off-screen; mobile previews autoplay muted inline.
- No horizontal overflow, spilled elements or clipped text at **375, 390, 768, 1024, 1440 and 1920 px** in all 3 engines. I reviewed the full-page screenshots in `tests/.screens/` myself.
- **No layout shift** while scrolling (CLS < 0.02).
- **Zero console errors or warnings and zero failed requests** across a full visit, in every browser.
- Contact `href`s, in-page links, the keyboard path (skip link → cards → focus trap → focus return), `prefers-reduced-motion`, and meta/OG/favicon.
- Hero copy and type scale match the original. Hover slows the stream and the click opens the same piece. The render loop pauses off-screen.
- `html-validate`: **0 errors.**

Bugs the tests found, all fixed:
- The header didn't appear after clicking "Work".
- The services slide-in widened the page.
- Firefox broke the email address mid-word.
- The About "move," scramble re-flowed the sentence (CLS 0.46).
- A Three.js console warning appeared in Firefox.

## Lighthouse (local production build)
| | Performance | Accessibility | Best Practices | SEO |
|---|---|---|---|---|
| Mobile | **66–68** | 96 | 100 | 100 |
| Desktop | **67–79** | 96 | 100 | 100 |

LCP is 0.7–0.9 s and CLS is ≤ 0.02. The range comes from running with a real GPU and with software WebGL. Lighthouse scores also vary ±5 between runs.

**Performance misses the 85 target.** What's left is the 3D hero's start-up (WebGL setup, first render, uploading 36 card textures) plus its never-ending animation loop, which Lighthouse counts as blocking time. What I fixed without changing the design:
- Each card texture is now drawn and uploaded once instead of three times, spread over frames.
- Removed two layout-thrashing loops.
- Shaders compile asynchronously where the browser supports it.

Together these cut mobile blocking time from **12.9 s to about 3 s**. On a real GPU the hero holds **60 fps** (measured).

Accessibility at 96: the only finding is contrast on the small grey runtime labels ("0:22"). They use the design's `--still` grey (#6c6c71 on #0c0c0d, about 3.6:1).

## TODO-COPY (nothing was invented)
1. **Titles for all 36 pieces.** They're working titles taken from filenames and live in `src/data/copy.json`. Many contain brand names (Burghr, Eram, TBM, El Santo, Tamatem), so confirm or rename.
2. **One-line descriptions** (optional). They show in the video panel once added.
3. **Categories** (optional). Adding any brings back the Brand / Social / Podcast / AI filter tabs.
4. **CV PDF.** The "Download CV" link is hidden until a file exists.
5. Confirm "Available — Q1 2027" and "Selected work 2022 — 2026".
6. Confirm the phone's country code (+20).

## Decisions still open
1. **Mobile performance vs the 3D hero.** Options, from least to most visible:
   - (a) Accept it as is.
   - (b) Fewer stars and cards on phones.
   - (c) Render at a lower pixel ratio on phones.
   - (d) Start the 3D stream after the first scroll or tap, showing a still frame until then.

   Options (b) to (d) change the original hero, so they're your call.
2. **Grey label contrast.** Lighten `--still` slightly for small text, or keep the original look.
3. **Mobile navigation.** As in the originals, phones only show the "Available" pill (top) and no header links. Visitors scroll.
4. **Sharper lightbox for 20 pieces.** Those only exist at 720p (~1 Mbps). Sending 1080p masters would improve them; drop them in the folder and run `npm run media`.

## Known limitations
- Headless test browsers render WebGL in software, so hero frame rate was confirmed on the real GPU separately: 60 fps in Chrome and Edge.
- Two or more videos playing at once caps the page at 30 fps in Chrome and Edge on this machine, even on a bare page with plain `<video>` tags, so it comes from the browser and machine, not the site. Capping the number of previews didn't help, so all visible previews play.
- Bandwidth: 184 MB of media. A visitor who watches several pieces downloads tens of MB. That's fine for a portfolio's traffic on the current Vercel plan.

## Repo hygiene
- No secrets are tracked. `.env*` and `.vercel/` are git-ignored; `vercel link` created a token file and it is ignored.
- Raw masters are ignored; the largest tracked file is 18 MB.
- `README.md` explains how to edit titles, add a video and run the tests.
