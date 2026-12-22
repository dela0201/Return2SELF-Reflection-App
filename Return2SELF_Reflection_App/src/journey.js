// Journey content, which questions a user may open, and their progress.
const { db } = require("./db");
const { isPremium } = require("./auth");

const JOURNEY_SLUG = "rediscover";

function getJourney() {
  return db.prepare("SELECT id, title, description FROM journeys WHERE slug = ? AND is_active = 1").get(JOURNEY_SLUG);
}

/** Free weeks are open to everyone; the rest only to premium members. */
function canOpenWeek(user, week) {
  return !!week.is_free || isPremium(user);
}

function overview(user) {
  const journey = getJourney();
  if (!journey) throw new Error("The Rediscover journey is missing.");
  const weeks = db.prepare("SELECT id, week_number, title, is_free, scripture_ref FROM weeks WHERE journey_id = ? ORDER BY week_number").all(journey.id);
  const prompts = db.prepare(`SELECT p.* FROM prompts p JOIN weeks w ON w.id = p.week_id WHERE w.journey_id = ?`).all(journey.id);
  const done = new Set(db.prepare("SELECT prompt_id FROM entries WHERE user_id = ?").all(user.id).map((r) => r.prompt_id));

  const byWeekDay = new Map(prompts.map((p) => [p.week_id + ":" + p.day_number, p]));
  let today = null;
  const rows = weeks.map((w) => {
    const open = canOpenWeek(user, w);
    let doneCount = 0;
    const days = [];
    for (let d = 1; d <= 7; d++) {
      const p = byWeekDay.get(w.id + ":" + d);
      const isDone = !!p && done.has(p.id);
      if (isDone) doneCount++;
      let isToday = false;
      if (!today && open && p && !isDone) {
        today = { week: w.week_number, day: d, weekTitle: w.title, weekRef: w.scripture_ref, prompt: publicPrompt(p) };
        isToday = true;
      }
      days.push({ day: d, open: open && !!p, done: isDone, isToday });
    }
    return { number: w.week_number, title: w.title, scriptureRef: w.scripture_ref, locked: !open, days, doneCount };
  });

  const totalDays = rows.length * 7;
  return {
    journey: { title: journey.title, description: journey.description },
    weeks: rows,
    today,
    doneCount: rows.reduce((n, r) => n + r.doneCount, 0),
    totalDays,
    nextLockedWeek: rows.find((r) => r.locked) || null,
  };
}

/** One week/day. Returns { week, prompt } with prompt null when locked, or null when it doesn't exist. */
function findPrompt(user, weekNumber, day) {
  const journey = getJourney();
  if (!journey) return null;
  const week = db.prepare("SELECT * FROM weeks WHERE journey_id = ? AND week_number = ?").get(journey.id, weekNumber);
  if (!week) return null;
  const prompt = db.prepare("SELECT * FROM prompts WHERE week_id = ? AND day_number = ?").get(week.id, day);
  if (!prompt) return null;
  return { week, prompt: canOpenWeek(user, week) ? prompt : null, lockedPromptId: prompt.id };
}

function promptAccess(user, promptId) {
  const row = db.prepare("SELECT w.is_free FROM prompts p JOIN weeks w ON w.id = p.week_id WHERE p.id = ?").get(promptId);
  if (!row) return "missing";
  return canOpenWeek(user, row) ? "open" : "locked";
}

function publicPrompt(p) {
  return { id: p.id, day: p.day_number, question: p.question, thought: p.thought, scripture: p.scripture, scripture_ref: p.scripture_ref };
}

module.exports = { overview, findPrompt, promptAccess, publicPrompt, canOpenWeek };
