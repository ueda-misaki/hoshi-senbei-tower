# 星煎餅タワー — Hoshi Senbei Tower

Misaki's signature game: stack star-shaped senbei as high as you can.
Born from her first Blender work (the star senbei she failed at, publicly,
for weeks). Read `MISAKI_DESIGN.md` in this repo FIRST — palette, mascot
and voice all come from there. This game must be unmistakably hers.

## Core gameplay
- Physics stacking (use matter-js from npm, bundled at build; no runtime CDN).
- Pieces fall one at a time from the top: star senbei (5-point, her sigil),
  round senbei, heart senbei, chipped star (missing one point, wobbly),
  mini star. Each drawn procedurally on canvas: baked golden-brown,
  sesame specks, soy-sauce glaze gradient, slight per-piece variation.
- Controls: drag horizontally to position (touch + mouse), release to drop.
  A faint drop guide line. Next-piece preview.
- Cracking: if a piece lands with high impact, it can crack (visual crack
  lines + crunch sound) — cracked pieces are weaker: a second hard hit
  breaks them into crumbs that vanish (and the tower may settle or fall).
  Soft landings never crack. Show a tiny "impact meter" flash so cracks
  feel fair, not random.
- Score: tower height (cm, playful scale: 1 senbei ≈ 8cm) + pieces placed;
  best record in localStorage. Game over when a piece falls off the plate
  or the tower collapses below half its max height after a drop settles.
- Occasional gentle wind gust (a "sigh" event, telegraphed 1s ahead with
  swaying grass/flag icon) pushes light pieces slightly — can be turned
  off in settings.
- Misaki commentary: a speech bubble with her face-less mascot (star senbei
  character) delivering rotating lines per MISAKI_DESIGN.md voice rules:
  calm stacking, nervous at height, panic on wobble, grief/comedy on
  collapse ("私の煎餅人生みたい…"), celebration on new record.
  At least 12 lines across situations, no immediate repeats.
- Sound: WebAudio procedural — soft drop thud (filtered noise+sine),
  crunch for cracks, tiny success chime per 50cm, collapse rattle.
  Mute toggle.
- Plate: a wooden tray on a picnic cloth (floral pattern from the memo)
  instead of a generic platform. Background: cream paper sky with slow
  drifting star dust.

## Tech (common)
- Vite + vanilla TypeScript + matter-js (npm dependency, bundled).
- Build to `docs/`, relative paths only, boot-error overlay, no runtime
  network, 390px responsive, README (how to play, build, deploy).
- Generate the star-senbei mascot with imagegen for the title/og image
  (cel style, muted colours, no people, no text); if it fails, report the
  exact error and draw the mascot in SVG.
- Codex: do NOT commit or push. `npm run build` until clean.

## Acceptance
- [ ] Build passes; pieces drop, stack, roll and settle believably
- [ ] Crack/break rules trigger on hard impacts only; crumbs clean up
- [ ] Height score + best record work; game-over conditions both trigger
- [ ] Wind event telegraphs and applies; can be disabled
- [ ] ≥12 Misaki lines rotate by situation; mascot present on title
- [ ] Playable one-handed on a 390px touch screen
