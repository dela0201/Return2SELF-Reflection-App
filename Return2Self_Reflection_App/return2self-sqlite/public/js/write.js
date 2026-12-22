(async function () {
  const { api, el, params, requireUser, render, showError } = window.R2S;
  try {
    await requireUser();
    const week = Number(params().get("week"));
    const day = Number(params().get("day"));
    if (!Number.isInteger(week) || !Number.isInteger(day) || day < 1 || day > 7) return location.replace("today.html");

    let data;
    try {
      data = await api(`/prompts/${week}/${day}`);
    } catch (err) {
      if (err.status === 403) return location.replace("premium.html"); // locked on this plan
      if (err.status === 404) return location.replace("journey.html");
      throw err;
    }
    const p = data.prompt;
    const hasEntry = typeof data.entry === "string";

    const textarea = el("textarea", { id: "body", class: "textarea", maxlength: 20000, placeholder: "Write freely. Only you can read this." });
    textarea.value = data.entry || "";
    const count = el("span");
    const updateCount = () => {
      const t = textarea.value.trim();
      const n = t ? t.split(/\s+/).length : 0;
      count.textContent = `${n} ${n === 1 ? "word" : "words"}`;
    };
    textarea.addEventListener("input", updateCount);
    updateCount();

    const errorEl = el("p", { class: "error", role: "alert", hidden: true });
    const saveBtn = el("button", { type: "submit", class: "btn btn-dark", text: "Save reflection" });
    const form = el("form", { class: "stack-sm" },
      el("label", { for: "body", class: "small", style: "font-weight: 700", text: "Your reflection" }),
      textarea,
      el("div", { class: "between tiny muted" }, count, el("span", { text: "Private · encrypted" })),
      errorEl,
      saveBtn
    );
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      errorEl.hidden = true;
      const body = textarea.value.trim();
      if (!body) {
        errorEl.textContent = "Write a few words before saving.";
        errorEl.hidden = false;
        return;
      }
      saveBtn.disabled = true;
      saveBtn.textContent = "Saving…";
      try {
        await api(`/entries/${encodeURIComponent(p.id)}`, { method: "PUT", body: { body } });
        location.href = "today.html?saved=1";
      } catch (err) {
        saveBtn.disabled = false;
        saveBtn.textContent = "Save reflection";
        errorEl.textContent = err.message;
        errorEl.hidden = false;
      }
    });

    let deleteArea = null;
    if (hasEntry) {
      const askBtn = el("button", { type: "button", class: "btn-link danger", style: "align-self: center", text: "Delete this entry" });
      const confirmBox = el("div", { class: "card", style: "border-color: var(--red-text)", hidden: true },
        el("strong", { text: "Delete this reflection?" }),
        el("span", { class: "small muted", text: "This cannot be undone." }),
        el("div", { style: "display: flex; gap: 10px" },
          el("button", { type: "button", class: "btn btn-outline", text: "Keep it", onclick: () => { confirmBox.hidden = true; askBtn.hidden = false; } }),
          el("button", {
            type: "button", class: "btn btn-danger", text: "Delete",
            onclick: async () => {
              await api(`/entries/${encodeURIComponent(p.id)}`, { method: "DELETE" });
              location.href = "journal.html?deleted=1";
            },
          })
        )
      );
      askBtn.addEventListener("click", () => { askBtn.hidden = true; confirmBox.hidden = false; });
      deleteArea = el("div", { class: "stack-sm" }, askBtn, confirmBox);
    }

    render(
      el("div", { class: "between" },
        el("a", { href: "today.html", class: "btn-link", text: "← Close" }),
        el("span", { class: "tiny muted", style: "text-align: right", text: `Week ${week}, Day ${day} · ${data.week.title}` })
      ),
      el("h1", { class: "serif-q", text: p.question }),
      p.thought ? el("p", { class: "muted", text: p.thought }) : null,
      p.scripture
        ? el("p", { class: "verse-box" }, `“${p.scripture}” `, el("span", { class: "verse-ref", text: p.scripture_ref }))
        : data.week.scriptureRef
          ? el("p", { class: "verse-box", style: "font-style: normal" }, el("strong", { text: "This week’s Scripture: " }), data.week.scriptureRef, el("br"), el("span", { class: "tiny", text: "You may like to read it in your Bible before you write." }))
          : null,
      form,
      deleteArea,
      el("p", { class: "support-note", text: "Every question is an invitation. You can skip it, write a line, or simply pray. Journaling is not a substitute for pastoral, medical or counselling support: if something feels heavy, please reach out to a pastor, counsellor or someone you trust." })
    );
  } catch (err) {
    showError(err);
  }
})();
