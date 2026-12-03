import { revalidateTag } from "next/cache";
import { adminAction, adminJson, adminRequestJson } from "../../../../lib/admin-auth-http";
import { PortfolioError } from "../../../../lib/http-response";
import { siteOrigin } from "../../../../lib/site";
import { createWebsiteContent, readAdminWebsiteContent, reorderWebsiteFaqs } from "../../../../lib/website-content";
import { parseContentInput, parseContentKind, parseContentRequestId, parseFaqOrder } from "../../../../lib/website-content-input";
import { adminContent, websiteContentTag } from "../../../../lib/website-content-model";

type Params = { params: Promise<{ kind: string }> };

export async function GET(request: Request, { params }: Params) {
  return adminAction(request, async ({ db }) => {
    const kind = parseContentKind((await params).kind);
    const data = await readAdminWebsiteContent(db, kind);
    const origin = siteOrigin() ?? new URL(request.url).origin;
    return adminJson({ items: data.items.map((item) => adminContent(item, origin)), revision: data.revision });
  });
}

export async function POST(request: Request, { params }: Params) {
  return adminAction(request, async ({ db }) => {
    const kind = parseContentKind((await params).kind);
    const { requestId, ...fields } = await adminRequestJson(request, 64_000);
    const result = await createWebsiteContent(db, parseContentInput(kind, fields), parseContentRequestId(requestId));
    revalidateTag(websiteContentTag, { expire: 0 });
    return adminJson({ item: adminContent(result.item, siteOrigin() ?? new URL(request.url).origin) }, result.created ? 201 : 200);
  });
}

export async function PUT(request: Request, { params }: Params) {
  return adminAction(request, async ({ db }) => {
    if (parseContentKind((await params).kind) !== "faqs") {
      throw new PortfolioError(405, "Only FAQs support reordering.", { Allow: "GET, POST" });
    }
    const { ids, revision } = parseFaqOrder(await adminRequestJson(request, 64_000));
    const data = await reorderWebsiteFaqs(db, ids, revision);
    revalidateTag(websiteContentTag, { expire: 0 });
    const origin = siteOrigin() ?? new URL(request.url).origin;
    return adminJson({ items: data.items.map((item) => adminContent(item, origin)), revision: data.revision });
  });
}
