import { cacheLife, cacheTag } from "next/cache";
import { defaultWebsiteContent, readPublicWebsiteContent } from "./website-content";
import { websiteContentTag } from "./website-content-model";

export async function publishedWebsiteContent() {
  "use cache";
  cacheTag(websiteContentTag);
  try {
    const content = await readPublicWebsiteContent();
    cacheLife({ stale: 30, revalidate: 120, expire: 3600 });
    return content;
  } catch (error) {
    console.error("Website content storage is unavailable.", error instanceof Error ? error.name : "Unknown error");
    cacheLife({ stale: 30, revalidate: 10, expire: 300 });
    const { services, integrations } = defaultWebsiteContent();
    // An outage cannot tell us whether an administrator intentionally removed any FAQ.
    return { services, integrations, faqs: [] };
  }
}
