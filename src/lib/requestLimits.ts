const DEFAULT_JSON_LIMIT_BYTES = 256 * 1024;
// A saved résumé may contain two million UTF-16 code units plus its JSON envelope.
export const RESUME_JSON_LIMIT_BYTES = 8 * 1024 * 1024;
const TEXT_FIELD_LIMITS = {
  'Resume text': 200 * 1024,
  'Job description': 30 * 1024,
  'Section content': 20 * 1024,
};

export class PayloadTooLargeError extends Error {
  readonly maxBytes: number;

  constructor(maxBytes: number) {
    super('Request payload is too large.');
    this.name = 'PayloadTooLargeError';
    this.maxBytes = maxBytes;
  }
}

export function declaredContentLength(req: Request): number | null {
  const raw = req.headers.get('content-length');
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

/**
 * Rejects oversized bodies before any framework-level parsing/buffering.
 * A missing Content-Length falls through to the post-read byte check.
 */
export function hasOversizedBody(req: Request, maxBytes: number): boolean {
  const declared = declaredContentLength(req);
  return declared !== null && declared > maxBytes;
}

async function readBoundedBytes(req: Request, maxBytes: number): Promise<Uint8Array<ArrayBuffer>> {
  if (hasOversizedBody(req, maxBytes)) {
    throw new PayloadTooLargeError(maxBytes);
  }
  const reader = req.body?.getReader();
  let bytes = new Uint8Array(0);
  let length = 0;
  if (reader) {
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const nextLength = length + value.byteLength;
        if (nextLength > maxBytes) {
          void reader.cancel().catch(() => {});
          throw new PayloadTooLargeError(maxBytes);
        }
        if (nextLength > bytes.length) {
          const grown = new Uint8Array(Math.min(maxBytes, Math.max(4096, nextLength, bytes.length * 2)));
          grown.set(bytes);
          bytes = grown;
        }
        bytes.set(value, length);
        length = nextLength;
      }
    } finally {
      reader.releaseLock();
    }
  }
  return bytes.subarray(0, length);
}

export async function readJsonBody(req: Request, maxBytes = DEFAULT_JSON_LIMIT_BYTES): Promise<unknown> {
  return JSON.parse(new TextDecoder().decode(await readBoundedBytes(req, maxBytes)));
}

export async function readRequestObject(
  req: Request,
  { maxBytes = DEFAULT_JSON_LIMIT_BYTES, allowEmpty = false }: { maxBytes?: number; allowEmpty?: boolean } = {},
): Promise<Record<string, any> | Response> {
  try {
    const text = new TextDecoder().decode(await readBoundedBytes(req, maxBytes));
    if (allowEmpty && !text.trim()) return {};
    const value: unknown = JSON.parse(text);
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, any>;
  } catch (error) {
    if (error instanceof PayloadTooLargeError) return tooLargeResponse(error.maxBytes);
    if (!(error instanceof SyntaxError)) throw error;
  }
  return Response.json({ message: 'Invalid JSON request payload.' }, { status: 400 });
}

export async function readFormBody(req: Request, maxBytes: number): Promise<FormData> {
  const bytes = await readBoundedBytes(req, maxBytes);
  return new Response(bytes, { headers: { 'Content-Type': req.headers.get('content-type') || '' } }).formData();
}

export function textLimitResponse(field: keyof typeof TEXT_FIELD_LIMITS, value: unknown): Response | null {
  const maxBytes = TEXT_FIELD_LIMITS[field];
  if (typeof value === 'string' && Buffer.byteLength(value, 'utf8') > maxBytes) {
    return tooLargeResponse(maxBytes, field);
  }
  return null;
}

export function tooLargeResponse(maxBytes: number, label = 'Request payload'): Response {
  return Response.json(
    { message: `${label} exceeds the ${maxBytes / 1024} KiB limit.` },
    { status: 413 }
  );
}
