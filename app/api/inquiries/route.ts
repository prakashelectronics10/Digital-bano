import { getInquiryDeliveryConfig } from "../../lib/contact-config";
import { deliverInquiry } from "../../lib/inquiry-delivery";
import { validateInquiry, type InquiryResponse } from "../../lib/inquiry";
import { InquiryProjectUnavailable, resolveInquiryProject } from "../../lib/booking-projects-server";

const bodyLimit = 24_000;

function respond(body: InquiryResponse, status: number) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

async function readJson(request: Request): Promise<unknown> {
  const body = request.body;
  if (!body || Number(request.headers.get("content-length")) > bodyLimit) throw new RangeError();

  let bytes = 0;
  let json = "";
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const reader = body.getReader();

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      bytes += value.byteLength;
      if (bytes > bodyLimit) throw new RangeError();
      json += decoder.decode(value, { stream: true });
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }

  return JSON.parse(json + decoder.decode());
}

export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return respond({ ok: false, code: "invalid" }, 403);
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return respond({ ok: false, code: "invalid" }, 415);
  }

  let payload: unknown;
  try {
    payload = await readJson(request);
  } catch (error) {
    return respond({ ok: false, code: "invalid" }, error instanceof RangeError ? 413 : 400);
  }

  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return respond({ ok: false, code: "invalid" }, 400);
  }

  const raw = payload as Record<string, unknown>;
  if (raw.faxNumber) return respond({ ok: false, code: "invalid" }, 400);

  const { inquiry, errors } = validateInquiry(raw);
  if (!inquiry) return respond({ ok: false, code: "invalid", errors }, 422);

  let contact;
  try {
    contact = await resolveInquiryProject(inquiry);
  } catch (error) {
    if (error instanceof InquiryProjectUnavailable) {
      return respond({ ok: false, code: "invalid", errors: { service: "invalid" } }, 422);
    }
    return respond({ ok: false, code: "unavailable" }, 503);
  }

  const delivery = getInquiryDeliveryConfig();
  if (!delivery) return respond({ ok: false, code: "unavailable" }, 503);

  try {
    if (await deliverInquiry(delivery, contact)) return respond({ ok: true }, 201);
  } catch {
    // A timeout, unavailable provider, or unreadable receipt is not a confirmed submission.
  }

  return respond({ ok: false, code: "delivery_failed" }, 502);
}
