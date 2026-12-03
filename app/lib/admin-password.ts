import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const algorithm = "scrypt-v1";
const workFactor = { N: 2 ** 17, r: 8, p: 1, maxmem: 160 * 1024 * 1024 };
const saltSize = 16;
const hashSize = 32;
const digestPattern = /^[\w-]{43}$/;
const saltPattern = /^[\w-]{22}$/;

export function digest(value: string) {
  return createHash("sha256").update(value).digest("base64url");
}

export function hmac(key: string, value: string) {
  return createHmac("sha256", key).update(value).digest("base64url");
}

export function opaqueToken() {
  return randomBytes(32).toString("base64url");
}

export function safeEqual(left: string, right: string) {
  return timingSafeEqual(Buffer.from(digest(left), "base64url"), Buffer.from(digest(right), "base64url"));
}

// Keep memory-hard work bounded in each process. MongoDB enforces the shared rate limit.
let running = 0;
const waiting: (() => void)[] = [];

async function derive(password: string, salt: Buffer): Promise<string> {
  if (running < 2) {
    running += 1;
  } else {
    await new Promise<void>((resolve) => waiting.push(resolve));
  }
  try {
    const result = await new Promise<Buffer>((resolve, reject) => {
      scrypt(password, salt, hashSize, workFactor, (error, key) => {
        if (error) reject(error);
        else resolve(key);
      });
    });
    return result.toString("base64url");
  } finally {
    const next = waiting.shift();
    if (next) next();
    else running -= 1;
  }
}

export function masterPassword() {
  return process.env.ADMIN_APP_PASSWORD?.trim() || undefined;
}

export function masterVersion(accountKey: string) {
  const master = masterPassword();
  if (!master) return undefined;
  const key = process.env.PORTFOLIO_ADMIN_TOKEN?.trim() || accountKey;
  return hmac(key, `digital-bano:master-session:v2:${accountKey}:${master}`);
}

export async function hashCustomPassword(password: string) {
  const salt = randomBytes(saltSize);
  return `${algorithm}.${salt.toString("base64url")}.${await derive(password, salt)}`;
}

export async function validPassword(password: string, storedHash?: string): Promise<"custom" | "master" | undefined> {
  const master = masterPassword();
  const masterMatches = master !== undefined && safeEqual(password, master);
  const [version, salt, knownHash, extra] = storedHash?.split(".") ?? [];
  const hasHash = version === algorithm && saltPattern.test(salt ?? "") && digestPattern.test(knownHash ?? "") && !extra;
  const hashed = await derive(password, hasHash ? Buffer.from(salt, "base64url") : Buffer.alloc(saltSize));
  if (hasHash && safeEqual(hashed, knownHash)) return "custom";
  if (masterMatches) return "master";
}

export function isStrongPassword(value: string) {
  const length = Array.from(value).length;
  const classes = [/\p{Ll}/u, /\p{Lu}/u, /\p{Nd}/u, /[^\p{L}\p{N}\s]/u].filter((pattern) => pattern.test(value)).length;
  return length >= 12 && length <= 128 && value === value.trim() && classes >= 3;
}
