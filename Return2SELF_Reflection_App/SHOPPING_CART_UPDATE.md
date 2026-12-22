> **Current release: payments deferred.** Follow [START_HERE.md](START_HERE.md) for the active deployment instructions. Payment setup below is retained for future development only; new purchases are disabled in this build. No gateway keys or plan codes are required.

> **Latest setup:** Start with [START_HERE.md](START_HERE.md). Run `npm ci` and `npm run setup` to create the private .env on a fresh installation; run `npm run check:config` to diagnose Paystack. Never edit .env.example with actual credentials.

# Return2SELF Shopping Cart — update guide

## What's new
- Shopping Cart is now the fifth option in the signed-in bottom navigation.
- The existing R99/month Premium plan can be added and removed; one membership
  per account. The cart is stored on the server and survives refreshes/sign-out.
- The order summary and prices come from the backend catalog in ZAR.
- Existing Premium, journal, journey, and account pages remain.
- The existing PayFast subscription management and notification routes remain.
  New payments are disabled by default until the gateway is configured.

## Upgrade the existing VS Code project (recommended)
1. Stop the existing app and back up its project folder and SQLite database.
2. Extract this ZIP. Open `Return2Self_Reflection_App/return2self-sqlite`.
3. Copy these changed/new files into the corresponding paths in your existing
   app (replace matching source files, do not replace or delete the database):
   - `server.js`, `README.md`, `.env.example`
   - `src/config.js`, `src/db.js`, `src/catalog.js`, `src/payfast.js`
   - `src/routes/cart.js`, `src/routes/premium.js`
   - `public/cart.html`, `public/js/cart.js`, `public/js/common.js`,
     `public/js/premium.js`, `public/css/styles.css`
   - `scripts/test-cart.js`
4. Keep your existing private `.env` and existing `data/` folder, including
   the existing encryption key. Do not upload either to GitHub. Add
   `CHECKOUT_PROVIDER=disabled` to your existing `.env` (leave the other
   settings as they are). No keys need to be added yet.
5. Open the existing project folder in VS Code. With Node.js 22.13+:
   ```powershell
   npm ci
   npm start
   ```
6. Open the app at its existing URL. Sign into a free account and select
   **Shopping Cart**. Add Premium, refresh, verify the total is R99.00 per
   month, remove Premium, and try adding it via the Premium page.

## Fresh test only
To test with separate temporary accounts, start from this extracted copy.
Run `npm ci`, `Copy-Item .env.example .env`, and `npm run gen-key`.
Put the newly generated encryption key into this separate copy's .env.
Run `npm start`. This creates a separate SQLite database. Never generate
a new encryption key for an existing database containing reflections.

## Validation
Run `node scripts/test-cart.js` from the project root. It starts a local
server with an isolated temporary database and disabled payments, tests
the cart and account/journey endpoints, then removes the test data.
23 checks passed during development. Browser rendering and real gateway
transactions were not verified in this environment. Test the UI on desktop
and mobile before deployment.

## Paystack integration
See `PAYSTACK_SETUP.md` for the newer hosted-checkout implementation and
full upgrade instructions. The default configuration still disables payments.
