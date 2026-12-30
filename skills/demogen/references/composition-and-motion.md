# Composition and motion

## Pick the timeline that fits the source

| Need | Scene and build |
| --- | --- |
| Let a workflow run and frame or annotate it | A scene with `steps` uses source-time action anchors, `trim`, and `holds`. Record with `scene capture` and re-edit with `composition build`. |
| Start with a graphic, title, or prepared assets | A scene with `mode: composition` and explicit `duration` runs on presentation time. Use `scene build` or `composition build`. |
| Cut among several browser takes, drawings, and narration | A composition scene uses recorded clips as `kind: video` overlays with `shot` ranges, plus diagram layers on the same timeline. Record the takes using their own scenes. |

Use one mode per scene. A project can keep the source capture scenes and the final hybrid edit side by side. In a capture scene, `start`, `end`, and named steps refer to source positions. A step ID anchors to the start of an action. Use a later assertion or an inspected offset for the completed result. An inserted presentation hold shifts subsequent starts. In compositions, define named `beats` at presentation times to anchor shots, chapters, or narration. Use an anchor or an expression such as `arrival + 200ms`. Numeric times are milliseconds. An overlay animation's `at` is relative to its own start. Path follower keyframes use presentation time and may refer to named anchors.

Use `demogen composition inspect <id>` to check compiled duration, chapters, events, beats, and any narration and captions. Use beat statuses `demonstrated`, `illustrative`, and `rollout-dependent` to preserve the distinction between evidence and explanation. Make a qualifier visible or audible where the audience needs it. Beat metadata alone lives in the archive.

## Give each layer a purpose

Overlays paint in YAML order on a 1920 × 1080 canvas. Establish the background first, then inactive structure, the subject, detail and labels, and the final emphasis. Keep captions clear of the evidence.

| Tool | Use |
| --- | --- |
| `layouts` | Solid, image, or video backdrop. In a captured workflow, `screen: false` gives a full frame to a title or cutaway. A `screen` box with position, width, optional height, border and radius creates a readable workflow inset. |
| Text, caption, image, video overlays | Titles and labels, visible explanations, original artwork, actual footage, and detail insets. Keep labels short. Use an asset's natural aspect ratio for inset boxes. |
| Top-level `captions` or narration `phrases` | Timed accessible text with player caption controls and VTT delivery. Use `kind: caption` overlays for designed on-screen text that stays in the picture. |
| Path and `follow` | Draw a stroke or attach its endpoints to moving layers. Animate a badge's progress along the route and tie its arrival to a reaction. |
| `focusPoints`, `shot.reframes`, and `cameras` | Connect browser proof to a diagram at the same canvas coordinate, reveal a readable close-up, or move a whole diagram together. |
| `poses` and chapter `transitions` | Carry the same layers between layouts with coordinated changes to position, scale, angle, opacity, or reveal. |

A hidden screen in a capture layout pauses the recording by default. Use `pause: false` when the real workflow should keep running behind a cutaway. A screen box fits the full source frame. Use a video overlay with a reframe when you need to crop into a particular region. Review what happens to the cursor and popups in the crop.

Use directional wipes or slides to show a meaningful shift across adjacent composition backdrops. Use a dissolve where the background changes and the subject continues. Composition backdrop transitions work with adjacent solid or image backdrops and clean joining edges. Overlay fades have their own timing. To change foreground artwork while keeping context, hold the common layers and animate the incoming or outgoing layers independently.

## Cut real footage into the drawing

Find a capture with the legible proof moment. A full recording can use its `result.json` as the source marker sidecar. When preparing an approved excerpt, rebase event times to the excerpt's start. A sidecar contains `duration` and `events` with `id`, `action`, `start` and `end`, in milliseconds. Keep the unmodified recording for verification, and only embed approved source pixels.

For example, take the `monthly-report` recording from [Setup and capture](setup-and-capture.md#record-a-sequence-with-a-visible-outcome). The capture output or the scene's `.demogen/.cache/monthly-report/current` pointer identifies its directory. Copy the approved `capture.webm` and `result.json` into `.demogen/assets/` as `report.webm` and `report-markers.json`. Save this as `.demogen/scenes/report-explained.yaml`.

```yaml
version: 1
id: report-explained
mode: composition
duration: 8s
background: "#172C32"
beats:
  - {id: proof, at: 2s, status: demonstrated, claim: A monthly report is available, evidence: Captured report-ready state}
  - {id: takeaway, at: 5s, status: illustrative, claim: Compare like periods, evidence: Editorial explanation}
focusPoints:
  result: {x: 960, y: 540}
overlays:
  - {kind: text, text: "What changed this month?", start: 0, duration: 2s, x: 120, y: 96, width: 1680, height: 150, size: 76, background: transparent}
  - id: browser-proof
    kind: video
    asset: assets/report.webm
    start: proof
    duration: 3s
    width: 1440
    height: 810
    focus: {anchor: result}
    shot:
      markers: assets/report-markers.json
      start: "report-ready - 300ms"
      duration: 2s
  - {kind: text, text: "Compare the same time period", start: takeaway, duration: 3s, width: 1300, height: 180, size: 58, background: transparent, focus: {anchor: result}}
chapters:
  - {title: The question, start: 0}
  - {title: Verify the result, start: proof}
  - {title: Read the result, start: takeaway}
```

The source window holds its last frame for the rest of the video layer. Choose the window deliberately so the viewer sees the meaningful action and its outcome. When the decision depends on a small UI element, add normalized source rectangles in `shot.reframes`, starting at `at: 0`. Use a wide context frame before the push toward the evidence. Use `focus: {anchor: result, point: {x: 0.42, y: 0.38}}` to align a measured point in a layer to the same canvas position as the next diagram. Review the before and after frames at the cut.

Use the example as a starting point for an evidence cut. For a longer story, the takeaway could lead to a diagram, a representative example, or another real workflow. When you need continuity, start the next image at the focal position of the proof. See [shot markers, reframes, and focus points](https://github.com/fractalsynapse/demogen/blob/0.1.8/docs/editorial-timeline.md#compose-shots-from-the-same-recording).

## Coordinate movement

Give the important object a unique overlay `id` and keep the layer alive while it should persist. Anchor connector points with `{layer: node-id, x: 1, y: 0.5}` for a right-center port. Values are normalized within the owning layer. A follower travels by path length as progress goes from 0 to 1. Put the path, nodes, and follower in the same camera group, or leave them all ungrouped. Use a beat to synchronize arrival, the receiving layer's response, and the relevant speech or caption.

Use local `animation` keyframes for a layer's continuous change. Set the initial state explicitly when an element should enter from a specific offset or opacity. Values include x and y offsets in pixels, uniform scale, rotation, opacity, and reveal. Reveal on a normal layer clips from its left edge. For a path it exposes more of the route. Use `poses` plus chapter transitions for persistent layers that take on discrete roles. Set an initial pose, give each pose the needed properties, and keep transitions for a layer inside its visible span. Poses resolve from the default transform, so specify every offset or visibility change that should persist. Use one motion source per posed layer, with fades or path following when appropriate. Stagger chapter pose changes when one visual response should follow another.

Use a named camera for groups that should pan and scale together. Position the shared geometry first. Mark a single focal destination for the motion and check for layout collisions at its start, midpoint, and end. Review seeking directly into a transition as well as playing through it.

See [layer motion and backdrops](https://github.com/fractalsynapse/demogen/blob/0.1.8/docs/composition-scenes.md), [screen frames and pauses](https://github.com/fractalsynapse/demogen/blob/0.1.8/docs/layouts.md), and [connected layers and shared poses](https://github.com/fractalsynapse/demogen/blob/0.1.8/docs/editorial-timeline.md#keep-moving-nodes-connected).

## Build the release handoff example

Copy [release-handoff.yaml](../examples/release-handoff.yaml) from the skill into `.demogen/scenes/` of a project. For a scratch project, create `.demogen/project.yaml` with `version: 1` and `name: Release handoff practice`. Copy the sibling `examples/assets/release-handoff/` directory to `.demogen/assets/release-handoff/` as well. Those three original SVGs supply the drawing grid and node outlines. All motion and timing are in the YAML.

```sh
demogen scene validate release-handoff
demogen scene build release-handoff --format standalone
demogen composition inspect release-handoff
demogen composition preview release-handoff
```

This exercise uses drafting imagery to make the moving relationships easy to see. The same drawing stays on screen as the nodes align, the line reveals, the badge travels, and the destination changes emphasis. The anchors and poses can also carry labels, photographs, chart elements, or application details through a different visual treatment. Try moving the two chapter poses while keeping the named ports. Change the viewer question and carry that same question to the ending. Use [narration and delivery](narration-and-delivery.md) when adding voice and checking video exports.
