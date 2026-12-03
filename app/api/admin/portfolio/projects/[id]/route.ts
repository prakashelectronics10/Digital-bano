import { portfolioAdmin, portfolioJson } from "../../../../../lib/portfolio-http";
import { readProjectRequest } from "../../../../../lib/portfolio-input";
import { editPortfolioProject } from "../../../../../lib/portfolio-storage";

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return portfolioAdmin(request, async () => {
    const { project: input, image } = await readProjectRequest(request, false);
    const { id } = await params;
    const project = await editPortfolioProject(id, input, image);
    return portfolioJson({ project });
  });
}
