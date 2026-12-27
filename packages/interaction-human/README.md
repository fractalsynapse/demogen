# @demogen/interaction-human

Resolves scene targets and executes timed gestures.

## Contract

The interaction function takes context, plan, monotonic origin and a progress callback. It returns recorded event intervals. Required injections are desktop, browser and dialog. There are no optional services. See the [public entry point](src/index.ts) for TypeScript signatures. Configuration flows through the [versioned project and scene data](../../docs/guide.md) or the caller. The enclosing [Cordis context](../../docs/architecture.md) owns service registration.

## Usage and recovery

Exercise select, upload and download on the local fixture. The director owns the context.

Failed hit tests and download mismatches stop execution with a step id. Inspect target movement and fixture bytes.

Run `pnpm capture:test` from the workspace root after building the CLI and any required desktop image.
