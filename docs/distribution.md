# Candidate distribution

FractalSynapse [confirmed ownership](decisions.md#candidate-handoff) of the CLI namespace `@fractalsynapse/demogen` and the runtime repository `ghcr.io/fractalsynapse/demogen`. Version 0.1.0 was staged for registration. The first tagged distribution targets 0.1.1. No npm or image upload is part of local acceptance.

Use a frozen install and `pnpm verify`. Build the Dockerfile from the same revision. Capture the npm tarball hash and image ID. Inspect `npm pack --dry-run` in apps/cli. The tarball contains the executable, browser player, schemas, Qwen worker, package metadata, license, notices and package readme. Operators install Python, speech engines and model weights separately. Check actual installation outside the source tree. Before publication verify an immutable registry digest independently.

## Prepare a private runner

Use a clean, trusted Linux checkout. Complete the [local build](../README.md#build-and-install) and run `pnpm verify` first. Use the exact tarball and image tested together. Choose an unused directory under a private parent outside the checkout.

```sh
export DEMOGEN_TARBALL="$HOME/.local/share/demogen/fractalsynapse-demogen-0.1.7.tgz"
export DEMOGEN_IMAGE=demogen:dev
node tests/runner.mjs
node scripts/runner-candidate.mjs --save-image "$HOME/.local/share/demogen/runner"
```

The script installs the tarball offline, checks the file inventory and contents against the build, runs the installed CLI and compares the runtime helpers, bundle, notices and Playwright version with the checkout. It writes the CLI, player, notices, desktop inventory, candidate metadata and checksums. Omit `--save-image` when the matching Docker image is already on the runner. Supply only trusted inputs. The script runs both the CLI and the container.

Transfer the directory privately. Keep the printed `checksumsSha256` in a separate trusted record. On the disposable Linux runner, set `EXPECTED_SUMS_SHA256` from that record and run the following inside the transferred directory.

```sh
set -eu
printf '%s  SHA256SUMS\n' "$EXPECTED_SUMS_SHA256" | sha256sum --check -
sha256sum --check SHA256SUMS
if test -f runtime.tar; then docker image load --input runtime.tar; fi
export DEMOGEN_TARBALL="$PWD/cli.tgz"
export DEMOGEN_SHA256="$(node -p "require('./candidate.json').tarballSha256")"
export DEMOGEN_IMAGE="$(node -p "require('./candidate.json').image")"
test "$(docker image inspect --format '{{.Id}}' "$DEMOGEN_IMAGE")" = "$DEMOGEN_IMAGE"
test "$(sha256sum cli.tgz | cut -d ' ' -f1)" = "$DEMOGEN_SHA256"
```

The full local image ID identifies the tested Docker image. Registry verification requires the published manifest digest separately. Keep review media and credentials outside the directory. See [Platfolio regeneration](platfolio.md) for CI setup and review.

## Dependency inventory

| Distribution | Included software | Where to inspect |
| --- | --- | --- |
| CLI | Cordis 4.0.0-rc.16, cosmokit 1.8.1, YAML 2.9.1, Zod 4.6.7 | dist/THIRD_PARTY_NOTICES.txt and pnpm-lock.yaml |
| Browser | Demogen player, Cordis, cosmokit | CLI notices and dist/player.js |
| Runtime | Playwright Core 1.65.2, matching browser image, Cordis, cosmokit and bundled code | containers/Dockerfile, /app/THIRD_PARTY_NOTICES.txt, /app/node_modules/playwright-core |
| Desktop and rendering | Xvfb, Openbox, xdotool, XTEST, AT-SPI, GTK, GStreamer, FFmpeg, DejaVu and Adwaita | /usr/share/demogen-packages.tsv, /usr/share/doc and browser notices |
| Build and checks | esbuild, Biome, Vitest, TypeScript and transitive dependencies | package.json and pnpm-lock.yaml |

The Cordis license text in scripts comes from the supplied upstream reference. Keep the original project license. Include appropriate notices when distributing the player independently. Review third-party source and notice obligations, browser redistribution, fonts, bundled media, FFmpeg configuration and codec licensing before publishing binaries or footage. No redistribution clearance is asserted here.
