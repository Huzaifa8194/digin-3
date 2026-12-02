# Colosseum Cyber Range: design system

Page: `/colosseum/` (Vite multi-page entry `colosseum/index.html`, code in `src/colosseum/`).
Stack: the project's own Vite + TypeScript, GSAP + ScrollTrigger, Lenis, three.js (already in deps).
Skills used on every pass: `/awwwards` (concept, quality bar, QA) and Emil Kowalski's skills
(`emil-design-eng`, `animate`, `choreograph`, `review-animations`), Impeccable's craft floor.

## Brief
- Subject: Colosseum, a cyber range by DigiInn360 (CTF platform, KotH, premium labs, LMS).
- Audience: universities and training bodies, enterprise security teams, government.
- Job: make them want a demo. Every demo/contact action goes to `/contact/` (site rule).
- Assets: the brochure only (copy, shield logo, lime/black/travertine palette). No screenshots yet.
- Assumptions: contact email `cyberrange@digiinn360.com` (the brochure spells it two ways);
  the 50% university discount is public.

## Concepts (scored O / F / Fe / P, portability lower is better)
| | Idea | Anchor | Signature | Score |
|---|---|---|---|---|
| A. Name + place | The page is the Colosseum rebuilt as a range: the camera descends from the outer wall to the four gates, through the arena floor into the hypogeum, and the stands become the challenge library | The real building: 80 arches, 4 axial gates, the hypogeum's lifts and cells under the floor, the seating split into wedges | one scroll-driven camera through a wireframe Colosseum; library domains light their wedge of the stands | 5 / 5 / 4 / 1 |
| B. Material | The page is a live CTF: the visitor captures flags hidden in the copy and a scoreboard fills | CTF flags and scoreboards | flag{} strings that decode on hover | 3 / 4 / 4 / 3 |
| C. Formal | Everything sits on concentric ellipses, like the brochure's arcs | the brochure's own arcs | type set on elliptical paths | 3 / 3 / 3 / 4 |

Pick A: the name, the building and the product map onto each other point for point
(four gates = four modules, hypogeum cells = isolated team instances, lifts = on-demand
instances rising, stands split into wedges = 14 red + 11 blue domains, tesserae = tickets
= ways to run it). Stolen from B for a later detail only.

## Concept card
```
Idea:        The Colosseum, rebuilt in light as a cyber range you walk down into.
Metaphor:    The Flavian amphitheatre: wall, gates, stands, arena floor, hypogeum.
Signature:   One scroll-driven camera through a line-drawn Colosseum (three.js). Library:
             each domain lights its wedge of the stands, red side vs blue side.
Emotion:     Standing at night outside a lit stadium before the match.
Motion verb: RISE LIKE A LIFT. Things come up from beneath a floor line (clip from bottom,
             translate from 100%), the way the hypogeum lifts raised fighters into the arena.
Screenshot:  The arena from above with the floor open and lime team cells rising.
```

## Mapping (the rules the concept gives us)
| Building | Product |
|---|---|
| 80 arches, loader counts I to LXXX | real loading progress |
| 4 axial gates (Gate I to IV) | 4 modules: The Arena, Dominion, Gauntlet, Ludus |
| Hypogeum cells and lifts under the floor | an isolated network and on-demand instance per team |
| The stands, split into wedges | 25 domains: 14 red wedges, 11 blue wedges |
| Seating tiers | who it is for |
| Tesserae (numbered entry tokens) | 4 ways to run it |
| Walking in through a gate | the final CTA |

## Palette
| Role | Hex | Note |
|---|---|---|
| night (ground) | `#07090b` | arena at night |
| travertine (ink on dark, ground on stone sections) | `#efe9dc` | the stone the building is made of |
| stone-ink | `#121512` | ink on travertine |
| muted | `#8d958c` on night, `#5d6258` on stone | |
| lime (accent, light) | `#b6f23a` | brochure lime, used as light, never as a fill flood on black text blocks |
| forest (curtain) | `#0f3a22` | brochure dark green |
| red team | `#ff5f57` | |
| blue team | `#4fd8f0` | |
Lime-on-black is on the avoid list; the brand pins it, so it is used as *light in the night
scene* and balanced by travertine sections, not as a neon UI skin.

## Type
- Display: Archivo variable (wght 100..900, wdth 62..125), self-hosted
  `/fonts/colosseum/Archivo-var.woff2`. Headings wght 640, wdth 108, tracking -0.035em at
  display sizes. The wdth axis is the kinetic element (gate names stretch open as they arrive).
- Body: DM Sans variable `/fonts/colosseum/DMSans-var.woff2`, 17px / 1.55.
- Data/labels: DM Mono `/fonts/aeronexus/dm-mono-400-normal.woff2`, uppercase, 0.16em tracking,
  only for real data (numerals, coordinates, counts, domain counts, gate numbers).

## Grid, shape, motion
- 12 columns, 24px gutter, 5vw page margin (16px min on phones). Text aligns to col 1 or col 7.
- Radius: 0 for structure; tesserae are true ovals; buttons are pill-ended (arch ends).
- Eases: `--ease-out: cubic-bezier(0.23,1,0.32,1)` (UI), `--ease-lift: cubic-bezier(0.62,0,0.18,1)`
  (pass 2: the verb as a curve, heavy start, runs, settles on its stop; GSAP CustomEase `lift` is
  the same curve), `--ease-inout` (0.77,0,0.175,1) for big on-screen moves, GSAP `expo.out` for
  intros. Press: scale(.97) 160ms. Hovers 0.42 s in `--ease-lift` (rises, not colour swaps).
- One clock: everything on `gsap.ticker` (Lenis raf, the GL render, the driver).
- Driver: one variable `c` (camera chapter, float) computed from scroll position against
  anchor points per section. It drives the GL pose, gate index, feature index and theme.
- Idle: the camera breathes around its pose (slow sin drift + lagged pointer), dust drifts,
  team cells pulse. Paused under reduced motion.

## Sections
1. Loader: plan-view ellipse with 80 ticks, Roman numeral counter ("LII of LXXX arches") sitting
   inside the arena ellipse, real progress (fonts 60%, first GL frame compiled 90%), min 0.7 s.
2. Loader to hero hand-off (pass 2): the GL camera starts directly above the building in the same
   plan the loader draws. The loader's plan flies and shrinks into the "where you are" map in the
   header (it becomes the map), the night ground fades to reveal the real building in plan, and
   the camera swings down to the hero while the H1 lines rise. Loader removed by about 2 s, H1
   landed by about 2.5 s, scroll unlocked 0.8 s into the hand-off.
3. Hero: the building is larger and lower in frame (it arcs over the H1). Phones lift the scene
   into the top half (`lift`, a vertical view offset) and widen the FOV for portrait.
4. Intro: one large statement, camera closes in on the wall.
5. Gates (sticky, 4 steps). Pass 2 rebuilt the arrival:
   - The stands are cut by the four real axial passages (lower rows and podium, with a vault
     face), and each passage is drawn as 13 arched frames, floor rails and a centre line.
   - The camera stands on the sand looking out through the active gate's passage.
   - On arrival: the facade arch lights, a head of light runs down the passage from the outer
     gate into the arena (shader `uRun`, 1.3 s), then a ring floods across the arena floor.
   - DOM: the module name rises through its own floor line (clip + translate 108% to 0, `lift`
     ease, 0.28 s delay so it lands with the light), the wdth axis opens 78% to 118%, the floor
     line draws, kind and copy follow at 0.7 / 0.8 s. The old gate sinks back in 0.4 s.
   - Dominion is framed from above the hill: four teams (red, blue, lime, travertine squads with
     trails) mass at their sides; one holds the hill, the next charges as the hold runs out, and
     the pennant and a capture ring take the new holder's colour every 2.8 s.
6. Hypogeum (sticky): floor opens, team cells rise; four security facts. The floor now writes
   depth while closed, so nothing drawn on the sand is hidden by it.
7. Library = the stands (the signature, pass 2). Head first (claim + 200+ while the camera
   climbs), then a sticky stage (230svh): camera straight overhead, bowl centred, red list on the
   west, blue list on the east, and the wedges re-mapped so red really holds the west stands and
   blue the east. The active domain: its wedge seats brighten and swell in a crowd wave front to
   back, its wedge outline draws in team colour, a leader line runs from the list to the wedge
   (DOM SVG, re-projected every frame), and the domain's name rises through a floor line on the
   arena sand ("Blue team · 06 / 11"). Priority: hover/focus > pinned (click, `aria-pressed`) >
   scroll sweep (scrolling through the stage walks the 25 wedges) > idle (after 2.6 s the light
   moves round the stands every 2.2 s). Phones: the bowl holds the top 44svh and the domains
   become tokens under it (short names, the full name kept as the accessible name), no leader.
8. Night to stone (pass 2): the travertine section is a wall that rises like a lift, and its top
   storey is an arcade. Through the arches you still see the live GL night, so the openings
   parallax. A faint daylight wash spills up off the stone. The same arcade forms the bottom of
   the wall, so you leave the stone through its ground arcade back into the night. The GL render
   pauses while the stone covers the screen (`stone-full`). Tiers rise through their own top
   rule (one entrance per container, 0 / 80 / 140 ms); the 50% tessera stamps on with a small
   overshoot.
9. Ways to run it: four tesserae, now links to /contact/ ("Pick yours"): the token lifts off its
   plinth on hover or focus, the title's underline draws, press scales .97; tilt on fine pointers.
10. Enter: the arch opens with scroll (lime sill at its threshold); at 42% the two H2 lines rise
   through the threshold, copy and CTA follow. Nothing is clickable until it is visible.

## Micro-interactions (one per role, all in the verb)
- CTA buttons: a travertine platform rises through the pill (clip from the bottom) while the label
  rolls up and the arrow travels; same on `:focus-visible`; `:active` floods and scales .97.
- Nav: the label rides up out of its slot and the accent copy rises in; the current section keeps
  an underline.
- Domain buttons: wedge + leader + arena name (above); the row nudges 6 px toward the bowl.
- Tesserae: the token lifts 14 px with a deeper shadow; the underline draws.
- Brand: the shield lifts 3 px.
All hovers are gated behind `(hover: hover) and (pointer: fine)` and mirrored on focus-visible.
Reduced motion keeps a visible state (fill, underline) with no movement.

## Post-processing decision (pass 2)
No bloom pass. The lime glow comes from additive blending and the passage shader's head
brightness. A full UnrealBloom chain roughly doubles fill cost on a line scene like this and
would need a selective layer to keep it to lime; not worth it against the 60 fps budget. DPR caps
stay at 1.75 desktop / 1.5 phone.

## Inspiration (pass 2)
Mechanisms adapted, not looks:
- Igloo Inc (abeto), Awwwards Site of the Year 2024 (https://awwwards.com/igloo-inc-case-study.html):
  the intro renders in-engine and flows straight into the site, shaders compiled behind it. Ours:
  the loader plan is the GL plan and becomes the header map while the camera descends.
- Orano (Immersive Garden), Site of the Month (https://www.awwwards.com/orano-from-immersive-garden-wins-site-of-the-month-novemeber.html):
  edges-only LineSegments, and a focus point in the UI driving the scene's effect. Ours: the
  hovered domain is the focus point that lights its wedge, draws the leader and names the sand.
- The Obsidian Assembly (Fiddle.Digital), SOTD 18 May 2026, Animations 8.2 (https://www.awwwards.com/sites/the-obsidian-assembly):
  sections arrive slowly out of a near-black ground. Ours: gate copy arrives after the light.
- Lando Norris (OFF+BRAND), Site of the Year 2025 (https://www.awwwards.com/sites/lando-norris):
  the concept keeps moving at rest and answers the pointer. Ours: crowd wave, wedge cycling, KotH loop.
- Vaulk (LEOLEO), SOTD June 2026, "3D wireframe" element (https://www.awwwards.com/inspiration/3d-wireframe-vaulk):
  architecture as a drawn wireframe the product lives in. Ours: passages as drawn arched frames.

## Next pass (open)
- Real product UI (scoreboard, challenge card) once screenshots exist; the arena label is the
  natural place for a live scoreboard moment.
- Hypogeum "under" to library head still reads as a camera swing on fast scroll; try a straight
  vertical lift out of the pit.
- Hero idle: a slow sweep of light round the arcade.
- Measure on a real mid-range phone: FPS in the gates (passage shader) and the library (6k points).

## Reduced motion / no JS
No Lenis, no scrub, GL renders one still frame. Sticky stacks become plain flow with every
item visible. Without JS every section is readable top to bottom.

## Pass 3
Self-score before: Design 7.5, Usability 7.4, Creativity 7.8, Content 7.3 (about 7.5).
Mid-pass the user asked for "more colors, more shine, more dazzle, more wow, more detailing", so
the pass has two halves: the planned fixes, and a light and colour layer on top.

### Direction decisions
- **unslop is used for craft tells only.** The user overrode the glow and colour rules: glows,
  bloom and colour stay and grow. What unslop still governs here: the 4px spacing grid, copy
  (no trailing periods on headlines, subheads and captions, no hype, no eyebrow), decorative
  uppercase labels, loops that mean nothing, uneven sizes, small-text tracking.
- **Uppercase mono is for data only.** `.mono` is now DM Mono 13px, sentence case, tabular
  figures. `.caps` (uppercase, 0.14em) is kept only where the label is a real numeral or a
  coordinate: Gate I to IV, the gates rail, the loader's coordinates. Everything else (map label,
  gate kinds, domain headings, tessera owners, the email, the copyright) is sentence case.
- **No eyebrow over the H1.** "Colosseum Cyber range · a DigiInn360 product" moved under the
  hero's use list as a quiet line. It also stopped wrapping into the map on phones.
- **Display weights stay at 600 to 700.** Archivo at 600+ with the wdth axis is the brand's
  monument voice (the brochure is heavy). Tracking is capped at -0.04em (was -0.045/-0.05).
- **Loops kept:** the camera's breath, crowd twinkle, KotH contest, cell pulse, embers and passage
  riders (each one is the concept alive, inside the GL moment). **Loops removed:** the active
  wedge outline's throb and the passage shimmer after the run (decoration with no meaning).
- **Bouncy tilt removed** on the tesserae (`elastic.out` to `power3.out`); the 50% stamp keeps one
  small overshoot as the page's one stamped token.

### Colour story (each colour means something)
Travertine and night stay the base. The chapter's light is a `tint` key in the camera keys and
drives the arcade sweep, the embers and the horizon:
| Chapter | Light | Meaning |
|---|---|---|
| Outer wall, intro, gates | torch gold `#ffb25e`, dusk violet sky with an amber horizon band | the old stone at night |
| Gates | lime light runs down the passage, riders and a light shaft follow it | the product entering the arena |
| Dominion | red, blue, lime, travertine squads | the teams |
| Hypogeum, lift | lime embers rise off the cells | the range itself |
| Stands | red west, blue east | red and blue teams |
| Into the stone | sunrise `#ff9562` on the horizon, a warm daylight spill over the arcade | day breaks on the travertine |
| Finale | everything: all four gates lit, the house in team colours with a torch-gold and lime wave, embers everywhere, a ring of light floods the sand | you walked in |

### Light and detail (GL)
- **Bloom** (UnrealBloomPass): the scene is light on black, so a luminance threshold (0.42) already
  selects the lit parts. The blur chain starts at a quarter of the drawing buffer (`bloom.setSize`
  after the composer resize), the composer target has 4x MSAA so lines stay clean, DPR caps
  unchanged (1.75 / 1.5). Strength rises in the stands and at the finale. All shader colour
  constants moved to linear space because the OutputPass now encodes sRGB.
- **Arcade sweep and glint:** a chapter-tinted light walks round the arcade (strongest in the
  hero: this is the hero's idle life) and a thin specular glint races along the arch lines every
  ten seconds. Injected into the wall's `LineBasicMaterial` with `onBeforeCompile`.
- **Carved numerals:** the entrance numbers I to LXXVI are cut over the ground-floor arches as
  line strokes, skipping the four axial gates exactly as the real building does.
- **Embers, riders, shafts, flare:** sparks rise off the sand (or off the cells when the floor is
  open), motes ride each lit passage inward, a light shaft falls through each open gate, and the
  running head of light flares. Embers and riders move entirely in the vertex shader.
- **Sky:** a backside sphere with a horizon band (none below the ground line).

### Planned fixes
- **Finale.** The DOM arch with its 300vmax black box-shadow is gone (it made the dead frame). The
  GL camera now stands outside Gate I (`out`), walks through its passage (`thru`) while the light
  runs ahead of it (`run` is tied to scroll here), and steps onto the sand (`in`) as the house
  lights up (`lit`). The question rises as soon as you stand at the gate (`is-near`), the copy and
  CTA rise from a lime arena-floor line once you are on the sand (`is-open`, 62%). Focus inside
  the section opens it at once. A scrim sits under the copy only.
- **Pit to stands.** A `lift` key between `under` and `plan`: the camera rises nearly straight up
  over the open floor, still looking down at the cells, so a fast scroll reads as a climb.
- **Who it is for.** The tiers are steps of seating (the cavea in daylight): three columns rising
  from the arena towards the wall, each tread carries seat marks, risers join them. A pen climbs
  the stairs (tread, riser, tread) and each tier's words rise after their tread. The heading is
  cut into the stone (light on the lower lip). The Flavian dedication over the old entrance runs
  as an attic inscription band before the bottom arcade.
- **The new interactive moment: name a team, raise its cell.** At the last step of the hypogeum a
  console asks for a team name. Submit and that team's cell rises from the pit on a lift (shader
  pick, smootherstep timing), in its team colour, with a label projected over it: the name and
  its own network (example addresses, 10.20.n.0/24, never shared). Up to six teams; the list
  under the input shows the three newest. It explains the product's core promise (a dedicated,
  isolated network and instance per team) by letting the visitor provision one.
  Access: a real form, labelled input, Enter submits, an inline error for an empty name with
  `aria-invalid`, a polite status line announces "X has its own cell on network Y, isolated
  from every other team". Focusing the console from the keyboard scrolls the camera to the open
  pit. Phones: the console takes the place of the facts on that step. Reduced motion and no-GL:
  the console sits in flow, the list is the visualisation. Without JS it is hidden.
- **Entrances, one per container.** Section headings rise line by line through a mask (SplitText,
  lead line first, gaps shrink 90/60/40 ms), then a band of light runs across them once. The H1,
  the gate names and the finale heading get the same shine when they land. The tesserae rise off
  their plinths in a wave (0/100/170/210 ms, words just behind). Exits stay faster than entries
  (gate names sink in 0.4 s, arena names in 0.18 s). Entrances run from the scroll driver:
  Chrome's IntersectionObserver counts a target clipped to nothing as not intersecting.
- **Pointer light.** Buttons carry a lime glow at rest and a lit rim that follows the pointer;
  the tesserae are bone with a sheen that follows the pointer; the 200+ glows.
- **Count fix.** 200+ now counts from the driver when the number comes into view (it could stay
  at 0 after a jump).
- **Map ticks.** 80 arch ticks round the header map, the four gates longer.
- **Frame cost.** No per-frame object allocation in the pose interpolation (it writes into
  reused objects), DOM writes only on change (words, gate bar, map), embers and riders in the GPU.

### Inspiration (pass 3)
- Metropolis Test Drive (ToyFight), SOTD 12 Aug 2025, Animations 8.2
  (https://www.awwwards.com/sites/metropolis-test-drive): the product is explained by letting the
  visitor run it as a demo. Ours: provision a team and watch its isolated cell rise.
- CrowdStrike Adversary Universe (Jam3), SOTD 10 Oct 2021, Animations 8.0
  (https://www.awwwards.com/sites/crowdstrike-adversary-universe): security told as a world you
  choose a character in. Ours: you name your team and it gets its place under the arena.
- NEVERHACK, SOTD 3 Jun 2025 (https://www.awwwards.com/sites/neverhack): a cybersecurity site
  with a 3D hero and scroll-driven chapters in a two-colour system. Ours: chapter colour carried
  by one tint key, never a rainbow.
- Lusion v3, SOTD 2 Oct 2023 and Site of the Year 2023 (https://awwwards.com/sites/lusion-v3): one
  continuous lit scene, bloom used as material, light that answers the pointer. Ours: bloom on a
  line scene, the arcade sweep, the pointer rims.
- Hexens (Concept Studio), nominee 2023, cybersecurity, 3D hero element with gestures
  (https://www.awwwards.com/sites/hexens): security as a single sculptural object. Ours: the
  building is the object, carved numerals and inscription as its detail.

### Next pass (open)
- Measure bloom + MSAA on a real mid-range phone; if it drops, `samples: 0` and half bloom on phones.
- The finale's gold wave can blow out the centre behind the heading on very bright screens:
  consider capping seat alpha where the camera looks.
- Real product UI (a scoreboard on the sand) once screenshots exist.
- A sound toggle for the finale (crowd roar), off by default.

## Hotfix (after pass 3): no MSAA on the composer target
On real Intel GPUs through ANGLE/Direct3D 11, a `HalfFloatType` render target with `samples: 4`
rendered the whole scene black (SwiftShader, used for headless QA, drew it fine). The composer
target is `samples: 0`. Do not re-enable MSAA there; if lines need smoothing, add an SMAA/FXAA
pass after `OutputPass`. Always QA on the real GPU: `node tools/.colosseum-snap-gpu.mjs <url> <dir>`.
