# @demogen/composition

Compiles authored presentations and recordings into editable timelines, validates archives and writes web output.

## Contract

Composition provides compile, extract and publish. Its file operations are synchronous. Required injections are none. There are no optional services. See the [public entry point](src/index.ts) for TypeScript signatures. Configuration flows through the [versioned project and scene data](../../docs/guide.md) or the caller. The enclosing [Cordis context](../../docs/architecture.md) owns service registration.

## Usage and recovery

Run `demogen composition build welcome --format web` after capture. For a [composition-only scene](../../docs/composition-scenes.md), compile the plan without a capture directory.

The [editorial timeline](../../docs/editorial-timeline.md) uses separate
source and presentation clocks. Compilation resolves story beats, action
markers, and narration phrases to typed archive data. Only referenced
source media and adjusted dialogue enter the archive. Source marker
sidecars are consumed at compilation.

Fingerprint mismatch requires recapture. Reject invalid hashes and restore damaged source files from a verified copy.

Run `pnpm test` from the workspace root after building the CLI and any required desktop image.

Chapter transitions resolve to ordinary layer keyframes. Holds, the
visible layer lifetime and overlap checks use presentation time. Web and
video exports render the same resolved motion.
