import { hiddenWebsiteItems } from "./content-visibility";
import { getDatabase } from "./mongodb";
import { ObjectId, type ClientSession, type Db } from "mongodb";
import { inquiryServiceForCategory, type Inquiry } from "./inquiry";
import { projects } from "./portfolio";
import { readPublishedProjectForInquiry } from "./portfolio-storage";

export class InquiryProjectUnavailable extends Error {}

export async function resolveInquiryProject(inquiry: Inquiry, db?: Db, session?: ClientSession): Promise<Inquiry> {
  const { projectId } = inquiry;
  if (!projectId) {
    if (!inquiry.categoryId) return inquiry;
    const category = await (db ?? await getDatabase()).collection<{ _id: string; en: string }>("portfolio_categories")
      .findOne({ _id: inquiry.categoryId }, { session });
    if (!category) throw new InquiryProjectUnavailable("The selected category is unavailable.");
    return { ...inquiry, service: inquiryServiceForCategory(category._id), categoryLabel: category.en };
  }

  const concept = projects.find((project) => project.id === projectId);
  if (concept) {
    const database = db ?? (process.env.MONGODB_URI?.trim() ? await getDatabase() : undefined);
    if (database && (await hiddenWebsiteItems(database, "projects")).includes(concept.id)) {
      throw new InquiryProjectUnavailable("The selected project is unavailable.");
    }
    return { ...inquiry, service: inquiryServiceForCategory(concept.category), projectTitle: concept.title.en, categoryId: concept.category };
  }

  const project = /^[a-f0-9]{24}$/.test(projectId)
    ? await readPublishedProjectForInquiry(new ObjectId(projectId), db, session)
    : null;
  if (!project?.en.title) throw new InquiryProjectUnavailable("The selected project is unavailable.");

  const category = project.categoryId.startsWith("custom-")
    ? await (db ?? await getDatabase()).collection<{ _id: string; en: string }>("portfolio_categories")
      .findOne({ _id: project.categoryId }, { session })
    : null;
  return { ...inquiry, service: inquiryServiceForCategory(project.categoryId), projectTitle: project.en.title,
    categoryId: project.categoryId, ...(category ? { categoryLabel: category.en } : {}) };

}
