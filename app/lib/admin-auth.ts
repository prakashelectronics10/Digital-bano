import { isIP } from "node:net";
import { MongoServerError, type CollectionOptions, type Db } from "mongodb";
import { digest, hmac, masterVersion, opaqueToken, safeEqual, validPassword } from "./admin-password";
import { PortfolioError } from "./http-response";
import { getDatabase } from "./mongodb";

const adminId = "admin";
const minute = 60_000;
const accessLifetime = 60 * minute;
const sessionLifetime = 7 * 24 * 60 * minute;
const ttlIndexes = new Map<string, Promise<unknown>>();
const opaquePattern = /^[\w-]{43}$/;
const authDurability: CollectionOptions = {
  readPreference: "primary",
  writeConcern: { w: "majority" },
};

export type ResetChallenge = {
  id: string;
  sessionId: string;
  recipient: string;
  codeHash: string;
  requestedAt: Date;
  expiresAt: Date;
  attempts: number;
  phase: "sending" | "ready" | "verified";
  tokenHash?: string;
};

type AdminAccount = {
  _id: typeof adminId;
  versionKey: string;
  revision: number;
  customPasswordHash?: string;
  reset?: ResetChallenge;
};

type AdminCredentialVersion = {
  revision: number;
  masterVersion?: string;
};

export type BiometricKey = AdminCredentialVersion & {
  _id: string;
  publicKey: string;
  expiresAt: Date;
  challenge?: { id: string; value: string; expiresAt: Date };
};

type SessionDocument = AdminCredentialVersion & {
  _id: string;
  accessHash: string;
  refreshHash: string;
  accessExpiresAt: Date;
  expiresAt: Date;
  biometricId?: string;
};

export type AdminSession = SessionDocument & { account: AdminAccount; db: Db };

function collections(db: Db) {
  return {
    accounts: db.collection<AdminAccount>("admin_credentials", authDurability),
    sessions: db.collection<SessionDocument>("admin_sessions", authDurability),
    biometrics: db.collection<BiometricKey>("admin_biometric_keys", authDurability),
    limits: db.collection<{ _id: string; count: number; expiresAt: Date }>("admin_rate_limits", authDurability),
    audit: db.collection<{ event: string; subject: string; createdAt: Date; expiresAt: Date }>("admin_auth_audit", authDurability),
  };
}

export async function authCollections(db: Db) {
  const result = collections(db);
  let indexes = ttlIndexes.get(db.databaseName);
  if (!indexes) {
    indexes = Promise.all([
      result.sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
      result.biometrics.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
      result.limits.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
      result.audit.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    ]).catch((error: unknown) => {
      ttlIndexes.delete(db.databaseName);
      throw error;
    });
    ttlIndexes.set(db.databaseName, indexes);
  }
  await indexes;
  return result;
}

export async function getAdminAccount(db: Db) {
  const { accounts } = await authCollections(db);
  const established = await accounts.findOne({ _id: adminId });
  if (established) return established;
  try {
    const created = await accounts.findOneAndUpdate(
      { _id: adminId },
      { $setOnInsert: { versionKey: opaqueToken(), revision: 0 } },
      { upsert: true, returnDocument: "after" },
    );
    if (created) return created;
  } catch (error) {
    if (!(error instanceof MongoServerError) || error.code !== 11000) throw error;
  }
  const created = await accounts.findOne({ _id: adminId });
  if (!created) throw new Error("The admin account could not be initialized.");
  return created;
}

function requestSource(request: Request) {
  // Use the trusted edge header on Vercel. Other hosts share a server-side fallback
  // unless they expose a proxy-controlled address through the standard Next header.
  const address = request.headers.get(process.env.VERCEL === "1" ? "x-vercel-forwarded-for" : "x-forwarded-for")
    ?.split(",").at(-1)?.trim();
  return address && isIP(address) ? address : "unknown";
}

export async function auditAdmin(db: Db, request: Request, event: string) {
  const createdAt = new Date();
  const subject = digest(`digital-bano:admin-client:${requestSource(request)}`);
  try {
    const { audit } = await authCollections(db);
    await audit.insertOne({ event, subject, createdAt, expiresAt: new Date(+createdAt + 90 * 24 * 60 * minute) });
  } catch {
    console.warn("Admin audit persistence failed.", event);
  }
}

export async function adminRateLimit(db: Db, request: Request, action: string, clientLimit: number, totalLimit: number, minutes = 15) {
  const { limits } = await authCollections(db);
  const now = Date.now();
  const interval = minutes * minute;
  const window = Math.floor(now / interval);
  const expiresAt = new Date((window + 1) * interval);
  const checks = [
    { scope: digest(requestSource(request)), limit: clientLimit },
    { scope: "account", limit: totalLimit },
  ];

  for (const { scope, limit } of checks) {
    const _id = `${action}:${scope}:${window}`;
    const change = { $inc: { count: 1 }, $setOnInsert: { expiresAt } };
    let updated;
    try {
      updated = await limits.findOneAndUpdate({ _id }, change, { upsert: true, returnDocument: "after" });
    } catch (error) {
      if (!(error instanceof MongoServerError) || error.code !== 11000) throw error;
      updated = await limits.findOneAndUpdate({ _id }, change, { returnDocument: "after" });
    }
    if (!updated || updated.count > limit) {
      if (updated?.count === limit + 1) await auditAdmin(db, request, `${action}.rate_limited`);
      throw new PortfolioError(429, "Too many attempts. Try again shortly.", {
        "Retry-After": String(Math.ceil((+expiresAt - now) / 1000)),
      });
    }
  }
}

export function failedSession() {
  return new PortfolioError(401, "Your admin session is unavailable or expired. Sign in again.");
}

export function credentialIsActive(credential: AdminCredentialVersion, account: AdminAccount) {
  if (credential.revision !== account.revision) return false;
  if (!credential.masterVersion) return true;
  const currentVersion = masterVersion(account.versionKey);
  return !!currentVersion && safeEqual(credential.masterVersion, currentVersion);
}

export async function verifyAdminPassword(db: Db, request: Request, password: unknown, action: string) {
  await adminRateLimit(db, request, action, 8, 40);
  const account = await getAdminAccount(db);
  if (typeof password !== "string" || password.length < 1 || password.length > 256) {
    await auditAdmin(db, request, `${action}.failed`);
    throw new PortfolioError(401, "Incorrect admin password.");
  }
  const verified = await validPassword(password, account.customPasswordHash);
  if (!verified) {
    await auditAdmin(db, request, `${action}.failed`);
    throw new PortfolioError(401, "Incorrect admin password.");
  }
  const version = verified === "master" ? masterVersion(account.versionKey) : undefined;
  if (verified === "master" && !version) throw failedSession();
  const credential = { revision: account.revision, ...(version ? { masterVersion: version } : {}) };
  return { account, credential };
}

function newTokens(id: string, expiresAt: Date) {
  const token = `session-v2.${id}.${opaqueToken()}`;
  const refreshToken = `refresh-v2.${id}.${opaqueToken()}`;
  const accessExpiresAt = new Date(Math.min(Date.now() + accessLifetime, +expiresAt));
  return {
    credentials: { accessHash: digest(token), refreshHash: digest(refreshToken), accessExpiresAt },
    response: { token, refreshToken, expiresAt: accessExpiresAt.toISOString() },
  };
}

export async function issueAdminSession(db: Db, credential: AdminCredentialVersion, biometricId?: string) {
  const { sessions } = await authCollections(db);
  const _id = opaqueToken();
  const expiresAt = new Date(Date.now() + sessionLifetime);
  const tokens = newTokens(_id, expiresAt);
  await sessions.insertOne({
    _id, ...credential, ...tokens.credentials, expiresAt, ...(biometricId ? { biometricId } : {}),
  });
  return tokens.response;
}

function sessionId(value: unknown, prefix: string) {
  if (typeof value !== "string" || value.length > 110) return undefined;
  const [type, id, key, extra] = value.split(".");
  return !extra && type === prefix && opaquePattern.test(id ?? "") && opaquePattern.test(key ?? "") ? id : undefined;
}

export function bearer(request: Request) {
  return request.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1] ?? "";
}

export async function findActiveBiometric(db: Db, account: AdminAccount, credentialId: string): Promise<BiometricKey | null> {
  const { biometrics } = await authCollections(db);
  const key = await biometrics.findOne({ _id: credentialId, expiresAt: { $gt: new Date() } });
  return key && credentialIsActive(key, account) ? key : null;
}

async function sessionAccount(db: Db, session: SessionDocument) {
  const account = await getAdminAccount(db);
  if (!credentialIsActive(session, account)) throw failedSession();
  if (session.biometricId && !await findActiveBiometric(db, account, session.biometricId)) throw failedSession();
  return account;
}

export async function requireAdminSession(request: Request): Promise<AdminSession> {
  const token = bearer(request);
  const _id = sessionId(token, "session-v2");
  if (!_id) throw failedSession();
  const db = await getDatabase();
  const { sessions } = await authCollections(db);
  const session = await sessions.findOne({ _id, accessHash: digest(token), accessExpiresAt: { $gt: new Date() } });
  if (!session) throw failedSession();
  return { ...session, account: await sessionAccount(db, session), db };
}

export async function refreshAdminSession(request: Request, refreshToken: unknown) {
  const _id = sessionId(refreshToken, "refresh-v2");
  if (!_id || typeof refreshToken !== "string") throw failedSession();
  const db = await getDatabase();
  await adminRateLimit(db, request, "session.refresh", 30, 150);
  const { sessions } = await authCollections(db);
  const active = { _id, refreshHash: digest(refreshToken), expiresAt: { $gt: new Date() } };
  const session = await sessions.findOne(active);
  if (!session) throw failedSession();
  await sessionAccount(db, session);
  const tokens = newTokens(_id, session.expiresAt);
  const updated = await sessions.updateOne(active, { $set: tokens.credentials });
  if (!updated.matchedCount) throw failedSession();
  return tokens.response;
}

export async function revokeSession(request: Request, session: AdminSession, deviceId?: string) {
  const { sessions, biometrics } = await authCollections(session.db);
  const credentialIds = [session.biometricId, deviceId].filter((id): id is string => !!id);
  if (credentialIds.length) await biometrics.deleteMany({ _id: { $in: credentialIds } });
  await sessions.deleteOne({ _id: session._id });
  await auditAdmin(session.db, request, "session.revoked");
}

export function parseOpaqueId(input: unknown, message: string) {
  if (typeof input !== "string" || !opaquePattern.test(input)) throw new PortfolioError(400, message);
  return input;
}

export function adminEmail() {
  const email = process.env.ADMIN_EMAIL?.trim();
  return email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : undefined;
}

export function maskedAdminEmail() {
  const email = adminEmail();
  if (!email) return null;
  const at = email.lastIndexOf("@");
  const visible = Math.min(2, Math.max(0, at - 1));
  return `${email.slice(0, visible)}***${email.slice(at)}`;
}

export function recipientVersion(email: string, account: AdminAccount) {
  return hmac(account.versionKey, email);
}
