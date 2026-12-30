---
name: demogen
description: Build and edit browser workflow demos, product walkthroughs, and animated explainers with the Demogen CLI and .demogen YAML. Use for desktop capture with native menus and file dialogs, timeline diagrams, narration and captions, standalone web embeds, or MP4 and WebM exports.
---

# Demogen

Inspect the target project's `.demogen/` directory, its README, and any existing scenes before writing YAML. Check `demogen --version` and the relevant command's `--help`. For a project-local npm install, use `npx demogen` in place of `demogen` throughout. If the CLI is missing, use the published `@fractalsynapse/demogen` package. Use `demogen runtime install` to get the matching Linux Docker image when capturing a workflow or encoding video.

## Record a browser workflow

1. If the project has no `.demogen/`, run `demogen project init`. Reuse the application's documented development setup and configure the environment URL and readiness endpoints. Attach to an existing test stack or use a dedicated managed Compose project. Use fixtures and disposable accounts for steps that modify data, and reference credentials through environment variables.
2. Write `.demogen/scenes/<id>.yaml` with `version: 1`, an `id` matching the filename stem, and `steps`. Prefer role and name, label, or test ID targets. Use `waitFor` for readiness, `assert` for expected outcomes, and `hold` for deliberate pauses. Give steps IDs to anchor chapters, captions, and layouts to the action. Use the scene's `select`, `upload`, or `download` actions to show the real controls and dialogs.
3. Run `demogen scene validate <id>`, then `demogen project doctor` and `demogen scene build <id> --format standalone`. Verify the application outcome and watch the recording at normal speed. Check that the cursor, native popups, and completed actions are visible. Review the source capture for sensitive material before distributing the embedded assets.
4. Keep `.demogen/.cache` to reuse the recording. For presentation edits, run `demogen composition build <id> --format standalone`. Capture again when steps, environment, identity, input timing, or fixtures change.

See [recording and exporting](https://github.com/fractalsynapse/demogen/blob/0.1.7/docs/guide.md) for environment, scene action, and asset syntax.

## Author or revise an explainer

For a composition-only project, create `.demogen/project.yaml` with `version: 1` and a `name`. Save a scene like this in `.demogen/scenes/explainer.yaml`.

```yaml
version: 1
id: explainer
mode: composition
duration: 4s
background: "#172C32"
chapters:
  - {title: Overview, start: start}
overlays:
  - kind: text
    text: From catalog to workspace
    start: 250ms
    duration: 3.5s
    fadeIn: 300ms
    fadeOut: 300ms
```

Run `demogen scene validate explainer` and `demogen scene build explainer --format standalone`. For a captured scene, use the same timeline to arrange screen clips, animated diagrams, and title cards. Use layouts to size the screen footage and set backgrounds. Connect each diagram to a specific idea or visible action. Use shared poses and chapter transitions when a diagram carries through the story.

Use narration cues for recorded audio or generated speech. Follow the voice profile setup for the selected provider. Demogen 0.1.7 includes CPU-only Qwen3-TTS and Piper providers. Run `demogen narration generate <id>` for synthesized cues before building. Verify that each line fits its slot and that captions line up with the picture. Reuse approved audio where available.

See [composition scenes and motion](https://github.com/fractalsynapse/demogen/blob/0.1.7/docs/composition-scenes.md), [editorial timeline](https://github.com/fractalsynapse/demogen/blob/0.1.7/docs/editorial-timeline.md), and [narration and captions](https://github.com/fractalsynapse/demogen/blob/0.1.7/docs/narration.md).

## Export and verify

- Preview with `demogen composition preview <id>`. Use the standalone `<id>.js` for a single-file embed or run `demogen export web <id>` for a hosted player with separate media files.
- Outputs default to `.demogen/output/<id>/`. Render an archive with `demogen video render .demogen/output/<id>/<id>.demogen --format mp4`. A standalone `<id>.js` also works as input. Use `--format webm` for WebM and `--silent` to omit narration while retaining captions.
- Open the exported presentation with the source application offline. Check the opening, chapter jumps, captions, and transitions. For rendered video, inspect duration and audio, video, and subtitle streams with `ffprobe` and watch representative sections. Report the output paths and the checks performed.
