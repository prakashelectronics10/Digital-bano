import { createPublicKey, verify } from "node:crypto";
import {
  adminRateLimit, auditAdmin, authCollections, findActiveBiometric, getAdminAccount, issueAdminSession,
  parseOpaqueId, verifyAdminPassword, type AdminSession,
} from "./admin-auth";
import { opaqueToken } from "./admin-password";
import { PortfolioError } from "./http-response";
import { getDatabase } from "./mongodb";

const challengeLifetime = 90_000;
const keyLifetime = 90 * 24 * 60 * 60_000;

function invalidProof() {
  return new PortfolioError(401, "Biometric unlock is unavailable or expired. Sign in with your password.");
}

function retryChallenge() {
  return new PortfolioError(422, "The biometric verification challenge expired or was already used. Try unlocking again.");
}

function canonicalKey(value: unknown) {
  const invalid = new PortfolioError(422, "The device did not supply a valid biometric public key.");
  if (typeof value !== "string" || value.length > 512 || !value.startsWith("-----BEGIN PUBLIC KEY-----")) throw invalid;
  try {
    const key = createPublicKey(value);
    if (key.asymmetricKeyType !== "ec" || key.asymmetricKeyDetails?.namedCurve !== "prime256v1") throw invalid;
    return key.export({ type: "spki", format: "pem" }).toString();
  } catch {
    throw invalid;
  }
}

export async function registerBiometric(request: Request, session: AdminSession, password: unknown, publicKey: unknown) {
  const key = canonicalKey(publicKey);
  const { credential } = await verifyAdminPassword(session.db, request, password, "biometric.register").catch((error: unknown) => {
    if (error instanceof PortfolioError && error.status === 401) throw new PortfolioError(422, "Incorrect admin password.");
    throw error;
  });
  if (credential.revision !== session.account.revision) throw invalidProof();
  const { biometrics } = await authCollections(session.db);
  const credentialId = opaqueToken();
  await biometrics.insertOne({ _id: credentialId, publicKey: key, expiresAt: new Date(Date.now() + keyLifetime), ...credential });
  await auditAdmin(session.db, request, "biometric.registered");
  return { credentialId };
}

export async function revokeBiometric(request: Request, session: AdminSession, rawId: unknown) {
  const _id = parseOpaqueId(rawId, "Choose a valid biometric device.");
  const { biometrics } = await authCollections(session.db);
  await biometrics.deleteOne({ _id });
  await auditAdmin(session.db, request, "biometric.revoked");
  return { ok: true };
}

export async function createBiometricChallenge(request: Request, rawId: unknown) {
  const _id = parseOpaqueId(rawId, "Choose a valid biometric device.");
  const db = await getDatabase();
  await adminRateLimit(db, request, "biometric.challenge", 20, 100);
  const account = await getAdminAccount(db);
  const key = await findActiveBiometric(db, account, _id);
  if (!key) throw invalidProof();
  const challenge = { id: opaqueToken(), value: opaqueToken(), expiresAt: new Date(Date.now() + challengeLifetime) };
  const { biometrics } = await authCollections(db);
  const updated = await biometrics.updateOne({ _id, expiresAt: { $gt: new Date() } }, { $set: { challenge } });
  if (!updated.matchedCount) throw invalidProof();
  return { challengeId: challenge.id, challenge: challenge.value };
}

export async function biometricSession(request: Request, rawId: unknown, rawChallengeId: unknown, signature: unknown) {
  const _id = parseOpaqueId(rawId, "Choose a valid biometric device.");
  const challengeId = parseOpaqueId(rawChallengeId, "Choose a valid biometric challenge.");
  if (typeof signature !== "string" || !/^[A-Za-z0-9+/]{64,100}={0,2}$/.test(signature)) throw invalidProof();
  const db = await getDatabase();
  await adminRateLimit(db, request, "biometric.verify", 20, 100);
  const account = await getAdminAccount(db);
  const key = await findActiveBiometric(db, account, _id);
  if (!key) throw invalidProof();
  if (!key.challenge || key.challenge.id !== challengeId || key.challenge.expiresAt <= new Date()) throw retryChallenge();
  const valid = verify("sha256", Buffer.from(key.challenge.value, "utf8"), key.publicKey, Buffer.from(signature, "base64"));
  if (!valid) {
    await auditAdmin(db, request, "biometric.verification_failed");
    throw invalidProof();
  }
  const { biometrics } = await authCollections(db);
  const now = new Date();
  const consumed = await biometrics.updateOne(
    { _id, expiresAt: { $gt: now }, "challenge.id": challengeId, "challenge.expiresAt": { $gt: now } },
    { $unset: { challenge: "" } },
  );
  if (!consumed.matchedCount) {
    if (!await findActiveBiometric(db, await getAdminAccount(db), _id)) throw invalidProof();
    throw retryChallenge();
  }
  const credential = { revision: key.revision, ...(key.masterVersion ? { masterVersion: key.masterVersion } : {}) };
  const tokens = await issueAdminSession(db, credential, _id);
  await auditAdmin(db, request, "biometric.session_issued");
  return tokens;
}
