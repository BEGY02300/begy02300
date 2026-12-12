// Cérémonies WebAuthn (passkeys) via @simplewebauthn/server.
// Les challenges sont stockés hachés en D1 avec une durée de vie de 5 minutes.

import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import { b64urlDecode, b64urlEncode, inMinutes, nowISO, randomToken } from "./util.js";

const RP_NAME = "BEGY02300 Dashboard";

export async function credentialCount(db) {
  const row = await db.prepare("SELECT COUNT(*) AS n FROM credentials").first();
  return row?.n || 0;
}

export async function listCredentials(db) {
  const { results } = await db
    .prepare("SELECT id, counter, transports, label, created_at, last_used_at FROM credentials ORDER BY created_at ASC")
    .all();
  return results || [];
}

async function userHandle(db) {
  const row = await db.prepare("SELECT value FROM settings WHERE key = 'webauthn_user_handle'").bind().first();
  if (row?.value) return row.value;
  const handle = b64urlEncode(crypto.getRandomValues(new Uint8Array(16)));
  await db
    .prepare("INSERT INTO settings (key, value) VALUES ('webauthn_user_handle', ?) ON CONFLICT(key) DO NOTHING")
    .bind(handle)
    .run();
  return handle;
}

async function storeChallenge(db, type, challenge) {
  const id = randomToken(16);
  await db
    .prepare("INSERT INTO auth_challenges (id, challenge, type, expires_at, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(id, challenge, type, inMinutes(5), nowISO())
    .run();
  return id;
}

async function consumeChallenge(db, id, type) {
  if (!id) return null;
  const row = await db.prepare("SELECT * FROM auth_challenges WHERE id = ? AND type = ?").bind(id, type).first();
  if (!row) return null;
  await db.prepare("DELETE FROM auth_challenges WHERE id = ?").bind(id).run();
  if (row.expires_at <= nowISO()) return null;
  return row.challenge;
}

export async function issueRegistrationOptions(db, rpID) {
  const existing = await listCredentials(db);
  const handle = await userHandle(db);
  const options = await generateRegistrationOptions({
    rpName: RP_NAME,
    rpID,
    userID: b64urlDecode(handle),
    userName: "Auguste",
    displayName: "Auguste",
    attestationType: "none",
    authenticatorSelection: { residentKey: "preferred", userVerification: "preferred" },
    supportedAlgorithmIDs: [-7, -257, -36],
    excludeCredentials: existing.map((c) => ({
      id: c.id,
      type: "public-key",
      transports: c.transports ? JSON.parse(c.transports) : undefined,
    })),
  });
  const challengeId = await storeChallenge(db, "register", options.challenge);
  return { options, challengeId };
}

export async function verifyRegistration(db, { challengeId, credential, rpID, origin }) {
  const expectedChallenge = await consumeChallenge(db, challengeId, "register");
  if (!expectedChallenge) {
    const err = new Error("Challenge expiré ou inconnu");
    err.status = 401;
    throw err;
  }
  const verification = await verifyRegistrationResponse({
    response: credential,
    expectedChallenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    requireUserVerification: false,
  });
  if (!verification.verified || !verification.registrationInfo) {
    const err = new Error("Vérification WebAuthn refusée");
    err.status = 401;
    throw err;
  }
  const info = verification.registrationInfo;
  // v14 : registrationInfo.credential = { id, publicKey, counter, transports }
  // (les anciens champs directs credentialID/credentialPublicKey ont disparu).
  const cred = info.credential || {};
  const credentialID = cred.id || info.credentialID || credential.id;
  const publicKeyBytes = cred.publicKey || info.credentialPublicKey;
  if (!publicKeyBytes) {
    const err = new Error("Clé publique absente de la réponse WebAuthn");
    err.status = 401;
    throw err;
  }
  return {
    credentialID,
    publicKey: b64urlEncode(publicKeyBytes),
    counter: cred.counter ?? info.counter ?? 0,
    transports: cred.transports || credential.response?.transports || null,
  };
}

export async function issueAuthenticationOptions(db, rpID) {
  const credentials = await listCredentials(db);
  const options = await generateAuthenticationOptions({
    rpID,
    userVerification: "preferred",
    allowCredentials: credentials.map((c) => ({
      id: c.id,
      type: "public-key",
      transports: c.transports ? JSON.parse(c.transports) : undefined,
    })),
  });
  const challengeId = await storeChallenge(db, "login", options.challenge);
  return { options, challengeId };
}

export async function verifyAuthentication(db, { challengeId, credential, rpID, origin }) {
  const expectedChallenge = await consumeChallenge(db, challengeId, "login");
  if (!expectedChallenge) {
    const err = new Error("Challenge expiré ou inconnu");
    err.status = 401;
    throw err;
  }
  const stored = await db
    .prepare("SELECT * FROM credentials WHERE id = ?")
    .bind(credential.id)
    .first();
  if (!stored) {
    const err = new Error("Identifiant inconnu");
    err.status = 401;
    throw err;
  }
  const verification = await verifyAuthenticationResponse({
    response: credential,
    expectedChallenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    credential: {
      id: stored.id,
      publicKey: b64urlDecode(stored.public_key),
      counter: stored.counter || 0,
      transports: stored.transports ? JSON.parse(stored.transports) : undefined,
    },
    requireUserVerification: false,
  });
  if (!verification.verified) {
    const err = new Error("Vérification WebAuthn refusée");
    err.status = 401;
    throw err;
  }
  const newCounter = verification.authenticationInfo?.newCounter ?? stored.counter;
  await db
    .prepare("UPDATE credentials SET counter = ?, last_used_at = ? WHERE id = ?")
    .bind(newCounter, nowISO(), stored.id)
    .run();
  return stored;
}
