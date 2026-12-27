# Verification

Run `pnpm capture:test` at the workspace root. Open a disposable context using `await browser.open()` in the runtime. Close it in finally.

Authentication runs before recording. Check the approved origin and profile on failure. Select one visible element for every target.
