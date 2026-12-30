# Narration and delivery

## Direct the performance

Write for one listener. Read the script aloud before synthesis. Use one thought per sentence where the picture needs room. Put the important noun or action where the speaker can stress it naturally. Write punctuation for breath, and make the next line follow from the previous one. Leave pauses for menus, comparisons, and conclusions. Time the actual delivery and adjust picture and holds around intelligible speech.

Audition a connected passage containing the opening, a technical term, a transition, and a concluding line. Listen both for natural emphasis and for voice identity between lines. Note names, acronyms, pronunciations, speaking rate, and the tone for the film. Compare providers on the same script and approximate playback level. Choose a performer or voice profile by the whole passage. Record model, checkpoint or approved recording, language, speaker or instructions, and any seed needed for reproducibility.

Use one coherent performance for a connected story. Batch related sentences when context improves delivery. Preserve the approved take and edit at natural pauses. If cue generation introduces a different voice, cadence, or room tone at a boundary, regenerate the connected section or use an approved continuous recording as an asset. Use small pitch-preserving timing edits only when they sound natural in context. Leave breathing room, then place the picture relative to the actual spoken phrases. Confirm the final audio by listening from the previous shot through the next one.

## Choose a narration workflow

- **Existing or recorded voice.** Put approved WAV, MP3, or M4A audio under `assets/`, use `narration[].asset`, and add timed captions to the same timeline. This also works for a voice produced outside Demogen. Keep approved source audio so the scene rebuilds without the provider.
- **Qwen3-TTS.** Demogen has a local CPU provider. Use a `qwen3-tts` voice profile with a supported VoiceDesign, CustomVoice, or Base checkpoint. VoiceDesign takes instructions, CustomVoice selects a supported speaker, and Base uses a permitted reference recording and exact transcript. Configure the separate Python environment and models via `DEMOGEN_QWEN_PYTHON` and `DEMOGEN_QWEN_MODELS`. Allow CPU time for generation and use one approved checkpoint and voice across the film.
- **Piper.** Use a `piper` voice profile and install Piper and a licensed model separately. Set `DEMOGEN_PIPER_MODELS`, and set `DEMOGEN_PIPER_BIN` when the executable is outside PATH. Use it when the selected model suits the material after the same connected-passage audition.

For a generated cue, place `voice` and `text` with `start` and `duration` in `narration`. Use `speech` for pronunciation changes while preserving the caption's spelling. Validate then run `demogen narration generate <id>`, followed by `demogen composition build <id> --format standalone`. Fit each cue in its own slot. Keep the voice cache to reproduce the edit, and use `--force` when replacing a model at the same path. For Python, model setup, and profile examples, see the [versioned narration guide](https://github.com/fractalsynapse/demogen/blob/0.1.8/docs/narration.md).

Here's an imported take with two selectable captions. Fit the cue and captions to the actual timing. Use an approved take in the assets directory.

```yaml
narration:
  - {id: explanation, start: 1s, duration: 6s, asset: assets/approved-take.wav}
captions:
  - {start: 1s, duration: 2700ms, text: Review the release in the catalog.}
  - {start: 4200ms, duration: 2600ms, text: Your team chooses when to adopt it.}
```

For a cue with named `phrases`, set each phrase's `id`, cue-relative `at`, `duration` and caption `text`. Anchor a shot or chapter to that phrase to keep it synchronized through editorial changes. Start an incoming thought before a cut or carry a phrase over the next shot where that improves continuity. Narration slots are nonoverlapping. Use `dialogueLevel` to level-match 16-bit PCM WAV speech through the shared playback pipeline. Still listen for perceived loudness, clipping, unwanted gaps, and voice changes.

## Make mute playback understandable

Use captions matching the actual performance, with correct terminology and meaningful non-speech information where relevant. Break at phrase boundaries and let each caption stay long enough to read. Use a separate label or graphic to orient the viewer. A short phrase over the picture can explain a silent transition without making the whole film depend on subtitles. Review mute playback with captions on and with them off to learn where the picture needs a clearer cue. Deliver the VTT when the platform accepts it. [W3C guidance for captions](https://www.w3.org/WAI/media/av/captions/)

## Build and deliver from the same composition

Use the same archive for narrated and silent cuts so the picture and captions match. Here `explainer` is the scene ID. Capture a source take first when the scene has browser steps. When reviewing an old take, compile from the cache with the app offline.

```sh
demogen scene validate explainer
demogen composition build explainer --format standalone
demogen export web explainer
demogen composition preview explainer
```

Open the printed loopback URL and stop the preview with Ctrl+C when finished. In a separate shell, use the matching runtime to render either supported video format. `--silent` omits the audio stream and writes a `-silent` file. Captions remain available when authored.

```sh
demogen video render .demogen/output/explainer/explainer.demogen --format mp4
demogen video render .demogen/output/explainer/explainer.demogen --format mp4 --silent
demogen video render .demogen/output/explainer/explainer.js --format webm
```

Results default to `.demogen/output/<id>/`. Prefer a standalone script when distributing one portable embed, or use the hosted player and separate media files for large scenes, caching, and progressive loading. Test from an actual page with the intended embed width. Serve the hosted folder over HTTP with correct media content types and byte range support. For example, SVG artwork uses `image/svg+xml`. Use a loopback static server for an offline review with the original application stopped. See [embedding and playback controls](https://github.com/fractalsynapse/demogen/blob/0.1.8/README.md#embed-and-control-playback).

## Review before handoff

| Pass | What to inspect | Evidence to retain |
| --- | --- | --- |
| Story and claim | First frame, first meaningful change, early proof, and payoff. Can a new viewer repeat the answer or recognize the successful action? Are conditional claims clear? | Time-coded review notes with the claim and its supporting source |
| Picture and motion | Full-speed playback at the intended size, then frames at the opening, match cuts, midpoint of coordinated motion, and arrival. Follow the eye, read captions, check alignment and safe margins, and look for blank video or unintended crop. | Representative frames and a record of actual playback, including the smallest intended size |
| Performance | Listen across cue boundaries, then compare the narrated and silent cuts. Check natural emphasis, the same apparent speaker, intelligibility, accurate captions, and picture reacting on the appropriate phrase. | Approved voice or take and timestamped fixes |
| Interaction | Confirm the real results. Review pointer movement, native menus, chooser and Save As behavior where used. Inspect original source for confidential data. | Passed assertions, fixture checks and approved footage references |
| Delivery | Play the standalone and hosted outputs offline. Seek into a transition and navigate chapters. In `ffprobe`, verify duration, 1920 × 1080 and 30 fps where using Demogen's standard output, playable streams, captions, and intended audio presence. | Output paths, format, tool versions, and observed checks |

Use the picture and sound review for quality decisions even when technical checks pass. Report unreviewed items or pending human sign-off directly. Give the user the editable scene and source asset locations as well as the finished media, including a ready-to-play comparison when both versions are requested.
