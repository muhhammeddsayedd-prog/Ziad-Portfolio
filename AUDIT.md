# AUDIT — Ziad Karam portfolio (Phase 1, no code changed)

Audited 2026-12-02. Every HTML/CSS/JS/README file was read in full; every media file was probed with `ffprobe` (FFmpeg 9.0.2), frame-sampled, and both pages were loaded in headless Chromium (Playwright 1.65) at 1440 and 390 px.

## 1. File tree (sizes)

```
Ziad Portfolio/                                  (not a git repo)
└── ziad-karam-hero/
    ├── index.html                               42.0 KB   ← 3D hero (standalone page)
    ├── ziad-portfolio/
    │   ├── index.html                           32.4 KB   ← full one-page concept incl. About
    │   └── README.txt                            0.5 KB
    └── LANDING PAGE VIDEOS/                     697.3 MB total (real files)
        ├── 16 loose .mp4 originals              ~554 MB
        ├── Logo animation.gif                     5.8 MB
        ├── landing page/
        │   ├── VIP Baloot Tamatem agency.mp4     73.6 MB
        │   └── ._VIP Baloot Tamatem agency.mp4    4 KB   (macOS junk)
        ├── 7 × ._<name>.mp4                       4 KB each (macOS AppleDouble junk, not videos)
        └── 20 project folders, each: full.mp4 + preview.mp4 + poster.jpg   63.9 MB total
            arcan-calendar, burghr-cola, burghr-food, burghr-website, club-01,
            el-santo-tacos-motion, elevate-site, eramex-cities-routes, eramex-eid,
            eramex-vsl, eramgroup-brands, erammedia-cube-journey,
            erammedia-egypt-branding, marmar-logo, mascot-animation, mega-home-logo,
            nafisa, summer-is-here, tbm-logo, tbm-shapes-motion
```

Paths match your description. Differences: the videos folder holds **two kinds of material**: 17 raw originals, plus 20 folders that someone already web-encoded (720p `full.mp4`, 6 s `preview.mp4` loop, `poster.jpg`). There are also 8 `._*` files from a Mac copy.

## 2. Hero — `ziad-karam-hero/index.html`

**How it's built**
- **Three.js 0.160.0** (WebGL), loaded as an ES module via an import map from `unpkg.com`. There's no GSAP and no other library.
- The scene has 46 rounded-rect "cards" flying away from the camera into a vanishing point. They turn about 80° on Y as they shrink, with easeInOut cubic and gentle float on every axis.
- Background: 6,500 shader-twinkled stars (3,000 under 760 px), a warm haze plane, and 3 shooting stars.
- Hovering a card raycasts, slows the stream to 0.3×, dims the other cards and shows a floating label. Clicking morphs the card into a modal with the Web Animations API (800 ms open, 650 ms close, `cubic-bezier(.77,0,.18,1)`).
- **The modal "video" is fake.** It's a canvas redrawing the generative artwork, with a fake scrubber and timer.
- Card textures are generated from 2D canvas at 512×717, then rebuilt after webfonts load.
- Fonts: Space Grotesk 400/500/700 and JetBrains Mono 400/500 (Google Fonts).
- Tokens: `--bg:#0b0908 --fg:#f4f2ee --accent:#c8ff3d` (lime), `--ease:cubic-bezier(.77,0,.18,1)`. Breakpoint 760 px.
- `prefers-reduced-motion` only lowers the speed (7×0.7 → 1.6). Motion still runs.

**Content is 100% mock data.** There are 12 invented projects ("Pulse / Nova Audio", "Undertow / Tidal Films" and so on) with invented clients, years, durations, tools and descriptions. There are also "Full case study →" links that go to `href="#"`. This breaks your copy rules (no client names, no invented copy), so the cards must be fed from the real videos.

**What breaks once merged into a longer page**
| Issue | Line(s) |
|---|---|
| `html,body{height:100%;overflow:hidden}` makes the page unscrollable | 20 |
| `.hero{position:fixed;inset:0}` sits over everything | 25 |
| Global reset `*{margin:0;padding:0}` | 19 |
| Unscoped selectors: `nav`, `.logo`, `.pill`, `.label`, `.video`, `.play`, `.track`, `.close`, `.info`, `.mono`, `.backdrop`, `.modal`, `@keyframes blink` | 22–124 |
| Global listeners on `window`: `pointermove`, `resize` ×2, `keydown` (Space is `preventDefault`ed while the modal is open; Esc closes it) | 602, 740, 744, 781 |
| `requestAnimationFrame` loop runs forever, even when scrolled off-screen (wastes GPU and battery) | 847 |
| Raycasting uses `innerWidth/innerHeight`, which assumes the canvas fills the viewport | 603, 627 |
| Nav links are all `href="#"` | 138–143 |
| Canvas has `aria-label` but no role; cards aren't keyboard reachable | 134 |

Console: no JS errors. Headless runs show WebGL driver warnings ("GPU stall due to ReadPixels", "Blit feedback loop"). These come from software rendering in headless mode and need re-checking on a real GPU.

## 3. About — `ziad-karam-hero/ziad-portfolio/index.html`

This is **not just an About section**. It's a complete one-page concept, top to bottom:
1. Sticky header (logo "Ziad Karama", nav, "Show effect notes" dev toggle)
2. Its **own hero**: "Still. / Then... / MOVE." intro, then "I make still things move. / Moving things stop people.", name, "Built in After Effects", CTAs
3. **Reels**: "Sound on●", filter tabs (All/Brand/Social/Podcast/AI) and **4 placeholder cards** ("Reel title / One line on what it is.")
4. **Services**: 4 animated lines
5. **About**: 4 scroll-scrubbed statements, a tools marquee, and languages plus a "Download CV (PDF)" link
6. **Contact**: email, phone, Vimeo, LinkedIn
7. **Footer**: "Now stay still.", ©, a "Rewind" button

- Fonts: Bricolage Grotesque 500/800, Instrument Sans 400/500, DM Mono 400/500.
- Tokens: `--bg:#0c0c0d --ink:#f3f1ec --still:#6c6c71 --accent:#ff4d1f` (orange), `--line:#242428 --card:#141416`.
- Breakpoints: 600 px (hides nav) and 700 px (quote mark). `prefers-reduced-motion` is fully honored, with all animation off.
- Vanilla JS in one IIFE: a text splitter, scroll-scrubbed word opacity, two IntersectionObservers, the intro timeline, a magnetic button, reel filter, marquee, effect notes and rewind.

**Existing bugs and problems**
- "Download CV (PDF)" points to `#contact`. No CV file exists.
- Phone `01000164476` is plain text, not a `tel:` link, and has no country code.
- Vimeo and LinkedIn links have no `target="_blank" rel="noopener"`.
- The dev-only "Show effect notes" button and `data-fx` labels ship to users.
- Placeholder text: "Placeholder cards. Your real reels go here…".
- Dead CSS: `.next`, `.worlds`, `.ghost`, `.fxbox`, `.stretch*`, `.enough`, `.longer` (no matching markup).
- `.reel` cards are `<button>`s with no action.
- `.track` CSS is defined twice with conflicting colors (`nth-child(3n)` set to ink, then to still).
- Global `mousemove` listener for the magnetic button; global `scroll` and `resize` listeners for the word scrub, which run `getBoundingClientRect` on every word on every scroll.

## 4. Conflicts between the two parts
| Area | Hero | About file |
|---|---|---|
| **Name** | **Ziad Karam** | **Ziad Karama** (logo, h1, ©; email `ziadkarama2@…`, LinkedIn `/ziad-karama`) |
| Accent | lime `#c8ff3d` | orange `#ff4d1f` |
| Background | `#0b0908` | `#0c0c0d` |
| Fonts | Space Grotesk + JetBrains Mono | Bricolage Grotesque + Instrument Sans + DM Mono (5 families, 2 sets) |
| Hero | 3D card stream | type-driven intro hero (both are "the hero") |
| Duplicate IDs | `#hero`, `#track` | `#hero`, `#track` |
| Duplicate classes | `.logo .mono .play .track .hero nav` | same names, different styles |
| Keyframes | `@keyframes blink` | `@keyframes blink` (different) |
| Body | `overflow:hidden` | `overflow-x:hidden` |
| Reduced motion | partial | full |
| Listeners | window pointermove / resize / keydown | document mousemove, window scroll / resize |
| Duplicate libraries | none (only the hero uses Three.js) | none |

## 5. Video inventory
All playable files are **H.264 / yuv420p / MP4**. **All already have `moov` before `mdat` (faststart)**. No HEVC or ProRes. Every one plays in every modern browser. None is over the GitHub 100 MB hard limit. The largest is 91.1 MB.

### 5a. Loose originals (no web versions yet)
| # | File | Size | Dur | Resolution | Codec | Audio | Orient. | Flags |
|---|---|---|---|---|---|---|---|---|
| 1 | Burghr New branch Vid.mp4 | 38.9 MB | 22.3 s | 1080×1920 | H.264 Main 30p | AAC | 9:16 | |
| 2 | EL SANTO REEL.mp4 | 19.9 MB | 10.5 s | 1080×1920 | H.264 Main 30p | — | 9:16 | |
| 3 | Elevate Reel 1 branding.mp4 | 28.7 MB | 18.0 s | 1080×1920 | H.264 Main 30p | AAC | 9:16 | |
| 4 | Eram meida ep 01 (brand identity).mp4 | **73.9 MB** | 31.0 s | 1080×1920 | H.264 Main 29.97p | AAC | 9:16 | >50 MB; "meida" typo |
| 5 | POST 7 POOL.mp4 | 48.4 MB | 25.9 s | 1080×1920 | H.264 Main 30p | AAC | 9:16 | |
| 6 | TBM demand attention.mp4 | 18.2 MB | 15.0 s | 1080×1920 | H.264 High 25p | AAC | 9:16 | |
| 7 | club 01 type animation.mp4 | 8.4 MB | 3.8 s | 1080×1080 | H.264 Main 30p | — | 1:1 | |
| 8 | eram group showreel vid final.mp4 | **78.0 MB** | 48.5 s | 1920×1080 | H.264 Main 30p | AAC | 16:9 | >50 MB; only landscape original |
| 9 | eram group vid 02.mp4 | 36.8 MB | 24.6 s | 1080×1920 | H.264 Main 25p | AAC | 9:16 | |
| 10 | eram media eid fitr vid.mp4 | 23.8 MB | 12.8 s | 1080×1920 | H.264 Main 25p | AAC | 9:16 | |
| 11 | eram media ep 02 positioning vid.mp4 | **91.1 MB** | 39.9 s | 1080×1920 | H.264 Main 30p | AAC | 9:16 | >50 MB, close to 100 MB |
| 12 | eram soft video 01.mp4 | 28.3 MB | 23.8 s | 1080×1920 | H.264 Main 30p | AAC | 9:16 | |
| 13 | outrun deadlines.mp4 | 15.7 MB | 9.1 s | 1080×1920 | H.264 Main 30p | AAC | 9:16 | |
| 14 | saudi national day.mp4 | 20.3 MB | 13.4 s | 1080×1920 | H.264 Main 25p | — | 9:16 | |
| 15 | tbm branding motion 15s.mp4 | 23.6 MB | 15.0 s | 1080×1350 | H.264 Main 30p | AAC | 4:5 | |
| 16 | landing page/VIP Baloot Tamatem agency.mp4 | **73.6 MB** | 36.4 s | 1080×1920 | H.264 Main 30p | AAC | 9:16 | >50 MB; in a subfolder |
| 17 | Logo animation.gif | 5.8 MB | 10.0 s | 1920×1080 | GIF 30 fps | — | 16:9 | **DUPLICATE of `marmar-logo/full.mp4`** (frame-for-frame same animation, same length) |

### 5b. Pre-encoded project folders (`full.mp4` + 6 s `preview.mp4` + `poster.jpg`)
| # | Folder | full size | Dur | full res | Audio | Orient. |
|---|---|---|---|---|---|---|
| 18 | arcan-calendar | 4.36 MB | 35.0 s | 1280×720 | AAC | 16:9 |
| 19 | burghr-cola | 1.12 MB | 7.8 s | 720×1280 | AAC | 9:16 |
| 20 | burghr-food | 1.85 MB | 13.3 s | 720×1280 | AAC | 9:16 |
| 21 | burghr-website | 2.10 MB | 16.3 s | 720×1280 | AAC | 9:16 |
| 22 | club-01 | 6.67 MB | 19.3 s | 720×1280 | AAC | 9:16 |
| 23 | el-santo-tacos-motion | 0.50 MB | 6.4 s | 720×1280 | — | 9:16 |
| 24 | elevate-site | 2.29 MB | 16.1 s | 1024×1280 | AAC | 4:5 |
| 25 | eramex-cities-routes | 2.74 MB | 20.0 s | 720×1280 | AAC | 9:16 |
| 26 | eramex-eid | 3.13 MB | 24.3 s | 720×1280 | AAC | 9:16 |
| 27 | eramex-vsl | 4.84 MB | 39.7 s | 720×1280 | AAC | 9:16 |
| 28 | eramgroup-brands | 10.23 MB | 20.9 s | 720×1280 | AAC | 9:16 |
| 29 | erammedia-cube-journey | 4.36 MB | 23.7 s | 720×1280 | AAC | 9:16 |
| 30 | erammedia-egypt-branding | 0.89 MB | 10.5 s | 720×1280 | AAC | 9:16 |
| 31 | marmar-logo | 0.14 MB | 10.0 s | 1280×720 | — | 16:9 |
| 32 | mascot-animation | 0.78 MB | 9.3 s | 720×1280 | — | 9:16 |
| 33 | mega-home-logo | 0.08 MB | 4.0 s | 1280×720 | — | 16:9 |
| 34 | nafisa | 9.72 MB | 78.4 s | 720×1280 | AAC | 9:16 |
| 35 | summer-is-here | 0.62 MB | 6.0 s | 720×1280 | — | 9:16 |
| 36 | tbm-logo | 1.02 MB | 5.6 s | 720×1280 | AAC | 9:16 |
| 37 | tbm-shapes-motion | 1.58 MB | 20.0 s | 720×1280 | AAC | 9:16 |

All previews are H.264 Main, 360×640 or 640×360, silent, about 6 s. The folder sets are 720p at about 0.5–1.4 Mbps (eramgroup-brands and club-01 are higher). That's fine for thumbnails but soft for a fullscreen lightbox on a motion designer's site. Their original masters are not in the workspace.

**Duplicate check:** 8-frame strips over the full length were compared for every similarly named pair: El Santo reel vs tacos-motion, Elevate reel vs elevate-site, Burghr branch vs burghr-website, Eram Eid vs EramEx Eid, TBM demand vs tbm-logo, and TBM 15s vs tbm-shapes. **All are different pieces.** The only duplicate is #17 = #31. Result: **36 unique pieces**: 29 portrait 9:16, 4 landscape 16:9, 2 at 4:5, 1 square.

**Sizes:** 697 MB total. That's too heavy to ship as-is: 555 MB of 1080p masters at 9–19 Mbps, and 4 files over 50 MB. Each is under GitHub's 100 MB limit, but a 700 MB repo is slow, and every lightbox view would download tens of MB.

**Copy for videos:** no titles or descriptions exist anywhere. The only text is the filenames.

## 6. Existing bugs (summary)
- Hero: all content is fake (projects, clients, descriptions, the "video"). Nav and CTA links are `#`. The render loop never pauses. Reduced-motion is only partly honored.
- About file: dead CV link, phone isn't a `tel:` link, external links lack `rel`/target, dev "effect notes" toggle, placeholder reels, dead CSS, duplicate `.track` rules.
- Name/handle mismatch: "Karam" vs "Karama".
- Missing everywhere: meta description, Open Graph tags, favicon, `<main>` landmark in the hero file.
- No console errors and no failed requests on either page as they stand.

## 7. Git / repo state
- The workspace is **not a git repository**.
- `github.com/muhhammeddsayedd-prog/Ziad-Portfolio` exists, is **public** and **empty** (no commits, no default branch). Pushing won't overwrite anything.
- `gh` is logged in as `muhhammeddsayedd-prog`. The Vercel CLI 65.11 is logged in.
- Available locally: ffmpeg/ffprobe 9.0.2, Node 24.18, Playwright browsers (Chromium, Firefox, WebKit).
