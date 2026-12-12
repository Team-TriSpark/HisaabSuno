import { voiceInfo } from "@/lib/voice/order";
import { wisprKey, wisprWarmup } from "@/lib/voice/wispr";

export const dynamic = "force-dynamic";

/**
 * Which voice engines the client should use, in order. Never returns a key, only whether one is set.
 * { engine, sarvamKeySet, wisprKeySet, sttOrder, ttsOrder }
 */
export async function GET() {
  const key = wisprKey();
  if (key) void wisprWarmup(key); // best effort: the first real transcription is then faster
  return Response.json(voiceInfo(process.env));
}
