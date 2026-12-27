# Candidate distribution

The pre-release CLI is @fractalsynapse/demogen 0.1.0 and the proposed registry path is ghcr.io/fractalsynapse/demogen:0.1.0. Confirm organization control of both namespaces before publication. No npm or image upload is part of local acceptance.

Use a frozen install and `pnpm verify`. Build the Dockerfile from the same revision. Capture the npm tarball hash and image ID. Inspect `npm pack --dry-run` in apps/cli. Only the executable, browser player, schemas, package metadata, license, notices and package readme belong in the tarball. Check actual installation outside the source tree. Before publication verify an immutable registry digest independently.

## Dependency inventory

| Distribution | Included software | Where to inspect |
| --- | --- | --- |
| CLI | Cordis 4.0.0-rc.16, cosmokit 1.8.1, YAML 2.9.1, Zod 4.3.6 | dist/THIRD_PARTY_NOTICES.txt and pnpm-lock.yaml |
| Browser | Demogen player, Cordis, cosmokit | CLI notices and dist/player.js |
| Runtime | Playwright Core 1.65.2, matching browser image, Cordis, cosmokit and bundled code | containers/Dockerfile, /app/THIRD_PARTY_NOTICES.txt, /app/node_modules/playwright-core |
| Desktop and rendering | Xvfb, Openbox, xdotool, XTEST, AT-SPI, GTK, GStreamer, FFmpeg, DejaVu and Adwaita | /usr/share/demogen-packages.tsv, /usr/share/doc and browser notices |
| Build and checks | esbuild, Biome, Vitest, TypeScript and transitive dependencies | package.json and pnpm-lock.yaml |

The Cordis license text in scripts comes from the supplied upstream reference. Keep the original project license. Include appropriate notices when distributing the player independently. Review third-party source and notice obligations, browser redistribution, fonts, bundled media, FFmpeg configuration and codec licensing before publishing binaries or footage. No redistribution clearance is asserted here.
