(async function () {
  const { api } = window.R2S;
  const form = document.getElementById("password-form");
  const errorEl = document.getElementById("pw-error");
  const button = form.querySelector('button[type="submit"]');

  try {
    await api("/me", { allow401: true });
    return location.replace("today.html"); // already signed in
  } catch {
    /* signed out */
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    errorEl.hidden = true;
    const email = form.email.value.trim().toLowerCase();
    const password = form.password.value;
    if (!email || !password) {
      errorEl.textContent = "Enter your email and password.";
      errorEl.hidden = false;
      return;
    }
    button.disabled = true;
    button.textContent = "Signing in…";
    try {
      await api("/auth/signin", { method: "POST", body: { email, password }, allow401: true });
      location.replace("today.html");
    } catch (err) {
      errorEl.textContent = err.message;
      errorEl.hidden = false;
      button.disabled = false;
      button.textContent = "Sign in";
    }
  });
})();
