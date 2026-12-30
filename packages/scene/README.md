# @demogen/scene

Defines authoring schemas, anchor rules and normalized timing.

## Contract

The scene service provides schemas and checkAnchors. Processing is synchronous and stateless. Required injections are none. There are no optional services. See the [public entry point](src/index.ts) for TypeScript signatures. Configuration flows through the [versioned project and scene data](../../docs/guide.md) or the caller. The enclosing [Cordis context](../../docs/architecture.md) owns service registration.

## Usage and recovery

Call `schemas.scene.parse(data)` before `checkAnchors(scene)`.

Resolve malformed targets, duplicate ids and unknown references before capture.

Run `pnpm test` from the workspace root after building the CLI and any required desktop image.

Author continuity across chapters with named overlay poses and coordinated
chapter transitions. See the [editorial timeline guide](../../docs/editorial-timeline.md#carry-a-drawing-through-several-chapters).
