import { adminAction, adminJson } from "../../../../../lib/admin-auth-http";
import { deletePortfolioCategory } from "../../../../../lib/portfolio-storage";

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminAction(request, async () => {
    const { id } = await params;
    await deletePortfolioCategory(id);
    return adminJson({ deleted: true });
  });
}
