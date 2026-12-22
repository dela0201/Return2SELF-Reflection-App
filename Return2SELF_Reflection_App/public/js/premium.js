(async function () {
  const { api, el, params, requireUser, formatDate, render, showError } = window.R2S;
  const messages = {
    success: "The payment provider is confirming your payment. Premium opens only after the server verifies it. Refresh this page to check.",
    cancelled: "Payment was cancelled. You have not been charged.",
    "cancelled-sub": "Your subscription is cancelled. Premium stays open until the end of your paid month.",
  };
  try {
    const me = await requireUser();
    const status = params().get("status");
    const notice = status && messages[status] ? el("p", { class: "notice", role: "status", text: messages[status] }) : null;
    const back = el("a", { href: "today.html", class: "btn-link", text: "← Back" });

    if (me.premium || me.subscription_status === "active") {
      const cancelled = me.subscription_status === "cancelled";
      let cancelArea = null;
      if (me.subscription_status === "active") {
        const errorEl = el("p", { class: "error", role: "alert", hidden: true });
        const ask = el("button", { type: "button", class: "btn btn-outline", text: "Cancel subscription" });
        const confirmBtn = el("button", { type: "button", class: "btn btn-danger", text: "Cancel" });
        const box = el("div", { class: "card", style: "border-color: var(--red-text)", hidden: true },
          el("strong", { text: "Cancel your R99 monthly subscription?" }),
          el("span", { class: "small muted", text: "Premium stays active until the end of the month you have paid for. Your journal is not deleted." }),
          errorEl,
          el("div", { style: "display: flex; gap: 10px" },
            el("button", { type: "button", class: "btn btn-outline", text: "Keep Premium", onclick: () => { box.hidden = true; ask.hidden = false; } }),
            confirmBtn
          )
        );
        ask.addEventListener("click", () => { ask.hidden = true; box.hidden = false; });
        confirmBtn.addEventListener("click", async () => {
          confirmBtn.disabled = true;
          confirmBtn.textContent = "Cancelling…";
          try {
            await api("/premium/cancel", { method: "POST" });
            location.replace("premium.html?status=cancelled-sub");
          } catch (err) {
            confirmBtn.disabled = false;
            confirmBtn.textContent = "Cancel";
            errorEl.textContent = err.message;
            errorEl.hidden = false;
          }
        });
        cancelArea = el("div", { class: "stack-sm" }, ask, box);
      }
      return render(back, notice,
        el("h1", { class: "title", text: me.premium ? "You are a premium member" : "Manage your subscription" }),
        el("p", { class: "muted", text: cancelled
          ? `Your subscription is cancelled. Premium stays open until ${formatDate(me.premium_until)}.`
          : me.premium
            ? `R99 per month, renews monthly. Paid up to ${formatDate(me.premium_until)}.`
            : "Your subscription is still active but your paid access has expired. Manage it here or contact support." }),
        cancelArea,
        el("p", { class: "tiny muted", text: "Cancelling never deletes your journal." })
      );
    }

    const row = (label, free, prem) => el("tr", {}, el("td", { text: label }), el("td", { text: free }), el("td", { class: "col-premium", text: prem }));
    const table = el("table", { class: "compare" },
      el("thead", {}, el("tr", {}, el("th", { scope: "col" }, el("span", { class: "sr-only", text: "Feature" })), el("th", { scope: "col", text: "Free" }), el("th", { scope: "col", class: "col-premium", text: "Premium" }))),
      el("tbody", {},
        row("Rediscover weeks 1–2", "Yes", "Yes"),
        row("Weeks 3–13 and future journeys", "No", "Yes"),
        row("Private journal and export", "Yes", "Yes"),
        row("BBOpEx promotions", "Shown", "None")
      )
    );
    const errorEl = el("p", { class: "error", role: "alert", hidden: true });
    const cart = await api("/cart");
    const payBtn = el("button", { type: "button", class: "btn btn-dark", text: cart.count ? "View shopping cart" : "Add to shopping cart" });
    payBtn.addEventListener("click", async () => {
      payBtn.disabled = true;
      errorEl.hidden = true;
      try {
        if (!cart.count) await api("/cart/items", { method: "POST", body: { product_id: cart.product.id } });
        location.assign("cart.html");
      } catch (err) {
        payBtn.disabled = false;
        errorEl.textContent = err.message;
        errorEl.hidden = false;
      }
    });

    render(back, notice,
      el("h1", { class: "title", text: "Continue the full journey" }),
      table,
      el("p", {}, el("span", { style: "font-size: 32px; font-weight: 800; font-family: var(--font-head)", text: new Intl.NumberFormat("en-ZA", { style: "currency", currency: cart.product.currency, currencyDisplay: "narrowSymbol" }).format(cart.product.price_minor / 100) }), " ", el("span", { class: "muted", text: "per month" })),
      el("p", { class: "small muted", text: "Planned monthly Premium membership. You can add it to your shopping cart now; online purchases will be available in a future release. No payment is taken." }),
      errorEl,
      payBtn,
      el("p", { class: "tiny muted", text: "Return2SELF never sees or stores your card details." })
    );
  } catch (err) {
    showError(err);
  }
})();
