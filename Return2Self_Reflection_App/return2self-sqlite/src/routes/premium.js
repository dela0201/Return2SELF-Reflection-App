// Premium subscription through PayFast.
const express = require("express");
const { db, id, now } = require("../db");
const { requireUser, rateLimit } = require("../auth");
const payfast = require("../payfast");
const paystack = require("../paystack");
const config = require("../config");
const { PREMIUM } = require("../catalog");
const { canPurchase } = require("./cart");

const router = express.Router();

router.post("/premium/checkout", requireUser, rateLimit({ windowMs: 60_000, max: 5 }), async (req, res) => {
  if (!canPurchase(req.user)) return res.status(409).json({ error: "You already have a membership. Manage it on the Premium page." });
  if (!db.prepare("SELECT 1 FROM cart_items WHERE user_id = ? AND product_id = ?").get(req.user.id, PREMIUM.id))
    return res.status(400).json({ error: "Add Premium to your shopping cart first." });
  if (config.checkoutProvider === "paystack") {
    try { return res.json(await paystack.initialize(req.user)); }
    catch (err) { return res.status(err instanceof paystack.PaymentError ? err.status : 502).json({ error: err instanceof paystack.PaymentError ? err.message : "Unable to start checkout. Try again or contact support." }); }
  }
  if (paystack.pendingFor(req.user.id) || paystack.activeSubscription(req.user.id) || paystack.hasPaidOrder(req.user.id))
    return res.status(409).json({ error: "An existing Paystack checkout must be resolved first." });
  if (config.checkoutProvider !== "payfast" || !payfast.configured())
    return res.status(503).json({ error: "Online checkout has not been enabled yet." });
  // The payment amount comes from the server catalog, not the request.
  res.json(payfast.buildCheckout(req.user));
});

router.post("/premium/cancel", requireUser, async (req, res) => {
  const u = req.user;
  if (paystack.activeSubscription(u.id) || (u.subscription_status === "active" && !u.payfast_token)) {
    try { await paystack.cancel(u.id); return res.json({ok:true}); }
    catch (err) { return res.status(err instanceof paystack.PaymentError ? err.status : 502).json({error:err instanceof paystack.PaymentError ? err.message : "Unable to cancel subscription."}); }
  }
  if (!u.payfast_token || u.subscription_status !== "active") return res.status(400).json({ error: "No active subscription was found." });
  const ok = payfast.configured() && (await payfast.cancelSubscription(u.payfast_token).catch(() => false));
  if (!ok) return res.status(502).json({ error: "PayFast could not cancel the subscription right now. Please try again in a few minutes." });
  // Premium stays open until premium_until (the end of the paid month).
  db.prepare("UPDATE users SET subscription_status = 'cancelled' WHERE id = ?").run(u.id);
  res.json({ ok: true });
});

// PayFast Instant Transaction Notification: nothing changes until it is verified with PayFast.
router.post("/payfast/itn", express.text({ type: "application/x-www-form-urlencoded", limit: "20kb" }), async (req, res) => {
  if (!payfast.configured()) return res.status(503).send("not configured");
  let result;
  try {
    result = await payfast.verifyItn(String(req.body || ""));
  } catch (err) {
    console.error("PayFast ITN check failed:", err.message);
    return res.status(500).send("error");
  }
  if (!result.ok) {
    console.warn("PayFast ITN rejected:", result.reason);
    return res.status(400).send("invalid");
  }
  const d = result.data;
  const user = d.custom_str1 ? db.prepare("SELECT id FROM users WHERE id = ?").get(d.custom_str1) : null;
  const status = d.payment_status || "UNKNOWN";
  db.prepare("INSERT INTO payments (id, user_id, pf_payment_id, m_payment_id, payment_status, amount_gross, token, received_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .run(id(), user ? user.id : null, d.pf_payment_id || null, d.m_payment_id || null, status, d.amount_gross ? Number(d.amount_gross) : null, d.token || null, now());

  // Legacy callbacks cannot override a current Paystack membership.
  if (user && (paystack.activeSubscription(user.id) || paystack.pendingFor(user.id) || paystack.hasPaidOrder(user.id))) return res.send("ok");
  if (user && status === "COMPLETE" && Math.abs(Number(d.amount_gross) - Number(payfast.PRICE)) < 0.01) {
    const until = new Date();
    until.setMonth(until.getMonth() + 1);
    until.setDate(until.getDate() + 3); // grace period for the next renewal to arrive
    db.prepare("UPDATE users SET premium_until = ?, payfast_token = ?, subscription_status = 'active' WHERE id = ?")
      .run(until.toISOString(), d.token || null, user.id);
    db.prepare("DELETE FROM cart_items WHERE user_id = ?").run(user.id);
  } else if (user && status === "CANCELLED") {
    db.prepare("UPDATE users SET subscription_status = 'cancelled' WHERE id = ?").run(user.id);
  }
  res.send("ok");
});

router.post("/paystack/verify", requireUser, rateLimit({windowMs:60_000,max:15}), async (req,res) => {
  try { res.json(await paystack.verifyInitial(req.body?.reference,req.user.id)); }
  catch (err) { res.status(err instanceof paystack.PaymentError ? err.status : 502).json({error:err instanceof paystack.PaymentError ? err.message : "Could not confirm payment. Please try again."}); }
});

module.exports = router;
