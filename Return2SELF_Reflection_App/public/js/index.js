(async function () {
  const { api, params } = window.R2S;
  if (params().get("deleted")) document.getElementById("deleted").hidden = false;
  try {
    await api("/me", { allow401: true });
    location.replace("today.html"); // already signed in
  } catch {
    /* signed out: stay on the welcome page */
  }
})();
