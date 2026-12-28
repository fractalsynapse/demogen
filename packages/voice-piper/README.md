# @demogen/voice-piper

The Cordis Piper plugin injects the voice registry and registers the **piper**
provider. It runs the independently installed Piper executable with a local
model and model configuration. The provider uses a temporary input file,
passes arguments without a shell and inherits the command's cancellation
signal. The host owns executable and model configuration. See the
[narration guide](../../docs/narration.md) for installation and a complete
scene.

Use a model from the configured directory. Piper TTS and its models are
provisioned separately. The CLI and Docker image contain the plugin code and
require no model, Python service or credentials to replay its output.
