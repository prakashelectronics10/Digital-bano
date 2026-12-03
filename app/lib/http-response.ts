export class PortfolioError extends Error {
  constructor(readonly status: number, message: string, readonly headers?: HeadersInit) {
    super(message);
  }
}

export function portfolioJson(data: unknown, status = 200, headers?: HeadersInit) {
  const responseHeaders = new Headers(headers);
  responseHeaders.set("Cache-Control", "no-store");
  return Response.json(data, { status, headers: responseHeaders });
}

export function portfolioFailure(error: unknown, service = "portfolio") {
  if (error instanceof PortfolioError) {
    const headers = new Headers(error.headers);
    if (error.status === 401) headers.set("WWW-Authenticate", "Bearer");
    return portfolioJson({ error: error.message }, error.status, headers);
  }

  console.error(`The ${service} request failed.`, error instanceof Error ? error.name : "Unknown error");
  return portfolioJson({ error: `The ${service} service is unavailable. Try again shortly.` }, 503);
}

export async function portfolioRequestBytes(request: Request, limit: number) {
  if (Number(request.headers.get("content-length")) > limit) {
    throw new PortfolioError(413, "The request is too large.");
  }
  if (!request.body) throw new PortfolioError(400, "The request body is missing.");

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) throw new PortfolioError(413, "The request is too large.");
      chunks.push(value);
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }

  return new Uint8Array(Buffer.concat(chunks, size));
}
