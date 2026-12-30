# @demogen/voice-qwen

The host Cordis plugin injects the voice registry and registers the
`qwen3-tts` provider. Cordis removes the registration on disposal.
The provider resolves a local checkpoint, invokes the bundled Python worker
with an argument vector, and writes 16-bit PCM WAV in the narration
service's temporary directory. It passes cancellation to the worker process.
The narration service checks duration and finalizes the cache.

Install the CPU Python environment and model weights separately. See the
[Qwen3-TTS configuration guide](../../docs/narration.md#generate-with-qwen3-tts)
for supported profiles, environment variables and the generation commands.
Missing Python dependencies, checkpoints and unsuccessful generation produce
CLI errors. The reference recording is resolved by the project service and
the narration cache includes its bytes in the cache identity.

The smoke test for an installed CLI is `demogen narration generate <scene>`
with a short cue and a local Qwen profile, followed by `demogen scene build
<scene>`. A repeated generation reports the cache hit. Unit tests use a
fixture subprocess to check the worker contract, offline environment and
registration lifetime.
