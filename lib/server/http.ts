export function isSameOriginRequest(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;

  let normalizedOrigin: string;
  try { normalizedOrigin = new URL(origin).origin; }
  catch { return false; }
  if (normalizedOrigin !== origin) return false;

  const requestUrl = new URL(request.url);
  const host = (request.headers.get("host") || request.headers.get("x-forwarded-host"))?.split(",")[0]?.trim();
  const forwardedProtocol = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const protocol = forwardedProtocol || requestUrl.protocol.slice(0, -1);
  if (!host || (protocol !== "http" && protocol !== "https")) return false;

  try { return origin === new URL(`${protocol}://${host}`).origin; }
  catch { return false; }
}

export async function readJsonLimited(request: Request, maximumBytes: number): Promise<unknown> {
  const announcedLength = Number(request.headers.get("content-length") ?? 0);
  if (announcedLength > maximumBytes) throw new Error("BODY_TOO_LARGE");
  if (!request.body) throw new Error("INVALID_JSON");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.byteLength;
    if (received > maximumBytes) {
      await reader.cancel();
      throw new Error("BODY_TOO_LARGE");
    }
    chunks.push(value);
  }
  const body = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
  try { return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body)) as unknown; }
  catch { throw new Error("INVALID_JSON"); }
}
