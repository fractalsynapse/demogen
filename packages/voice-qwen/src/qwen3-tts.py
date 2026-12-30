"""Render one local Qwen3-TTS cue as PCM WAV."""
import json
import os
from pathlib import Path
import sys


def main():
    try:
        import soundfile
        import torch
        from qwen_tts import Qwen3TTSModel
    except ImportError:
        return 3

    request = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    profile = request["profile"]
    threads = int(os.environ.get("DEMOGEN_QWEN_THREADS", min(8, os.cpu_count() or 1)))
    torch.set_num_threads(threads)
    torch.set_num_interop_threads(1)
    if "seed" in profile:
        torch.manual_seed(profile["seed"])

    model = Qwen3TTSModel.from_pretrained(
        request["model"],
        device_map="cpu",
        dtype=torch.float32,
        attn_implementation="sdpa",
        local_files_only=True,
    )
    speech = {"text": request["text"], "language": profile["language"]}
    if "reference" in profile:
        waves, rate = model.generate_voice_clone(
            **speech, ref_audio=request["reference"], ref_text=profile["reference"]["text"]
        )
    elif "speaker" in profile:
        waves, rate = model.generate_custom_voice(
            **speech, speaker=profile["speaker"], instruct=profile.get("instructions")
        )
    else:
        waves, rate = model.generate_voice_design(**speech, instruct=profile["instructions"])

    soundfile.write(sys.argv[2], waves[0], rate, subtype="PCM_16")
    return 0


if __name__ == "__main__":
    sys.exit(main())
