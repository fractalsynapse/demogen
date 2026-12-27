# Recording and exporting

[Quick start](../README.md) · [Runtime](architecture.md) · [Acceptance](platfolio.md)

## CLI

Run `demogen --help` for the command inventory. A failure exits nonzero. Use `--json` for the final result on stdout. Progress and errors use stderr. A scene name is a filename stem. Run commands from a project subdirectory or supply `--project /path/to/checkout`.

| Command | Effect |
| --- | --- |
| `project init` | Create a new .demogen directory. Existing directories are preserved. |
| `project validate`, `project doctor` | Parse all profiles and references, or check project discovery and the image version. |
| `runtime inspect`, `runtime doctor`, `runtime install` | Inspect a local Docker image or pull and check it. Set DEMOGEN_IMAGE to override the release image. |
| `environment list`, `environment status [name]` | List environments or poll their readiness URLs. |
| `environment up [name]`, `environment down [name]` | Supervise an isolated managed project. Attach mode never starts or tears down services. |
| `scene list`, `scene validate [id]` | Report available scenes or compile references without browser startup. |
| `scene run id` | Perform real actions without recording. This can modify application data. |
| `scene capture id` | Run and retain a new source recording. |
| `scene build id` | Capture and compile a new archive and standalone player. |
| `composition build id`, `composition inspect id` | Recompile or inspect timing from the current cached capture. |
| `composition preview id` | Serve the standalone presentation on loopback until interrupted. |
| `export standalone id`, `export web id` | Export an existing capture with current presentation edits. |
| `video render file` | Validate a portable archive or extract an embedded payload. Choose mp4 or webm. |

Use `--all` instead of a scene id for serial batch generation. Use `--format standalone|web|mp4|webm|all` on builds. `--output` replaces the output root. Video render writes directly into that directory, or next to the input by default.

## Project files

Version 1 JSON schemas ship in the npm package under `dist/*.schema.json`. Associate project, environment, user, theme and scene schemas with the respective YAML files in your editor. Paths for assets and fixtures start at .demogen. Use one unique basename per upload or expected download.

A project names a default environment and optionally a theme. A scene overrides either. The CLI's `--environment` takes precedence. Put named YAML files under environments, themes, scenes and users. The scene id must match its stem. Timing accepts milliseconds as numbers or strings such as `750ms` and `1.5s`.

```yaml
version: 1
name: Training
environment: local
interaction: {move: 650ms, hover: 220ms, pause: 350ms, typing: 70ms, seed: 42}
```

This environment attaches to a running local cluster.

```yaml
version: 1
url: http://127.0.0.1:5173
network: host
lifecycle: attach
readiness: [http://127.0.0.1:5173/status]
compose: [../compose.yaml, ../compose.dev.yaml]
```

Use host networking only for a trusted application. On a named Docker network, supply the container-reachable URL and host-reachable readiness URLs separately. Managed mode requires Compose files, a fresh project name and dedicated storage. Explicit environment up retains ownership until down. Automatic startup is paired with teardown. Clear conflicting ports or remove shared resource declarations before retrying. Never edit the Compose configuration between up and down.

Login uses a named user profile. A successful login must expose an authenticated target. Use disposable local accounts. Keep credentials in the invoking environment.

```yaml
version: 1
path: /login
fields:
  - {label: Email, valueFrom: DEMO_EMAIL}
  - {label: Password, valueFrom: DEMO_PASSWORD}
submit: {role: button, name: Sign in}
authenticated: {role: heading, name: Home}
```

## Scene actions

Use one action per step. Use exact names and a zero-based index only when multiple matches are intentional. Normal targets use role and name, label, text, testId or css. Pointer actions also accept desktop x and y coordinates. Use CSS for native file inputs, and the accessible combobox name for native selects.

```yaml
version: 1
id: report
user: reporter
steps:
  - navigate: /reports
  - waitFor: {role: heading, name: Reports}
  - id: choose
    select: {role: combobox, name: Period, option: Monthly}
  - type: {label: Title, value: May}
  - upload: {css: 'input[type=file]', file: fixtures/source.txt}
  - click: {role: button, name: Save}
  - assert: {text: Report saved}
  - download: {role: link, name: Original, saveAs: original.txt, expect: fixtures/source.txt}
  - hold: 2s
chapters:
  - {title: Choose a period, start: choose}
holds:
  - {start: choose + 500ms, duration: 1s}
overlays:
  - {kind: text, start: choose, text: Choose a period, duration: 2s, fadeOut: 250ms}
  - {kind: image, asset: assets/logo.png, start: start, duration: 3s, x: 1630, y: 120, width: 180, height: 64}
```

Use back, forward or reload with true. Move, hover, doubleClick, check, uncheck and scrollTo take a target. Drag has from and to targets. Scroll takes signed wheel ticks. Press and shortcut take X11 key names such as Return or ctrl+a. Type appends keystrokes to an empty field and verifies its resulting value. Use frame with an iframe target or main. Window takes a zero-based page index. Native prompts can receive a dialog action with accept or dismiss when visible. Targeting and dialogs depend on browser behavior. An unexpected or closed window can invalidate the next action.

A step hold records time. Presentation holds freeze a captured frame without recapturing. Step ids anchor to action start. The reserved start and end anchors delimit source time. Use trim with start and end, or add offsets with spaces such as `choose + 100ms`. Keep presentation starts inside the trim. Changes to steps, identity configuration, environment, interaction or fixture bytes require a new capture.

[Screen layouts](layouts.md) control the background and workflow frame. Overlay layers draw in YAML order using 1920 × 1080 pixel coordinates. Choose text, caption, image or video. Supply text or an asset, start and duration. Optional fields include x, y, width, height, opacity, fadeIn and fadeOut. A theme supplies color, background, size and a WOFF2 font path. Prefer WebM VP8 for portable silent video overlays. MP4 decoding depends on the browser build. The archive includes source pixels even outside the trim and underneath overlays. Never use an overlay or trim as redaction.

## Browser API

Times are milliseconds. Wait for loadedmetadata before calling play, pause, seek(time), setPlaybackRate(rate), goToChapter(title) or renderFrame(time). Read currentTime and duration. Listen for play, pause, timeupdate, seeked, ended and error. The load method accepts a manifest URL or composition object. Use controls, autoplay and loop boolean attributes. A separate player instance has independent time and controls.

Standalone JavaScript contains a player plus base64-encoded media. The hosted directory uses a player and content-addressed assets. Serve it over HTTP with appropriate MIME types and byte ranges. Keep player and manifest versions together. Large recordings can consume substantial memory when embedded.

## Diagnostics

Use runtime inspect to check the immutable local image ID. A missing image requires a local build or an authorized registry pull. If a native gesture fails, verify that the target is visible and unique, the site is ready and no unexpected modal is blocking the screen. Rerun capture after a changed action. Interrupted runs may leave private scratch files. Inspect ownership before cleanup. Preserve failing evidence locally and share only sanitized details.
