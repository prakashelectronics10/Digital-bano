import { revalidateTag } from "next/cache";
import { adminAction, adminJson, adminRequestJson } from "../../../../../lib/admin-auth-http";
import { siteOrigin } from "../../../../../lib/site";
import { deleteWebsiteContent, updateWebsiteContent } from "../../../../../lib/website-content";
import { parseContentId, parseContentInput, parseContentKind, parseContentVersion } from "../../../../../lib/website-content-input";
import { adminContent, websiteContentTag } from "../../../../../lib/website-content-model";

type Params = { params: Promise<{ kind: string; id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  return adminAction(request, async ({ db }) => {
    const { kind, id } = await params;
    const { version, ...fields } = await adminRequestJson(request, 64_000);
    const input = parseContentInput(parseContentKind(kind), fields);
    const result = await updateWebsiteContent(db, parseContentId(id), parseContentVersion(version), input);
    revalidateTag(websiteContentTag, { expire: 0 });
    return adminJson({ item: adminContent(result, siteOrigin() ?? new URL(request.url).origin) });
  });
}

export async function DELETE(request: Request, { params }: Params) {
  return adminAction(request, async ({ db }) => {
    const { kind, id } = await params;
    const rawVersion = new URL(request.url).searchParams.get("version");
    const version = parseContentVersion(rawVersion && /^\d+$/.test(rawVersion) ? Number(rawVersion) : undefined);
    await deleteWebsiteContent(db, parseContentKind(kind), parseContentId(id), version);
    revalidateTag(websiteContentTag, { expire: 0 });
    return adminJson({ ok: true });
  });
}
