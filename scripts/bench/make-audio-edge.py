"""Second voice set for the bench, from a different vendor than the engine under test.

    python scripts/bench/make-audio-edge.py      # writes bench/audio-edge/<id>.wav (16 kHz mono PCM16)

make-audio.mjs uses Sarvam Bulbul, so Sarvam's own recogniser hears its own voice: a home-field advantage. This set uses
Microsoft's Edge neural voices (the free `edge-tts` package) for the same 70 phrases. Needs ffmpeg on PATH.
"""
import asyncio, json, os, subprocess, sys
import edge_tts

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
VOICE = {"hi": "hi-IN-SwaraNeural", "mr": "mr-IN-AarohiNeural", "bn": "bn-IN-TanishaaNeural", "kn": "kn-IN-SapnaNeural", "en": "en-IN-NeerjaNeural"}
OUT = os.path.join(ROOT, "bench", "audio-edge")


async def main():
    os.makedirs(OUT, exist_ok=True)
    phrases = json.load(open(os.path.join(ROOT, "scripts/bench/phrases.json"), encoding="utf-8"))["phrases"]
    made = 0
    for p in phrases:
        wav = os.path.join(OUT, f"{p['id']}.wav")
        if os.path.exists(wav):
            continue
        mp3 = wav[:-4] + ".mp3"
        await edge_tts.Communicate(p["text"], VOICE[p["lang"]]).save(mp3)
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", mp3, "-ac", "1", "-ar", "16000", "-sample_fmt", "s16", wav], check=True)
        os.remove(mp3)
        made += 1
        print(".", end="", flush=True, file=sys.stderr)
    print(f"\n{made} made -> bench/audio-edge", file=sys.stderr)


asyncio.run(main())
