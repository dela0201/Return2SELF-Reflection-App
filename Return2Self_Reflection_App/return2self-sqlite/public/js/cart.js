(async function () {
  "use strict";
  const { api, el, requireUser, renderNav, updateCartBadge, render, showError } = window.R2S;
  const money = (minor, currency = "ZAR") => new Intl.NumberFormat("en-ZA", {
    style: "currency", currency, currencyDisplay: "narrowSymbol",
  }).format(minor / 100);
  try {
    const me = await requireUser();
    let cart = await api("/cart");
    renderNav(cart.count);
    const title = () => el("h1", { class: "title", text: "Shopping Cart" });
    const error = el("p", { class: "error", role: "alert", hidden: true });
    const mark = () => el("img", { class: "cart-mark", src: "images/logo-mark.png", alt: "" });
    const planLink = () => el("a", { href: "premium.html", class: "btn btn-outline", text: "View plan details" });

    async function change(button, method, path, body) {
      button.disabled = true;
      error.hidden = true;
      try {
        cart = await api(path, { method, body });
        draw();
      } catch (err) {
        error.textContent = err.message;
        error.hidden = false;
        button.disabled = false;
      }
    }

    function draw() {
      updateCartBadge(cart.count);
      error.hidden = true;
      const product = cart.product;
      if (!cart.can_purchase) {
        return render(title(), el("div", { class: "card cart-empty" }, mark(),
          el("h2", { style: "font-size:18px", text: "You already have a membership" }),
          el("p", { class: "muted small", text: "Manage your existing Premium plan before starting a new one." }),
          el("a", { href: "premium.html", class: "btn btn-dark", text: "Manage membership" })
        ));
      }
      if (!cart.items.length) {
        const add = el("button", { type: "button", class: "btn btn-dark", text: "Add Premium to cart" });
        add.addEventListener("click", () => change(add, "POST", "/cart/items", { product_id: product.id }));
        return render(title(),
          el("div", { class: "card cart-empty" }, mark(),
            el("h2", { style: "font-size:18px", text: "Your cart is empty" }),
            el("p", { class: "muted small", text: "Continue your reflection journey with Premium." })
          ),
          el("section", { class: "card" },
            el("h2", { style: "font-size:18px", text: product.name }),
            el("p", { class: "small muted", text: product.description }),
            el("div", { class: "between" },
              el("span", { class: "cart-price", text: money(product.price_minor, product.currency) }),
              el("span", { class: "small muted", text: "per month" })
            ),
            add, planLink(), error
          )
        );
      }
      const item = cart.items[0];
      const remove = el("button", { type: "button", class: "btn-link danger", text: "Remove", "aria-label": "Remove Premium from cart" });
      const pay = el("button", {
        type: "button",
        class: "btn btn-dark cart-disabled",
        disabled: !cart.checkout_available,
        text: cart.checkout_available ? `Continue to ${cart.checkout_provider}` : "Checkout not available yet",
      });
      remove.addEventListener("click", () => change(remove, "DELETE", `/cart/items/${item.id}`));
      pay.addEventListener("click", async () => {
        pay.disabled = true;
        remove.disabled = true;
        error.hidden = true;
        pay.textContent = "Preparing secure checkout…";
        try {
          const checkout = await api("/premium/checkout", { method: "POST" });
          if (checkout.provider === "paystack") {
            if (checkout.paid) return location.assign("premium.html");
            const hosted = new URL(checkout.authorization_url);
            if (hosted.origin !== "https://checkout.paystack.com" || hosted.username || hosted.password)
              throw new Error("Unable to open the payment gateway.");
            location.assign(hosted.href);
            return;
          }
          const url = new URL(checkout.action);
          if (url.protocol !== "https:" || !["sandbox.payfast.co.za", "www.payfast.co.za"].includes(url.hostname))
            throw new Error("Unable to open the payment gateway.");
          const form = el("form", { method: "post", action: url.href, hidden: true },
            checkout.fields.map(([name, value]) => el("input", { type: "hidden", name, value })));
          document.body.append(form);
          form.submit();
        } catch (err) {
          error.textContent = err.message;
          error.hidden = false;
          pay.disabled = false;
          remove.disabled = false;
          pay.textContent = `Continue to ${cart.checkout_provider}`;
        }
      });

      render(title(),
        el("p", { class: "muted small", text: "Review your membership before checkout." }),
        el("section", { class: "card" },
          el("div", { class: "cart-item" }, mark(),
            el("div", { class: "stack-sm" },
              el("h2", { text: item.name }),
              el("p", { class: "muted small", text: item.description }),
              el("p", { class: "small", text: "Quantity: 1 membership" }),
              el("p", { class: "cart-price", text: money(item.price_minor, item.currency) + " / mo" }),
              remove
            )
          )
        ),
        el("section", { class: "card cart-summary" },
          el("h2", { text: "Order summary" }),
          el("div", { class: "row" }, el("span", { class: "muted", text: "Subtotal" }), el("strong", { text: money(cart.total_minor, cart.currency) })),
          el("div", { class: "row" }, el("strong", { text: "Total per month" }), el("span", { class: "cart-price", text: money(cart.total_minor, cart.currency) })),
          el("p", { class: "small muted", text: "Digital membership. No delivery required." }),
          el("p", { class: "small", text: "This plan renews monthly until cancelled. Manage your membership under Settings." }),
          el("p", { class: "small muted", text: "Account: " + me.email }),
          cart.checkout_test_mode ? el("p", { class: "notice", text: "Test checkout — no real payment is processed." }) : null,
          pay,
          el("p", { class: "cart-availability", text: cart.checkout_available
            ? "Card details are entered on the payment provider’s secure page."
            : "Your cart is saved. Online payments will be available once the payment gateway is connected." }),
          error
        ),
        planLink()
      );
    }
    draw();
  } catch (err) { showError(err); }
})();
