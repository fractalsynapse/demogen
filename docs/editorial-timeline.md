# Edit an explainer on one timeline

A composition scene can cut between live browser recordings and diagrams on
the same canvas. Keep the original recording intact and save approved source
excerpts with any action markers you want to use in the edit. The embedded
player and video renderer use the same picture timeline.

## Record the story and the evidence

Add named `beats` at absolute presentation times. Each records a claim, the
evidence supporting it and its status. The available statuses are
`demonstrated`, `illustrative` and `rollout-dependent`. The archive and
`demogen composition inspect` expose this metadata. The player does not
display it unless you add a visible label or chapter. An overlaid shot, a
chapter, or an audio cue can start on a beat or at an offset from it.

## Compose shots from the same recording

~~~yaml
version: 1
id: verify-and-explain
mode: composition
duration: 11s
background: "#10252A"
beats:
  - id: verify
    at: 0
    status: demonstrated
    claim: Inspect a verified release
    evidence: Recorded release details from the public catalog
focusPoints:
  release-badge: {x: 640, y: 360}
overlays:
  - id: recorded-release
    kind: video
    asset: assets/release.webm
    start: verify
    duration: 4s
    width: 1920
    height: 1080
    focus: {anchor: release-badge, point: {x: 0.333333, y: 0.333333}}
    shot:
      markers: assets/release-markers.json
      start: "open-details - 300ms"
      duration: 2s
      reframes:
        - {at: 0, x: 0, y: 0, width: 1, height: 1}
        - {at: 900ms, x: 0.2, y: 0.1, width: 0.6, height: 0.6, easing: ease-out}
  - id: diagram-badge
    kind: text
    text: "0.1.0"
    start: 4s
    duration: 5s
    width: 270
    height: 110
    focus: {anchor: release-badge}
    animation:
      - {at: 600ms, x: 0}
      - {at: 2s, x: 510, easing: ease-in-out}
  - id: release-route
    kind: path
    color: "#9FE5BC"
    x: 640
    y: 380
    width: 500
    height: 144
    start: 5s
    duration: 4s
    stroke:
      width: 5
      points: [{x: 0, y: 0.4}, {x: 0.4, y: 0.4}, {x: 1, y: 1}]
    animation:
      - {at: 0, reveal: 0}
      - {at: 1s, reveal: 1, easing: ease-in-out}
~~~

The shot starts in media time. Use a numeric offset, or supply a JSON
sidecar with `duration` in milliseconds and `events` containing
`id`, `action`, `start`, and `end`. A capture's `result.json` can serve as
the sidecar for an untrimmed recording. When making an excerpt, rebase the
events to the excerpt. Sidecar data is read at build time and stays outside
the archive. The shot plays from its source start for the specified source
duration and then holds its final frame while the layer is visible.

A reframe describes a normalized source rectangle. The first rectangle
starts at zero and the following rectangles are interpolated at layer
time. Demogen fills the output rectangle with a centered, aspect-preserving
crop. A focus point positions a normalized point in a layer on a named
canvas coordinate. It replaces the layer's explicit x and y. Path points
are normalized within their layer and reveal follows the length of the
path. Use a unique optional `id` for each independently animated layer.

Put related layers in a shared camera group to move through a diagram
without moving the objects relative to each other. Give each layer
`group: map` and define the matching camera. Its position and scale are
relative to the canvas center and compose with each layer's own motion.

~~~yaml
cameras:
  map:
    start: 4s
    animation:
      - {at: 0, scale: 1}
      - {at: 2s, x: -220, scale: 1.3, easing: ease-in-out}
~~~

Trim and crop are editorial tools. Put only approved imagery in the
referenced sources because archives and exports include the source assets.

## Keep moving nodes connected

A point on a path can name a layer. Demogen interprets its normalized x and
y as a port on that layer and follows the layer's translation, scale, and
rotation. Points without a layer are normalized within the path itself.
Use ordinary points for bends and named ports for points that travel with
a node. Keep the nodes, path, and badge in the same camera group, or leave
them all ungrouped.

~~~yaml
beats:
  - {id: depart, at: 3s, status: illustrative, claim: Release leaves the catalog, evidence: Diagram}
  - {id: arrive, at: 6s, status: illustrative, claim: Release reaches the workspace, evidence: Diagram}
overlays:
  - id: release-route
    kind: path
    start: 0
    duration: 8s
    color: "#9FE5BC"
    stroke:
      width: 6
      points:
        - {layer: hub, x: 1, y: 0.5}
        - {layer: workspace, x: 0.25, y: 0.5}
  - id: release-badge
    kind: image
    asset: assets/release-badge.svg
    start: 0
    duration: 8s
    width: 168
    height: 72
    follow:
      path: release-route
      keyframes:
        - {at: depart, progress: 0}
        - {at: arrive, progress: 1, easing: ease-in-out}
~~~

Add the named `hub` and `workspace` layers to the same overlay list. Their
ports follow their transforms while the entire diagram stays in one camera
space. Apply reveal and opacity to the connector itself. Keep the
connector's geometry anchored to its points. A port can attach to an
ordinary layer, and a follower travels on a path.

Follow keyframes use presentation time, including named beats and voice
phrases. They place a layer's center at a proportion of the route length.
The first and last progress values hold outside their keyed interval. Add
an overlay or a camera move at the arrival beat to tie the response to
that same time. Existing local scale, rotation, and fades can animate
the travelling badge while its route is changing.

## Edit from the voice

Picture and voice have independent starts, so a spoken line can lead into
the next shot. A narration cue can have an `id` and named `phrases`. Give
each phrase a relative `at`, a `duration`, and its caption `text`.
Anchoring a picture layer or chapter to the phrase keeps it attached when
the narration moves. For a generated cue, phrase captions take the place
of the default full-cue caption. Leave room for the actual spoken duration.

~~~yaml
narration:
  - id: explanation
    start: "verify + 2s"
    duration: 4s
    voice: narrator
    text: "The team decides when to use this version."
    phrases:
      - {id: adoption, at: 0, duration: 2s, text: "The team decides when to use this version."}
dialogueLevel: -21
~~~

With `dialogueLevel`, Demogen measures active speech windows in 16-bit PCM
WAV narration and matches their approximate RMS level in dBFS with a peak
limit. The packaged waveforms carry the adjusted gain to the web player
and video exports. Omit this field to preserve the input levels and to
use MP3 or M4A narration as-is.

## Carry a drawing through several chapters

Keep a layer in `overlays` for as long as it should be visible. Give it an
`id` and reusable `poses`. Set `initialPose` if it should start in a specific
pose. In each chapter, list the poses for the layers that should change
together. Each layer keeps its place in the overlay stack. Put a persistent
drawing surface beneath browser footage so the footage can enter and leave
the drawing without moving the shared layers.

~~~yaml
version: 1
id: build-a-workspace
mode: composition
duration: 10s
beats:
  - {id: assembly, at: 3s, status: illustrative, claim: "Mount the release", evidence: "Workspace drawing"}
overlays:
  - id: drawing
    kind: image
    asset: assets/workspace.svg
    start: 0
    duration: 10s
    x: 600
    y: 310
    width: 1000
    height: 550
    initialPose: outline
    poses:
      outline: {opacity: 0.35, scale: 0.8}
      assembled: {}
  - id: version
    kind: text
    text: "0.1.0"
    start: 0
    duration: 10s
    x: 200
    y: 500
    width: 160
    height: 64
    poses:
      in-hand: {}
      mounted: {x: 820, y: 40, scale: 0.85}
chapters:
  - title: Verify a release
    start: 0
  - title: Mount the release
    start: assembly
    transitions:
      - start: "assembly - 300ms"
        duration: 1200ms
        poses: {drawing: assembled, version: mounted}
  - title: Inspect the release
    start: 7s
    transitions:
      - duration: 800ms
        easing: ease-out
        poses: {version: in-hand}
~~~

A transition starts at its chapter's timestamp unless you provide a
`start` with another timeline position or anchor. Its duration measures
presentation time. Give a chapter several transitions to stagger its
handoffs. Each layer holds its current pose until its next transition
starts. The transitions for one layer must fit its visible lifetime and
may touch at their endpoints.

Pose properties use the same values as overlay motion. `x` and `y` are pixel
offsets from the base position. `scale` and `rotate` are relative to the base
layer. Each pose starts from the default transform and appearance, so
leaving a property out restores its default. The default easing is
`ease-in-out`. Use layer fades or path following alongside poses. A posed
layer takes its motion from chapters. Demogen compiles it to the same keyframes
used in standalone playback and video rendering. To switch artwork, keep
both layers in the drawing and coordinate their opacity and transforms in
one transition.
