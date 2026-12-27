# @demogen/renderer

Streams timestamped browser canvas frames to FFmpeg.

## Contract

Renderer provides render for mp4 and webm. The working directory must contain archive.json and player.js. Required injections are none. There are no optional services. See the [public entry point](src/index.ts) for TypeScript signatures. Configuration flows through the [versioned project and scene data](../../docs/guide.md) or the caller. The enclosing [Cordis context](../../docs/architecture.md) owns service registration.

## Usage and recovery

Run `demogen video render welcome.js --format mp4` with the matching image.

The provider closes the browser and encoder on exit. Failed geometry, rate or duration checks prevent promotion. Verify disk and codec support.

Run `node tests/install.mjs --desktop` from the workspace root after building the CLI and any required desktop image.
