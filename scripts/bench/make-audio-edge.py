"""Second voice set for the bench, from a different vendor than the engine under test.

    python scripts/bench/make-audio-edge.py [--lang te,ta]   # writes bench/audio-edge/<id>.wav (16 kHz mono PCM16)

make-audio.mjs uses Sarvam Bulbul, so Sarvam's own recogniser hears its own voice: a home-field advantage. This set uses
Microsoft's Edge neural voices (the free `edge-tts` package) for the same phrases. Needs ffmpeg on PATH.

Phrases come from phrases.json plus every phrases-<code>.json (one per language pack). A language-pack file names its
own voice in "edgeVoice". A language with no voice named, or a voice Edge does not have, is skipped with a note: the
run never fails because of it.
"""
import asyncio, glob, json, os, subprocess, sys
import edge_tts

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
BENCH = os.path.join(ROOT, "scripts", "bench")
VOICE = {"hi": "hi-IN-SwaraNeural", "mr": "mr-IN-AarohiNeural", "bn": "bn-IN-TanishaaNeural", "kn": "kn-IN-SapnaNeural", "en": "en-IN-NeerjaNeural"}
OUT = os.path.join(ROOT, "bench", "audio-edge")


def load_phrases():
    """phrases.json, then each phrases-<code>.json; the per-language files add their voice to VOICE."""
    phrases = json.load(open(os.path.join(BENCH, "phrases.json"), encoding="utf-8"))["phrases"]
    for path in sorted(glob.glob(os.path.join(BENCH, "phrases-??.json"))):
        doc = json.load(open(path, encoding="utf-8"))
        code = os.path.basename(path)[len("phrases-"):-len(".json")]
        if doc.get("edgeVoice"):
            VOICE[code] = doc["edgeVoice"]
        phrases += doc["phrases"]
    return phrases


async def main():
    os.makedirs(OUT, exist_ok=True)
    phrases = load_phrases()
    if "--lang" in sys.argv:
        want = sys.argv[sys.argv.index("--lang") + 1].split(",")
        phrases = [p for p in phrases if p["lang"] in want]
    try:
        known = {v["ShortName"] for v in await edge_tts.list_voices()}
    except Exception:  # offline or the list endpoint changed: try the voices anyway
        known = None
    made = 0
    skipped = {}
    for p in phrases:
        voice = VOICE.get(p["lang"])
        if not voice or (known is not None and voice not in known):
            skipped[p["lang"]] = "no edgeVoice named" if not voice else f"Edge has no voice {voice}"
            continue
        wav = os.path.join(OUT, f"{p['id']}.wav")
        if os.path.exists(wav):
            continue
        mp3 = wav[:-4] + ".mp3"
        try:
            await edge_tts.Communicate(p["text"], voice).save(mp3)
        except Exception as e:  # one refused clip must not stop the other languages
            skipped[p["lang"]] = f"{voice} failed: {type(e).__name__}"
            if os.path.exists(mp3):
                os.remove(mp3)
            continue
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", mp3, "-ac", "1", "-ar", "16000", "-sample_fmt", "s16", wav], check=True)
        os.remove(mp3)
        made += 1
        print(".", end="", flush=True, file=sys.stderr)
    print(f"\n{made} made -> bench/audio-edge", file=sys.stderr)
    for lang, why in sorted(skipped.items()):
        print(f"skipped {lang}: {why}", file=sys.stderr)


asyncio.run(main())
