(async function () {
  const { api, el, params, requireUser, renderNav, render, showError } = window.R2S;
  try {
    const me = await requireUser();
    renderNav();
    const { journey, today, doneCount, totalDays, nextLockedWeek, promotion } = await api("/journey");
    const pct = totalDays ? Math.round((doneCount / totalDays) * 100) : 0;

    const header = el("div", { class: "between" },
      el("div", {}, el("p", { class: "small muted", text: "Welcome back," }), el("h1", { class: "title", text: me.display_name || "friend" })),
      el("span", { class: me.premium ? "badge premium" : "badge", text: me.premium ? "Premium" : "Free" })
    );

    const saved = params().get("saved") ? el("p", { class: "notice", role: "status", text: "Saved. Only you can see this reflection." }) : null;

    const progress = el("section", { class: "card", "aria-label": "Journey progress" },
      el("div", { class: "between small" }, el("strong", { text: journey.title + " journey" }), el("span", { class: "muted", text: `${doneCount} of ${totalDays} days` })),
      el("div", { class: "bar", role: "progressbar", "aria-valuenow": pct, "aria-valuemin": 0, "aria-valuemax": 100, "aria-label": "Journey progress" }, el("span", { style: `width: ${pct}%` })),
      today ? el("span", { class: "tiny muted", text: `Week ${today.week}: ${today.weekTitle}${today.weekRef ? " · " + today.weekRef : ""}` }) : null
    );

    let main;
    if (today) {
      const p = today.prompt;
      main = el("section", { class: "card-navy" },
        el("span", { class: "eyebrow", text: `Today · Week ${today.week}, Day ${today.day}` }),
        el("p", { class: "serif-q", text: p.question }),
        p.scripture
          ? el("p", { class: "verse" }, `“${p.scripture}” `, el("span", { class: "verse-ref", text: p.scripture_ref }))
          : today.weekRef ? el("p", { class: "verse", style: "font-style: normal", text: `This week’s Scripture: ${today.weekRef}` }) : null,
        el("a", { href: `write.html?week=${today.week}&day=${today.day}`, class: "btn btn-primary", text: "Start writing · about 5 min" })
      );
    } else if (nextLockedWeek) {
      main = el("section", { class: "card-navy" },
        el("span", { class: "eyebrow", text: "Free weeks complete" }),
        el("p", { class: "serif-q", text: "You have finished the free part of the journey. Well done." }),
        el("p", { style: "color: #dfe5f2", text: `Week ${nextLockedWeek.number}, “${nextLockedWeek.title}”, continues with Premium.` }),
        el("a", { href: "premium.html", class: "btn btn-primary", text: "See Premium" })
      );
    } else {
      main = el("section", { class: "card-navy" },
        el("span", { class: "eyebrow", text: "Journey complete" }),
        el("p", { class: "serif-q", text: `You have completed every day of ${journey.title}.` }),
        el("a", { href: "journal.html", class: "btn btn-primary", text: "Read your journal" })
      );
    }

    // Same promotion for every free user; never based on what anyone writes.
    const promo = promotion
      ? el("aside", { class: "card", "aria-label": "Promotion" },
          el("span", { class: "promo-label", text: `${promotion.label} · Promotion` }),
          el("strong", { text: promotion.title }),
          promotion.body ? el("span", { class: "small muted", text: promotion.body }) : null,
          el("div", { class: "between" },
            promotion.link_url && /^https:\/\//.test(promotion.link_url)
              ? el("a", { href: promotion.link_url, target: "_blank", rel: "noopener noreferrer", class: "btn-link", text: "Learn more" })
              : el("span"),
            el("a", { href: "premium.html", class: "btn-link tiny", style: "color: var(--muted)", text: "Go ad-free" })
          ))
      : null;

    const logo = el("img", { class: "logo-mark small", src: "images/logo-mark.png", alt: "Return2SELF", width: 640, height: 191 });
    render(logo, header, saved, progress, main, promo);
  } catch (err) {
    showError(err);
  }
})();
