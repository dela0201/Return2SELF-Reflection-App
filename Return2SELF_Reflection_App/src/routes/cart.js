// Shopping cart API. All cart actions are scoped to the authenticated account.
const express = require("express");
const { db, now } = require("../db");
const { requireUser, isPremium } = require("../auth");
const { PREMIUM } = require("../catalog");

const router = express.Router();

function canPurchase(user) {
  // An expired but still active recurring subscription must be managed, not duplicated.
  return !isPremium(user) && user.subscription_status !== "active";
}

function cartFor(user) {
  const eligible = canPurchase(user);
  const selected = eligible && !!db.prepare(
    "SELECT 1 FROM cart_items WHERE user_id = ? AND product_id = ?"
  ).get(user.id, PREMIUM.id);
  // New checkout is deliberately unavailable in the payment-deferred release.
  return {
    product: PREMIUM,
    items: selected ? [{ ...PREMIUM, quantity: 1 }] : [],
    count: selected ? 1 : 0,
    total_minor: selected ? PREMIUM.price_minor : 0,
    currency: PREMIUM.currency,
    can_purchase: eligible,
    checkout_available: false,
    checkout_provider: null,
    checkout_test_mode: false,
  };
}

router.get("/cart", requireUser, (req, res) => res.json(cartFor(req.user)));
router.post("/cart/items", requireUser, (req, res) => {
  const body = req.body || {};
  if (body.product_id !== PREMIUM.id || Object.keys(body).some(k => k !== "product_id")) {
    return res.status(400).json({ error: "Select the available Premium membership." });
  }
  if (!canPurchase(req.user)) return res.status(409).json({ error: "You already have a membership. Manage it on the Premium page." });
  db.prepare("INSERT INTO cart_items (user_id, product_id, added_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO NOTHING")
    .run(req.user.id, PREMIUM.id, now());
  res.json(cartFor(req.user));
});
router.delete("/cart/items/:productId", requireUser, (req, res) => {
  if (req.params.productId !== PREMIUM.id) return res.status(404).json({ error: "Item not found." });
  db.prepare("DELETE FROM cart_items WHERE user_id = ? AND product_id = ?").run(req.user.id, PREMIUM.id);
  res.json(cartFor(req.user));
});
module.exports = router;
module.exports.canPurchase = canPurchase;
