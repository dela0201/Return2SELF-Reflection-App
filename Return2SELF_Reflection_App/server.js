// Return2SELF Reflection App server: serves the pages in public/ and the API under /api.
const path = require("node:path");
const express = require("express");
const config = require("./src/config");
require("./src/db"); // creates the database on first run
const { loadUser, requireAppHeader } = require("./src/auth");

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1); // correct client IPs behind a hosting proxy (for rate limiting)

// Security headers on every response.
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:",
      "font-src 'self'",
      "connect-src 'self'",
      "form-action 'self' https://sandbox.payfast.co.za https://www.payfast.co.za",
      "frame-ancestors 'none'",
      "base-uri 'self'",
    ].join("; ")
  );
  if (config.production) res.setHeader("Strict-Transport-Security", "max-age=63072000; includeSubDomains");
  next();
});

// Paystack verifies the signature over the original request bytes; mount before JSON parsing.
const paystack = require("./src/paystack");
app.post("/api/paystack/webhook", express.raw({type:"application/json",limit:"256kb"}), async (req,res) => {
  if (!paystack.credentialsReady()) return res.sendStatus(503);
  if (!paystack.signatureValid(req.body,req.get("x-paystack-signature"))) return res.sendStatus(401);
  let event;
  try { event=JSON.parse(req.body.toString("utf8")); } catch { return res.sendStatus(400); }
  try { await paystack.handleEvent(event); res.sendStatus(200); }
  catch { console.warn("Paystack webhook needs reconciliation or retry."); res.sendStatus(500); }
});

// Public health check for Render; returns no account or private information.
app.get("/healthz", (_req, res) => res.status(200).json({ok:true}));

// API
const api = express.Router();
api.use(express.json({ limit: "64kb" }));
api.use(loadUser);
api.use((req, res, next) => (req.path === "/payfast/itn" ? next() : requireAppHeader(req, res, next)));
api.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});
api.use(require("./src/routes/account"));
api.use(require("./src/routes/cart"));
api.use(require("./src/routes/premium"));
api.use("/admin", require("./src/routes/admin"));
api.use(require("./src/routes/journal"));
api.use((_req, res) => res.status(404).json({ error: "Not found." }));
api.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status && err.status < 500 ? err.status : 500).json({ error: err.status === 400 ? "Bad request." : "Something went wrong." });
});
app.use("/api", api);

// Pages
app.use(express.static(path.join(__dirname, "public"), { extensions: ["html"] }));

app.listen(config.port, () => {
  console.log(`Return2SELF is running at ${config.siteUrl}  (press Ctrl+C to stop)`);
  // Optional local development hint; some hosted environments restrict interface enumeration.
  if (!config.production) {
    try {
      const lan = Object.values(require("node:os").networkInterfaces()).flat()
        .filter((a) => a && a.family === "IPv4" && !a.internal && !a.address.startsWith("169.254."))
        .map((a) => `http://${a.address}:${config.port}`);
      if (lan.length) console.log(`On a phone on the same Wi-Fi, open: ${lan.join("  or  ")}`);
    } catch { /* interface hints must not stop the application */ }
  }
});
