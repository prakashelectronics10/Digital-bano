import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import ts from "typescript";

// Load the same TypeScript route handlers under Node's built-in test runner.
const loadTestModule = createRequire(import.meta.url);
const previous = loadTestModule.extensions[".ts"];
loadTestModule.extensions[".ts"] = (module, filename) => {
  const source = readFileSync(filename, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  module._compile(compiled.outputText, filename);
};

const passwords = loadTestModule("../app/lib/admin-password.ts");
const auth = loadTestModule("../app/lib/admin-auth.ts");
const { getDatabase } = loadTestModule("../app/lib/mongodb.ts");
const sessionRoute = loadTestModule("../app/api/admin/session/route.ts");
const resetRequest = loadTestModule("../app/api/admin/password-reset/request/route.ts");
const resetVerify = loadTestModule("../app/api/admin/password-reset/verify/route.ts");
const resetComplete = loadTestModule("../app/api/admin/password-reset/complete/route.ts");
const keyRoute = loadTestModule("../app/api/admin/biometric/route.ts");
const keyChallenge = loadTestModule("../app/api/admin/biometric/challenge/route.ts");
const keySession = loadTestModule("../app/api/admin/biometric/session/route.ts");

if (previous) loadTestModule.extensions[".ts"] = previous;
else delete loadTestModule.extensions[".ts"];

const strongPassword = () => `Aa9!-${randomBytes(16).toString("base64url")}`;
const fileDigest = (file) => existsSync(file) ? createHash("sha256").update(readFileSync(file)).digest("hex") : null;

test("custom passwords use salted hashes and the deployed master remains independent", async () => {
  const previousMaster = process.env.ADMIN_APP_PASSWORD;
  const master = strongPassword();
  const rotatedMaster = strongPassword();
  const custom = strongPassword();
  try {
    process.env.ADMIN_APP_PASSWORD = master;
    const hash = await passwords.hashCustomPassword(custom);
    assert.equal(hash.includes(custom), false);
    assert.notEqual(hash, await passwords.hashCustomPassword(custom));
    assert.equal(await passwords.validPassword(master), "master");
    assert.equal(await passwords.validPassword(master, hash), "master");
    assert.equal(await passwords.validPassword(custom, hash), "custom");
    assert.equal(await passwords.validPassword("incorrect", hash), undefined);

    process.env.ADMIN_APP_PASSWORD = rotatedMaster;
    assert.equal(await passwords.validPassword(master, hash), undefined);
    assert.equal(await passwords.validPassword(rotatedMaster, hash), "master");
    assert.equal(await passwords.validPassword(custom, hash), "custom");

    process.env.ADMIN_APP_PASSWORD = "";
    assert.equal(await passwords.validPassword("", hash), undefined);
    assert.equal(await passwords.validPassword(custom, hash), "custom");
    assert.equal(await passwords.validPassword(custom), undefined);
    delete process.env.ADMIN_APP_PASSWORD;
    assert.equal(await passwords.validPassword("", undefined), undefined);
  } finally {
    if (previousMaster === undefined) delete process.env.ADMIN_APP_PASSWORD;
    else process.env.ADMIN_APP_PASSWORD = previousMaster;
  }
});

test("the custom password policy accepts long mixed passwords", () => {
  assert.equal(passwords.isStrongPassword(strongPassword()), true);
  assert.equal(passwords.isStrongPassword("lowercase only"), false);
  assert.equal(passwords.isStrongPassword(" Leading9Wrong!"), false);
  assert.equal(passwords.isStrongPassword("Short9!"), false);
});

const testUri = process.env.DIGITAL_BANO_TEST_MONGODB_URI;

test("MongoDB auth routes cover OTP reset, revocation, refresh, rate limiting and biometric proofs", {
  skip: !testUri && "Set DIGITAL_BANO_TEST_MONGODB_URI to run the isolated MongoDB route test.",
  timeout: 180_000,
}, async (t) => {
  const dbName = `db_auth_test_${randomBytes(12).toString("hex")}`;
  const master = strongPassword();
  const rotatedMaster = strongPassword();
  const custom = strongPassword();
  const rotatedCustom = strongPassword();
  const adminEmail = "admin-only@example.test";
  const localEnv = path.join(import.meta.dirname, "..", ".env.local");
  const originalEnvFile = fileDigest(localEnv);

  Object.assign(process.env, {
    MONGODB_URI: testUri,
    MONGODB_DB: dbName,
    ADMIN_APP_PASSWORD: master,
    ADMIN_EMAIL: adminEmail,
    BREVO_API_KEY: "test-key",
    BREVO_SENDER_EMAIL: "sender@example.test",
    PASSWORD_RESET_OTP_SECRET: randomBytes(32).toString("hex"),
  });

  const db = await getDatabase();
  t.after(async () => {
    try {
      assert.match(db.databaseName, /^db_auth_test_[0-9a-f]{24}$/);
      assert.equal(db.databaseName, dbName);
      await db.dropDatabase();
    } finally {
      const client = await globalThis.digitalBanoMongo.connection;
      await client.close();
    }
  });

  const { accounts, biometrics, sessions, audit } = await auth.authCollections(db);
  let emailCode;
  let deliveries = 0;
  let providerStatus = 201;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://api.brevo.com/v3/smtp/email");
    assert.equal(options.method, "POST");
    const body = JSON.parse(options.body);
    assert.deepEqual(body.to, [{ email: adminEmail }]);
    assert.equal(body.sender.email, "sender@example.test");
    assert.match(body.htmlContent, /Reset your custom password/);
    emailCode = body.textContent.match(/\b\d{6}\b/)[0];
    assert.match(body.htmlContent, new RegExp(emailCode));
    if (providerStatus !== 201) return new Response(null, { status: providerStatus });
    deliveries += 1;
    return Response.json({ messageId: `test-delivery-${deliveries}` }, { status: 201 });
  });

  function request(method, payload, token, source = "192.0.2.1", path = "/api/admin/session") {
    return new Request(`https://example.test${path}`, {
      method,
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": source,
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      ...(payload ? { body: JSON.stringify(payload) } : {}),
    });
  }
  const call = (handler, method, payload, token, source) => handler(request(method, payload, token, source));
  const login = (password, source) => call(sessionRoute.POST, "POST", { password }, undefined, source);
  const authorize = (token) => auth.requireAdminSession(request("GET", undefined, token));
  const getBody = async (response, status = 200) => {
    const data = await response.json();
    assert.equal(response.status, status, JSON.stringify(data.error ?? {}));
    return data;
  };
  const wrongCode = () => `${emailCode[0] === "0" ? "1" : "0"}${emailCode.slice(1)}`;
  const allowOtpResend = () => accounts.updateOne(
    { _id: "admin" },
    { $set: { "reset.requestedAt": new Date(Date.now() - 61_000) } },
  );
  const startReset = (token) => call(resetRequest.POST, "POST", { email: "ignored@example.test" }, token);
  const verifyOtp = (token, challengeId, code) => call(resetVerify.POST, "POST", { challengeId, code }, token);
  const changePassword = (token, resetToken, password) => call(resetComplete.POST, "POST", { resetToken, password }, token);

  const initial = await getBody(await login(master));
  assert.equal((await authorize(initial.token)).account.customPasswordHash, undefined);
  assert.equal(auth.maskedAdminEmail(), "ad***@example.test");
  await getBody(await changePassword(initial.token, passwords.opaqueToken(), custom), 422);
  await getBody(await startReset(master), 401);

  const refreshed = await getBody(await call(sessionRoute.PATCH, "PATCH", { refreshToken: initial.refreshToken }));
  await assert.rejects(() => authorize(initial.token), { status: 401 });
  await getBody(await call(sessionRoute.PATCH, "PATCH", { refreshToken: initial.refreshToken }), 401);
  await authorize(refreshed.token);

  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const pem = publicKey.export({ type: "spki", format: "pem" });
  const registerKey = (token, password) => call(keyRoute.POST, "POST", { password, publicKey: pem }, token);
  await getBody(await registerKey(refreshed.token, "incorrect"), 422);
  const { credentialId } = await getBody(await registerKey(refreshed.token, master));
  const challengeFor = (id) => call(keyChallenge.POST, "POST", { credentialId: id });
  const challenge = await getBody(await challengeFor(credentialId));
  const signature = sign("sha256", Buffer.from(challenge.challenge), privateKey).toString("base64");
  const proof = { credentialId, challengeId: challenge.challengeId, signature };
  const mismatchedProof = { ...proof, signature: sign("sha256", Buffer.from("invalid"), privateKey).toString("base64") };
  await getBody(await call(keySession.POST, "POST", mismatchedProof), 401);
  const biometric = await getBody(await call(keySession.POST, "POST", proof));
  await authorize(biometric.token);
  await getBody(await call(keySession.POST, "POST", proof), 422);

  const first = await getBody(await startReset(refreshed.token));
  assert.equal(first.resendAfter, 60);
  assert.equal(first.expiresIn, 300);
  assert.equal(deliveries, 1);
  const saved = (await accounts.findOne({ _id: "admin" })).reset;
  assert.notEqual(saved.codeHash, emailCode);
  assert.notEqual(saved.recipient, adminEmail);
  await getBody(await startReset(refreshed.token), 429);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await getBody(await verifyOtp(refreshed.token, first.challengeId, wrongCode()), 422);
  }
  await getBody(await verifyOtp(refreshed.token, first.challengeId, emailCode), 422);

  await allowOtpResend();
  const expiring = await getBody(await startReset(refreshed.token));
  await accounts.updateOne({ _id: "admin" }, { $set: { "reset.expiresAt": new Date(Date.now() - 100) } });
  await getBody(await verifyOtp(refreshed.token, expiring.challengeId, emailCode), 422);
  await getBody(await verifyOtp(refreshed.token, first.challengeId, emailCode), 422);

  await allowOtpResend();
  const active = await getBody(await startReset(refreshed.token));
  const { resetToken } = await getBody(await verifyOtp(refreshed.token, active.challengeId, emailCode));
  await getBody(await verifyOtp(refreshed.token, active.challengeId, emailCode), 422);
  await getBody(await changePassword(refreshed.token, resetToken, "too short"), 422);
  const simultaneous = await Promise.all([
    changePassword(refreshed.token, resetToken, custom),
    changePassword(refreshed.token, resetToken, custom),
  ]);
  const statuses = simultaneous.map((response) => response.status).sort();
  assert.equal(statuses[0], 200);
  assert.ok([401, 422].includes(statuses[1]));
  await getBody(await changePassword(refreshed.token, resetToken, rotatedCustom), 401);
  await assert.rejects(() => authorize(refreshed.token), { status: 401 });
  await assert.rejects(() => authorize(biometric.token), { status: 401 });
  await getBody(await call(sessionRoute.PATCH, "PATCH", { refreshToken: refreshed.refreshToken }), 401);
  await getBody(await challengeFor(credentialId), 401);

  const masterSession = await getBody(await login(master));
  const customSession = await getBody(await login(custom));
  assert.equal((await authorize(masterSession.token)).account._id, (await authorize(customSession.token)).account._id);
  assert.notEqual((await authorize(customSession.token)).account.customPasswordHash, custom);
  const second = await getBody(await startReset(customSession.token));
  const rotated = await getBody(await verifyOtp(customSession.token, second.challengeId, emailCode));
  await getBody(await changePassword(customSession.token, rotated.resetToken, rotatedCustom));
  await getBody(await login(custom), 401);
  const currentCustom = await getBody(await login(rotatedCustom));
  const currentMaster = await getBody(await login(master));

  process.env.ADMIN_APP_PASSWORD = rotatedMaster;
  await assert.rejects(() => authorize(currentMaster.token), { status: 401 });
  await authorize(currentCustom.token);
  await getBody(await login(master), 401);
  await getBody(await login(rotatedMaster));
  await getBody(await login(rotatedCustom, "192.0.2.2"));
  process.env.ADMIN_APP_PASSWORD = "";
  await getBody(await login("", "192.0.2.2"), 401);
  const customOnly = await getBody(await login(rotatedCustom, "192.0.2.2"));
  await authorize(customOnly.token);
  assert.ok(fileDigest(localEnv) === originalEnvFile, "Local environment configuration was changed.");

  const secondKey = await getBody(await registerKey(customOnly.token, rotatedCustom));
  await biometrics.updateOne({ _id: secondKey.credentialId }, { $set: { expiresAt: new Date(Date.now() - 100) } });
  await getBody(await challengeFor(secondKey.credentialId), 401);
  const thirdKey = await getBody(await registerKey(customOnly.token, rotatedCustom));
  await getBody(await call(keyRoute.DELETE, "DELETE", { credentialId: thirdKey.credentialId }, customOnly.token));
  await getBody(await challengeFor(thirdKey.credentialId), 401);
  const fourthKey = await getBody(await registerKey(customOnly.token, rotatedCustom));
  const fourthChallenge = await getBody(await challengeFor(fourthKey.credentialId));
  await biometrics.updateOne({ _id: fourthKey.credentialId }, { $set: { "challenge.expiresAt": new Date(Date.now() - 100) } });
  await getBody(await call(keySession.POST, "POST", {
    credentialId: fourthKey.credentialId,
    challengeId: fourthChallenge.challengeId,
    signature: sign("sha256", Buffer.from(fourthChallenge.challenge), privateKey).toString("base64"),
  }), 422);
  const retryChallenge = await getBody(await challengeFor(fourthKey.credentialId));
  const retriedUnlock = await getBody(await call(keySession.POST, "POST", {
    credentialId: fourthKey.credentialId,
    challengeId: retryChallenge.challengeId,
    signature: sign("sha256", Buffer.from(retryChallenge.challenge), privateKey).toString("base64"),
  }));
  await authorize(retriedUnlock.token);
  await getBody(await call(sessionRoute.DELETE, "DELETE", { credentialId: fourthKey.credentialId }, customOnly.token));
  await getBody(await challengeFor(fourthKey.credentialId), 401);
  await assert.rejects(() => authorize(retriedUnlock.token), { status: 401 });
  await assert.rejects(() => authorize(customOnly.token), { status: 401 });

  process.env.ADMIN_APP_PASSWORD = rotatedMaster;
  const throttleSource = "192.0.2.90";
  for (let attempt = 0; attempt < 8; attempt += 1) {
    await getBody(await login("incorrect", throttleSource), 401);
  }
  await getBody(await login(rotatedMaster, throttleSource), 429);
  await getBody(await login(rotatedCustom, throttleSource), 429);
  const emailSession = await getBody(await login(rotatedMaster, "192.0.2.2"));
  providerStatus = 429;
  await getBody(await startReset(emailSession.token), 503);
  assert.equal((await accounts.findOne({ _id: "admin" })).reset.phase, "sending");
  assert.ok(await audit.countDocuments({ event: "session.login.failed" }) >= 8);
  assert.ok(await audit.countDocuments({ event: "reset.delivery_failed" }));
  assert.ok(await sessions.countDocuments());
});
