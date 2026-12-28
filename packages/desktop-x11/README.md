# @demogen/desktop-x11

Drives XTEST through xdotool and the supplied glide helper.

## Contract

Desktop exposes glide, click, key, type and x. Dialog exposes button. Required injections are none for desktop and desktop for dialog. There are no optional services. See the [public entry point](src/index.ts) for TypeScript signatures. Configuration flows through the [versioned project and scene data](../../docs/guide.md) or the caller. The enclosing [Cordis context](../../docs/architecture.md) owns service registration.

## Usage and recovery

Use `await desktop.glide(640,360,500)` on the disposable 1920 × 1080 display.

Helper processes end with the caller. Out-of-bounds and missing native windows fail the step. Verify geometry, locale and focus.

Run `pnpm capture:test` from the workspace root after building the CLI and any required desktop image.
