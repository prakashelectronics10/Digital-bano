import { adminAction } from "../../../../lib/admin-auth-http";
import { mediaDatabase, mediaIdPattern, registerMediaDrafts } from "../../../../lib/media-references";
import { portfolioJson, portfolioRequestBytes, PortfolioError } from "../../../../lib/portfolio-http";

const invalid = () => new PortfolioError(422, "The draft image references could not be read.");

export async function PUT(request: Request) {
  return adminAction(request, async () => {
    const bytes = await portfolioRequestBytes(request, 1024 * 1024);
    let data: Record<string, unknown>;
    try { data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); }
    catch { throw invalid(); }
    if (!data || typeof data.device !== "string" || !mediaIdPattern.test(data.device) ||
      !Array.isArray(data.references) || data.references.length > 1000) throw invalid();
    const references = data.references.map((entry) => {
      if (!entry || typeof entry !== "object" || typeof entry.id !== "string" || !mediaIdPattern.test(entry.id) ||
        typeof entry.title !== "string" || entry.title.length > 120 ||
        (entry.assetId !== undefined && (typeof entry.assetId !== "string" || !mediaIdPattern.test(entry.assetId))) ||
        (entry.publicId !== undefined && (typeof entry.publicId !== "string" || entry.publicId.length > 255)) ||
        (entry.url !== undefined && (typeof entry.url !== "string" || entry.url.length > 1200)) ||
        (entry.type !== undefined && entry.type !== "website-content") ||
        (!entry.assetId && !entry.publicId && !entry.url)) throw invalid();
      const { id, title, assetId, publicId, url } = entry as Record<"id" | "title", string> & Record<"assetId" | "publicId" | "url", string | undefined>;
    return {
      id, title, ...(assetId ? { assetId } : {}), ...(publicId ? { publicId } : {}), ...(url ? { url } : {}),
      ...(entry.type === "website-content" ? { type: "website-content" as const } : {}),
    };
    });
    await registerMediaDrafts(await mediaDatabase(), data.device, references);
    return portfolioJson({ registered: true });
  });
}
