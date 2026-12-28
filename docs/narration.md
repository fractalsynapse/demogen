# Narration and captions

Narration works in captured workflows and composition-only scenes. A cue's
start uses the same anchors and offsets as the visual timeline. Durations refer
to presentation time. Narration slots cannot overlap. Captions are selectable
and stay available in the silent video.

## Generate a voice

Install Piper TTS separately. The built-in Piper provider was verified with
piper-tts 1.9.2. Put the voice model and its matching JSON configuration in a
local directory. Select a model licensed for your use. See the [Piper
installation and voice commands](https://github.com/OHF-Voice/piper1-gpl/blob/v1.9.2/docs/CLI.md).

~~~bash
export DEMOGEN_PIPER_MODELS=/path/to/local/voice-models
export DEMOGEN_PIPER_BIN=/path/to/piper
~~~

DEMOGEN_PIPER_BIN defaults to piper on PATH. A profile references a model name
without the .onnx suffix. Save this example in .demogen/voices/narrator.yaml.

~~~yaml
version: 1
provider: piper
model: en_US-ljspeech-high
speed: 1.1
~~~

The speed range is 0.5 to 2. A profile can pass a numeric speaker ID for
a multi-speaker model. Put narration in your scene.

~~~yaml
version: 1
id: explainer
mode: composition
duration: 12s
background: "#172C32"
narration:
  - voice: narrator
    start: 500ms
    duration: 5s
    text: "Find a release in the Hub before you decide what to run."
  - voice: narrator
    start: 6s
    duration: 5s
    text: "Your workspace runs the application and controls its data."
~~~

The text of a generated cue is also its caption. Use an optional speech
string for pronunciation while keeping the displayed caption as text.
A generated clip uses the actual PCM duration. If synthesis outlasts the
slot, extend its duration or adjust the voice speed.

~~~bash
demogen scene validate explainer
demogen narration generate explainer
demogen scene build explainer --format standalone
demogen export web explainer
demogen video render .demogen/output/explainer/explainer.demogen --format mp4
demogen video render .demogen/output/explainer/explainer.demogen --format mp4 --silent
~~~

Generation caches WAV files under .demogen/.cache/narration. The cache is
keyed by the spoken text and the voice profile. Use --force after replacing
a model at the same path. Archive compilation, video export and web playback
use the generated audio and require no synthesizer. A narrated or captioned
video needs a matching Demogen runtime with narration support. The silent
export uses the -silent suffix and omits the audio stream. Both variants
embed captions and write a separate VTT file.

## Use an existing recording

Put a WAV, MP3 or M4A file in the project's assets directory and schedule the
recording directly. Duration sets the clip's time window. A shorter clip leaves
silence for the rest of its window. Write timed captions beside the clip.

~~~yaml
narration:
  - {start: 1s, duration: 6s, asset: assets/intro.wav}
captions:
  - {start: 1s, duration: 3s, text: "This release is ready to review."}
  - {start: 4s, duration: 3s, text: "Your team chooses when to use it."}
~~~

## Control the web player

The browser player exposes CC and Mute controls when the archive has the
corresponding tracks. Use the captions and muted attributes for initial state.
The setCaptions(boolean) and setMuted(boolean) methods change those settings
during playback. Seek and playback-rate changes reschedule audio and update
the caption on the same clock as the visual layers.

## Add a voice provider

Implement VoiceProvider from @demogen/narration and inject the voices service
from a Cordis plugin. Register the provider with a Cordis effect that disposes
the registration. The provider receives the selected profile, spoken text,
an output path and a cancellation signal. Write 16-bit mono or stereo PCM
WAV to the output path. Assemble the provider with the CLI preset to use its
name in a voice profile.
