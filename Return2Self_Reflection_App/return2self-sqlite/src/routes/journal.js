// The journey, questions and the user's own journal entries.
const express = require("express");
const { db, id, now } = require("../db");
const { requireUser, isPremium } = require("../auth");
const { encryptText, decryptText } = require("../security");
const journey = require("../journey");

const router = express.Router();
const MAX_LENGTH = 20000;

router.use(requireUser);

router.get("/journey", (req, res) => {
  const data = journey.overview(req.user);
  // Promotions are the same for every free user and never depend on journal content.
  data.promotion = isPremium(req.user)
    ? null
    : db.prepare("SELECT label, title, body, link_url FROM promotions WHERE is_active = 1 ORDER BY sort_order LIMIT 1").get() || null;
  res.json(data);
});

router.get("/prompts/:week/:day", (req, res) => {
  const week = Number(req.params.week);
  const day = Number(req.params.day);
  if (!Number.isInteger(week) || !Number.isInteger(day) || day < 1 || day > 7) return res.status(400).json({ error: "Invalid day." });
  const found = journey.findPrompt(req.user, week, day);
  if (!found) return res.status(404).json({ error: "Not found." });
  if (!found.prompt) return res.status(403).json({ error: "locked" });
  const entry = db.prepare("SELECT body_encrypted FROM entries WHERE user_id = ? AND prompt_id = ?").get(req.user.id, found.prompt.id);
  res.json({
    week: { number: found.week.week_number, title: found.week.title, scriptureRef: found.week.scripture_ref },
    prompt: journey.publicPrompt(found.prompt),
    entry: entry ? safeDecrypt(entry.body_encrypted) : null,
  });
});

router.put("/entries/:promptId", (req, res) => {
  const body = String((req.body || {}).body || "").trim();
  if (!body) return res.status(400).json({ error: "Write a few words before saving." });
  if (body.length > MAX_LENGTH) return res.status(400).json({ error: `Entries can be up to ${MAX_LENGTH} characters.` });
  const access = journey.promptAccess(req.user, req.params.promptId);
  if (access === "missing") return res.status(404).json({ error: "Not found." });
  if (access === "locked") return res.status(403).json({ error: "This question is not available on your plan." });
  const t = now();
  db.prepare(`INSERT INTO entries (id, user_id, prompt_id, body_encrypted, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (user_id, prompt_id) DO UPDATE SET body_encrypted = excluded.body_encrypted, updated_at = excluded.updated_at`)
    .run(id(), req.user.id, req.params.promptId, encryptText(body), t, t);
  res.json({ ok: true });
});

router.delete("/entries/:promptId", (req, res) => {
  db.prepare("DELETE FROM entries WHERE user_id = ? AND prompt_id = ?").run(req.user.id, req.params.promptId);
  res.json({ ok: true });
});

/** All of the user's entries, decrypted, newest first. Questions of locked weeks are hidden. */
function listEntries(user) {
  return db.prepare(`
    SELECT e.id, e.body_encrypted, e.created_at, e.updated_at, p.day_number, p.question, w.week_number, w.is_free
    FROM entries e JOIN prompts p ON p.id = e.prompt_id JOIN weeks w ON w.id = p.week_id
    WHERE e.user_id = ? ORDER BY e.created_at DESC`).all(user.id)
    .map((r) => {
      const open = journey.canOpenWeek(user, r);
      return {
        id: r.id,
        week_number: open ? r.week_number : null,
        day_number: open ? r.day_number : null,
        question: open ? r.question : null,
        body: safeDecrypt(r.body_encrypted),
        created_at: r.created_at,
        updated_at: r.updated_at,
      };
    });
}

router.get("/entries", (req, res) => res.json(listEntries(req.user)));

// Everything we hold about the user, as a download (POPIA right of access).
router.get("/export", (req, res) => {
  const u = req.user;
  const body = {
    exported_at: now(),
    account: {
      email: u.email, name: u.display_name, created_at: u.created_at,
      plan: isPremium(u) ? "premium" : "free", premium_until: u.premium_until,
      reminders_enabled: !!u.reminders_enabled, reminder_time: u.reminder_time, marketing_opt_in: !!u.marketing_opt_in,
      consents: { terms_accepted_at: u.consent_terms_at, reflections_storage_at: u.consent_store_at, marketing_at: u.consent_marketing_at },
    },
    entries: listEntries(u).reverse().map((e) => ({
      week: e.week_number, day: e.day_number, question: e.question, text: e.body, created_at: e.created_at, updated_at: e.updated_at,
    })),
  };
  res.setHeader("Content-Disposition", `attachment; filename="return2self-journal-${now().slice(0, 10)}.json"`);
  res.setHeader("Cache-Control", "no-store");
  res.json(body);
});

function safeDecrypt(payload) {
  try {
    return decryptText(payload);
  } catch {
    return "[This entry could not be decrypted. Please contact support.]";
  }
}

module.exports = router;
