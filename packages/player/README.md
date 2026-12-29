# @demogen/player

Registers the demogen-player element and a shared catalog.

## Contract

A browser Cordis context supplies timeline, opacity, motion and layout services. The layout service paints the background and optional desktop frame before foreground layers. Motion evaluates transforms and reveals from presentation time. The layout service also supports [composition backdrops and transitions](../../docs/composition-scenes.md). See [layout options](../../docs/layouts.md). See the [event and control API](../../docs/guide.md). Required injections are none outside the bundle. There are no optional services. See the [public entry point](src/index.ts) for TypeScript signatures. Configuration flows through the [versioned project and scene data](../../docs/guide.md) or the caller. The enclosing [Cordis context](../../docs/architecture.md) owns service registration.

## Usage and recovery

Load the script, create a player and wait for loadedmetadata before seeking.

The bundled editorial service samples shot ranges, crops, camera groups and
the coordination service resolves diagram paths and followers at the
requested presentation time. The offline renderer uses the same services.
See the [editorial timeline guide](../../docs/editorial-timeline.md)
for the scene contract.

Removing the element pauses playback and revokes blobs. Handle error events and verify byte ranges, manifest paths and codecs.

Run `node tests/install.mjs --desktop` from the workspace root after building the CLI and any required desktop image.
