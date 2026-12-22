// Login sessions, access checks and simple protections.
const config = require("./config");
const { db, now } = require("./db");
const { newToken, hashToken } = require("./security");

const COOKIE = "r2s_session";
const SESSION_DAYS = 30;

function parseCookies(header) {
  const out = {};
  for (const part of String(header || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function cookieOptions(maxAgeSeconds) {
  return [
    `Path=/`,
    `HttpOnly`, // page scripts cannot read the session cookie
    `SameSite=Lax`, // not sent on requests started by other websites
    config.production ? "Secure" : null, // HTTPS only on the live site
    `Max-Age=${maxAgeSeconds}`,
  ].filter(Boolean).join("; ");
}

function startSession(res, userId) {
  const token = newToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5).toISOString();
  db.prepare("INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)").run(hashToken(token), userId, now(), expires);
  res.setHeader("Set-Cookie", `${COOKIE}=${token}; ${cookieOptions(SESSION_DAYS * 86400)}`);
}

function endSession(req, res) {
  const token = parseCookies(req.headers.cookie)[COOKIE];
  if (token) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(token));
  res.setHeader("Set-Cookie", `${COOKIE}=; ${cookieOptions(0)}`);
}

/** Attaches req.user when a valid session cookie is present. */
function loadUser(req, _res, next) {
  const token = parseCookies(req.headers.cookie)[COOKIE];
  if (token) {
    req.user = db.prepare(`
      SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > ?`).get(hashToken(token), now());
  }
  next();
}

function requireUser(req, res, next) {
  if (!req.user) return res.status(401).json({ error: "Please sign in." });
  next();
}

function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: "Please sign in." });
  if (!req.user.is_admin) return res.status(403).json({ error: "Staff only." });
  next();
}

/**
 * Blocks cross-site form attacks: every API request that changes something must
 * carry the X-R2S header, which other websites cannot add. (PayFast's ITN is exempt.)
 */
function requireAppHeader(req, res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  if (req.get("X-R2S") !== "1") return res.status(403).json({ error: "Request blocked." });
  next();
}

/** Very small in-memory rate limiter (per IP + route), e.g. against password guessing. */
function rateLimit({ windowMs, max }) {
  const hits = new Map();
  setInterval(() => hits.clear(), windowMs).unref();
  return (req, res, next) => {
    const key = req.ip + req.path;
    const n = (hits.get(key) || 0) + 1;
    hits.set(key, n);
    if (n > max) return res.status(429).json({ error: "Too many attempts. Please wait a few minutes and try again." });
    next();
  };
}

function isPremium(user) {
  return !!(user && user.premium_until && new Date(user.premium_until) > new Date());
}

module.exports = { startSession, endSession, loadUser, requireUser, requireAdmin, requireAppHeader, rateLimit, isPremium };
