// Sets a temporary password for a user who has forgotten theirs (until email reset is built).
// Usage: npm run reset-password -- someone@example.com
// Give the temporary password to the user privately and ask them to keep it safe.
const crypto = require("node:crypto");
const { db, transaction } = require("../src/db");
const { hashPassword } = require("../src/security");

const email = (process.argv[2] || "").trim().toLowerCase();
if (!email) {
  console.log("Usage: npm run reset-password -- someone@example.com");
  process.exit(1);
}
const user = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
if (!user) {
  console.log(`No account found for ${email}.`);
  process.exit(1);
}
const temp = crypto.randomBytes(9).toString("base64url");
transaction(() => {
  db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hashPassword(temp), user.id);
  db.prepare("DELETE FROM sessions WHERE user_id = ?").run(user.id); // sign out everywhere
});
console.log(`Temporary password for ${email}: ${temp}`);
process.exit(0);
