(function () {
  const { api } = window.R2S;
  const form = document.getElementById("signup-form");
  const errorEl = document.getElementById("error");
  const button = form.querySelector('button[type="submit"]');

  function fail(message) {
    errorEl.textContent = message;
    errorEl.hidden = false;
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    errorEl.hidden = true;
    const f = new FormData(form);
    const body = {
      name: String(f.get("name") || "").trim(),
      email: String(f.get("email") || "").trim().toLowerCase(),
      password: String(f.get("password") || ""),
      confirmed_18_plus: f.get("confirmed_18_plus") === "on",
      consent_terms: f.get("consent_terms") === "on",
      consent_store: f.get("consent_store") === "on",
      consent_marketing: f.get("consent_marketing") === "on",
    };
    // Quick checks here; the server checks everything again.
    if (!body.name) return fail("Please add a first name or nickname.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)) return fail("Please enter a valid email address.");
    if (body.password.length < 10) return fail("Your password needs at least 10 characters.");
    if (!body.confirmed_18_plus) return fail("The pilot is open to people aged 18 and over.");
    if (!body.consent_terms || !body.consent_store) return fail("Both required consents are needed so we can keep your private journal.");

    button.disabled = true;
    button.textContent = "Creating account…";
    try {
      await api("/auth/signup", { method: "POST", body });
      location.replace("today.html");
    } catch (err) {
      fail(err.message);
      button.disabled = false;
      button.textContent = "Create account";
    }
  });
})();
