> **Current release: payments deferred.** Follow [START_HERE.md](START_HERE.md) for the active deployment instructions. Payment setup below is retained for future development only; new purchases are disabled in this build. No gateway keys or plan codes are required.

> **Latest setup:** Start with [START_HERE.md](START_HERE.md). Run `npm ci` and `npm run setup` to create the private .env on a fresh installation; run `npm run check:config` to diagnose Paystack. Never edit .env.example with actual credentials.

# Return2SELF Reflection App (version 0.1)

A mobile-first web app for the Return2SELF "Rediscover" journey: one guided question a day, a private encrypted journal, a 13-week progress view, a free and a premium tier (R99/month through PayFast), self-service export and account deletion, and a content editor for staff.

- **Pages:** plain HTML, CSS and JavaScript (`public/`)
- **Server:** Node.js + Express (`server.js`, `src/`)
- **Database:** SQLite, one file (`data/return2self.db`), created automatically on first run. It uses the SQLite support built into Node.js (`node:sqlite`), so there is nothing to compile.

## Run it in VS Code

You need **Node.js 22.13 or newer** (22 LTS, 24 LTS or 25 all work). Check in a terminal with `node -v`. The only package installed is Express.

Open the folder in VS Code (**File → Open Folder**), then open a terminal (**Terminal → New Terminal**) and run:

```powershell
npm install
Copy-Item .env.example .env
npm run gen-key
```

Open `.env` and paste the key that `gen-key` printed after `ENTRY_ENCRYPTION_KEY=`. **Save a copy of this key in a password manager**: if it is lost, saved reflections can never be read again.

Start the app:

```powershell
npm start
```

Open **http://localhost:3000**. Press **Ctrl + C** in the terminal to stop.

While you work on the code, `npm run dev` restarts the server automatically when you save a file.

The first start creates `data/return2self.db` with the sample Rediscover journey.

### Make yourself staff (content editor)
Sign up in the app first, then:

```powershell
npm run make-admin -- your@email.com
```

Settings now shows **Staff → Open**, or go to http://localhost:3000/admin.html. There you can edit week titles, each week's Scripture reference, which weeks are free, every question, thought and scripture, and the promotion cards. Changes appear in the app straight away. Staff can never see anyone's journal.

### Journey content
The journeys and weekly themes come from the *Return2SELF Quarterly Reflection Journal Series Blueprint* and live in `src/content.js`:

- **Rediscover** (switched on): 13 weekly themes, each with a Scripture reference. Weeks 1–2 are free.
- **Realign, Restore, Return to Purpose**: 13 weeks each, already in the database but switched off (`is_active = 0` in `journeys`) until their questions are written.
- Week 1 of Rediscover has **sample** daily questions for testing. All other days show "[Draft] … question to be supplied" until Glenda's questions are entered in the admin page.
- No Bible verses are quoted until the translation is chosen; the app shows the reference and invites people to read it in their own Bible.

When the server starts it brings an existing database up to date with `src/content.js` automatically. It adds missing journeys, weeks and questions and updates titles and references, but never deletes questions staff have edited or anyone's journal entries.

### If someone forgets their password
There is no email reset yet. A developer runs:

```powershell
npm run reset-password -- their@email.com
```

It prints a temporary password (give it to the user privately) and signs them out everywhere.

## Files

```
server.js                 Starts the app: security headers, API under /api, pages from public/
src/config.js             Reads .env
src/db.js                 SQLite tables + sample journey on first run
src/security.js           Journal encryption, password hashing, session tokens
src/auth.js               Sessions (cookies), access checks, rate limiting
src/journey.js            Which questions a user can open; progress
src/payfast.js            PayFast signatures, payment notification checks, cancellation
src/routes/account.js     Sign up/in/out, profile, delete account
src/routes/journal.js     Journey, questions, entries, export
src/routes/premium.js     Checkout, cancel, PayFast notifications
src/routes/admin.js       Content editor API (staff only)
scripts/                  gen-key, make-admin, reset-password
public/*.html             The pages
public/js/common.js       Shared page helpers (API calls, navigation)
public/js/<page>.js       One script per page
public/css/styles.css     Styling (Return2SELF colours)
public/fonts/             Manrope and Source Sans 3 (stored locally, so browsers never contact Google)
data/                     The database file lives here (not shared, not committed)
```

## API (for reference)

All requests that change something must send the header `X-R2S: 1` (the pages do this automatically).

| Method | Path | What it does |
| --- | --- | --- |
| POST | `/api/auth/signup` | Create account (name, email, password, consents) and sign in |
| POST | `/api/auth/signin` | Sign in |
| POST | `/api/auth/signout` | Sign out |
| GET / PATCH / DELETE | `/api/me` | Profile; update preferences; delete account (`{"confirm":"DELETE"}`) |
| GET | `/api/journey` | Weeks, days, progress, today's question, promotion (free users) |
| GET | `/api/prompts/:week/:day` | One question and the user's entry (403 if locked) |
| PUT / DELETE | `/api/entries/:promptId` | Save or delete an entry |
| GET | `/api/entries` | All of the user's entries, decrypted |
| GET | `/api/export` | Download everything held about the user (JSON) |
| POST | `/api/premium/checkout` | Signed PayFast form |
| POST | `/api/premium/cancel` | Cancel subscription |
| POST | `/api/payfast/itn` | PayFast payment notifications |
| GET, PUT, POST, DELETE | `/api/admin/...` | Content editor (staff only) |

## How the data is protected

- **Journal entries are encrypted (AES-256-GCM)** before they are written to the database, with the key from `.env`. The database file on its own shows no readable reflections.
- **Passwords** are stored only as salted scrypt hashes.
- **Sessions:** a random token in an `HttpOnly`, `SameSite=Lax` cookie (also `Secure` in production). The database stores only a hash of it. Sessions last 30 days.
- **Access checks on the server:** users only reach their own entries; free users cannot open or save premium questions; users cannot give themselves premium or staff access; the content editor has no way to read journals.
- **Cross-site protection:** every changing request needs the `X-R2S` header; strict Content-Security-Policy and other security headers.
- **Rate limiting** on sign-up and sign-in.
- **Card details** are entered on PayFast's page and never reach the app.
- **Promotions** are the same for every free user and never use journal content. No analytics or ad tracking code.
- **Deleting an account** cancels the PayFast subscription, then removes the account, entries and sessions.

These were tested with two simulated users: 43 API checks plus a full browser walkthrough, all passing.

## PayFast (sandbox)

1. Register at https://sandbox.payfast.co.za. Under Settings copy the Merchant ID and Merchant Key, and set a **passphrase** (required for subscriptions).
2. Put all three in `.env` (`PAYFAST_MODE=sandbox`).
3. PayFast must reach `/api/payfast/itn` over the internet, so notifications don't arrive at `localhost`. To test payments either deploy the app (below), or run a tunnel such as `ngrok http 3000` and set `SITE_URL` in `.env` to the tunnel address.

## Put it online (pilot)

SQLite needs a host that runs Node.js and keeps files on a **persistent disk**: for example a small VPS (Hetzner, DigitalOcean, Afrihost), **Render** with a persistent disk, or **Fly.io** with a volume. Static-only hosts (Netlify, GitHub Pages) will not work.

- Set `NODE_ENV=production`, `SITE_URL=https://your-address`, and the other `.env` values on the host.
- Serve it over **HTTPS** (most hosts do this for you).
- **Back up** `data/return2self.db` daily (copy it somewhere safe, encrypted), and keep the encryption key backed up separately.
- Record the hosting company and its location in the privacy notice (POPIA section 72 if outside South Africa).

## Pilot measures

Open `data/return2self.db` in **DB Browser for SQLite** (free) and run (counts only, never journal content):

```sql
SELECT COUNT(*) AS signups FROM users;
SELECT COUNT(DISTINCT user_id) AS started FROM entries;
SELECT w.week_number, COUNT(e.id) AS reflections, COUNT(DISTINCT e.user_id) AS people
FROM entries e JOIN prompts p ON p.id = e.prompt_id JOIN weeks w ON w.id = p.week_id
GROUP BY w.week_number ORDER BY w.week_number;
SELECT COUNT(*) AS premium_members FROM users WHERE premium_until > strftime('%Y-%m-%dT%H:%M:%fZ', 'now');
```

## Not in version 0.1

- **Email:** no confirmation emails, password-reset emails or reminder emails yet (reminder preference is saved). Needs an email provider (SMTP).
- PayFast flow must be tested end-to-end in the sandbox before the pilot.
- Final content (week titles and week 1 questions are SAMPLE text; weeks 2–13 are "[Draft]" placeholders), finished privacy notice and its legal review.

## Shopping cart update

The signed-in navigation now includes **Shopping Cart**. Premium remains the
existing R99/month digital membership. Members can add/remove the plan, review the
monthly total, and continue to checkout when the gateway is enabled. A membership
has quantity 1; accounts with existing premium access or an active recurring plan
cannot buy another. The server controls the product price and stores the cart in
SQLite. A database upgrade creates the cart table without deleting existing records.

- New purchases are intentionally disabled by default (`CHECKOUT_PROVIDER=disabled`).
- Existing PayFast cancellation and payment notifications remain supported. If you
  intentionally need the legacy PayFast checkout, set `CHECKOUT_PROVIDER=payfast`
  and configure the PayFast sandbox first. Do not enable live checkout before testing.
- Paystack hosted recurring checkout is implemented in the Paystack update.
  Follow `PAYSTACK_SETUP.md` for dedicated test plan, environment variables,
  webhook endpoint, and isolated test deployment. Actual provider transactions
  have not been tested. Never commit secret keys.
- The delivery ZIP is a clean source build, excluding real `.env` files, SQLite
  databases, and installed dependencies. To upgrade your actual app and retain
  accounts, reflections, staff edits and existing subscription data, back up your
  existing app and database, then copy the updated source files over it, preserving
  your existing `.env`, `data/` folder and encryption key. Make a database backup
  using SQLite's backup feature (or stop the old application before copying).
- For a separate local test, create a fresh `.env` from `.env.example`, generate
  a new encryption key, and install the dependencies with `npm ci`.
- This app must be hosted as a Node.js Web Service, not a static site.
