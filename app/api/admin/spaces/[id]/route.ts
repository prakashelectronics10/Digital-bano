import { connection } from "next/server";
import { adminAction } from "../../../../lib/admin-auth-http";
import { portfolioJson } from "../../../../lib/portfolio-http";
import { deleteSpacesAsset, managedSpacesAsset } from "../../../../lib/spaces";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  await connection();
  return adminAction(request, async () => portfolioJson({ asset: await managedSpacesAsset((await params).id) }));
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminAction(request, async () => {
    await deleteSpacesAsset((await params).id);
    return portfolioJson({ deleted: true });
  });
}
