import { portfolioAdmin, portfolioJson } from "../../../../lib/portfolio-http";
import { readProjectRequest } from "../../../../lib/portfolio-input";
import { addPortfolioProject } from "../../../../lib/portfolio-storage";

export async function POST(request: Request) {
  return portfolioAdmin(request, async () => {
    const { project: input, image } = await readProjectRequest(request, true);
    const project = await addPortfolioProject(input, image);
    return portfolioJson({ project }, 201);
  });
}
