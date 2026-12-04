import { createHash, randomUUID } from "node:crypto";
import type { ManagedProject } from "./managed-portfolio";
import { PortfolioError } from "./portfolio-http";

export type StoredPortfolioImage = ManagedProject["image"] & { publicId: string };

export function cloudinaryConfig() {
  const cloud = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const key = process.env.CLOUDINARY_API_KEY?.trim();
  const secret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (!cloud || !/^[a-z0-9_-]+$/i.test(cloud) || !key || !secret) {
    throw new PortfolioError(503, "Cloudinary has not been configured on the website.");
  }
  return { cloud, key, secret };
}

async function cloudinaryRequest(
  config: ReturnType<typeof cloudinaryConfig>,
  action: "upload" | "destroy",
  parameters: Record<string, string>,
  file?: File,
) {
  const signed: Record<string, string> = { ...parameters, timestamp: Math.floor(Date.now() / 1000).toString() };
  const authString = Object.keys(signed).sort().map((key) => `${key}=${signed[key]}`).join("&");
  const signature = createHash("sha256").update(`${authString}${config.secret}`).digest("hex");
  const form = new FormData();
  for (const [key, value] of Object.entries(signed)) form.set(key, value);
  form.set("api_key", config.key);
  form.set("signature", signature);
  if (file) form.set("file", file);

  const response = await fetch(`https://api.cloudinary.com/v1_1/${config.cloud}/image/${action}`, {
    method: "POST",
    body: form,
    redirect: "error",
    signal: AbortSignal.timeout(action === "upload" ? 20_000 : 5_000),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`Cloudinary ${action} returned ${response.status}.`);
  }
  return await response.json() as Record<string, unknown>;
}

export async function discardPortfolioImage(publicId: string) {
  try {
    const result = await cloudinaryRequest(cloudinaryConfig(), "destroy", { public_id: publicId, invalidate: "true" });
    if (result.result !== "ok" && result.result !== "not found") throw new Error("Cloudinary did not confirm deletion.");
  } catch {
    console.warn("Portfolio cover image cleanup did not complete.", publicId);
  }
}

export async function destroySpacesImage(assetId: string) {
  // Cloudinary asset IDs are immutable, even when a public ID is changed or reused.
  try {
    const { cloud, key, secret } = cloudinaryConfig();
    const url = new URL("https://api.cloudinary.com/v1_1/" + cloud + "/resources");
    url.searchParams.append("asset_ids[]", assetId);
    url.searchParams.set("invalidate", "true");
    const response = await fetch(url, {
      method: "DELETE",
      headers: { Authorization: "Basic " + Buffer.from(key + ":" + secret).toString("base64") },
      signal: AbortSignal.timeout(7_000),
      redirect: "error",
    });
    const result = await response.json() as { deleted?: Record<string, string>; partial?: boolean };
    if (response.ok && !result.partial && result.deleted?.[assetId] === "deleted") return;
  } catch {
    // The request may have reached Cloudinary even if the response was interrupted.
  }
  throw new PortfolioError(502, "Cloudinary could not confirm deletion. Retry from the image details.");
}

export async function uploadCloudinaryImage(file: File, name?: string) {
  const config = cloudinaryConfig();
  const label = name?.normalize("NFKD").replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70);
  const publicId = `digital-bano-portfolio/${label ? `${label}-` : ""}${randomUUID()}`;
  try {
    const result = await cloudinaryRequest(config, "upload", { public_id: publicId, overwrite: "false", ...(name ? { display_name: name } : {}) }, file);
    const { width, height, version, format, asset_id } = result;
    if (
      result.public_id !== publicId ||
      typeof width !== "number" || !Number.isSafeInteger(width) || width < 1 ||
      typeof height !== "number" || !Number.isSafeInteger(height) || height < 1 ||
      typeof version !== "number" || !Number.isSafeInteger(version) || version < 1 ||
      typeof format !== "string" || !["jpg", "jpeg", "png", "webp"].includes(format) || typeof asset_id !== "string"
    ) {
      throw new Error("Cloudinary did not confirm a supported image.");
    }
    return { result, image: { publicId, assetId: asset_id, width, height, url: `https://res.cloudinary.com/${config.cloud}/image/upload/v${version}/${publicId}.${format}` } };
  } catch {
    await discardPortfolioImage(publicId);
    throw new PortfolioError(502, "Cloudinary could not save the image. Try again or check the website’s upload configuration.");
  }
}

export async function uploadPortfolioImage(file: File): Promise<StoredPortfolioImage> {
  return (await uploadCloudinaryImage(file)).image;
}
