# Return2SELF — deploy now, payments later

The Shopping Cart remains available. Members can add/remove the R99 monthly
Premium plan and review their total. No new purchase, payment or subscription can
be initiated. No PayPal, Paystack, PayFast keys or plan code are required.

## Local VS Code
Extract the ZIP and open the extracted folder (the folder containing package.json). Use Node 22.13+
(prefer the bundled .node-version: 24.24.0).

```powershell
npm ci
npm run setup
npm run check:config
npm start
```

Go to http://localhost:3000. Setup creates a local private .env and journal key
for a fresh database. It cannot create a new key for an existing database.
Always preserve the original encryption key and database when upgrading.

## Update your GitHub/Render Web Service
Upload the CONTENTS of the extracted application folder, including package.json, package-lock.json,
server.js, src/, public/, scripts/, .env.example and .gitignore. Do not upload
the ZIP itself, .env, node_modules or private SQLite files. If using the current
repository, update the files there rather than creating another service.

Render settings:
- Type: Web Service (not Static Site)
- Runtime: Node
- Root Directory: blank if package.json is at the repository root; otherwise
  the exact path to the folder containing package.json.
- Build: npm ci
- Start: npm start
- Health Check Path: /healthz (optional)
- Node: 24.24.0 (via .node-version or NODE_VERSION)
- Persistent disk: /var/data (paid instance needed for persistence)

Set these environment variables in Render (no payment secrets needed):
```env
NODE_ENV=production
NODE_VERSION=24.24.0
SITE_URL=https://YOUR-ACTUAL-SERVICE.onrender.com
DATABASE_FILE=/var/data/return2self.db
ENTRY_ENCRYPTION_KEY=YOUR-GENERATED-OR-EXISTING-KEY
```

Generate a key locally for a NEW server database using npm run gen-key and copy
the output into Render's ENTRY_ENCRYPTION_KEY privately. Preserve the existing
key if deploying an existing database. A missing or invalid key causes an
intentional startup error to protect users' journal data.

Do not set the PORT manually. Use the Render-assigned port.
Save settings and deploy the latest commit. If it fails, read the deployment
logs; the previous deploy failure was not diagnosed, so this does not guarantee
that every unrelated Render issue is resolved. Verify /healthz, sign up with a
test account, add/remove Premium and confirm the cart persists after a redeploy.

## Payment development later
PayPal is not implemented. Prior PayFast/Paystack modules are retained only for
future development and existing membership management. New checkout is disabled
on both the frontend and backend even if old CHECKOUT_PROVIDER or keys remain
in the environment. If there are existing billed subscriptions, coordinate with
the merchant before removing their gateway credentials or webhook configurations
so cancellation and renewal processing are not disrupted. Otherwise payment
variables are unnecessary. No gateway requests are made when reviewing the cart.

This is a clean source package, not a private journal database backup. Do not
publish personal data. If a secret was previously shared in an archive, have its
authorized owner rotate it and update affected integrations.
