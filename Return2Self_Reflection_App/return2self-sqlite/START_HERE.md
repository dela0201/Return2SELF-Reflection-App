# Start Return2SELF here

## 1. Open the correct folder
Extract this ZIP to a new location and open the return2self-sqlite folder in VS Code.
Use Node.js 22.13 or later. Keep the original app and database backed up.

## 2. Run these two commands in the VS Code terminal

```powershell
npm ci
npm run setup
```

The setup command creates your PRIVATE .env file and generates a journal
encryption key if this is a fresh database. It never replaces an existing key.
If you are upgrading an existing database, restore its original .env and database
first. Do not generate a different encryption key for that database.

## 3. Edit .env — NOT .env.example

Expand the VS Code Explorer, click the newly created **.env** file and enter
your Paystack credentials locally. The following values are illustrative:

```env
CHECKOUT_PROVIDER=paystack
PAYSTACK_MODE=test
PAYSTACK_PUBLIC_KEY=pk_test_your_new_public_key
PAYSTACK_SECRET_KEY=sk_test_your_new_secret_key
PAYSTACK_CURRENCY=ZAR
PAYSTACK_PLAN_CODE=PLN_your_actual_test_plan_code
PAYSTACK_ALLOW_LIVE=false
```

Replace values, do not add duplicate variables. Use matching TEST keys and TEST
plan code from your authorized merchant's dashboard. A public key is optional with
hosted checkout. The plan must be R99.00 ZAR, monthly, no invoice limit.

Do not enter real credentials in .env.example, GitHub, or a ZIP sent for review.
The old live secret was included in the submitted archive. Ask the authorized
merchant account administrator to rotate exposed credentials and update any
affected integration (including WordPress). This clean package has no keys.

## 4. Check configuration and start

```powershell
npm run check:config
npm start
```

The diagnostic prints only pass/fix statuses, never keys. It is offline and
does not confirm that credentials or plan are valid in Paystack. Open
http://localhost:3000 and sign in. If your checkout is disabled, run the
diagnostic again; restarting is needed after environmental changes.

Live keys will not work with PAYSTACK_MODE=test. Do not activate live mode
until the authorized test plan, card checkout, payment verification, webhook,
renewal and cancellation are tested. Follow PAYSTACK_SETUP.md for deployment,
persistent storage and webhook configuration. Preserve existing PayFast
subscription credentials if legacy subscriptions exist.

## Existing application / database
This ZIP is a clean source update, not a backup of private journals or live
configuration. To upgrade, stop and back up the original project and copy the
updated source into it; preserve private .env and data folder. The setup script
will refuse to create an encryption key when a pre-existing database is found.
