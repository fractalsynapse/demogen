# @demogen/runtime-docker

Runs the versioned capture and renderer protocol.

## Contract

The captureRuntime service provides inspect, execute and capture. Its progress messages identify each step. Required injections are none. There are no optional services. See the [public entry point](src/index.ts) for TypeScript signatures. Configuration flows through the [versioned project and scene data](../../docs/guide.md) or the caller. The enclosing [Cordis context](../../docs/architecture.md) owns service registration.

## Usage and recovery

Select a local image through DEMOGEN_IMAGE and run `demogen runtime inspect`.

Each run owns its container and scratch directory. Only a successful capture is promoted. Check image compatibility and rerun after cancellation.

Run `node tests/install.mjs --desktop` from the workspace root after building the CLI and any required desktop image.
