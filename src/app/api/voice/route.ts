export const dynamic = "force-dynamic";

/** Which voice engine the client should use. Never returns the key. */
export async function GET() {
  const sarvam = Boolean((process.env.SARVAM_API_KEY ?? "").trim());
  return Response.json({ engine: sarvam ? "sarvam" : "browser", sarvamKeySet: sarvam });
}
