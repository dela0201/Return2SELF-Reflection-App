// Sign up, sign in, sign out, profile settings and account deletion.
const express = require("express");
const { db, id, now } = require("../db");
const { hashPassword, verifyPassword, DUMMY_HASH } = require("../security");
const { startSession, endSession, requireUser, rateLimit, isPremium } = require("../auth");
const payfast = require("../payfast");
const paystack = require("../paystack");

const router = express.Router();
const NOTICE_VERSION = "2026-12-draft";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const authLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: 20 });

router.post("/auth/signup", authLimit, (req, res) => {
  const b = req.body || {};
  const name = String(b.name || "").trim();
  const email = String(b.email || "").trim().toLowerCase();
  const password = String(b.password || "");
  if (!name || name.length > 60) return res.status(400).json({ error: "Please add a first name or nickname (up to 60 characters)." });
  if (!EMAIL_RE.test(email) || email.length > 254) return res.status(400).json({ error: "Please enter a valid email address." });
  if (password.length < 10 || password.length > 200) return res.status(400).json({ error: "Your password needs at least 10 characters." });
  if (b.confirmed_18_plus !== true) return res.status(400).json({ error: "The pilot is open to people aged 18 and over." });
  if (b.consent_terms !== true || b.consent_store !== true)
    return res.status(400).json({ error: "Both required consents are needed so we can keep your private journal." });
  if (db.prepare("SELECT 1 FROM users WHERE email = ?").get(email))
    return res.status(409).json({ error: "An account with this email already exists. Try signing in." });

  const t = now();
  const userId = id();
  const marketing = b.consent_marketing === true;
  db.prepare(`INSERT INTO users (id, email, password_hash, display_name, marketing_opt_in, consent_terms_at, consent_store_at,
      consent_marketing_at, confirmed_18_plus, notice_version, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`)
    .run(userId, email, hashPassword(password), name, marketing ? 1 : 0, t, t, marketing ? t : null, NOTICE_VERSION, t);
  startSession(res, userId);
  res.status(201).json({ ok: true });
});

router.post("/auth/signin", authLimit, (req, res) => {
  const email = String((req.body || {}).email || "").trim().toLowerCase();
  const password = String((req.body || {}).password || "");
  const user = db.prepare("SELECT id, password_hash FROM users WHERE email = ?").get(email);
  // Always check a hash, so response time doesn't reveal whether the email exists.
  const ok = verifyPassword(password, user ? user.password_hash : DUMMY_HASH) && !!user;
  if (!ok) return res.status(401).json({ error: "That email and password don't match." });
  startSession(res, user.id);
  res.json({ ok: true });
});

router.post("/auth/signout", (req, res) => {
  endSession(req, res);
  res.json({ ok: true });
});

function profileFor(user) {
  return {
    email: user.email,
    display_name: user.display_name,
    is_admin: !!user.is_admin,
    premium: isPremium(user),
    premium_until: user.premium_until,
    subscription_status: user.subscription_status,
    reminders_enabled: !!user.reminders_enabled,
    reminder_time: user.reminder_time,
    marketing_opt_in: !!user.marketing_opt_in,
    consent_terms_at: user.consent_terms_at,
    consent_store_at: user.consent_store_at,
    consent_marketing_at: user.consent_marketing_at,
    created_at: user.created_at,
  };
}

router.get("/me", requireUser, (req, res) => res.json(profileFor(req.user)));

router.patch("/me", requireUser, (req, res) => {
  const b = req.body || {};
  const name = String(b.display_name || "").trim();
  const time = String(b.reminder_time || "07:00");
  if (!name || name.length > 60) return res.status(400).json({ error: "Please add a name (up to 60 characters)." });
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return res.status(400).json({ error: "Please choose a valid reminder time." });
  const marketing = b.marketing_opt_in === true;
  // Record when marketing consent was given; clear it when withdrawn.
  const consentAt = marketing === !!req.user.marketing_opt_in ? req.user.consent_marketing_at : marketing ? now() : null;
  db.prepare("UPDATE users SET display_name = ?, reminders_enabled = ?, reminder_time = ?, marketing_opt_in = ?, consent_marketing_at = ? WHERE id = ?")
    .run(name, b.reminders_enabled === true ? 1 : 0, time, marketing ? 1 : 0, consentAt, req.user.id);
  res.json({ ok: true });
});

router.delete("/me", requireUser, async (req, res) => {
  if (String((req.body || {}).confirm || "").trim().toUpperCase() !== "DELETE") return res.status(400).json({ error: "Type DELETE to confirm." });
  const u = req.user;
  if (paystack.pendingFor(u.id)) return res.status(409).json({error:"Resolve the pending payment before deleting your account."});
  if (paystack.activeSubscription(u.id) || (u.subscription_status === "active" && !u.payfast_token)) {
    try { await paystack.cancel(u.id); }
    catch { return res.status(502).json({error:"We could not confirm cancellation of your Paystack subscription, so your account was not deleted. Contact support."}); }
  } else if (u.payfast_token && u.subscription_status === "active") {
    const ok = payfast.configured() && (await payfast.cancelSubscription(u.payfast_token).catch(() => false));
    if (!ok) return res.status(502).json({ error: "We could not cancel your subscription with PayFast, so your account was not deleted. Please try again or contact us." });
  }
  // Foreign keys remove the user's sessions and entries with the account. Payment records keep no user link.
  db.prepare("DELETE FROM users WHERE id = ?").run(u.id);
  endSession(req, res);
  res.json({ ok: true });
});

module.exports = router;
