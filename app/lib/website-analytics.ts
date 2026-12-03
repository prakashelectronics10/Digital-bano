import { MongoServerError, type Db } from "mongodb";
import { PortfolioError } from "./http-response";
import { getDatabase } from "./mongodb";

const dayMs = 86_400_000;
const maxAgeDays = 366;
const writeTimeoutMs = 1_200;
const bookingAnalyticsBudgetMs = 800;
const periodDays = { "7d": 7, "30d": 30, "1y": 365 } as const;
const visitUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const nonVisitAgent = /bot\b|crawler\b|spider\b|slurp\b|headlesschrome|facebookexternalhit|slackbot|preview\b/i;
export const websiteVisitsCollection = "website_analytics_visits";

export type AnalyticsPeriod = keyof typeof periodDays;
type VisitEvent = "view" | "engaged" | "booking";

type WebsiteVisit = {
  _id: string;
  startedAt: Date;
  engaged?: boolean;
  booked?: boolean;
};

type VisitCounts = { totalVisits: number; viewers: number; bookingVisits: number };

const indexes = new WeakMap<object, Map<string, Promise<string>>>();

function visits(db: Db) {
  return db.collection<WebsiteVisit>(websiteVisitsCollection);
}

async function ensureVisitIndex(db: Db) {
  let databases = indexes.get(db.client);
  if (!databases) {
    databases = new Map();
    indexes.set(db.client, databases);
  }
  let index = databases.get(db.databaseName);
  if (!index) {
    index = visits(db).createIndex({ startedAt: 1 }, {
      name: "analytics_visit_retention",
      expireAfterSeconds: maxAgeDays * dayMs / 1000,
      timeoutMS: 3_000,
    });
    databases.set(db.databaseName, index);
    const current = index;
    void current.catch(() => {
      if (databases.get(db.databaseName) === current) databases.delete(db.databaseName);
    });
  }
  await index;
}

export function websiteVisitId(value: unknown) {
  return typeof value === "string" && visitUuid.test(value) ? value.toLowerCase() : null;
}

export function skipWebsiteAnalytics(request: Request) {
  const agent = request.headers.get("user-agent") ?? "";
  const purpose = `${request.headers.get("purpose") ?? ""} ${request.headers.get("sec-purpose") ?? ""}`;
  return request.headers.get("sec-gpc") === "1" ||
    /(?:^|[;\s])prefetch(?:$|[;\s])/i.test(purpose) ||
    nonVisitAgent.test(agent);
}

export function isWebsiteAnalyticsOrigin(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site) return site === "same-origin" || site === "none";
  const origin = request.headers.get("origin");
  return origin === null || origin === new URL(request.url).origin;
}

export function analyticsPeriod(query: URLSearchParams): AnalyticsPeriod {
  const requested = query.getAll("period");
  const period = requested[0] ?? "7d";
  if (requested.length > 1 || !Object.hasOwn(periodDays, period)) {
    throw new PortfolioError(422, "Choose a 7-day, 30-day, or 1-year analytics period.");
  }
  return period as AnalyticsPeriod;
}

export async function recordWebsiteVisit(
  visitId: string,
  event: VisitEvent,
  db?: Db,
  now = new Date(),
) {
  const database = db ?? await getDatabase();
  await ensureVisitIndex(database);
  const collection = visits(database);
  const filter = { _id: visitId };
  const update = {
    $setOnInsert: { startedAt: now },
    ...(event !== "view" ? { $set: event === "booking" ? { engaged: true, booked: true } : { engaged: true } } : {}),
  };
  try {
    await collection.updateOne(filter, update, { upsert: true, timeoutMS: writeTimeoutMs });
  } catch (error) {
    if (!(error instanceof MongoServerError) || error.code !== 11000) throw error;
    // Concurrent start, engagement, and booking events may race on the initial insert.
    await collection.updateOne(filter, update, { timeoutMS: writeTimeoutMs });
  }
}

export async function recordWebsiteBooking(request: Request) {
  const visitId = websiteVisitId(request.headers.get("analytics-visit-id"));
  if (!visitId || skipWebsiteAnalytics(request)) return;
  const record = recordWebsiteVisit(visitId, "booking").catch((error: unknown) => {
    console.error("Website booking analytics could not be recorded.", error instanceof Error ? error.name : "Unknown error");
  });
  let deadline: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      record,
      new Promise<void>((resolve) => { deadline = setTimeout(resolve, bookingAnalyticsBudgetMs); }),
    ]);
  } finally {
    clearTimeout(deadline);
  }
}

export async function readWebsiteAnalytics(db: Db, period: AnalyticsPeriod, now = new Date()) {
  const from = new Date(+now - periodDays[period] * dayMs);
  await ensureVisitIndex(db);
  const counts = await visits(db).aggregate<VisitCounts>([
    { $match: { startedAt: { $gte: from, $lte: now } } },
    { $group: {
      _id: null,
      totalVisits: { $sum: 1 },
      viewers: { $sum: { $cond: [{ $eq: ["$engaged", true] }, 1, 0] } },
      bookingVisits: { $sum: { $cond: [{ $eq: ["$booked", true] }, 1, 0] } },
    } },
  ], { timeoutMS: 4_000 }).next();
  const { totalVisits = 0, viewers = 0, bookingVisits = 0 } = counts ?? {};
  const percent = (count: number) => totalVisits ? count / totalVisits * 100 : null;
  return {
    period,
    from: from.toISOString(),
    to: now.toISOString(),
    views: totalVisits - viewers,
    viewers,
    totalVisits,
    bookingVisits,
    interestRate: percent(viewers),
    bookingRate: percent(bookingVisits),
  };
}
