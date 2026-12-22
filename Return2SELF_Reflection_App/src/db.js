// Opens the SQLite database, creates the tables and loads the first journey on first run.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { DatabaseSync } = require("node:sqlite"); // built into Node.js: nothing to install or compile
const config = require("./config");

fs.mkdirSync(path.dirname(config.databaseFile), { recursive: true });
const db = new DatabaseSync(config.databaseFile);
db.exec("PRAGMA journal_mode = WAL");
db.exec("PRAGMA foreign_keys = ON"); // needed for "delete account" to remove entries too
db.exec("PRAGMA busy_timeout = 5000");

/** Runs fn inside a transaction: all of it is saved, or none of it. */
function transaction(fn) {
  db.exec("BEGIN");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

const id = () => crypto.randomUUID();
const now = () => new Date().toISOString();

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL DEFAULT '',
  is_admin INTEGER NOT NULL DEFAULT 0,
  premium_until TEXT,                         -- premium is active while this is in the future
  payfast_token TEXT,                         -- PayFast subscription token (no card data)
  subscription_status TEXT NOT NULL DEFAULT 'none' CHECK (subscription_status IN ('none','active','cancelled')),
  reminders_enabled INTEGER NOT NULL DEFAULT 0,
  reminder_time TEXT NOT NULL DEFAULT '07:00',
  marketing_opt_in INTEGER NOT NULL DEFAULT 0,
  consent_terms_at TEXT,
  consent_store_at TEXT,                      -- explicit consent to store reflections (POPIA s27(1)(a))
  consent_marketing_at TEXT,
  confirmed_18_plus INTEGER NOT NULL DEFAULT 0,
  notice_version TEXT,
  created_at TEXT NOT NULL
);

-- One membership in each account's shopping cart. No payment information is stored here.
CREATE TABLE IF NOT EXISTS cart_items (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL CHECK (product_id = 'premium-monthly'),
  added_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS paystack_orders (
  reference TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  email TEXT NOT NULL,
  plan_code TEXT NOT NULL,
  domain TEXT NOT NULL CHECK(domain IN ('test','live')),
  amount_minor INTEGER NOT NULL,
  currency TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('initializing','pending','paid','failed')),
  checkout_url TEXT,
  customer_code TEXT,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS ps_one_pending ON paystack_orders(user_id)
  WHERE user_id IS NOT NULL AND state IN ('initializing','pending');
CREATE TABLE IF NOT EXISTS paystack_subscriptions (
  code TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  domain TEXT NOT NULL,
  plan_code TEXT NOT NULL,
  customer_code TEXT NOT NULL,
  email_token TEXT NOT NULL,
  order_reference TEXT NOT NULL REFERENCES paystack_orders(reference),
  cancelled INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS ps_one_subscription ON paystack_subscriptions(user_id)
  WHERE cancelled = 0;
CREATE TABLE IF NOT EXISTS paystack_receipts (
  reference TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  amount_minor INTEGER NOT NULL,
  currency TEXT NOT NULL,
  paid_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS journeys (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS weeks (
  id TEXT PRIMARY KEY,
  journey_id TEXT NOT NULL REFERENCES journeys(id) ON DELETE CASCADE,
  week_number INTEGER NOT NULL,
  title TEXT NOT NULL,
  is_free INTEGER NOT NULL DEFAULT 0,
  scripture_ref TEXT NOT NULL DEFAULT '',   -- the week's Scripture reference (no quotation)
  UNIQUE (journey_id, week_number)
);

CREATE TABLE IF NOT EXISTS prompts (
  id TEXT PRIMARY KEY,
  week_id TEXT NOT NULL REFERENCES weeks(id) ON DELETE CASCADE,
  day_number INTEGER NOT NULL CHECK (day_number BETWEEN 1 AND 7),
  question TEXT NOT NULL,
  thought TEXT NOT NULL DEFAULT '',
  scripture TEXT NOT NULL DEFAULT '',
  scripture_ref TEXT NOT NULL DEFAULT '',
  UNIQUE (week_id, day_number)
);

CREATE TABLE IF NOT EXISTS promotions (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL DEFAULT 'From BBOpEx',
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  link_url TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS entries (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  prompt_id TEXT NOT NULL REFERENCES prompts(id) ON DELETE RESTRICT,
  body_encrypted TEXT NOT NULL,               -- AES-256-GCM ciphertext
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (user_id, prompt_id)
);
CREATE INDEX IF NOT EXISTS entries_user_idx ON entries(user_id);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  pf_payment_id TEXT,
  m_payment_id TEXT,
  payment_status TEXT NOT NULL,
  amount_gross REAL,
  token TEXT,
  received_at TEXT NOT NULL
);
`);

// ---------------------------------------------------------------- content and upgrades
const CONTENT = require("./content");
const CONTENT_VERSION = 2; // 2 = journeys and weekly themes from the Journal Series Blueprint

db.exec("CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
const getMeta = (key) => (db.prepare("SELECT value FROM meta WHERE key = ?").get(key) || {}).value;
const setMeta = (key, value) => db.prepare("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, String(value));

// Older databases: add the weekly Scripture reference column.
if (!db.prepare("PRAGMA table_info(weeks)").all().some((c) => c.name === "scripture_ref")) {
  db.exec("ALTER TABLE weeks ADD COLUMN scripture_ref TEXT NOT NULL DEFAULT ''");
}

/**
 * Brings the journeys and weekly themes in line with src/content.js.
 * Safe to run on a database that already has users: it never deletes weeks, questions or entries.
 * - creates missing journeys, weeks and placeholder questions
 * - updates journey descriptions, week titles and weekly Scripture references
 * - replaces only questions that are still unedited placeholders or the old built-in samples
 */
function applyContent() {
  const findJourney = db.prepare("SELECT id FROM journeys WHERE slug = ?");
  const insertJourney = db.prepare("INSERT INTO journeys (id, slug, title, description, sort_order, is_active) VALUES (?, ?, ?, ?, ?, ?)");
  const updateJourney = db.prepare("UPDATE journeys SET title = ?, description = ?, sort_order = ? WHERE id = ?");
  const findWeek = db.prepare("SELECT id FROM weeks WHERE journey_id = ? AND week_number = ?");
  const insertWeek = db.prepare("INSERT INTO weeks (id, journey_id, week_number, title, is_free, scripture_ref) VALUES (?, ?, ?, ?, ?, ?)");
  const updateWeek = db.prepare("UPDATE weeks SET title = ?, scripture_ref = ? WHERE id = ?");
  const findPrompt = db.prepare("SELECT id, question FROM prompts WHERE week_id = ? AND day_number = ?");
  const insertPrompt = db.prepare("INSERT INTO prompts (id, week_id, day_number, question, thought, scripture, scripture_ref) VALUES (?, ?, ?, ?, ?, '', '')");
  const updatePrompt = db.prepare("UPDATE prompts SET question = ?, thought = ?, scripture = '', scripture_ref = '' WHERE id = ?");
  const isReplaceable = (q) => q.startsWith("[Draft]") || OLD_SAMPLES.has(q);

  transaction(() => {
    for (const j of CONTENT) {
      let journey = findJourney.get(j.slug);
      if (!journey) {
        journey = { id: id() };
        insertJourney.run(journey.id, j.slug, j.title, j.description, j.sort_order, j.is_active);
      } else {
        updateJourney.run(j.title, j.description, j.sort_order, journey.id);
      }
      j.weeks.forEach(([title, ref], i) => {
        const weekNumber = i + 1;
        let week = findWeek.get(journey.id, weekNumber);
        if (!week) {
          week = { id: id() };
          insertWeek.run(week.id, journey.id, weekNumber, title, j.slug === "rediscover" && weekNumber <= 2 ? 1 : 0, ref);
        } else {
          updateWeek.run(title, ref, week.id);
        }
        for (let day = 1; day <= 7; day++) {
          const sample = j.slug === "rediscover" && weekNumber === 1 ? CONTENT.sampleWeek1[day - 1] : null;
          const [question, thought] = sample || [`[Draft] ${j.title} week ${weekNumber}, day ${day}: question to be supplied`, ""];
          const existing = findPrompt.get(week.id, day);
          if (!existing) insertPrompt.run(id(), week.id, day, question, thought);
          else if (isReplaceable(existing.question)) updatePrompt.run(question, thought, existing.id);
        }
      });
    }
    // The first version's promotion example stays as it is (staff edit it in the admin page).
    if (db.prepare("SELECT COUNT(*) AS n FROM promotions").get().n === 0) {
      db.prepare("INSERT INTO promotions (id, label, title, body, link_url, is_active, sort_order) VALUES (?, ?, ?, ?, ?, 1, 1)")
        .run(id(), "From BBOpEx", "Knowing–Being–Doing® workshop", "[Short description, date and price supplied by BBOpEx]", "https://r2self.com/");
    }
    setMeta("content_version", CONTENT_VERSION);
  });
}

// Week 1 sample questions shipped in version 0.1, replaced by the blueprint-aligned samples.
const OLD_SAMPLES = new Set([
  "As a child, what did you love doing before anyone told you who to be?",
  "Which words do other people most often use to describe you? Which of them feel true?",
  "Who do you believe God created you to be? Write the first answer that comes, without editing it.",
  "What part of yourself have you hidden in order to fit in?",
  "Recall a moment when you felt fully yourself. Where were you, and what were you doing?",
  "What fear most often stops you from being yourself? Name it honestly.",
  "Looking back over this week, what have you rediscovered about who you are?",
]);

if (Number(getMeta("content_version") || 0) < CONTENT_VERSION) {
  const fresh = db.prepare("SELECT COUNT(*) AS n FROM journeys").get().n === 0;
  applyContent();
  console.log(fresh ? "Database created with the Rediscover journey (week 1 has sample questions)." : "Journey content updated to the Journal Series Blueprint.");
}

// Remove expired login sessions at start-up and every hour.
const cleanSessions = () => db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(now());
cleanSessions();
setInterval(cleanSessions, 60 * 60 * 1000).unref();

module.exports = { db, id, now, transaction };
