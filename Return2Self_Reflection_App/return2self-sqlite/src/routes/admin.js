// Staff content editing: week titles, questions and promotions.
// There is deliberately NO admin route that reads journal entries.
const express = require("express");
const { db, id } = require("../db");
const { requireAdmin } = require("../auth");

const router = express.Router();
router.use(requireAdmin);

const clean = (v, max) => String(v ?? "").trim().slice(0, max);

router.get("/content", (_req, res) => {
  const journey = db.prepare("SELECT id, title FROM journeys WHERE slug = 'rediscover'").get();
  const weeks = db.prepare("SELECT id, week_number, title, is_free, scripture_ref FROM weeks WHERE journey_id = ? ORDER BY week_number").all(journey.id);
  const prompts = db.prepare("SELECT * FROM prompts WHERE week_id IN (SELECT id FROM weeks WHERE journey_id = ?) ORDER BY day_number").all(journey.id);
  const promotions = db.prepare("SELECT * FROM promotions ORDER BY sort_order").all();
  res.json({
    journey,
    weeks: weeks.map((w) => ({ ...w, is_free: !!w.is_free, prompts: prompts.filter((p) => p.week_id === w.id) })),
    promotions: promotions.map((p) => ({ ...p, is_active: !!p.is_active })),
  });
});

router.put("/weeks/:id", (req, res) => {
  const b = req.body || {};
  const title = clean(b.title, 120);
  if (!title) return res.status(400).json({ error: "A week needs a title." });
  const r = db.prepare("UPDATE weeks SET title = ?, is_free = ?, scripture_ref = ? WHERE id = ?").run(title, b.is_free ? 1 : 0, clean(b.scripture_ref, 80), req.params.id);
  res.status(r.changes ? 200 : 404).json({ ok: !!r.changes });
});

router.put("/prompts/:id", (req, res) => {
  const b = req.body || {};
  const question = clean(b.question, 500);
  if (!question) return res.status(400).json({ error: "A question is required." });
  const r = db.prepare("UPDATE prompts SET question = ?, thought = ?, scripture = ?, scripture_ref = ? WHERE id = ?")
    .run(question, clean(b.thought, 500), clean(b.scripture, 500), clean(b.scripture_ref, 80), req.params.id);
  res.status(r.changes ? 200 : 404).json({ ok: !!r.changes });
});

function promoValues(b) {
  const link = clean(b.link_url, 300);
  if (link && !/^https:\/\//i.test(link)) return { error: "Links must start with https://" };
  const title = clean(b.title, 120);
  if (!title) return { error: "A promotion needs a title." };
  return { values: [clean(b.label, 40) || "From BBOpEx", title, clean(b.body, 400), link || null, b.is_active ? 1 : 0, Number(b.sort_order) || 0] };
}

router.post("/promotions", (req, res) => {
  const v = promoValues(req.body || {});
  if (v.error) return res.status(400).json({ error: v.error });
  db.prepare("INSERT INTO promotions (id, label, title, body, link_url, is_active, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)").run(id(), ...v.values);
  res.status(201).json({ ok: true });
});

router.put("/promotions/:id", (req, res) => {
  const v = promoValues(req.body || {});
  if (v.error) return res.status(400).json({ error: v.error });
  const r = db.prepare("UPDATE promotions SET label = ?, title = ?, body = ?, link_url = ?, is_active = ?, sort_order = ? WHERE id = ?").run(...v.values, req.params.id);
  res.status(r.changes ? 200 : 404).json({ ok: !!r.changes });
});

router.delete("/promotions/:id", (req, res) => {
  db.prepare("DELETE FROM promotions WHERE id = ?").run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
