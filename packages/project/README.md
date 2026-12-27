# @demogen/project

Discovers a .demogen tree, validates configuration and computes capture fingerprints.

## Contract

The project service exposes init, discover, read, list and load. It retains no open files. Required injections are scene. There are no optional services. See the [public entry point](src/index.ts) for TypeScript signatures. Configuration flows through the [versioned project and scene data](../../docs/guide.md) or the caller. The enclosing [Cordis context](../../docs/architecture.md) owns service registration.

## Usage and recovery

Run `demogen project validate` to load every scene without activating Docker.

Supply project-relative assets in fixtures or assets. Correct reported paths and YAML locations before retrying.

Run `pnpm test` from the workspace root after building the CLI and any required desktop image.
