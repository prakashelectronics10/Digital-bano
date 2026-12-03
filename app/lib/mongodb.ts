import { MongoClient } from "mongodb";

type DatabaseConnection = { uri: string; connection: Promise<MongoClient> };

const shared = globalThis as typeof globalThis & { digitalBanoMongo?: DatabaseConnection };

export async function getDatabase() {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) throw new Error("MongoDB is not configured.");

  if (shared.digitalBanoMongo?.uri !== uri) {
    const client = new MongoClient(uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 4_500,
      connectTimeoutMS: 4_000,
    });
    const connection = client.connect().catch(async (error: unknown) => {
      if (shared.digitalBanoMongo?.connection === connection) delete shared.digitalBanoMongo;
      await client.close().catch(() => {});
      throw error;
    });
    shared.digitalBanoMongo = { uri, connection };
  }

  const client = await shared.digitalBanoMongo.connection;
  return client.db(process.env.MONGODB_DB?.trim() || "digital_bano");
}
