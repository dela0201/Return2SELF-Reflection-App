// Safe local setup. No secret values are printed and an existing encryption key is never changed.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const root = path.join(__dirname, "..");
const target = path.join(root, ".env");
const template = path.join(root, ".env.example");
function readEnv(file) {
  const values = {};
  const duplicates = new Set();
  for (const line of file.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    const key = m[1];
    if (Object.hasOwn(values, key)) { duplicates.add(key); continue; }
    let val = m[2].trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1,-1);
    values[key] = val;
  }
  return { values, duplicates };
}
function keyValid(key) {
  return typeof key === "string" && /^[A-Za-z0-9+/_-]{43}=?$/.test(key) && Buffer.from(key,"base64").length === 32;
}
function hasDatabase(database) {
  const file = path.resolve(root, database || "data/return2self.db");
  return ["", "-wal", "-shm", "-journal"].some(suffix => fs.existsSync(file + suffix));
}
function setup() {
  const exists = fs.existsSync(target);
  const text = fs.readFileSync(exists ? target : template, "utf8");
  const { values, duplicates } = readEnv(text);
  if (duplicates.size) throw new Error("Duplicate settings in " + (exists ? ".env" : ".env.example") + ": " + [...duplicates].join(", ") + ". Keep each setting once.");
  const effective = { ...values, ...process.env };
  if (effective.NODE_ENV === "production") {
    if (!keyValid(effective.ENTRY_ENCRYPTION_KEY)) throw new Error("Production requires its existing 32-byte ENTRY_ENCRYPTION_KEY environment variable.");
    console.log("Production environment detected. No local environment file was changed.");
    return;
  }
  if (process.env.ENTRY_ENCRYPTION_KEY) {
    if (!keyValid(process.env.ENTRY_ENCRYPTION_KEY)) throw new Error("ENTRY_ENCRYPTION_KEY is invalid.");
    console.log("Using the existing runtime encryption key. No local environment file was changed.");
    return;
  }
  if (exists && values.ENTRY_ENCRYPTION_KEY) {
    if (!keyValid(values.ENTRY_ENCRYPTION_KEY)) throw new Error("The existing journal encryption key is invalid. Restore the correct key; do not replace it.");
    console.log("Existing .env and encryption key preserved.");
    return;
  }
  if (hasDatabase(effective.DATABASE_FILE)) throw new Error("A database already exists. Restore its original .env and ENTRY_ENCRYPTION_KEY before starting. A new key would not decrypt old journals.");
  // Don't copy secrets accidentally left in .env.example. The supplied template has blank placeholders.
  if (!exists && Object.entries(values).some(([k,v]) => /^(PAYSTACK_(PUBLIC_KEY|SECRET_KEY|PLAN_CODE)|PAYFAST_(MERCHANT_ID|MERCHANT_KEY|PASSPHRASE)|ENTRY_ENCRYPTION_KEY)$/.test(k) && v))
    throw new Error(".env.example contains populated credentials. Clear them from the example before setup.");
  const key = crypto.randomBytes(32).toString("base64");
  const newText = /^\s*ENTRY_ENCRYPTION_KEY\s*=.*$/m.test(text)
    ? text.replace(/^\s*ENTRY_ENCRYPTION_KEY\s*=.*$/m, "ENTRY_ENCRYPTION_KEY="+key)
    : text.trimEnd()+"\nENTRY_ENCRYPTION_KEY="+key+"\n";
  if (!exists) fs.writeFileSync(target,newText,{flag:"wx",mode:0o600});
  else fs.writeFileSync(target,newText,{mode:0o600});
  console.log("Private .env is ready. A new local journal encryption key was created. Keep this file private.");
  console.log("Open .env to review your local settings if needed. No payment credentials are required.");
}
if (require.main === module) {
  try { setup(); } catch (err) { console.error("Setup stopped: "+err.message);process.exitCode=1; }
}
module.exports = {readEnv,keyValid,setup};
