// Server-owned product catalog. A person can buy only one monthly membership.
const PREMIUM = Object.freeze({
  id: "premium-monthly",
  name: "Return2SELF Premium",
  description: "Full reflection journey, private journal and an ad-free experience.",
  price_minor: 9900,
  currency: "ZAR",
  interval: "month",
});
module.exports = { PREMIUM };
