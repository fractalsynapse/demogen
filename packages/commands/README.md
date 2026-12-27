# @demogen/commands

Owns CLI routing and plugin registration.

## Contract

The commands service lists, registers and executes handlers. Group plugins require commands and declare their own injections. Required injections are none for the registry. There are no optional services. See the [public entry point](src/index.ts) for TypeScript signatures. Configuration flows through the [versioned project and scene data](../../docs/guide.md) or the caller. The enclosing [Cordis context](../../docs/architecture.md) owns service registration.

## Usage and recovery

Register `group("tools", [], () => ({ hello: () => "hello" }))` after commands. Disposing its fiber removes the command.

Unknown actions and duplicate names throw before handler execution. Use a distinct namespace.

Run `pnpm test` from the workspace root after building the CLI and any required desktop image.
