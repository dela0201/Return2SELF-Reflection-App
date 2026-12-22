// Runs cart API checks against a temporary database; never uses existing .env values.
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { randomBytes } = require("node:crypto");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");

(async () => {
  const temp = mkdtempSync(path.join(tmpdir(), "return2self-cart-"));
  const database = path.join(temp, "test.db");
  const port = 39000 + Math.floor(Math.random() * 10000);
  const root = "http://127.0.0.1:" + port;
  const child = spawn(process.execPath, ["server.js"], {
    cwd: path.join(__dirname, ".."),
    env: {
      ...process.env, PORT: String(port), SITE_URL: root, NODE_ENV: "development",
      ENTRY_ENCRYPTION_KEY: randomBytes(32).toString("base64"), DATABASE_FILE: database,
      // Even old configured payment values cannot enable new checkout.
      CHECKOUT_PROVIDER: "paystack", PAYSTACK_MODE:"test", PAYSTACK_SECRET_KEY:"sk_test_mock_only",
      PAYSTACK_PUBLIC_KEY:"pk_test_mock_only", PAYSTACK_PLAN_CODE:"PLN_testmock", PAYSTACK_CURRENCY:"ZAR",
      PAYFAST_MODE: "sandbox",
      PAYFAST_MERCHANT_ID: "", PAYFAST_MERCHANT_KEY: "", PAYFAST_PASSPHRASE: "",
    }, stdio: ["ignore", "pipe", "pipe"],
  });
  child.stderr.pipe(process.stderr);
  let count = 0;
  function check(value, expected, label) { assert.deepEqual(value, expected, label); count++; }
  const product = { product_id: "premium-monthly" };
  const call = async (route, method = "GET", body, cookie, appHeader = true) => {
    const headers = { "Content-Type": "application/json" };
    if (appHeader) headers["X-R2S"] = "1";
    if (cookie) headers.Cookie = cookie;
    const r = await fetch(root + route, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: r.status, data: await r.json(), cookie: r.headers.get("set-cookie")?.split(";")[0] };
  };
  const signup = async (email) => {
    const result = await call("/api/auth/signup", "POST", {
      name: "Cart Tester", email, password: "TestPass123!", confirmed_18_plus: true,
      consent_terms: true, consent_store: true,
    });
    check(result.status, 201, "test account signs up");
    return result.cookie;
  };
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Server startup timed out")), 10000);
      child.stdout.on("data", bytes => {
        if (String(bytes).includes("Return2SELF is running")) { clearTimeout(timer); resolve(); }
      });
      child.once("exit", code => { clearTimeout(timer); reject(new Error("Server exited: " + code)); });
    });
    check((await call("/api/cart")).status, 401, "cart requires sign in");
    const a = await signup("cart-a@example.test");
    const b = await signup("cart-b@example.test");
    check((await call("/api/cart", "GET", undefined, a)).data.count, 0, "empty cart");
    check((await call("/api/cart/items", "POST", product, a, false)).status, 403, "cross-site request blocked");
    check((await call("/api/cart/items", "POST", { ...product, price_minor: 1 }, a)).status, 400, "price tampering blocked");
    check((await call("/api/cart/items", "POST", { product_id: "unknown" }, a)).status, 400, "unknown product blocked");
    check((await call("/api/premium/checkout", "POST", {}, a)).status, 400, "empty checkout blocked");
    const added = await call("/api/cart/items", "POST", product, a);
    check(added.status, 200, "add premium");
    check(added.data.total_minor, 9900, "server calculates 99 ZAR");
    check(added.data.count, 1, "one item");
    check(added.data.checkout_available, false, "payments disabled");
    check((await call("/api/cart/items", "POST", product, a)).data.count, 1, "duplicate adds idempotent");
    check((await call("/api/cart", "GET", undefined, a)).data.count, 1, "cart persists on refresh");
    check((await call("/api/cart", "GET", undefined, b)).data.count, 0, "accounts isolated");
    check((await call("/api/premium/checkout", "POST", {}, a)).status, 503, "new checkout blocked even with stale gateway configuration");
    check((await call("/api/cart/items/premium-monthly", "DELETE", undefined, a)).data.count, 0, "remove");
    check((await call("/api/cart/items", "POST", product, a)).data.count, 1, "add again");
    // Simulate a verified subscription in the isolated test database; no gateway contacted.
    const db = new DatabaseSync(database);
    db.prepare("UPDATE users SET premium_until = ?, subscription_status = 'active' WHERE email = ?").run(
      new Date(Date.now() + 86400000).toISOString(), "cart-a@example.test"
    );
    db.close();
    check((await call("/api/cart", "GET", undefined, a)).data.can_purchase, false, "active member blocked");
    check((await call("/api/cart/items", "POST", product, a)).status, 409, "duplicate membership blocked");
    check((await call("/api/premium/checkout", "POST", {}, a)).status, 409, "active membership checkout blocked");
    check((await call("/api/journey", "GET", undefined, a)).status, 200, "journey still accessible");
    check((await call("/api/me", "GET", undefined, b)).status, 200, "account still accessible");
    console.log(`${count} cart and regression checks passed. No gateway contacted.`);
  } finally {
    child.kill();
    await new Promise(resolve => {
      if (child.exitCode !== null || child.signalCode !== null) return resolve();
      child.once("exit", resolve);
    });
    rmSync(temp, { recursive: true, force: true });
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
