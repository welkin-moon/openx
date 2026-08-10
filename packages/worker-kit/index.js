export class HttpError extends Error {
  constructor(status, code, message, headers = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.headers = headers;
  }
}

export function json(data, init = {}) {
  const headers = new Headers(init.headers);
  headers.set("content-type", "application/json; charset=utf-8");
  headers.set("access-control-allow-origin", "*");
  return new Response(JSON.stringify(data), { ...init, headers });
}

export async function readBytes(request, maxBytes) {
  const limit = Number(maxBytes);
  if (!Number.isSafeInteger(limit) || limit < 0) {
    throw new HttpError(500, "invalid_limit", "request body limit is invalid");
  }

  const lengthHeader = request.headers.get("content-length");
  if (lengthHeader !== null) {
    if (!/^\d+$/u.test(lengthHeader)) throw new HttpError(400, "bad_length", "invalid content length");
    if (Number(lengthHeader) > limit) throw new HttpError(413, "too_large", "request body too large");
  }

  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel();
      throw new HttpError(413, "too_large", "request body too large");
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

export async function readJson(request, maxBytes = 2_000_000) {
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(await readBytes(request, maxBytes)));
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, "bad_json", "invalid JSON");
  }
}

export function requireBearer(request, expected) {
  if (!expected) throw new HttpError(503, "not_configured", "server token is not configured");
  if (request.headers.get("authorization") !== `Bearer ${expected}`) throw new HttpError(401, "unauthorized", "invalid bearer token");
}

export function options() {
  return new Response(null, { status: 204, headers: {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET,POST,PUT,OPTIONS",
    "access-control-allow-headers": "authorization,content-type"
  }});
}

export async function handle(request, fn) {
  try { return await fn(); }
  catch (error) {
    console.error(error);
    return json(
      { error: error.code ?? "internal_error", message: error.message ?? "internal error" },
      { status: error.status ?? 500, headers: error.headers }
    );
  }
}
