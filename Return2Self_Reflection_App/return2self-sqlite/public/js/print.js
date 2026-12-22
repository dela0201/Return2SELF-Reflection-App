(async function () {
  const { api, el, requireUser, formatDate, render, showError } = window.R2S;
  try {
    const me = await requireUser();
    const entries = (await api("/entries")).reverse();
    const printBtn = el("button", { type: "button", class: "btn btn-dark", style: "width: auto", text: "Print or save as PDF", onclick: () => window.print() });
    render(
      el("div", { class: "between no-print" }, el("a", { href: "settings.html", class: "btn-link", text: "← Settings" }), printBtn),
      el("h1", { class: "title", text: me.display_name ? `${me.display_name}’s journal` : "My journal" }),
      el("p", { class: "small muted", text: `Return2SELF · Rediscover · exported ${formatDate(new Date().toISOString())}` }),
      entries.length === 0 ? el("p", { class: "muted", text: "No reflections yet." }) : null,
      entries.map((e) =>
        el("article", { style: "border-top: 1px solid var(--line); padding-top: 16px; display: flex; flex-direction: column; gap: 8px; break-inside: avoid" },
          el("span", { class: "tiny muted", text: `${e.week_number ? `Week ${e.week_number}, Day ${e.day_number}` : "Premium week"} · ${formatDate(e.created_at)}` }),
          el("h2", { style: "font-size: 18px", text: e.question || "Question available with Premium" }),
          el("p", { style: "white-space: pre-wrap", text: e.body })
        )
      )
    );
  } catch (err) {
    showError(err);
  }
})();
