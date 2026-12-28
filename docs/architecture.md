# Architecture and extension contracts

## Three Cordis contexts

The [host](../apps/cli/src/index.ts) assembles commands and providers in dependency order. The [runtime](../apps/capture-runtime/src/index.ts) chooses a headed capture assembly or a headless renderer. The [browser](../packages/player/src/index.ts) assembles timeline, opacity, motion and [screen layout](../packages/player/src/layout.ts) services. Its custom elements own playback state. All three bundle the upstream Cordis release pinned in package.json. Provider contracts currently live beside their implementations. A provider with multiple implementations should expose its contract separately.

A provider declares its key and required services. Use a unique name. Use a function plugin for effects. For example, a new command group can use the following plugins in the host preset.

```ts
import { assemble, service, type Context } from '@demogen/core'
import { commands, group } from '@demogen/commands'

const greeting = service('greeting', [], () => ({ value: 'Hello' }))
const tools = group('tools', ['greeting'], ctx => ({
  hello: () => ctx.get('greeting').value
}))
function lifecycle(ctx: Context) {
  ctx.effect(() => {
    const handle = setInterval(() => {}, 1000)
    return () => clearInterval(handle)
  })
}
const app = await assemble([commands, greeting, tools, lifecycle])
try {
  console.log(app.get('commands').execute('tools hello', { options: {} }))
} finally {
  await app.fiber.dispose()
}
```

Each group registers reversible effects. Missing services and duplicate command names are errors. The calling command must close the browser, stop its recorder, dispose its context and clean up its owned work on failure. Exercise a plugin with a real provider in addition to unit tests. See the [registry test](../packages/commands/tests/registry.test.ts).

## Capture and isolation

Use Linux x86-64, Docker Engine with Compose v2, host Node 24.23.0 and pnpm 12.30.1 for development. The CLI package also supports Node 22.22.1. For 0.1.5 use runtime label 0.1.5, protocol 1 and schema version 1. The host checks the image label and runs by local immutable ID. A local ID and a registry manifest digest serve different purposes. Record both when publishing. The Dockerfile pins the Playwright base by digest. Its installed system packages can change on rebuild. Retain /usr/share/demogen-packages.tsv with release evidence.

The runtime reads one JSON request through stdin, then returns newline-delimited versioned step, error and completion events on stdout. Each job has its own UUID, Docker init process, working mount and disposable desktop. Cancellation stops the named container. Environment values for login are confined to the request and browser process. Never supply real customer data. Trust the entire Compose project, browser destinations and runtime image. Host networking exposes local services. A named Docker network requires names that resolve there. Configure readiness URLs reachable from the host.

The input provider resolves visible elements, maps viewport rectangles onto the fixed 1× desktop and drives XTEST. Scrolling may use Playwright to finish revealing an off-screen element. The native selector uses keyboard traversal after a pointer click. GTK depends on English titles, desktop geometry and accessibility support. Download name and byte verification catch incomplete transfers. Browser dialogs, date/time/color pickers and focus changes require testing on the selected Chromium build. Restricted environments, custom browser chrome and additional permission prompts can change behavior.

## Media contract

The recorder establishes an origin from the first source buffer. Action starts and completions use milliseconds relative to that clock. Keep timing.json for source-frame analysis before videorate. A capture directory is immutable after promotion. The current pointer identifies the latest successful capture for a scene. The compiler compares an input fingerprint before reading it.

A .demogen file is UTF-8 JSON conforming to composition.schema.json. Assets are keyed by SHA-256 plus extension, with MIME, digest and base64 bytes. Source refers to the complete desktop recording. Events use capture time. Clips map presentation time to source time and can freeze the source. Layers and chapters use presentation time. The compiler resolves timing anchors and trims before embedding the assets. Standalone scripts have a delimited JSON payload. The CLI parses and checks it without executing script contents. Only embed scripts from trusted builds.

A composition-only archive carries its own duration and background and has no
capture source, clips or capture digest. Its assets are ordinary presentation
assets. The host builds and exports it without using the capture runtime.
The same player evaluates keyframes and backdrop transitions at the requested
presentation time for browser playback and video export.

The host's voice registry exposes Piper as a replaceable provider. Generation
fills a private WAV cache. The composition packages timed audio and caption
cues alongside the visuals. The browser schedules audio against the playback
clock. The runtime muxes the same cues into video and exports WebVTT. A silent
render retains the captions and omits the audio stream.

The player draws into a fixed canvas and scales it for display. The isolated renderer calls renderFrame for each output timestamp and pipes high-quality JPEG frames to FFmpeg under backpressure. FFprobe rejects incorrect geometry, frame rate, extra streams or duration. Rendering re-encodes pixels. Compare sampled frames and review playback at normal speed before release. The current renderer depends on browser seeking and memory scales with archive size.
