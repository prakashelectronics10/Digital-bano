import type { Db } from "mongodb";

type Section = "projects" | "services" | "integrations";
const records = (db: Db) => db.collection<{ _id: string; section: Section; item: string }>("website_hidden_items");

export async function hiddenWebsiteItems(db: Db, section: Section) {
  const hidden = await records(db).find({ section }).toArray();
  return hidden.map(({ item }) => item);
}

export async function setWebsiteItemHidden(db: Db, section: Section, item: string, hidden: boolean) {
  const _id = section + ":" + item;
  if (hidden) await records(db).updateOne({ _id }, { $setOnInsert: { section, item } }, { upsert: true });
  else await records(db).deleteOne({ _id });
}
