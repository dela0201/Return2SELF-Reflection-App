> **Current release: payments deferred.** Follow [START_HERE.md](START_HERE.md) for the active deployment instructions. Payment setup below is retained for future development only; new purchases are disabled in this build. No gateway keys or plan codes are required.

> **Latest setup:** Start with [START_HERE.md](START_HERE.md). Run `npm ci` and `npm run setup` to create the private .env on a fresh installation; run `npm run check:config` to diagnose Paystack. Never edit .env.example with actual credentials.

# Return2SELF — Paystack integration
This update connects the Shopping Cart to Paystack's hosted checkout for the
existing R99/month Premium plan. It does not include keys, private databases,
or installed dependencies. Old PayFast memberships retain their cancellation
and notification routes. Do not migrate existing subscriptions by simply
changing the provider.

## 1. Upgrade safely
Stop your original application. Make a full backup of the project and database.
Extract the updated ZIP and open its return2self-sqlite folder. Copy these
source files into the corresponding locations in the existing project:
- server.js, README.md, .env.example, SHOPPING_CART_UPDATE.md, PAYSTACK_SETUP.md
- src/config.js, src/db.js, src/paystack.js, src/catalog.js, src/payfast.js
- src/routes/cart.js, src/routes/premium.js, src/routes/account.js
- public/cart.html, public/payment-result.html, public/privacy.html
- public/js/cart.js, public/js/common.js, public/js/premium.js,
  public/js/payment-result.js, public/css/styles.css
- scripts/test-cart.js, scripts/test-paystack.js

If upgrading from before the Shopping Cart update, copy all the source files
over the corresponding source directories. Keep the existing .env, data folder,
database, and encryption key unchanged except for the payment configuration.
The additive SQLite migration creates three Paystack tables automatically.
Do not upload .env or private user databases to GitHub.

## 2. Test-mode setup
Use a separate test deployment and a fresh database for testing. Use your
authorized Paystack merchant dashboard, in test mode. Create a dedicated plan:
- Name: Return2SELF Premium
- Currency: ZAR
- Amount: R99.00 (9900 if entering an API amount in minor currency units)
- Interval: Monthly
- Invoice limit: no limit (0 in the API)
- Copy its plan code (PLN_...)

Do NOT modify an existing WordPress plan or its API keys. Use a distinct
Return2SELF plan. Before live use, confirm the merchant account is authorized
to collect Return2SELF payments and that card subscriptions are enabled.

In your isolated test project's .env:
```env
CHECKOUT_PROVIDER=paystack
PAYSTACK_MODE=test
PAYSTACK_PUBLIC_KEY=pk_test_your_public_key
PAYSTACK_SECRET_KEY=sk_test_your_secret_key
PAYSTACK_CURRENCY=ZAR
PAYSTACK_PLAN_CODE=PLN_your_test_plan_code
PAYSTACK_ALLOW_LIVE=false
```
The public key is optional for hosted checkout; the secret key is required.
The backend validates the plan before creating a new checkout.
Do not share secret keys, enter them in browser scripts, or send them to support.

Run npm ci and npm start. Sign in with a free test account, add Premium to
Shopping Cart and continue to Paystack. Use only Paystack's official test cards.
Callback verification works on localhost while signed in. To receive subscription
creation, renewal and cancellation events, expose a separate test deployment with
an HTTPS address and configure its webhook URL as described below.

## 3. Configure the webhook
In Paystack's webhook settings for the test environment, add a dedicated endpoint:
https://YOUR-TEST-RENDER-SERVICE.onrender.com/api/paystack/webhook

Use the actual public address and also set SITE_URL to that address (no trailing
slash). Subscribe to charge.success, subscription.create, invoice.update,
subscription.not_renew and subscription.disable. Don't overwrite the existing
WordPress notification endpoint: use a separate endpoint if your account supports it
or coordinate with the merchant account administrator. Unknown unrelated payments are
ignored. This app validates the signature on the original raw event and independently
verifies the bank/gateway transaction before granting access.

Test all of these with Paystack:
- success, failed/cancelled/pending, browser closed, callback unauthorized
- initial transaction verified, webhook subscription code received, replayed events
- renewal, failed renewal, cancellation, cancellation after payment, deletion
- existing PayFast users still manage their own subscriptions
- mobile and desktop checkout, access expiration, backup and restore
Use a dedicated test plan and use only test payment details.

## 4. Render deployment
This Node.js application needs a Web Service and SQLite requires persistent
storage. Keep SITE_URL as the actual HTTPS site URL. The original application
encryption key must be preserved for your real database. Supply the configuration
through Render's Environment tab (not a GitHub file).
Live mode is deliberately gated: CHECKOUT_PROVIDER=paystack, PAYSTACK_MODE=live,
matching live keys and live plan code, NODE_ENV=production, HTTPS SITE_URL, and
PAYSTACK_ALLOW_LIVE=true are required. Only after completing end-to-end sandbox
testing and receiving merchant approval should live mode be enabled. Set a live
webhook endpoint and a separate dedicated R99 live monthly plan.

## 5. Checks performed and known limitations
Run:
```powershell
node scripts/test-cart.js
node scripts/test-paystack.js
```
23 cart/regression checks and 28 mocked Paystack lifecycle checks passed.
Paystack API responses and events were simulated; actual provider API and browser
rendering were not exercised. This is a test-ready integration, not a certified
live checkout. Test-mode entitlements are stored in the test database; never use
test credentials on the real customer database.

An interrupted/ambiguous initialization is deliberately held for reconciliation
instead of creating repeated subscription charges. If a reference cannot be verified
or a subscription-create event is missing, the account owner should contact the
merchant administrator; do not manually delete pending orders while there may be a
charge. A membership's paid access and cancellation are updated when the merchant's
server confirms them. Refunds, chargebacks, provider-side disputes, missing-event
reconciliation and operational monitoring need merchant procedures before live use.
Do not switch credentials, plan or environment while active memberships exist.

Official documentation:
https://paystack.com/docs/payments/subscriptions/
https://paystack.com/docs/api/transaction/
https://paystack.com/docs/payments/webhooks/
https://paystack.com/docs/api/plan/
