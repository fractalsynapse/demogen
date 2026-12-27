# Verification

Run `node tests/install.mjs --desktop` at the workspace root. Select a local image through DEMOGEN_IMAGE and run `demogen runtime inspect`.

Each run owns its container and scratch directory. Only a successful capture is promoted. Check image compatibility and rerun after cancellation.
