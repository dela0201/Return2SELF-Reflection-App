// Staff content editor: week titles, daily questions and promotions.
// Staff can never see anyone's journal from here.
(async function () {
  const { api, el, render, showError } = window.R2S;

  function field(label, value, opts) {
    const o = opts || {};
    const input = o.multiline
      ? el("textarea", { class: "input", rows: o.rows || 2, maxlength: o.max || 500, style: "min-height: 0; resize: vertical" })
      : el("input", { class: "input", maxlength: o.max || 500, placeholder: o.placeholder || "" });
    input.value = value || "";
    const wrap = el("label", { class: "field" }, el("span", { class: "small", style: "font-weight: 700", text: label }), input);
    return { wrap, input };
  }

  function checkbox(label, checked) {
    const input = el("input", { type: "checkbox", style: "width: 20px; height: 20px; accent-color: var(--green-dark)" });
    input.checked = !!checked;
    return { wrap: el("label", { class: "check" }, input, el("span", { text: label })), input };
  }

  function saveButton(onSave) {
    const status = el("span", { class: "tiny muted", role: "status" });
    const btn = el("button", { type: "button", class: "btn btn-dark", style: "width: auto; min-height: 44px; font-size: 15px", text: "Save" });
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      status.textContent = "Saving…";
      try {
        await onSave();
        status.textContent = "Saved";
      } catch (err) {
        status.textContent = err.message;
      }
      btn.disabled = false;
    });
    return el("div", { style: "display: flex; gap: 12px; align-items: center" }, btn, status);
  }

  try {
    const me = await api("/me");
    if (!me.is_admin) {
      return render(el("p", { class: "error", text: "This page is for Return2SELF staff only." }), el("a", { href: "today.html", class: "btn-link", text: "← Back to the app" }));
    }
    const data = await api("/admin/content");

    // ---- Weeks and questions
    const weekSections = data.weeks.map((w) => {
      const title = field("Week title", w.title, { max: 120 });
      const ref = field("This week’s Scripture reference, e.g. Psalm 139:13–16", w.scripture_ref, { max: 80 });
      const free = checkbox("Free week (open without Premium)", w.is_free);
      const prompts = w.prompts.map((p) => {
        const q = field(`Day ${p.day_number}: question`, p.question, { multiline: true, rows: 2 });
        const t = field("Supporting thought (optional)", p.thought, { multiline: true, rows: 2 });
        const s = field("Scripture or excerpt (optional)", p.scripture, { multiline: true, rows: 2 });
        const r = field("Reference, e.g. Psalm 139:14 (KJV)", p.scripture_ref, { max: 80 });
        return el("div", { class: "card", style: "background: var(--ground)" }, q.wrap, t.wrap, s.wrap, r.wrap,
          saveButton(() => api(`/admin/prompts/${p.id}`, { method: "PUT", body: { question: q.input.value, thought: t.input.value, scripture: s.input.value, scripture_ref: r.input.value } })));
      });
      return el("details", { class: "card" },
        el("summary", { style: "cursor: pointer; font-weight: 700", text: `Week ${w.week_number}: ${w.title}${w.scripture_ref ? " · " + w.scripture_ref : ""}${w.is_free ? " (free)" : ""}` }),
        el("div", { class: "stack-sm", style: "margin-top: 12px" },
          title.wrap, ref.wrap, free.wrap,
          saveButton(() => api(`/admin/weeks/${w.id}`, { method: "PUT", body: { title: title.input.value, scripture_ref: ref.input.value, is_free: free.input.checked } })),
          prompts)
      );
    });

    // ---- Promotions
    function promoEditor(p) {
      const label = field("Label shown on the card", p ? p.label : "From BBOpEx", { max: 40 });
      const title = field("Title", p ? p.title : "", { max: 120 });
      const body = field("Short description", p ? p.body : "", { multiline: true, rows: 2, max: 400 });
      const link = field("Link (https://…)", p ? p.link_url : "", { max: 300, placeholder: "https://" });
      const active = checkbox("Show this promotion to free members", p ? p.is_active : true);
      const values = () => ({ label: label.input.value, title: title.input.value, body: body.input.value, link_url: link.input.value, is_active: active.input.checked, sort_order: p ? p.sort_order : 0 });
      const actions = p
        ? el("div", { style: "display: flex; gap: 12px; align-items: center; flex-wrap: wrap" },
            saveButton(() => api(`/admin/promotions/${p.id}`, { method: "PUT", body: values() })),
            el("button", { type: "button", class: "btn-link danger", text: "Delete", onclick: async () => { if (confirm("Delete this promotion?")) { await api(`/admin/promotions/${p.id}`, { method: "DELETE" }); location.reload(); } } }))
        : saveButton(async () => { await api("/admin/promotions", { method: "POST", body: values() }); location.reload(); });
      return el("div", { class: "card" }, p ? null : el("strong", { text: "Add a promotion" }), label.wrap, title.wrap, body.wrap, link.wrap, active.wrap, actions);
    }

    render(
      el("div", { class: "between" }, el("a", { href: "settings.html", class: "btn-link", text: "← Settings" }), el("span", { class: "badge premium", text: "Staff" })),
      el("h1", { class: "title", text: "Content editor" }),
      el("p", { class: "small muted", text: "Changes appear in the app straight away. Free members see the first active promotion. Journal entries are private and are not visible here." }),
      el("h2", { style: "font-size: 20px; margin-top: 8px", text: `${data.journey.title} journey` }),
      weekSections,
      el("h2", { style: "font-size: 20px; margin-top: 16px", text: "Promotions" }),
      data.promotions.map(promoEditor),
      promoEditor(null)
    );
  } catch (err) {
    showError(err);
  }
})();
