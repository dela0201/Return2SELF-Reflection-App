// Encryption for journal entries, password hashing and session tokens.
const crypto = require("node:crypto");
const config = require("./config");

// ---- Journal encryption (AES-256-GCM). The database only stores ciphertext.
function entryKey() {
  const key = Buffer.from(config.entryKey, "base64");
  if (key.length !== 32) throw new Error("ENTRY_ENCRYPTION_KEY must be 32 bytes, base64-encoded. Run: npm run gen-key");
  return key;
}

function encryptText(plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", entryKey(), iv);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64"), cipher.getAuthTag().toString("base64"), ct.toString("base64")].join(".");
}

function decryptText(payload) {
  const [version, iv, tag, ct] = String(payload).split(".");
  if (version !== "v1" || !iv || !tag || ct === undefined) throw new Error("Unrecognised entry format");
  const decipher = crypto.createDecipheriv("aes-256-gcm", entryKey(), Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(ct, "base64")), decipher.final()]).toString("utf8");
}

// ---- Passwords (scrypt, salted). Only the hash is stored.
function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
}

function verifyPassword(password, stored) {
  const [scheme, salt, hash] = String(stored || "").split("$");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64");
  const actual = crypto.scryptSync(password, Buffer.from(salt, "base64"), expected.length, { N: 16384, r: 8, p: 1 });
  return crypto.timingSafeEqual(expected, actual);
}

// A hash to compare against when an email is unknown, so timing doesn't reveal which emails exist.
const DUMMY_HASH = hashPassword(crypto.randomBytes(16).toString("hex"));

// ---- Session tokens: the browser holds the token; the database holds only its hash.
function newToken() {
  return crypto.randomBytes(32).toString("base64url");
}
function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

module.exports = { encryptText, decryptText, hashPassword, verifyPassword, DUMMY_HASH, newToken, hashToken };
