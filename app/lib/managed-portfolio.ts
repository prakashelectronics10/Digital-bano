export type ManagedProjectCopy = {
  name: string;
  title: string;
  summary: string;
  details: string;
  features: string[];
  badge?: string;
  imageAlt?: string;
};

export type ManagedProject = {
  id: string;
  categoryId: string;
  en: ManagedProjectCopy;
  hi?: Partial<ManagedProjectCopy>;
  image: { url: string; width: number; height: number; assetId?: string; publicId?: string };
  hidden?: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ManagedCategory = { id: string; en: string; hi?: string; canDelete?: boolean };

export type ManagedPortfolio = {
  projects: ManagedProject[];
  categories: ManagedCategory[];
  hiddenConceptIds?: string[];
};

export type PortfolioConceptProject = Pick<ManagedProject, "id" | "categoryId" | "en" | "image"> & {
  hi: ManagedProjectCopy;
};
