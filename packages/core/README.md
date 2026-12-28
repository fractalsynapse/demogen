# @demogen/core

Shares browser-safe contracts, version constants and deterministic timing math.

## Contract

The assemble helper starts a Context. The service helper registers a named provider. Neither adds global state. Required injections are none. There are no optional services. See the [public entry point](src/index.ts) for TypeScript signatures. Configuration flows through the [versioned project and scene data](../../docs/guide.md) or the caller. The enclosing [Cordis context](../../docs/architecture.md) owns service registration.

## Usage and recovery

Use `await assemble([commands])` to start a registry. Dispose the returned fiber when finished.

Assembly disposes partial registration and propagates startup failures. Check injection order and service names.

Run `pnpm test` from the workspace root after building the CLI and any required desktop image.
