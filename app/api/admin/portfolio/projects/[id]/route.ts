import { revalidateTag } from "next/cache";
import { portfolioTag } from "../../../../../lib/portfolio-public";
import { portfolioAdmin, portfolioJson } from "../../../../../lib/portfolio-http";
import { readProjectRequest } from "../../../../../lib/portfolio-input";
import { adminRequestJson } from "../../../../../lib/admin-auth-http";
import { PortfolioError } from "../../../../../lib/http-response";
import { deletePortfolioProject, setPortfolioProjectHidden, editPortfolioProject } from "../../../../../lib/portfolio-storage";

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return portfolioAdmin(request, async () => {
    const { project: input, image } = await readProjectRequest(request, false);
    const { id } = await params;
    const project = await editPortfolioProject(id, input, image);
    revalidateTag(portfolioTag, { expire: 0 });
    return portfolioJson({ project });
  });
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return portfolioAdmin(request, async () => {
    const { hidden } = await adminRequestJson(request);
    if (typeof hidden !== "boolean") throw new PortfolioError(422, "Choose a visibility state.");
    await setPortfolioProjectHidden((await params).id, hidden);
    revalidateTag(portfolioTag, { expire: 0 });
    return portfolioJson({ ok: true });
  });
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return portfolioAdmin(request, async () => {
    await deletePortfolioProject((await params).id);
    revalidateTag(portfolioTag, { expire: 0 });
    return portfolioJson({ ok: true });
  });
}
