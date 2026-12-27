# Verification

Run `pnpm capture:test` at the workspace root. Wait for `rec.ready` before dispatching gestures. Call stop to drain the pipeline and inspect duration.

The container bounds the helper lifetime. If startup fails inspect GStreamer availability. Check raw timestamps for stalls before release.
