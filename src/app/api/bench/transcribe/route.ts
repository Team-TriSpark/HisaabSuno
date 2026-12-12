import { SttChainError, runStt, serverSttEngines, type SttEnv } from "@/lib/voice/stt-chain";

export const dynamic = "force-dynamic";

/**
 * Benchmark helper (owned by the voice engine work, see scripts/bench/README.md). One recording, every keyed server
 * engine, side by side: multipart `file` (+ optional `lang`, default hi-IN) ->
 *   { results: [{ engine, text, ms, error? }], skipped: [{ engine, reason }] }
 * Engines run in parallel on the same bytes. An engine that fails is reported with `error`, never thrown.
 */
export async function POST(req: Request) {
  const env = process.env as SttEnv;
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof Blob)) return Response.json({ error: "file missing" }, { status: 400 });
    if (file.size > 10 * 1024 * 1024) return Response.json({ error: "clip too large" }, { status: 413 });
    const lang = String(form.get("lang") ?? "hi-IN");

    const keyed = serverSttEngines(env);
    const skipped = (["wispr", "sarvam"] as const).filter((e) => !keyed.includes(e)).map((engine) => ({ engine, reason: "key not set" }));

    const results = await Promise.all(
      keyed.map(async (engine) => {
        try {
          const out = await runStt({ file, lang, env, want: [engine] });
          return { engine, text: out.transcript, ms: out.ms };
        } catch (e) {
          const a = e instanceof SttChainError ? e.tried[0] : undefined;
          const why = a ? `${a.error ?? "failed"}${a.status ? " " + a.status : ""}` : "failed";
          return { engine, text: "", ms: a?.ms ?? 0, error: why };
        }
      }),
    );
    return Response.json({ results, skipped });
  } catch {
    return Response.json({ error: "bad request" }, { status: 400 });
  }
}
