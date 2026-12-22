// PayFast subscription helpers (https://developers.payfast.co.za).
// Card details are entered on PayFast's own page; this app never sees them.
const crypto = require("node:crypto");
const config = require("./config");

const { PREMIUM } = require("./catalog");
const PRICE = (PREMIUM.price_minor / 100).toFixed(2);
const ITEM_NAME = "Return2SELF Premium (monthly)";
const pf = config.payfast;
const HOST = pf.live ? "www.payfast.co.za" : "sandbox.payfast.co.za";

function configured() {
  return !!(pf.merchantId && pf.merchantKey && pf.passphrase);
}

// PHP-style urlencode, which PayFast uses when building signatures.
function pfEncode(value) {
  return encodeURIComponent(String(value).trim())
    .replace(/[!'()*~]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase())
    .replace(/%20/g, "+");
}

function md5(text) {
  return crypto.createHash("md5").update(text).digest("hex");
}

// md5 of "k=v&k=v...&passphrase=..." over the fields in the order given.
function signature(fields) {
  const parts = fields.filter(([, v]) => v !== "").map(([k, v]) => `${k}=${pfEncode(v)}`);
  if (pf.passphrase) parts.push(`passphrase=${pfEncode(pf.passphrase)}`);
  return md5(parts.join("&"));
}

function buildCheckout(user) {
  const fields = [
    ["merchant_id", pf.merchantId],
    ["merchant_key", pf.merchantKey],
    ["return_url", `${config.siteUrl}/premium.html?status=success`],
    ["cancel_url", `${config.siteUrl}/premium.html?status=cancelled`],
    ["notify_url", `${config.siteUrl}/api/payfast/itn`],
    ["name_first", (user.display_name || "Member").slice(0, 100)],
    ["email_address", user.email],
    ["m_payment_id", crypto.randomUUID()],
    ["amount", PRICE],
    ["item_name", ITEM_NAME],
    ["custom_str1", user.id],
    ["subscription_type", "1"],
    ["recurring_amount", PRICE],
    ["frequency", "3"], // monthly
    ["cycles", "0"], // until cancelled
  ].filter(([, v]) => v !== "");
  fields.push(["signature", signature(fields)]);
  return { action: `https://${HOST}/eng/process`, fields };
}

/** Checks a payment notification: signature, merchant, then confirmation from PayFast's server. */
async function verifyItn(rawBody) {
  const pairs = rawBody.split("&").filter(Boolean).map((piece) => {
    const i = piece.indexOf("=");
    const k = i < 0 ? piece : piece.slice(0, i);
    const v = i < 0 ? "" : piece.slice(i + 1);
    return [decodeURIComponent(k), decodeURIComponent(v.replace(/\+/g, " "))];
  });
  const data = Object.fromEntries(pairs);
  const withoutSig = pairs.filter(([k]) => k !== "signature");
  if (!data.signature || signature(withoutSig) !== data.signature) return { ok: false, data, reason: "bad signature" };
  if (data.merchant_id !== pf.merchantId) return { ok: false, data, reason: "wrong merchant" };

  const res = await fetch(`https://${HOST}/eng/query/validate`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: withoutSig.map(([k, v]) => `${k}=${pfEncode(v)}`).join("&"),
  });
  const text = (await res.text()).trim();
  if (text !== "VALID") return { ok: false, data, reason: "PayFast said " + text.slice(0, 40) };
  return { ok: true, data };
}

/** Cancels a subscription through the PayFast API. */
async function cancelSubscription(token) {
  const timestamp = new Date().toISOString().slice(0, 19);
  const headers = { "merchant-id": pf.merchantId, version: "v1", timestamp };
  // API signatures: all header values plus the passphrase, sorted by name.
  const sorted = Object.entries({ ...headers, passphrase: pf.passphrase }).sort(([a], [b]) => a.localeCompare(b));
  const sig = md5(sorted.map(([k, v]) => `${k}=${pfEncode(v)}`).join("&"));
  const testing = pf.live ? "" : "?testing=true";
  const res = await fetch(`https://api.payfast.co.za/subscriptions/${encodeURIComponent(token)}/cancel${testing}`, {
    method: "PUT",
    headers: { ...headers, signature: sig },
  });
  return res.ok;
}

module.exports = { PRICE, configured, buildCheckout, verifyItn, cancelSubscription, signature, pfEncode };
