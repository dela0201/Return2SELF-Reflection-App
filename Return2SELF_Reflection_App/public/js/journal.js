(async function () {
  const { api, el, params, requireUser, renderNav, render, showError, formatDate } = window.R2S;
  try {
    await requireUser();
    renderNav();
    const entries = await api("/entries");

    const intro = el("p", { class: "small muted", text: `${entries.length} ${entries.length === 1 ? "reflection" : "reflections"}. Private to you, and yours to export or delete at any time.` });
    const deleted = params().get("deleted") ? el("p", { class: "notice", role: "status", text: "Entry deleted." }) : null;

    let content;
    if (entries.length === 0) {
      content = el("div", { class: "card", style: "border-style: dashed" },
        el("p", { class: "muted", text: "Your reflections will appear here once you save your first one." }),
        el("a", { href: "today.html", class: "btn-link", text: "Go to today’s question" })
      );
    } else {
      content = el("ul", { class: "list" },
        entries.map((e) => {
          const excerpt = e.body.length > 140 ? e.body.slice(0, 140) + "…" : e.body;
          const inner = [
            el("span", { class: "tiny", style: "font-weight: 700; color: var(--green-dark); text-transform: uppercase; letter-spacing: 1px", text: `${e.week_number ? `Week ${e.week_number} · Day ${e.day_number}` : "Premium week"} · ${formatDate(e.created_at)}` }),
            el("strong", { style: "font-family: var(--font-head)", text: e.question || "Question available with Premium" }),
            el("span", { class: "small muted", style: "white-space: pre-line", text: excerpt }),
          ];
          return el("li", {},
            e.week_number
              ? el("a", { href: `write.html?week=${e.week_number}&day=${e.day_number}`, class: "card card-link" }, inner)
              : el("div", { class: "card" }, inner)
          );
        })
      );
    }

    render(el("h1", { class: "title", text: "My journal" }), intro, deleted, content);
  } catch (err) {
    showError(err);
  }
})();
