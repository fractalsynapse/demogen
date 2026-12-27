# @demogen/browser-playwright

Provides a headed persistent context and semantic locators.

## Contract

Browser provides open and locate. Authentication provides login. Required injections are none for browser and browser for authentication. There are no optional services. See the [public entry point](src/index.ts) for TypeScript signatures. Configuration flows through the [versioned project and scene data](../../docs/guide.md) or the caller. The enclosing [Cordis context](../../docs/architecture.md) owns service registration.

## Usage and recovery

Open a disposable context using `await browser.open()` in the runtime. Close it in finally.

Authentication runs before recording. Check the approved origin and profile on failure. Select one visible element for every target.

Run `pnpm capture:test` from the workspace root after building the CLI and any required desktop image.
