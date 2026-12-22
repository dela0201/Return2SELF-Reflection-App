(async function () {
  const { api, el, requireUser, renderNav, render, showError } = window.R2S;
  try {
    await requireUser();
    renderNav();
    const { journey, weeks } = await api("/journey");

    const list = el("ul", { class: "list" },
      weeks.map((w) =>
        el("li", { class: "card" },
          el("div", { class: "between", style: "align-items: baseline" },
            el("strong", { text: `Week ${w.number}: ${w.title}` }),
            el("span", { class: "tiny", style: `font-weight: 700; white-space: nowrap; color: ${w.locked ? "var(--navy)" : "var(--muted)"}`, text: w.locked ? "Premium" : `${w.doneCount}/7` })
          ),
          w.scriptureRef ? el("span", { class: "week-ref", text: w.scriptureRef }) : null,
          el("div", { class: "days" },
            w.days.map((d) => {
              const cls = ["day", d.done && "done", d.isToday && "today", !d.open && "locked"].filter(Boolean).join(" ");
              const label = `Week ${w.number} day ${d.day}` + (d.done ? ", done" : d.isToday ? ", today" : !d.open ? ", premium" : "");
              const href = d.open ? `write.html?week=${w.number}&day=${d.day}` : "premium.html";
              return el("a", { href, class: cls, "aria-label": label, text: d.day });
            })
          )
        )
      )
    );

    render(
      el("h1", { class: "title", text: `${journey.title} · ${weeks.length} weeks` }),
      el("p", { class: "small muted", text: `${journey.description} One question a day. Tap a day to write or reread.` }),
      list
    );
  } catch (err) {
    showError(err);
  }
})();
