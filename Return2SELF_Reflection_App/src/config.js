// Loads settings from the .env file (no extra package needed).
const fs = require("node:fs");
const path = require("node:path");

const envFile = path.join(__dirname, "..", ".env");
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m || line.trim().startsWith("#")) continue;
    let value = m[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (process.env[m[1]] === undefined) process.env[m[1]] = value;
  }
}

const env = process.env;

const config = {
  port: Number(env.PORT || 3000),
  siteUrl: (env.SITE_URL || `http://localhost:${env.PORT || 3000}`).replace(/\/+$/, ""),
  production: env.NODE_ENV === "production",
  databaseFile: path.resolve(__dirname, "..", env.DATABASE_FILE || "data/return2self.db"),
  entryKey: env.ENTRY_ENCRYPTION_KEY || "",
  // PAYMENT-DEFERRED RELEASE: preserve the cart but prohibit all new payment
  // checkout. Do not revive a previous provider through stale Render settings.
  // Future payment development must explicitly change this code after testing.
  checkoutProvider: "disabled",
  paystack: {
    mode: env.PAYSTACK_MODE || "test",
    publicKey: env.PAYSTACK_PUBLIC_KEY || "",
    secretKey: env.PAYSTACK_SECRET_KEY || "",
    currency: env.PAYSTACK_CURRENCY || "ZAR",
    planCode: env.PAYSTACK_PLAN_CODE || "",
    allowLive: env.PAYSTACK_ALLOW_LIVE === "true",
  },
  payfast: {
    live: env.PAYFAST_MODE === "live",
    merchantId: env.PAYFAST_MERCHANT_ID || "",
    merchantKey: env.PAYFAST_MERCHANT_KEY || "",
    passphrase: env.PAYFAST_PASSPHRASE || "",
  },
};

if (!config.entryKey || !/^[A-Za-z0-9+/_-]{43}=?$/.test(config.entryKey) || Buffer.from(config.entryKey, "base64").length !== 32) {
  console.error("\nENTRY_ENCRYPTION_KEY is missing or invalid. Run npm run setup for a fresh local project, or restore the original encryption key for an existing database.\n");
  process.exit(1);
}

module.exports = config;
