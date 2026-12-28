# Composition-only scenes and motion

A scene with `mode: composition` starts from a solid canvas. It uses the same
overlays, layouts, chapters and export commands as a recorded workflow. Set an
explicit `duration` in milliseconds or with a unit such as `8s`. Use absolute
presentation times and the `start` and `end` anchors. Capture anchors, screen
frames, steps, holds and trims belong to capture scenes.

## Create a scene

The only required project file for a composition-only project is
`.demogen/project.yaml`.

~~~yaml
version: 1
name: Architecture explainer
~~~

Save this scene as `.demogen/scenes/explainer.yaml` and add an SVG diagram at
`.demogen/assets/map.svg`.

~~~yaml
version: 1
id: explainer
mode: composition
duration: 8s
background: "#101825"
chapters:
  - {title: Overview, start: start}
  - {title: How releases move, start: 3s}
layouts:
  - {start: start, duration: 3s, background: "#101825"}
  - start: 3s
    duration: 5s
    background: "#183150"
    transition: {kind: wipe-left, duration: 650ms}
overlays:
  - kind: text
    text: From catalog to workspace
    start: start
    duration: 3s
    background: transparent
    fadeOut: 360ms
  - kind: image
    asset: assets/map.svg
    start: 3s
    duration: 5s
    x: 320
    y: 180
    width: 1280
    height: 720
    animation:
      - {at: 0, x: 64, scale: 0.96, opacity: 0, reveal: 0}
      - {at: 900ms, x: 0, scale: 1, opacity: 1, reveal: 1, easing: ease-out}
~~~

~~~bash
demogen scene validate explainer
demogen scene build explainer --format standalone
demogen export web explainer
demogen video render .demogen/output/explainer/explainer.demogen --format mp4
~~~

Building the archive and JavaScript exports needs no environment, cache or
Docker runtime. Video encoding uses the matching renderer image. A composition
can also contain video overlays or video backgrounds as ordinary media assets.
Use a player or CLI with composition-only support for these archives.

## Animate overlay layers

An animation is an ordered list of keyframes. Each `at` is relative to the
layer's own start. Times must increase and fit inside the layer duration.

| Property | Meaning | Default |
| --- | --- | --- |
| `x`, `y` | Translation in canvas pixels relative to the layer's position | `0` |
| `scale` | Uniform scale around the layer center | `1` |
| `rotate` | Clockwise degrees around the layer center | `0` |
| `opacity` | Alpha multiplier on top of the layer's existing opacity and fades | `1` |
| `reveal` | Fraction of the layer exposed from its left edge in local coordinates | `1` |

Unspecified properties inherit their previous values. If the first keyframe
starts after zero, interpolation begins at the default values. The last frame
holds until the overlay ends. `easing` controls the interval ending at that
keyframe. Use `linear` (default), `ease-in`, `ease-out` or `ease-in-out`.
Seeking evaluates the same position, scale, angle and visibility as rendering
straight through. Add staggered reveals to independent SVG pieces to draw a
diagram over time.

## Transition between backdrops

Add `transition` to an incoming composition layout. Adjacent solid or image
backdrops support `dissolve`, `wipe-left`, `wipe-right`, `slide-left` and
`slide-right`. The transition starts at the incoming layout's start and must
fit inside its duration. Its `easing` defaults to `ease-in-out`.

A transition uses the previous backdrop as its starting image. Keep the
joining layout edges free of layout fades. Foreground overlays have their
own timeline, so a title or recurring diagram element can remain visible
through a background transition. To move foreground elements between
chapters, use overlay animations on the same clock. Wipes and slides move in
the named direction.
