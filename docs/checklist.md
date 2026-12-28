# Qualification ledger

[Demogen #1](https://github.com/fractalsynapse/demogen/issues/1) · [Platfolio #752](https://github.com/fractalsynapse/platfolio/issues/752)

## Local candidate on 2026-12-27

The implementation under test is Demogen `dafb0ad36b577e9c1c3ef9ddfbfd23fb883aa498` with Platfolio `1bd63873098aaa873872d541e40b7f30476d9233`. The latter is based on staging `fb44f78f4`. Record new results for changed candidates in their draft reviews. These are pre-release measurements on Linux x86-64.

| Artifact | Identifier |
| --- | --- |
| @fractalsynapse/demogen 0.1.0 tarball SHA-256 | `b671d6e9d4f5c2e92f5db97b99d0de4e1f293ce16b38152f0a55dfe8edc925b2` |
| Local Docker image ID | `sha256:08f0e95019490549973aff22b68b72ee4a061936ef46928d39d825aa61337cca` |
| Workspace | Node 24.23.0, pnpm 12.30.1, Cordis 4.0.0-rc.16 |
| Acceptance | Node 22.22.1, pnpm 12.4.2, Docker 29.9.1, Compose 5.6.0 |
| Runtime | Playwright Core 1.65.2, Chromium 159.0.8154.6, GStreamer 1.24.2, FFmpeg 6.1.1 |
| Other playback engines | Firefox 159.0 and WebKit 27.2 in the same image |

## Evidence

- **M1** A clean Git archive installed with the frozen lockfile and passed `pnpm verify`. Fourteen tests passed. The unpacked CLI files matched the installed candidate. The image's runtime entry point and desktop helper hashes matched the checkout.
- **M2** Ten consecutive native selector and file round trips passed. Maximum source timestamp gap was 33.334 ms and maximum observed arrival gap was 41.245 ms. An additional local fixture exercised drag, a popup, date/time/color pickers and three browser dialogs. A SIGINT test left an attached service running on its own Docker network and cleaned up the capture container.
- **M3** Project checks and installed CLI tests exercised scene validation and fingerprinting. The managed fixture was unreachable after capture. The Platfolio scenes exercised frame selection, authenticated state and attachment bytes.
- **M4** The installed candidate reached Starter Web 0.1.0, release verification and the deployment link. Nothing was deployed.
- **M5** Both Platfolio stacks were shut down before changing a caption, logo and fade length. Both archives matched byte-for-byte when separately rebuilt from the retained cache. Playback, seek, multiple instances and chapter selection passed in all three browser engines with outbound networking disabled. A large standalone WebM required a MediaSource path on WebKit.
- **M6** Both 1920 × 1080, 30 fps silent output pairs passed media inspection. A comparison with the offline player sampled 14 marketplace frames and 10 feedback frames across chapters, overlays, fades and endpoints. Maximum mean absolute RGB channel difference at 480 × 270 was 5.494 on a 0–255 scale. This sampled check cannot certify every frame.
- **M7** The private intake received a signed-in report through the feedback frame. Downloaded content matched the local text fixture. Both scenes recorded a maximum pre-normalization gap of 33.334 ms on the full local run.
- **M8** The requester gave this pair a positive visual review and reported no defects. Review applies to these recordings only. See the staging results below for the subsequent candidate.

## Delivery measurements

| Scene | Duration | Script bytes | Hosted directory bytes | MP4 bytes | WebM bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| Marketplace | 28.267 s | 11,911,303 | 8,805,346 | 2,368,368 | 3,554,570 |
| Feedback | 30.333 s | 15,000,692 | 11,097,699 | 1,997,846 | 4,192,913 |

In Chromium the feedback player check took 1,858 ms for two standalone instances and 520 ms for one hosted instance. These times include page creation, initial rendering, seeking, playback and chapter navigation. The 1.2 s seek took 83 ms and 99 ms respectively. Reported JS heap samples were 177 MB and 10 MB. Heap samples are approximate and exclude native decoder memory. The different player counts limit direct comparison. A separate single-player Chromium check measured time to the first drawn frame using loadedmetadata. The marketplace script took 926 ms and its local hosted version took 69 ms. Feedback took 1,252 ms standalone and 80 ms hosted. Standalone measurements include script injection and hosted measurements use loopback HTTP. Hosted files can be cached separately. Use MP4 when small transfer size matters more than programmatic control.

## Staging verification on 2026-12-27

[Demogen #2](https://github.com/fractalsynapse/demogen/pull/2) integrated at `26805d65a119220055680488c431b020cf5c3508` and [Platfolio #754](https://github.com/fractalsynapse/platfolio/pull/754) at `8cd8ca8925ef07933892b996de921313c52e0f68`. The package hash and Docker image ID match the table above.

- The clean Demogen staging build passed `pnpm verify`. Platfolio's full verification on PR head `4f79b504e` reported 1,066 passing tests, 49 skipped and no failures. One full run and two additional feedback runs used fresh environments on that head.
- The sustained recording on this image lasted 313.8 s. It recorded 9,414 frames in 24,175,786 bytes, 235 CPU seconds and peak RSS of 148,036 KiB. Maximum raw frame interval was 33.334 ms, maximum arrival interval was 43.015 ms and maximum queue depth was one.
- The integrated local acceptance command passed. Marketplace lasted 28.000 s and signed-in feedback lasted 28.833 s. Both maximum source gaps were 33.334 ms. The isolated stacks were removed before the caption, logo and fade edits. A second offline rebuild reproduced both archives byte-for-byte.
- Both standalone and hosted checks passed in Chromium, Firefox and WebKit. The private review page also switched between both standalone files and navigated chapters offline in each engine. Across both video formats, 14 marketplace and 10 feedback samples had a maximum mean absolute RGB channel difference of 5.507 out of 255.
- The [private runner bundle](distribution.md#prepare-a-private-runner) passed local checksum verification and Docker reload by image ID. A modified player was rejected. The maintainer confirmed both namespaces.

Keep the new recordings separate from the original review. Record human review against the specific pair, run the restricted manual job when available and complete redistribution review before release. No publication is authorized.

## Reproduction and remaining gates

Use [maintenance](MAINTAINING.md), [capture instructions](../README.md) and the [Platfolio runbook](platfolio.md). With a trusted exported scene directory, compare encoded files with the bundled player.

```sh
docker run --rm --init --network none --shm-size=1g --entrypoint node \
  -v "$PWD/tests/compare.mjs:/app/compare.mjs:ro" \
  -v "$DEMOGEN_OUTPUT:/samples:ro" "$DEMOGEN_IMAGE" \
  /app/compare.mjs /samples/marketplace-discovery
```

Queue recordings and reserve encoder capacity. An early five-minute probe saw a 507 ms source gap. A faster VP8 configuration passed 313.367 s on a development build. Another stress run with overlapping captures and builds stalled for 377 ms at queue depth 40. A normalized 30 fps stream can hide this. Retain raw timing, CPU seconds, peak RSS, frame count and byte count from `node tests/native.mjs --soak` on the release candidate. Recheck the native repetitions and three fresh feedback environments whenever the runtime changes. Keep recordings private and record the final decision in the linked reviews.

## WebKit correction

The earlier three-engine checks established event delivery, timing and navigation. A subsequent pixel check exposed a gap in that evidence. WebKit could leave the desktop or an inset blank after a successful seek. Re-export existing captures with the corrected player. Keep historical package hashes linked to their own results.

The regression uses an opaque desktop probe, known black and white layers, a red foreground image, text and captions and two independent copies of a green-to-blue video. It checks direct and backward seeks, simultaneous playback offsets, hold timing, partial opacity, fade boundaries and layer removal. See [guided replay](overlays.md).
