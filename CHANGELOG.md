# Changelog

## [Unreleased]

## [0.1.9]

### Added

- Expand the portable Demogen skill with video treatment options, production guides, a Platfolio case study, and a runnable animated handoff scene (#1).

## [0.1.8]

### Added

- Add a public Demogen skill for Codex, installed through Vercel's Skills CLI (#1).

## [0.1.7]

### Added

- Generate narration locally with the CPU-only Qwen3-TTS Cordis provider. Use a designed voice, built-in speaker, or WAV reference (#1).

## [0.1.6]

### Added

- Choreograph persistent diagram layers across chapter boundaries with named poses and coordinated transitions (#1).
- Attach diagram connectors to moving layers and animate a badge along the same changing path (#1).
- Edit browser clips and animated diagrams on one timeline with story beats, source action markers, keyframed reframing, shared focus points, camera groups, and drawable paths (#1).
- Anchor picture and captions to narration phrases and match PCM dialogue levels in web and video exports (#1).

## [0.1.5]

### Added

- Add local Piper voice generation, imported narration, timeline captions and narrated or silent video export (#1).
- Build and export composition-only scenes directly from a timed canvas, assets and chapters (#1).
- Animate overlays with eased position, scale, rotation, opacity and reveal keyframes. Add dissolves, wipes and slides between adjacent composition backdrops (#1).

### Fixed

- Include the voice profile schema in the verified runner package inventory (#1).

## [0.1.4]

### Fixed

- Update esbuild, Vitest and Zod to resolve development dependency audit findings (#1).

## [0.1.3]

### Fixed

- Allow more time for npm registry propagation and retry public verification independently of publishing (#1).

## [0.1.2]

### Fixed

- Use pnpm's hoisted dependency layout so npm can install the released CLI from the source checkout (#1).

## [0.1.1]

First tagged distribution. Version 0.1.0 was reserved for npm registration.

### Added

- Test branch pushes and integration PRs, deploy the main image, then release matching container and CLI versions from numeric tags (#1).
- Compose framed screen recordings over backgrounds, add multiline text and insert title or video pages with fades (#1).
- Introduce the Demogen CLI, Cordis capture runtime, YAML scenes, web player and video rendering (#1).
- Verify and package the CLI, player and optional Docker image for a private acceptance runner (#1).
- Add a guided replay example and pixel tests for captions, overlapping layers, fades and video insets (#1).

### Fixed

- Keep desktop and inset frames visible on WebKit when loading and seeking offline presentations (#1).

### Changed

- Make agent guidance a generic, technology-neutral starter (#1).
