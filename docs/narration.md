# Narration and captions

Narration works in captured workflows and composition-only scenes. A cue's
start uses the same anchors and offsets as the visual timeline. Durations refer
to presentation time. Narration slots cannot overlap. Captions are selectable
and stay available in the silent video.

## Generate with Piper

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

## Generate with Qwen3-TTS

The bundled Cordis provider runs on the host in a separate Python process.
It loads a local checkpoint and writes PCM WAV. It uses CPU inference and
works offline after model setup. We verified the provider with Python 3.12,
PyTorch 2.8.0 CPU and qwen-tts 0.1.1. For a Linux CPU installation:

~~~bash
python3.12 -m venv /path/to/qwen-env
/path/to/qwen-env/bin/python -m pip install \
  --index-url https://download.pytorch.org/whl/cpu torch==2.8.0 torchaudio==2.8.0
/path/to/qwen-env/bin/python -m pip install qwen-tts==0.1.1

export DEMOGEN_QWEN_PYTHON=/path/to/qwen-env/bin/python
export DEMOGEN_QWEN_MODELS=/path/to/qwen-models
model=Qwen3-TTS-12Hz-1.7B-VoiceDesign
/path/to/qwen-env/bin/hf download "Qwen/$model" --local-dir "$DEMOGEN_QWEN_MODELS/$model"
~~~

Use a profile such as .demogen/voices/narrator.yaml.

~~~yaml
version: 1
provider: qwen3-tts
model: Qwen3-TTS-12Hz-1.7B-VoiceDesign
language: English
seed: 42
instructions: Warm, clear educational narration at a relaxed pace.
~~~

Use the same `demogen narration generate` and scene build commands as with
Piper. Allow sufficient time in each narration slot for the generated clip.
Qwen voice profiles use a model-specific instruction field or built-in
speaker. They do not accept Piper's speed or numeric speaker settings.
Language defaults to `Auto`. A seed helps reproduce a take on the same
runtime and checkpoint. The provider starts one process per uncached cue and
uses up to eight CPU threads by default. Set `DEMOGEN_QWEN_THREADS` to a
positive integer to adjust that limit. A cue may take several minutes on a
CPU. Generation times out after 30 minutes per cue.

The CustomVoice checkpoints offer nine preset speakers. Set `speaker` to
`Aiden` or `Ryan` for native English voices. The 1.7B CustomVoice
checkpoint also accepts optional `instructions`.

~~~yaml
version: 1
provider: qwen3-tts
model: Qwen3-TTS-12Hz-0.6B-CustomVoice
language: English
speaker: Aiden
~~~

For a consistent voice based on a recording you can use, set the Base
checkpoint and provide a short WAV with its matching transcript. Store the
WAV under .demogen/assets or .demogen/fixtures. Editing the reference
invalidates the cache. Only synthesized narration enters the composition
unless you also use the reference as a presentation asset.

~~~yaml
version: 1
provider: qwen3-tts
model: Qwen3-TTS-12Hz-0.6B-Base
language: English
reference:
  asset: assets/voice-reference.wav
  text: This is the exact sentence spoken in the reference recording.
~~~

Download the checkpoint named by your profile using the model setup command
above. See the [Qwen3-TTS project](https://github.com/QwenLM/Qwen3-TTS)
for the full speaker catalog and model cards. Build and export from a cached
take without Python or Qwen present. Use `--force` if replacing model
weights in the same directory.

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
an output path, a cancellation signal and resolved project assets. Write
16-bit mono or stereo PCM WAV to the output path. Assemble the provider with
the CLI preset to use its name in a voice profile.
