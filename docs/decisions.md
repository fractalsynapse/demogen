# Demogen design decisions

Accepted for [Demogen #1](https://github.com/fractalsynapse/demogen/issues/1) and [Platfolio #752](https://github.com/fractalsynapse/platfolio/issues/752).

- Ship a scoped npm executable. Separate Cordis assemblies run the CLI, Linux container and browser player. Contract packages define capabilities. Providers own resources and register reversible effects.
- Capture the entire isolated X11 desktop at 1920 × 1080, 30 fps. Use headed Chromium, Playwright observation, XTEST gestures, GTK dialogs and GStreamer. Keep the real pointer in the recording. Never replace a recorded action with a DOM shortcut.
- Keep capture immutable. Resolve presentation anchors to media time. Offline edits, standalone and hosted playback, and silent MP4/WebM rendering share the same timeline. No JS evaluation for archive extraction.
- Treat scenes as data. Attach by default. Require explicit trusted host networking for loopback. Own only fresh execution resources. Never publish credentials, user profiles or generated footage.
- Require installed-package tests, repeated native capture, offline replay, both real Platfolio workflows and human review. Release, registry uploads and production promotion require separate authorization.

## Candidate handoff

On 2026-12-27 the maintainer confirmed FractalSynapse controls both `@fractalsynapse/demogen` and `ghcr.io/fractalsynapse/demogen`. This decision covers naming only. Registry access and publication remain separate release gates.

Prepare the runner inputs outside the checkout. Bind the tested npm tarball to a specific local image ID and record the source revision and file hashes. Keep the runner inputs separate from acceptance media, authentication material and GitHub runner credentials. Check the candidate offline before connecting a disposable runner to CI.

## Overlay rendering and browser verification

Check rendered pixels as well as playback events. Linux WebKit in the pinned image reported successful seeks but drew no pixels from detached or display-hidden video tracks. Keep muted decoder elements in layout inside the player, transparent and inaccessible to pointer and keyboard input. Remove them on replacement or disconnect. The canvas remains the only visible presentation surface.

## Screen layouts

For [#1](https://github.com/fractalsynapse/demogen/issues/1), keep the desktop recording immutable. Timed layouts compose a solid, image or video background, an optional aspect-preserving screen frame, then the existing overlays. A hidden screen inserts a hold by default so a title or cutaway does not consume recorded actions. Framed screens run by default. Layouts use the same anchors and presentation clock as overlays. Reject overlapping layouts after retiming. With no layout, retain the original full-screen output and archive shape. Resolve all geometry and transitions in the shared player for both web and encoded exports.

## GitHub Actions and npm registration

For [#1](https://github.com/fractalsynapse/demogen/issues/1), test feature branches, staging and integration PRs without registry write access. A push to main tests the runtime before publishing its commit image and updating latest. A bare major.minor.patch tag on main history promotes that same manifest, then publishes the matching public CLI through npm trusted publishing from release.yml. Keep id-token permission in the npm job alone. Staging the first 0.1.0 package on npm registers the name for trust configuration. The registration upload reserves 0.1.0. Use 0.1.1 for the first public CLI and matching image. Publish the CLI only from a numeric Git tag through Release.

## Source checkout dependency layout

Use pnpm with the committed lockfile and its hoisted dependency layout. This lets developers install the published CLI with npm from the source checkout for a smoke test. npm 11.21.3 crashed when it tried to deduplicate links in the previous pnpm layout. See the [npm resolver issue](https://github.com/npm/cli/issues/9459) and the [install instructions](../README.md#build-and-install).

## Retry npm registry verification

The 0.1.2 release published successfully, then reached its registry visibility deadline before public reads returned the version. Verify public integrity in a read-only job after publishing. Give the registry six minutes for ordinary propagation retries and keep the original tarball available for verification reruns.

## Composition-only scenes and motion

For [#1](https://github.com/fractalsynapse/demogen/issues/1), a scene can declare
an explicit presentation duration and compose directly on a solid canvas.
It has no environment, recorded steps, source video or capture provenance.
Capture scenes retain their existing timing, cache identity and archive shape.

Evaluate layer transforms, fades, reveals and backdrop transitions from the
presentation clock in the Cordis player. The offline renderer uses this same
player. Consecutive static composition backdrops can dissolve, wipe or slide
over one another. Layer keyframes control the motion of diagrams, labels and
other foreground content independently.

## Narration and caption tracks

For [#1](https://github.com/fractalsynapse/demogen/issues/1), use the existing
presentation clock for recorded narration, synthesized narration and timed
captions. Voice generation runs explicitly on the host through a replaceable
Cordis provider. Builds package the resulting audio so playback and video
export work offline. The initial provider invokes the separately installed
Piper executable and a locally provisioned voice model.

Keep caption tracks selectable and preserve them in silent exports. The video
renderer encodes the picture once per render and muxes the selected tracks.
A silent render omits the audio stream. Web playback uses the same cue
positions and supports independent caption and narration controls.

## Editorial timeline

Record the claim, its evidence and its status at named presentation beats.
Keep action markers in source time and editorial beats in presentation time.
Reframe immutable footage in the player. Let browser shots and diagram
layers refer to the same canvas point so a cut can retain its visual focus.
Keep diagram paths and nodes independently addressable.

Resolve narration and phrase anchors before compiling picture and captions.
When dialogue matching is enabled, measure active PCM windows and bake the
peak-limited gain into the packaged WAV so web and encoded output share it.

## Coordinated diagram motion

Resolve connector endpoints from the transformed ports of named layers.
Keep connectors, their nodes, and their followers in a shared camera space.
Sample the drawn connector and the travelling badge from the same polyline
on every frame. Give travel keyframes the same named presentation anchors
as destination effects so their timing remains aligned when an edit moves.

## Shared elements across chapters

For [#1](https://github.com/fractalsynapse/demogen/issues/1), author shared
diagrams as named overlays that keep their identity and stacking order across
chapters. An overlay can declare named poses, and a chapter can coordinate
pose changes across several layers in one time window. Holds and changes
compile to ordinary layer keyframes, so existing archive, connector, camera,
player and renderer semantics also apply to chapter transitions. Named poses
are relative to the layer's original transform and use the default motion
values for omitted properties. Shared motion owns the animation for that
layer. Use layer fades and path following alongside it. Reject unknown
targets and poses, overlaps on one layer, and windows outside a layer's
visible lifetime.

## Qwen3-TTS generation

For [#1](https://github.com/fractalsynapse/demogen/issues/1), register a local
Qwen3-TTS provider through the host Cordis assembly. The CLI ships a small
Python worker. The operator provisions Python, CPU PyTorch, Qwen3-TTS and
model weights separately. Generation is offline and CPU-only. Existing
archives and the browser player consume PCM without the synthesizer.
Include the contents of any reference recording in the narration cache
identity so replacing a take invalidates generated speech.
