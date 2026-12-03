import { PortfolioError, portfolioFailure, portfolioRequestBytes } from "../../../lib/http-response";
import {
  isWebsiteAnalyticsOrigin, recordWebsiteVisit, skipWebsiteAnalytics, websiteVisitId,
} from "../../../lib/website-analytics";

const accepted = () => new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  try {
    if (!isWebsiteAnalyticsOrigin(request)) throw new PortfolioError(403, "Use the website to record this visit.");
    if (skipWebsiteAnalytics(request)) return accepted();
    if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
      throw new PortfolioError(415, "Send the analytics event as JSON.");
    }
    const bytes = await portfolioRequestBytes(request, 512);
    let payload: unknown;
    try {
      payload = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    } catch {
      throw new PortfolioError(400, "The request contains invalid JSON.");
    }
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      throw new PortfolioError(422, "The analytics event is invalid.");
    }
    const eventData = payload as Record<string, unknown>;
    const visitId = websiteVisitId(eventData.visitId);
    if (Object.keys(eventData).length !== 2 || !visitId ||
      (eventData.event !== "view" && eventData.event !== "engaged")) {
      throw new PortfolioError(422, "The analytics event is invalid.");
    }
    await recordWebsiteVisit(visitId, eventData.event);
    return accepted();
  } catch (error) {
    return portfolioFailure(error, "website analytics");
  }
}
