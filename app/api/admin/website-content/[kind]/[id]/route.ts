import { revalidateTag } from "next/cache";
import { adminAction, adminJson, adminRequestJson } from "../../../../../lib/admin-auth-http";
import { siteOrigin } from "../../../../../lib/site";
import { PortfolioError } from "../../../../../lib/http-response";
import { deleteWebsiteContent, setWebsiteContentHidden, updateWebsiteContent } from "../../../../../lib/website-content";
import { parseContentId, parseContentInput, parseContentKind, parseContentVersion } from "../../../../../lib/website-content-input";
import { adminContent, websiteContentTag } from "../../../../../lib/website-content-model";

type Params = { params: Promise<{ kind: string; id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  return adminAction(request, async ({ db }) => {
    const { kind, id } = await params;
    const { version, ...fields } = await adminRequestJson(request, 64_000);
    if (Object.keys(fields).length === 1 && Object.hasOwn(fields, "hidden")) {
      if (typeof fields.hidden !== "boolean") throw new PortfolioError(422, "Choose a visibility state.");
      await setWebsiteContentHidden(db, parseContentKind(kind), parseContentId(id), fields.hidden);
      revalidateTag(websiteContentTag, { expire: 0 });
      return adminJson({ ok: true });
    }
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
