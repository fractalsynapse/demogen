# @demogen/narration

The Cordis services **voices** and **narration** register speech providers and
generate reusable narration clips. The narration service injects voices.
Providers implement VoiceProvider and register through a Cordis effect so
disposal removes the registration.

Generation takes a validated plan and an abort signal. It writes 16-bit PCM
WAV to the project's private narration cache. Clips must fit their slots.
Regeneration validates the new audio before replacing the existing cached
file. A new voice profile or spoken text changes the cache key. Use
demogen narration generate followed by a composition build. See the
[narration guide](../../docs/narration.md) and run pnpm test for verification.
