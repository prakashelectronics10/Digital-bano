import { hiddenWebsiteItems, setWebsiteItemHidden } from "./content-visibility";
import { createHash } from "node:crypto";
import { MongoServerError, ObjectId, type ClientSession, type Collection, type Db } from "mongodb";
import type { ManagedCategory, ManagedPortfolio, ManagedProject } from "./managed-portfolio";
import { getDatabase } from "./mongodb";
import { mediaWriteTransaction, requireUsableMedia } from "./media-references";
import { portfolioCategories, projects as concepts } from "./portfolio";
import { PortfolioError } from "./portfolio-http";
import { uploadPortfolioImage, type StoredPortfolioImage } from "./portfolio-image";
import type { ProjectInput } from "./portfolio-input";
import { checkExistingPortfolioImage, spacesPortfolioImage } from "./spaces";

type StoredProject = Omit<ManagedProject, "id" | "image"> & { _id: ObjectId; image: StoredPortfolioImage };
type StoredCategory = Omit<ManagedCategory, "id" | "canDelete"> & { _id: string; createdAt: string };
const builtIns: ManagedCategory[] = Object.entries(portfolioCategories).map(([id, labels]) => ({ id, ...labels }));
// The admin category endpoint is the only writer of these generated IDs.
const adminCategoryId = /^custom-[0-9a-f]{24}$/;

function mongoUri() {
  return process.env.MONGODB_URI?.trim();
}

async function database() {
  if (!mongoUri()) throw new PortfolioError(503, "The portfolio database has not been configured on the website.");
  return getDatabase();
}

function toProject(project: StoredProject, admin = false): ManagedProject {
  const { _id, categoryId, en, hi, image, createdAt, updatedAt } = project;
  const { url, width, height } = image;
  return { id: _id.toHexString(), categoryId, en, ...(hi ? { hi } : {}), image: admin ? image : { url, width, height }, createdAt, updatedAt };
}

function toCategory(category: StoredCategory, admin: boolean): ManagedCategory {
  return {
    id: category._id,
    en: category.en,
    ...(category.hi ? { hi: category.hi } : {}),
    ...(admin ? { canDelete: adminCategoryId.test(category._id) } : {}),
  };
}

export async function readManagedPortfolio(allowUnconfigured: boolean): Promise<ManagedPortfolio> {
  if (allowUnconfigured && !mongoUri()) return { projects: [], categories: [] };
  const db = await database();
  const [projects, categories, hidden] = await Promise.all([
    db.collection<StoredProject>("portfolio_projects").find().sort({ createdAt: -1, _id: -1 }).toArray(),
    db.collection<StoredCategory>("portfolio_categories").find().sort({ createdAt: 1 }).toArray(),
    hiddenWebsiteItems(db, "projects"),
  ]);
  const admin = !allowUnconfigured;
  return {
    projects: projects.flatMap((project) => {
      const isHidden = hidden.includes(project._id.toHexString());
      return !admin && isHidden ? [] : [{ ...toProject(project, admin), ...(isHidden ? { hidden: true } : {}) }];
    }),
    hiddenConceptIds: concepts.filter(({ id }) => hidden.includes(id)).map(({ id }) => id),
    categories: [
      ...(admin ? builtIns.map((category) => ({ ...category, canDelete: false })) : builtIns),
      ...categories.map((category) => toCategory(category, admin)),
    ],
  };
}

export async function readPublishedProjectForInquiry(id: ObjectId, db?: Db, session?: ClientSession) {
  const source = db ?? await database();
  if ((await hiddenWebsiteItems(source, "projects")).includes(id.toHexString())) return null;
  const projects = source.collection<StoredProject>("portfolio_projects");
  return projects.findOne<Pick<StoredProject, "categoryId"> & { en: { title: string } }>(
    { _id: id }, { projection: { _id: 0, categoryId: 1, "en.title": 1 }, session },
  );
}

function normalizedCategory(name: string) {
  return name.normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase();
}

export async function addPortfolioCategory({ en, hi }: Pick<ManagedCategory, "en" | "hi">) {
  const name = normalizedCategory(en);
  const duplicate = new PortfolioError(409, "A category with this English name already exists.");
  if (builtIns.some((category) => normalizedCategory(category.en) === name)) throw duplicate;

  const _id = `custom-${createHash("sha256").update(name).digest("hex").slice(0, 24)}`;
  const category = { _id, en, ...(hi ? { hi } : {}), createdAt: new Date().toISOString() };
  const db = await database();
  try {
    await db.collection<StoredCategory>("portfolio_categories").insertOne(category);
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) throw duplicate;
    throw error;
  }
  return toCategory(category, true);
}

export async function deletePortfolioCategory(id: string) {
  if (builtIns.some((category) => category.id === id)) {
    throw new PortfolioError(403, "Built-in website categories are protected.");
  }
  if (!adminCategoryId.test(id)) throw new PortfolioError(404, "This category was not found.");

  const db = await database();
  await mediaWriteTransaction(db, async (session) => {
    const projects = db.collection<StoredProject>("portfolio_projects");
    const project = await projects.findOne({ categoryId: id }, { projection: { _id: 1 }, session });
    if (project) {
      throw new PortfolioError(409, "Move published projects to another category before deleting this category.");
    }
    await db.collection<StoredCategory>("portfolio_categories").deleteOne({ _id: id }, { session });
  });
}

async function requireCategory(db: Awaited<ReturnType<typeof database>>, id: string, session?: ClientSession) {
  if (builtIns.some((category) => category.id === id)) return;
  if (await db.collection<StoredCategory>("portfolio_categories").findOne({ _id: id }, { session })) return;
  throw new PortfolioError(422, "Choose an existing portfolio category.");
}

async function reconcileImageWrite(projects: Collection<StoredProject>, id: ObjectId, image: StoredPortfolioImage, updatedAt: string) {
  try {
    const current = await projects.findOne({ _id: id });
    if (current?.updatedAt === updatedAt && current.image.publicId === image.publicId) return current;
  } catch {
    // Keep the upload if the database cannot confirm whether a write was committed.
    console.warn("Portfolio cover image write could not be reconciled.", image.publicId);
  }
  return null;
}

async function projectImage(input: ProjectInput, file?: File) {
  if (file) return uploadPortfolioImage(file);
  return input.spacesAssetId ? spacesPortfolioImage(input.spacesAssetId) : undefined;
}

export async function addPortfolioProject(input: ProjectInput, file?: File) {
  const db = await database();
  await requireCategory(db, input.categoryId);
  const projects = db.collection<StoredProject>("portfolio_projects");

  const image = await projectImage(input, file);
  if (!image) throw new PortfolioError(422, "Choose a cover image to publish this project.");
  const createdAt = new Date().toISOString();
  const project: StoredProject = {
    _id: new ObjectId(),
    categoryId: input.categoryId,
    en: input.en,
    ...(input.hi ? { hi: input.hi } : {}),
    image,
    createdAt,
    updatedAt: createdAt,
  };
  try {
    await mediaWriteTransaction(db, async (session) => {
      await requireCategory(db, input.categoryId, session);
      await requireUsableMedia(db, image, session);
      await projects.insertOne(project, { session });
    });
  } catch (error) {
    const confirmed = await reconcileImageWrite(projects, project._id, image, createdAt);
    if (confirmed) return toProject(confirmed, true);
    throw error;
  }
  return toProject(project, true);
}

export async function editPortfolioProject(id: string, input: ProjectInput, file?: File) {
  if (!/^[0-9a-f]{24}$/i.test(id)) throw new PortfolioError(404, "This portfolio project was not found.");

  const db = await database();
  const projects = db.collection<StoredProject>("portfolio_projects");
  const _id = new ObjectId(id);
  const current = await projects.findOne({ _id });
  if (!current) throw new PortfolioError(404, "This portfolio project was not found.");
  const conflict = new PortfolioError(409, "Another edit was published first. Reload the project before saving again.");
  if (input.expectedUpdatedAt && input.expectedUpdatedAt !== current.updatedAt) throw conflict;
  await requireCategory(db, input.categoryId);
  const replacement = await projectImage(input, file);
  const image = replacement ?? await checkExistingPortfolioImage(current.image);
  const now = new Date(Math.max(Date.now(), Date.parse(current.updatedAt) + 1)).toISOString();
  let updated: StoredProject | null;
  try {
    updated = await mediaWriteTransaction(db, async (session) => {
      await requireCategory(db, input.categoryId, session);
      await requireUsableMedia(db, image, session);
      return projects.findOneAndUpdate({ _id, updatedAt: current.updatedAt }, {
        $set: {
          categoryId: input.categoryId,
          en: input.en,
          image,
          updatedAt: now,
          ...(input.hi ? { hi: input.hi } : {}),
        },
        ...(!input.hi ? { $unset: { hi: "" } } : {}),
      }, { session, returnDocument: "after" });
    });
  } catch (error) {
    const confirmed = replacement ? await reconcileImageWrite(projects, _id, replacement, now) : null;
    if (!confirmed) throw error;
    updated = confirmed;
  }

  if (!updated) throw conflict;
  return toProject(updated, true);
}

export async function setPortfolioProjectHidden(id: string, hidden: boolean) {
  const db = await database();
  if (!concepts.some((item) => item.id === id) &&
      (!/^[0-9a-f]{24}$/.test(id) || !await db.collection<StoredProject>("portfolio_projects").findOne({ _id: new ObjectId(id) }))) {
    throw new PortfolioError(404, "This portfolio project was not found.");
  }
  await setWebsiteItemHidden(db, "projects", id, hidden);
}

export async function deletePortfolioProject(id: string) {
  if (!/^[0-9a-f]{24}$/.test(id)) throw new PortfolioError(403, "Original website projects are protected.");
  const db = await database();
  await mediaWriteTransaction(db, async (session) => {
    await db.collection<StoredProject>("portfolio_projects").deleteOne({ _id: new ObjectId(id) }, { session });
  });
  await setWebsiteItemHidden(db, "projects", id, false);
}
