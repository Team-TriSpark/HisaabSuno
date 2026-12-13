import { budgetLeft, sarvamOutOfCredit } from "@/lib/voice/budget";
import { voiceInfo } from "@/lib/voice/order";
import { anyKeySet, keyPoolInfo } from "@/lib/voice/key-pool";
import { wisprKey, wisprWarmup } from "@/lib/voice/wispr";

export const dynamic = "force-dynamic";

/**
 * Which voice engines the client should use, in order. Never returns a key, only whether one is set.
 * { engine, sarvamKeySet, wisprKeySet, sttOrder, ttsOrder, budgetLeft: { sttSeconds, ttsChars } }
 */
export async function GET() {
  const key = wisprKey();
  if (key) void wisprWarmup(key); // best effort: the first real transcription is then faster
  // out of Sarvam credit: list only the free engines, so the client does not record a clip Sarvam will refuse
  const out = sarvamOutOfCredit();
  const info = voiceInfo(out ? { ...process.env, SARVAM_API_KEY: "", SARVAM_API_KEYS: "" } : process.env);
  return Response.json({ ...info, sarvamKeySet: anyKeySet(), sarvamKeys: keyPoolInfo(), sarvamOutOfCredit: out, budgetLeft: budgetLeft() });
}
