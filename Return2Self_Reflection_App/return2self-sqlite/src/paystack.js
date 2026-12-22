// Hosted, server-initialized subscription checkout. Never send the secret key to the browser.
const crypto = require("node:crypto");
const config = require("./config");
const { PREMIUM } = require("./catalog");
const { db, transaction, now } = require("./db");
const ps = config.paystack;

class PaymentError extends Error {
  constructor(message, status = 502) { super(message); this.status = status; }
}
function usable(value) { return typeof value === "string" && !!value && !/(your_|placeholder|xxxxx)/i.test(value); }
function credentialsReady() {
  return ["test", "live"].includes(ps.mode)
    && usable(ps.secretKey) && ps.secretKey.startsWith("sk_" + ps.mode + "_")
    && (!ps.publicKey || (usable(ps.publicKey) && ps.publicKey.startsWith("pk_" + ps.mode + "_")))
    && usable(ps.planCode) && /^PLN_[A-Za-z0-9]+$/.test(ps.planCode) && ps.currency === PREMIUM.currency;
}
function configured() {
  if (!credentialsReady()) return false;
  if (ps.mode === "live" && (!ps.allowLive || !config.production || !config.siteUrl.startsWith("https://"))) return false;
  return true;
}
async function request(path, method = "GET", body) {
  if (!credentialsReady()) throw new PaymentError("Paystack credentials or plan are not configured.", 503);
  let response, result;
  try {
    response = await fetch("https://api.paystack.co" + path, {
      method,
      headers: { Authorization: "Bearer " + ps.secretKey, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(12000),
      redirect: "error",
    });
    result = await response.json();
  } catch { throw new PaymentError("Paystack is temporarily unavailable. Please try again."); }
  if (!response.ok || result.status !== true)
    throw new PaymentError("Paystack could not complete the request. Please review your configuration or contact support.");
  return result.data;
}
function normalizeEmail(value) { return String(value || "").trim().toLowerCase(); }
function validCheckoutUrl(value) {
  try {
    const url = new URL(value);
    return url.origin === "https://checkout.paystack.com" && !url.username && !url.password;
  } catch { return false; }
}
function isPlan(plan) {
  return plan && plan.plan_code === ps.planCode && plan.domain === ps.mode
    && Number(plan.amount) === PREMIUM.price_minor && plan.currency === PREMIUM.currency
    && plan.interval === "monthly" && Number(plan.invoice_limit) === 0
    && !plan.is_deleted && !plan.is_archived;
}
function pendingFor(userId) {
  return db.prepare("SELECT * FROM paystack_orders WHERE user_id = ? AND state IN ('initializing','pending')").get(userId);
}
function activeSubscription(userId) {
  return db.prepare("SELECT * FROM paystack_subscriptions WHERE user_id = ? AND cancelled = 0").get(userId);
}
function hasPaidOrder(userId) {
  return !!db.prepare("SELECT 1 FROM paystack_orders WHERE user_id=? AND state='paid'").get(userId);
}
function orderFor(reference) {
  return db.prepare("SELECT * FROM paystack_orders WHERE reference = ?").get(reference);
}
function validReference(r) { return typeof r === "string" && /^[A-Za-z0-9.=-]{1,120}$/.test(r); }
function matchesTransaction(data, order) {
  return data && data.status === "success" && data.reference === order.reference
    && data.domain === order.domain && Number(data.amount) === order.amount_minor
    && data.currency === order.currency
    && normalizeEmail(data.customer?.email) === normalizeEmail(order.email)
    && /^CUS_[A-Za-z0-9]+$/.test(data.customer?.customer_code || "")
    && Number.isFinite(Date.parse(data.paid_at))
    // Transaction responses can omit a plan or return its numeric ID.
    // An explicit plan code, when supplied, must match the initialized order.
    && (!(typeof data.plan === "string" && data.plan.startsWith("PLN_")) || data.plan === order.plan_code)
    && (!data.plan?.plan_code || data.plan.plan_code === order.plan_code);
}
// Match Paystack's documented monthly billing rule for dates 29–31.
function nextMonth(paidAt) {
  const d = new Date(paidAt);
  d.setUTCDate(Math.min(d.getUTCDate(), 28));
  d.setUTCMonth(d.getUTCMonth() + 1);
  return d.toISOString();
}
function recordPaid(reference, userId, data, cancelled, isInitial = false) {
  const until = nextMonth(data.paid_at);
  transaction(() => {
    const inserted = db.prepare("INSERT INTO paystack_receipts (reference,user_id,amount_minor,currency,paid_at) VALUES (?,?,?,?,?) ON CONFLICT(reference) DO NOTHING")
      .run(reference, userId, Number(data.amount), data.currency, new Date(data.paid_at).toISOString());
    if (!inserted.changes) return;
    if (isInitial) {
      db.prepare("UPDATE paystack_orders SET state='paid', customer_code=?, checkout_url=NULL WHERE reference=?")
        .run(data.customer.customer_code, reference);
      // The initial payment has already been checked against active legacy PayFast membership.
      db.prepare("UPDATE users SET payfast_token=NULL WHERE id=?").run(userId);
    }
    // A signed cancellation cannot be undone by a late payment confirmation.
    db.prepare("UPDATE users SET premium_until=CASE WHEN premium_until IS NULL OR premium_until < ? THEN ? ELSE premium_until END, subscription_status=? WHERE id=?")
      .run(until, until, cancelled ? "cancelled" : "active", userId);
    db.prepare("DELETE FROM cart_items WHERE user_id=?").run(userId);
  });
}
async function verifyInitial(reference, userId) {
  if (!validReference(reference)) throw new PaymentError("Invalid payment reference.", 400);
  const order = orderFor(reference);
  if (!order || order.user_id !== userId) throw new PaymentError("Payment not found.", 404);
  if (order.domain !== ps.mode || order.plan_code !== ps.planCode) throw new PaymentError("Payment configuration does not match.", 409);
  if (order.state === "paid") return { status: "paid" };
  const data = await request("/transaction/verify/" + encodeURIComponent(reference));
  if (["failed", "abandoned", "reversed"].includes(data?.status) && data.reference === reference && data.domain === order.domain) {
    db.prepare("UPDATE paystack_orders SET state='failed', checkout_url=NULL WHERE reference=? AND state!='paid'").run(reference);
    return { status: "failed" };
  }
  if (data?.status !== "success") return { status: "pending" };
  if (!matchesTransaction(data, order)) throw new PaymentError("Payment details do not match the order. Contact support.", 409);
  const sub = db.prepare("SELECT * FROM paystack_subscriptions WHERE order_reference=?").get(reference);
  if (sub && sub.customer_code !== data.customer.customer_code) throw new PaymentError("Subscription customer mismatch. Contact support.", 409);
  const user = db.prepare("SELECT * FROM users WHERE id=?").get(userId);
  if (!user) throw new PaymentError("Account is unavailable.", 409);
  if (user.payfast_token && user.subscription_status === "active") throw new PaymentError("Existing membership conflict. Contact support.", 409);
  recordPaid(reference, userId, data, !!sub?.cancelled, true);
  return { status: "paid" };
}
async function initialize(user) {
  if (!configured()) throw new PaymentError("Paystack checkout is not configured.", 503);
  const existing = pendingFor(user.id);
  if (existing) {
    if (existing.domain !== ps.mode || existing.plan_code !== ps.planCode)
      throw new PaymentError("An earlier checkout must be reconciled before starting a new one.", 409);
    const result = await verifyInitial(existing.reference, user.id);
    if (result.status === "paid") return { provider: "paystack", paid: true };
    if (result.status === "pending") {
      if (validCheckoutUrl(existing.checkout_url)) return { provider: "paystack", authorization_url: existing.checkout_url };
      throw new PaymentError("A checkout is awaiting confirmation. Contact support if it does not resolve.", 409);
    }
  }
  if (activeSubscription(user.id)) throw new PaymentError("Manage the existing subscription first.", 409);
  // A plan overrides the supplied transaction price: fetch and verify it before every new checkout.
  const plan = await request("/plan/" + encodeURIComponent(ps.planCode));
  if (!isPlan(plan)) throw new PaymentError("The configured Paystack plan must be R99 ZAR, monthly, with no invoice limit.", 409);
  const fresh = db.prepare("SELECT * FROM users WHERE id=?").get(user.id);
  if (!fresh || fresh.subscription_status === "active" || (fresh.premium_until && new Date(fresh.premium_until) > new Date()) || activeSubscription(user.id))
    throw new PaymentError("An existing membership must be managed first.", 409);
  const reference = "r2s-" + crypto.randomUUID();
  try {
    db.prepare("INSERT INTO paystack_orders (reference,user_id,email,plan_code,domain,amount_minor,currency,state,created_at) VALUES (?,?,?,?,?,?,?,'initializing',?)")
      .run(reference,user.id,user.email,ps.planCode,ps.mode,PREMIUM.price_minor,PREMIUM.currency,now());
  } catch { throw new PaymentError("A checkout is already in progress.", 409); }
  // If initialization times out, keep the record: retrying blindly could create another subscription.
  const data = await request("/transaction/initialize", "POST", {
    email: user.email, amount: String(PREMIUM.price_minor), currency: PREMIUM.currency,
    reference, plan: ps.planCode, channels: ["card"],
    callback_url: config.siteUrl + "/payment-result.html",
  });
  if (data?.reference !== reference || !validCheckoutUrl(data.authorization_url))
    throw new PaymentError("Invalid checkout response. Contact support.");
  db.prepare("UPDATE paystack_orders SET state='pending', checkout_url=? WHERE reference=? AND state='initializing'")
    .run(data.authorization_url,reference);
  return { provider: "paystack", authorization_url: data.authorization_url };
}
function signatureValid(raw, header) {
  if (!credentialsReady() || !Buffer.isBuffer(raw) || typeof header !== "string" || !/^[a-f0-9]{128}$/i.test(header)) return false;
  const expected = crypto.createHmac("sha512",ps.secretKey).update(raw).digest();
  return crypto.timingSafeEqual(expected,Buffer.from(header,"hex"));
}
function bindSubscription(data) {
  if (data.domain !== ps.mode || data.plan?.plan_code !== ps.planCode
    || Number(data.amount) !== PREMIUM.price_minor || data.plan.currency !== PREMIUM.currency
    || !/^SUB_[A-Za-z0-9]+$/.test(data.subscription_code || "")
    || !/^CUS_[A-Za-z0-9]+$/.test(data.customer?.customer_code || "") || !data.email_token) return;
  const old = db.prepare("SELECT * FROM paystack_subscriptions WHERE code=?").get(data.subscription_code);
  if (old) return; // replay safe, and never undo a cancellation
  const order = db.prepare("SELECT * FROM paystack_orders WHERE email=? COLLATE NOCASE AND domain=? AND plan_code=? AND state IN ('initializing','pending','paid') AND user_id IS NOT NULL ORDER BY created_at DESC LIMIT 1")
    .get(data.customer.email,ps.mode,ps.planCode);
  if (!order || (order.customer_code && order.customer_code !== data.customer.customer_code)) return;
  const existing = activeSubscription(order.user_id);
  if (existing && existing.code !== data.subscription_code) throw new PaymentError("Duplicate subscription; manual reconciliation needed.");
  // Only bind codes received from a signed provider event for our dedicated plan and pending/paid account.
  db.prepare("INSERT INTO paystack_subscriptions (code,user_id,domain,plan_code,customer_code,email_token,order_reference) VALUES (?,?,?,?,?,?,?)")
    .run(data.subscription_code,order.user_id,ps.mode,ps.planCode,data.customer.customer_code,data.email_token,order.reference);
}
function stopRenewing(data) {
  if (data.domain !== ps.mode || !data.subscription_code) return;
  const sub = db.prepare("SELECT * FROM paystack_subscriptions WHERE code=? AND domain=?").get(data.subscription_code,ps.mode);
  if (!sub) return;
  transaction(() => {
    db.prepare("UPDATE paystack_subscriptions SET cancelled=1 WHERE code=?").run(sub.code);
    db.prepare("UPDATE users SET subscription_status='cancelled' WHERE id=? AND NOT EXISTS(SELECT 1 FROM paystack_subscriptions WHERE user_id=? AND cancelled=0)").run(sub.user_id,sub.user_id);
  });
}
async function renew(data) {
  if (data.domain !== ps.mode || data.paid !== true || data.status !== "success" || !data.transaction?.reference) return;
  const sub = db.prepare("SELECT * FROM paystack_subscriptions WHERE code=? AND domain=?").get(data.subscription?.subscription_code || "",ps.mode);
  if (!sub) {
    // An invoice for a known checkout may have arrived before the subscription.create event.
    const known = db.prepare("SELECT 1 FROM paystack_orders WHERE email=? COLLATE NOCASE AND domain=? AND plan_code=? AND state='paid' AND user_id IS NOT NULL").get(data.customer?.email || "",ps.mode,ps.planCode);
    if (known) throw new PaymentError("Subscription confirmation pending.");
    return;
  }
  const reference = data.transaction.reference;
  if (!validReference(reference) || db.prepare("SELECT 1 FROM paystack_receipts WHERE reference=?").get(reference)) return;
  const order = orderFor(sub.order_reference);
  if (!order || order.state !== "paid") throw new PaymentError("First payment confirmation is pending.");
  const verified = await request("/transaction/verify/" + encodeURIComponent(reference));
  if (!matchesTransaction(verified,{...order,reference}) || verified.customer.customer_code !== sub.customer_code)
    throw new PaymentError("Renewal did not match subscription.");
  // Prevent an old subscription event from altering the status of a newer membership.
  const current = activeSubscription(sub.user_id);
  if (current && current.code !== sub.code) throw new PaymentError("Renewal for superseded membership needs reconciliation.");
  recordPaid(reference,sub.user_id,verified,!!sub.cancelled);
}
async function handleEvent(event) {
  const data = event?.data || {};
  if (event?.event === "charge.success") {
    const order = validReference(data.reference) && orderFor(data.reference);
    if (order?.user_id && order.domain === ps.mode) await verifyInitial(order.reference,order.user_id);
  } else if (event?.event === "subscription.create") bindSubscription(data);
  else if (event?.event === "invoice.update") await renew(data);
  else if (["subscription.not_renew","subscription.disable"].includes(event?.event)) stopRenewing(data);
}
async function cancel(userId) {
  const sub = activeSubscription(userId);
  if (!sub || sub.domain !== ps.mode || sub.plan_code !== ps.planCode)
    throw new PaymentError("Subscription details are still being confirmed. Contact support.", 409);
  await request("/subscription/disable","POST",{ code: sub.code, token: sub.email_token });
  stopRenewing({domain:sub.domain,subscription_code:sub.code});
  return true;
}
module.exports = { configured, credentialsReady, initialize, verifyInitial, signatureValid, handleEvent, cancel, pendingFor, activeSubscription, hasPaidOrder, PaymentError };
