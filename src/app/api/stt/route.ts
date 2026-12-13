import { SttChainError, runStt, serverSttEngines, type SttEnv } from "@/lib/voice/stt-chain";
import { attachVoicePersistence } from "@/lib/voice/persist";

export const dynamic = "force-dynamic";

const MAX_BYTES = 10 * 1024 * 1024;

/** hints arrive as a JSON array of names and terms; anything else is ignored. */
function parseStrings(v: FormDataEntryValue | null): string[] | undefined {
  if (typeof v !== "string" || !v) return undefined;
  try {
    const j: unknown = JSON.parse(v);
    return Array.isArray(j) ? j.filter((x): x is string => typeof x === "string").slice(0, 100) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Speech-to-text through the server engines: Wispr Flow, then Sarvam Saaras, in STT_ORDER order, each with a timeout
 * and an automatic fall-through. The keys stay here. 503 {error:'key not set'} when no engine has a key.
 * Answer: { transcript, engine, ms, tried: [{engine, ok, ms, status?, error?}] }.
 */
export async function POST(req: Request) {
  const env = process.env as SttEnv;
  if (!serverSttEngines(env).length) return Response.json({ error: "key not set" }, { status: 503 });
  attachVoicePersistence(); // the daily cap survives restarts
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof Blob)) return Response.json({ error: "file missing" }, { status: 400 });
    if (file.size > MAX_BYTES) return Response.json({ error: "clip too large" }, { status: 413 });
    const out = await runStt({
      file,
      lang: String(form.get("lang") ?? "hi-IN"),
      hints: parseStrings(form.get("hints")),
      want: parseStrings(form.get("engines")),
      env,
    });
    return Response.json(out);
  } catch (e) {
    if (e instanceof SttChainError) {
      return Response.json({ error: e.status === 503 ? "key not set" : "stt unavailable", tried: e.tried }, { status: e.status });
    }
    return Response.json({ error: "stt unavailable" }, { status: 502 });
  }
}
