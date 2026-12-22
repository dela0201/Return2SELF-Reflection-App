// Shared helpers for every page. Talks to the app's own server under /api.
(function () {
  "use strict";

  /** Calls the server. Every request carries X-R2S, which other websites cannot send. */
  async function api(path, options) {
    const opts = Object.assign({ method: "GET" }, options || {});
    const headers = { "X-R2S": "1" };
    if (opts.body !== undefined) headers["Content-Type"] = "application/json";
    const res = await fetch("/api" + path, {
      method: opts.method,
      headers,
      credentials: "same-origin",
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && !opts.allow401) {
      location.replace("signin.html");
      return new Promise(() => {}); // stop the page here
    }
    if (!res.ok) {
      const err = new Error(data.error || "Something went wrong. Please try again.");
      err.status = res.status;
      throw err;
    }
    return data;
  }

  /** Builds an element safely. Text is always set with textContent, never as HTML. */
  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === "class") node.className = v;
      else if (k === "text") node.textContent = v;
      else if (k === "style") node.setAttribute("style", v);
      else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v === true ? "" : String(v));
    }
    for (const c of children.flat()) {
      if (c === null || c === undefined || c === false) continue;
      node.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return node;
  }

  const params = () => new URLSearchParams(location.search);

  /** The signed-in user's profile; sends signed-out visitors to the sign-in page. */
  const requireUser = () => api("/me");

  function formatDate(iso) {
    return new Date(iso).toLocaleDateString("en-ZA", { day: "numeric", month: "long", year: "numeric" });
  }

  const NAV = [
    { href: "today.html", label: "Today", icon: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>' },
    { href: "journey.html", label: "Journey", icon: '<path d="M4 20c4 0 4-6 8-6s4 6 8 6"/><circle cx="12" cy="6" r="3"/>' },
    { href: "journal.html", label: "Journal", icon: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M9 9h6M9 13h6"/>' },
    { href: "cart.html", label: "Shopping Cart", icon: '<path d="M2 3h3l2.5 12h11l2.5-8H6"/><circle cx="9" cy="20" r="1"/><circle cx="18" cy="20" r="1"/>' },
    { href: "settings.html", label: "Settings", icon: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>' },
  ];

  /** Adds the bottom navigation. The icons are fixed markup written here, never user text. */
  function renderNav(cartCount) {
    const current = location.pathname.split("/").pop() || "index.html";
    const nav = el("nav", { class: "nav no-print", "aria-label": "Main" });
    for (const item of NAV) {
      const a = el("a", { href: item.href, "aria-current": current === item.href || current + ".html" === item.href ? "page" : null });
      a.innerHTML =
        '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        item.icon + "</svg>";
      a.append(el("span", { class: "nav-label", text: item.label }));
      if (item.href === "cart.html") {
        a.append(el("span", { class: "nav-cart-count", id: "nav-cart-count", hidden: true, "aria-hidden": "true" }));
      }
      nav.append(a);
    }
    document.body.append(nav);
    if (typeof cartCount === "number") updateCartBadge(cartCount);
    else api("/cart", { allow401: true }).then(cart => updateCartBadge(cart.count)).catch(() => {});
  }

  function updateCartBadge(count) {
    const badge = document.getElementById("nav-cart-count");
    if (!badge) return;
    badge.hidden = !count;
    badge.textContent = String(count || 0);
    badge.parentElement.setAttribute("aria-label", count ? `Shopping Cart, ${count} item` : "Shopping Cart");
  }

  /** Replaces the page's main content. */
  function render(...nodes) {
    const main = document.getElementById("app");
    main.replaceChildren(...nodes.flat(Infinity).filter((n) => n !== null && n !== undefined && n !== false));
    main.removeAttribute("aria-busy");
  }

  function showError(err) {
    console.error(err);
    render(el("p", { class: "error", role: "alert", text: "Something went wrong loading this page. Please refresh, or sign in again." }));
  }

  window.R2S = { api, el, params, requireUser, formatDate, renderNav, updateCartBadge, render, showError };
})();
