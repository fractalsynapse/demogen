# @demogen/capture-gstreamer

Manages the X11 recording process.

## Contract

Capture provides record. The handle exposes ready, check and stop. Required injections are none. There are no optional services. See the [public entry point](src/index.ts) for TypeScript signatures. Configuration flows through the [versioned project and scene data](../../docs/guide.md) or the caller. The enclosing [Cordis context](../../docs/architecture.md) owns service registration.

## Usage and recovery

Wait for `rec.ready` before dispatching gestures. Call stop to drain the pipeline and inspect duration.

The container bounds the helper lifetime. If startup fails inspect GStreamer availability. Check raw timestamps for stalls before release.

Run `pnpm capture:test` from the workspace root after building the CLI and any required desktop image.
