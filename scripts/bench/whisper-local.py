"""Free, self-hosted baseline for the voice bench: faster-whisper (open weights, MIT) on CPU.

    python scripts/bench/whisper-local.py --model small [--audio bench/audio] [--prompt]

Writes bench/transcripts/whisper-<model>[-prompt].json as {id: {"text", "ms"}}; score it with
    node scripts/bench/run.mjs --engines sarvam,whisper-small --cached
--prompt passes the demo roster's names and the category words as Whisper's initial prompt (like Wispr's dictionary).
"""
import argparse, json, os, sys, time, wave
import numpy as np
from faster_whisper import WhisperModel

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ap = argparse.ArgumentParser()
ap.add_argument("--model", default="small")
ap.add_argument("--audio", default="bench/audio")
ap.add_argument("--threads", type=int, default=4)
ap.add_argument("--prompt", action="store_true")
a = ap.parse_args()

phrases = json.load(open(os.path.join(ROOT, "scripts/bench/phrases.json"), encoding="utf-8"))["phrases"]
PROMPTS = {
    "hi": "सुनीता, लक्ष्मी, पूजा, रेखा। बचत, किश्त, ब्याज, जुर्माना, रुपये।",
    "mr": "सुनीता, लक्ष्मी, पूजा। बचत, हप्ता, व्याज, दंड, रुपये।",
    "bn": "সুনীতা, লক্ষ্মী, পূজা। সঞ্চয়, কিস্তি, সুদ, জরিমানা, টাকা।",
    "kn": "ಸುನೀತಾ, ಲಕ್ಷ್ಮಿ, ಪೂಜಾ. ಉಳಿತಾಯ, ಕಂತು, ಬಡ್ಡಿ, ದಂಡ, ರೂಪಾಯಿ.",
    "en": "Sunita, Lakshmi, Pooja. savings, instalment, interest, fine, rupees.",
}


def load_wav(path):
    """16 kHz mono PCM16 WAV (what make-audio.mjs writes) as float32; avoids PyAV, whose versions break decode_audio."""
    with wave.open(path, "rb") as w:
        assert w.getsampwidth() == 2, "need PCM16"
        rate, ch, raw = w.getframerate(), w.getnchannels(), w.readframes(w.getnframes())
    x = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    if ch > 1:
        x = x.reshape(-1, ch).mean(axis=1)
    if rate != 16000:
        x = np.interp(np.arange(0, len(x), rate / 16000), np.arange(len(x)), x).astype(np.float32)
    return x


t_load = time.perf_counter()
model = WhisperModel(a.model, device="cpu", compute_type="int8", cpu_threads=a.threads)
print(f"loaded {a.model} in {time.perf_counter() - t_load:.1f}s", file=sys.stderr)
out = {}
for p in phrases:
    f = os.path.join(ROOT, a.audio, f"{p['id']}.wav")
    if not os.path.exists(f):
        continue
    t0 = time.perf_counter()
    segs, _ = model.transcribe(load_wav(f), language=p["lang"], beam_size=5, vad_filter=False,
                               initial_prompt=PROMPTS[p["lang"]] if a.prompt else None)
    text = " ".join(s.text.strip() for s in segs).strip()
    out[p["id"]] = {"text": text, "ms": round((time.perf_counter() - t0) * 1000)}
    print(".", end="", flush=True, file=sys.stderr)
tag = "" if os.path.basename(os.path.normpath(a.audio)) == "audio" else "@" + os.path.basename(os.path.normpath(a.audio))
name = f"whisper-{a.model}{'-prompt' if a.prompt else ''}{tag}"
os.makedirs(os.path.join(ROOT, "bench/transcripts"), exist_ok=True)
json.dump(out, open(os.path.join(ROOT, "bench/transcripts", f"{name}.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(f"\nwrote bench/transcripts/{name}.json ({len(out)} clips)", file=sys.stderr)
