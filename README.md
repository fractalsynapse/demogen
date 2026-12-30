# Demogen

Demogen builds browser demonstrations and narrated or silent explainers from YAML. A Cordis CLI directs headed Chromium on a private Linux desktop. The recording includes the pointer, browser frame, native menus and file dialogs. Edit footage, diagrams, narration and captions on a shared timeline, then play the result offline or render a video.

**Pre-release** · [Qualification evidence](docs/checklist.md) · [Design decisions](docs/decisions.md) · [Platfolio acceptance](docs/platfolio.md)

## Build and install

Use Linux x86-64, Node 24.23.0, pnpm 12.30.1, Docker Engine and Compose v2 or later. For a published release, install `@fractalsynapse/demogen` and pull its matching `ghcr.io/fractalsynapse/demogen` image.

```sh
npm install --global @fractalsynapse/demogen@0.1.9
demogen runtime install
demogen --version
```

To add the CLI to an npm project, run `npm install @fractalsynapse/demogen` in that project and use `npx demogen`.

For development, build the CLI and image from the same checkout. The workspace uses pnpm's hoisted dependency layout so npm can also install the released CLI for a smoke test. If a checkout still has an older, symlinked pnpm tree, move its existing dependency folders aside and run `pnpm install --frozen-lockfile` to rebuild under the current layout. Run `npm install --no-save @fractalsynapse/demogen` to test the published CLI in this checkout without adding it to the source project's dependencies.

```sh
pnpm install --frozen-lockfile
pnpm build
docker build -f containers/Dockerfile -t demogen:dev .
export DEMOGEN_IMAGE=demogen:dev
mkdir -p "$HOME/.local/share/demogen"
(cd apps/cli && npm pack --pack-destination "$HOME/.local/share/demogen")
npm install --prefix "$HOME/.local/share/demogen" "$HOME/.local/share/demogen/fractalsynapse-demogen-0.1.9.tgz"
export PATH="$HOME/.local/share/demogen/node_modules/.bin:$PATH"
demogen runtime inspect
```

## Install the Demogen skill

Use Vercel's Skills CLI from your project. Follow the installer’s agent selection or pass `--agent` with the ID for a specific host. The skill guides your agent from a story brief to a finished video, with options for visual style, screen capture, motion, narration, and export.

```sh
npx skills add fractalsynapse/demogen --skill demogen --project
```

Open the project in your agent and ask, “Use the Demogen skill to suggest a video approach that helps newcomers understand this workflow.” See the [skill setup guide](skills/demogen/references/setup-and-capture.md#install-the-skill-and-the-cli) for agent targeting and manual installation.

## CI and releases

[Development](.github/workflows/development.yml) tests feature branches, staging and pull requests. [Production](.github/workflows/production.yml) tests and deploys the `latest` container on main. [Release](.github/workflows/release.yml) promotes the tested image and publishes the matching npm package when the maintainer pushes a tag such as `0.1.9`. See the [release guide](docs/releasing.md) for trusted publishing, approvals and verification.

## Record a demo

In an application checkout with a trusted service running at `http://localhost:3000`, run the following commands. Adjust the generated environment URL first if necessary.

```sh
demogen project init
demogen project doctor
demogen project validate
demogen scene build welcome --format standalone
demogen composition preview welcome
```

Open the printed local preview URL. Stop the preview with Ctrl+C. Try editing the generated `.demogen/scenes/welcome.yaml` file. Preserve the two steps to reuse the recording.

```yaml
version: 1
id: welcome
steps:
  - navigate: /
  - hold: 3s
chapters:
  - {title: Introduction, start: start}
overlays:
  - kind: caption
    text: Welcome to the dashboard
    start: 250ms
    duration: 2s
    fadeIn: 250ms
    fadeOut: 300ms
```

Rebuild without the application. The player and archive exports need only Node. Video rendering uses the local container with networking disabled.

```sh
demogen composition build welcome --format all
demogen video render .demogen/output/welcome/welcome.js --format mp4
```

The output directory holds a portable `.demogen` archive, a standalone script, a static `web/` directory, an MP4 and a WebM. Keep `.demogen/.cache` for future edits. The original desktop pointer and application pixels remain part of the recording.

## Build an animated scene without a capture

A composition-only scene declares its duration and draws on a solid canvas.
Use this for illustrated explainers, animated diagrams, title sequences and
presentations made from existing media. It builds the same archive, standalone
JavaScript and hosted player as a captured workflow.

    demogen scene build explainer --format standalone
    demogen video render .demogen/output/explainer/explainer.js --format mp4

Scene compilation and web exports run on the host. MP4 and WebM encoding use
the matching renderer image. See [composition-only scenes and motion](docs/composition-scenes.md)
for a complete example with SVG assets, keyframes and backdrop transitions.

## Edit browser footage and diagrams together

Use named story beats to connect a claim to its evidence. Trim and reframe
recorded clips in the scene, and align shots and diagram layers to the same
focus point. Picture cuts can follow narration phrase markers while captions
move with the voice. Attach connectors to moving layers and animate a
badge along the same path. Coordinate several layers at a chapter boundary
with [named poses and chapter transitions](docs/editorial-timeline.md#carry-a-drawing-through-several-chapters).
See the [editorial timeline guide](docs/editorial-timeline.md).

## Add narration and selectable captions

Use a recorded voiceover or generate speech from cue text with local
Piper or [Qwen3-TTS](docs/narration.md#generate-with-qwen3-tts). Qwen runs
on the CPU with separately installed model weights. Narration, captions, browser clips and overlays share the
scene timeline. Export a narrated video and a silent edition with captions.

    demogen narration generate explainer
    demogen scene build explainer --format standalone
    demogen video render .demogen/output/explainer/explainer.demogen --format mp4
    demogen video render .demogen/output/explainer/explainer.demogen --format mp4 --silent

See the [narration guide](docs/narration.md) for voice profiles, recorded
audio, caption tracks and provider plugins.

## Frame a workflow or add a title page

Use a timed layout to keep the desktop running beside a caption. The frame preserves the browser's aspect ratio. This example fits the welcome recording.

```yaml
layouts:
  - start: 500ms
    duration: 2400ms
    background: "#101e42"
    screen: {x: 600, y: 180, width: 1280, radius: 20, border: 3}
    fadeIn: 300ms
    fadeOut: 300ms
overlays:
  - {kind: text, text: "Your dashboard", start: 500ms, duration: 2s, x: 40, y: 482, width: 520, background: transparent}
```

Set `screen: false` to insert a title or full-screen video. The recording pauses by default and resumes when the layout ends. The [layout guide](docs/layouts.md) includes complete YAML, background images and video transitions.

## Add a guided replay

The [overlay guide](docs/overlays.md) shows how to pause a recording, play a video inset and fade in a lower third with a separate caption. Rebuild the scene from its saved capture after changing the presentation.

## Embed and control playback

```html
<script src="./welcome.js"></script>
<demogen-player scene="welcome" controls></demogen-player>
<script>
  const demo = document.querySelector('demogen-player')
  demo.addEventListener('loadedmetadata', async () => {
    await demo.goToChapter('Introduction')
    demo.setPlaybackRate(1.25)
    demo.play()
  })
</script>
```

For shared hosting, serve the generated web directory through HTTP with byte-range support. Use `player.js` once per page and a `src` pointing at each manifest. [Authoring, commands and player API](docs/guide.md) covers targeting, authentication, delivery formats and troubleshooting.

## Safety and limits

Only run projects and sites you trust. The generated local environment explicitly uses Linux host networking so Chromium can reach loopback. The container receives its own display, temporary profile and run directory. Credentials for a selected login travel through stdin. Authentication takes place before capture. Anything visible on the desktop afterward can appear in the output, including browser notifications, URL parameters and personal data. Use disposable accounts and inspect the result before sharing.

The default environment attaches to an existing service. Managed Compose mode requires isolated resources. See [maintenance](docs/MAINTAINING.md) for tests and [architecture](docs/architecture.md) for plugin boundaries. Licensed under [Apache 2.0](LICENSE).

## Test and extend

Run `pnpm verify` to check package boundaries, types, tests, builds and installation of the actual npm tarball. With the local image selected, run `pnpm desktop:test` for managed and attached environments, cancellation and offline export checks. Use `pnpm capture:test` for ten native round trips. The [qualification ledger](docs/checklist.md) distinguishes local results from release approval.

The CLI ships the browser bundle and project, scene, environment, user, theme and composition JSON schemas in its dist directory. See the [plugin guide](docs/architecture.md) to add a command or provider. The [Platfolio runbook](docs/platfolio.md) covers marketplace discovery and signed-in feedback with attachment verification.

## Prepare a private acceptance run

Follow the [runner setup](docs/distribution.md#prepare-a-private-runner) to verify and package the installed CLI, player, notices and matching Docker image. In an isolated Platfolio checkout, `pnpm run demo:acceptance` captures both workflows, stops the application stacks, edits the presentations and checks offline playback and video export. Keep generated media outside Git.
