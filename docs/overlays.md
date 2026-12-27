# Build a guided replay

Start with the [welcome capture](../README.md#record-a-demo). Keep its steps intact. Place your own four-second silent VP8 WebM clip in `.demogen/assets/detail.webm`. A close-up of a menu makes a good example. Demogen plays the prepared clip at its original rate. For a slowed replay, prepare the clip at the desired speed before adding it.

Save this small lower third as `.demogen/assets/band.svg`.

```svg
<svg xmlns="http://www.w3.org/2000/svg" width="900" height="106">
  <rect width="900" height="106" rx="18" fill="#101f42"/>
  <circle cx="56" cy="53" r="28" fill="#94ffdc"/>
  <path d="M43 53l9 9 17 -19" stroke="#101f42" fill="none" stroke-width="6"/>
</svg>
```

Replace the presentation fields of `.demogen/scenes/welcome.yaml` with this block. It needs a capture longer than two seconds.

```yaml
chapters:
  - {title: Introduction, start: 0}
  - {title: Menu replay, start: 2s}
holds:
  - {start: 2s, duration: 4400ms}
overlays:
  - kind: text
    text: Find a starter template
    start: 0
    duration: 1900ms
    background: "#101f42"
    color: "#94ffdc"
    fadeIn: 300ms
    fadeOut: 400ms
  - kind: video
    asset: assets/detail.webm
    start: 2s
    duration: 4s
    x: 480
    y: 200
    width: 960
    height: 540
    fadeIn: 350ms
    fadeOut: 500ms
  - kind: image
    asset: assets/band.svg
    start: 2s
    duration: 4200ms
    x: 510
    y: 832
    width: 900
    height: 106
    opacity: 0.95
    fadeIn: 300ms
    fadeOut: 400ms
  - kind: caption
    text: Choose the technology you use.
    start: 2s
    duration: 3900ms
    x: 610
    y: 832
    width: 790
    height: 106
    size: 36
    background: transparent
    fadeIn: 700ms
    fadeOut: 350ms
```

Rebuild with the application stopped.

```sh
demogen composition build welcome --format all
```

Open the generated script in the [embed](../README.md#embed-and-control-playback) and choose Menu replay. The desktop stops for 4.4 seconds while the inset plays. The band fades up before the caption reaches full brightness. Both clear before the desktop resumes.

## Timing and layout

- Start times refer to the original recording. A cue starting at the hold plays during the hold. Later starts move forward by the hold duration. Durations run on the presentation clock.
- Each video starts at its own zero. You can use the same file in two layers with independent start times. Match the box to the clip's aspect ratio to avoid stretching.
- Layers paint in YAML order. For a highlight, draw an unfilled SVG outline last. Position it in the original 1920 × 1080 coordinate system. The player scales the entire canvas together.
- An opacity of 0.8 gives a layer 40% opacity halfway through its fade-in. If both fades overlap, the smaller ramp sets the visible opacity. An overlay disappears at its end time.
- Keep the underlying recording safe to share. Overlays and trims leave the original pixels in the archive.

## Check a change

Run `node tests/install.mjs --desktop` against a matching image after building the workspace. The test uses two colored video tracks, overlapping image layers, lettering and a source hold. It checks the resulting colors at predefined points in three browsers and in both video formats. A successful seek alone cannot establish that a browser painted the requested frame.
