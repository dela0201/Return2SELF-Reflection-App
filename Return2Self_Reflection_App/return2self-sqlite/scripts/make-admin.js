// Gives an existing account access to the content editor (admin.html).
// Usage: npm run make-admin -- someone@example.com
const { db } = require("../src/db");

const email = (process.argv[2] || "").trim().toLowerCase();
if (!email) {
  console.log("Usage: npm run make-admin -- someone@example.com");
  process.exit(1);
}
const r = db.prepare("UPDATE users SET is_admin = 1 WHERE email = ?").run(email);
console.log(r.changes ? `${email} can now open /admin.html` : `No account found for ${email}. Sign up in the app first.`);
process.exit(0);
