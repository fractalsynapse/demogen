# Compose a demo with screen layouts

Use `layouts` for the canvas behind the overlays. Use `overlays` for text, captions, logos, highlights and other media on top. A layout can display the entire browser recording inside a smaller frame, or hide it for a title page or video break. Without an active layout the desktop fills the canvas.

## Put a title before a running demo

This example works with the cached `welcome` capture from the [quick start](../README.md#record-a-demo). Replace the contents of `.demogen/scenes/welcome.yaml` and run `demogen composition build welcome --format all`. The application can stay offline.

```yaml
version: 1
id: welcome
steps:
  - navigate: /
  - hold: 3s
chapters:
  - {title: Introduction, start: start}
  - {title: Walkthrough, start: 500ms}
layouts:
  - start: start
    duration: 2s
    screen: false
    background: "#101e42"
    fadeOut: 300ms
  - start: 500ms
    duration: 2400ms
    background: "#101e42"
    screen: {x: 600, y: 180, width: 1280, radius: 20, border: 3}
    fadeIn: 250ms
    fadeOut: 300ms
overlays:
  - kind: text
    start: start
    duration: 1750ms
    text: "Welcome to the dashboard"
    background: transparent
    y: 460
    height: 160
    size: 90
    fadeIn: 300ms
    fadeOut: 300ms
  - kind: caption
    start: 500ms
    duration: 2150ms
    text: |-
      Your projects
      at a glance
    align: left
    background: transparent
    color: "#94ffdc"
    x: 60
    y: 420
    width: 500
    height: 240
    size: 55
    fadeIn: 450ms
    fadeOut: 200ms
```

The title adds two seconds. The browser starts playing when the title clears. Half a second into the recording, the frame appears on the right and the caption appears on the left. All four exports use the same canvas coordinates and timing.

## Cut to a separate video and back

Put an approved silent clip in `.demogen/assets/release.webm`. In a scene with a step named `review`, add this item to the layouts list. Set the duration to the part of the clip you want to show.

```yaml
- start: review
  duration: 4500ms
  asset: assets/release.webm
  fit: contain
  screen: false
  fadeIn: 400ms
  fadeOut: 400ms
```

The workflow pauses just before the step. The video starts at its own zero, dissolves in, then dissolves back to the same screen. To let the workflow run behind the clip instead, set `pause: false`. A shorter clip holds its last frame. For a closing slide, use `start: end` with `screen: false` and give the title overlay the same start.

## Layout reference

| Key | Meaning |
| --- | --- |
| `start`, `duration` | Required. Start accepts an original capture time, step ID or offset such as `review + 250ms`. Duration is positive presentation time. Numbers are milliseconds. |
| `background` | Opaque six-digit hex color. Defaults to black. Quote hex strings in YAML. |
| `asset` | Optional image or video under assets. Use an SVG for gradients and illustrations. For a moving background, use a video together with a screen frame. |
| `fit` | Background media uses `contain` by default. Use `cover` to fill the canvas with a centered crop. |
| `screen` | Required. Use `false` to hide the workflow, or a frame with a required width and optional height. The complete recording fits inside that box at its original aspect ratio. |
| `screen.x`, `screen.y` | Top-left of the box on the 1920 × 1080 canvas. An omitted coordinate centers the box on that axis. |
| `screen.radius`, `screen.border`, `screen.borderColor` | Corner radius and inside border thickness in pixels. Both default to zero. The stroke defaults to white. |
| `pause` | Defaults to true on hidden screens and false on framed screens. Pausing inserts a presentation hold. |
| `fadeIn`, `fadeOut` | Dissolve between the full-size workflow and the layout. Omit for a cut. Overlay fades are independent. |

One layout can be active at a time. Anchor the overlays and chapter to the layout's start to align them. Later anchors move with inserted holds. Avoid adding another hold at the same point unless you want extra time. Durations run continuously across holds. Keep layouts inside the resulting presentation. A trim changes the active recording range, so choose anchors inside that range.

Text and caption layers accept `align: left`, `center` or `right`. The default is center. Use explicit line breaks, allow 1.2 times the font size per line and leave room for 20 pixels of horizontal padding on each side. Text appears above the layouts in the [overlay order](overlays.md).

Use a matching player and renderer for layout-enabled archives. An existing recording can be recompiled without recapturing the application. Keep sensitive information out of the original recording. A background, cutaway or trim leaves those pixels in the archive.
