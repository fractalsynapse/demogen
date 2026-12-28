# @demogen/environment-compose

Supervises managed Docker Compose projects and probes attached stacks.

## Contract

The environment service creates a manager for a root, environment and abort signal. Required injections are none. There are no optional services. See the [public entry point](src/index.ts) for TypeScript signatures. Configuration flows through the [versioned project and scene data](../../docs/guide.md) or the caller. The enclosing [Cordis context](../../docs/architecture.md) owns service registration.

## Usage and recovery

Pair `await manager.up()` with down in a finally block only when up returns true.

The manager refuses external resources and changed ownership records. Restore the originating configuration before retrying cleanup.

Run `node tests/install.mjs --desktop` from the workspace root after building the CLI and any required desktop image.
