import { ObjectId, type ClientSession, type Db } from "mongodb";
import { inquiryServiceForCategory, type Inquiry } from "./inquiry";
import { projects } from "./portfolio";
import { readPublishedProjectForInquiry } from "./portfolio-storage";

export class InquiryProjectUnavailable extends Error {}

export async function resolveInquiryProject(inquiry: Inquiry, db?: Db, session?: ClientSession): Promise<Inquiry> {
  const { projectId } = inquiry;
  if (!projectId) return inquiry;

  const concept = projects.find((project) => project.id === projectId);
  if (concept) return { ...inquiry, service: inquiryServiceForCategory(concept.category), projectTitle: concept.title.en };

  const project = /^[a-f0-9]{24}$/.test(projectId)
    ? await readPublishedProjectForInquiry(new ObjectId(projectId), db, session)
    : null;
  if (!project?.en.title) throw new InquiryProjectUnavailable("The selected project is unavailable.");

  return { ...inquiry, service: inquiryServiceForCategory(project.categoryId), projectTitle: project.en.title };
}
