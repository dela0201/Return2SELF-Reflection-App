(async function () {
  const { api, el, requireUser, renderNav, render, showError } = window.R2S;
  try {
    const me = await requireUser();
    renderNav();

    // ---- Plan and email
    const planRows = el("div", { class: "rows" },
      el("div", { class: "row" },
        el("span", {}, el("strong", { text: "Plan" }), el("br"), el("span", { class: "tiny muted", text: me.premium ? "Premium · R99 per month" : "Free · weeks 1–2 of Rediscover" })),
        el("a", { href: "premium.html", class: "btn-link", text: "Manage" })
      ),
      el("div", { class: "row" }, el("span", {}, el("strong", { text: "Email" }), el("br"), el("span", { class: "tiny muted", text: me.email }))),
      me.is_admin ? el("div", { class: "row" }, el("span", {}, el("strong", { text: "Staff" }), el("br"), el("span", { class: "tiny muted", text: "Edit questions and promotions" })), el("a", { href: "admin.html", class: "btn-link", text: "Open" })) : null
    );

    // ---- Preferences
    const nameInput = el("input", { id: "display_name", class: "input", maxlength: 60, required: true });
    nameInput.value = me.display_name || "";
    const remindersBox = el("input", { type: "checkbox", style: "width: 22px; height: 22px; accent-color: var(--green-dark)" });
    remindersBox.checked = me.reminders_enabled;
    const timeInput = el("input", { id: "reminder_time", type: "time", class: "input", style: "width: 130px" });
    timeInput.value = (me.reminder_time || "07:00").slice(0, 5);
    const timeRow = el("div", { class: "row" }, el("label", { for: "reminder_time", text: "Reminder time" }), timeInput);
    timeRow.hidden = !remindersBox.checked;
    remindersBox.addEventListener("change", () => (timeRow.hidden = !remindersBox.checked));
    const marketingBox = el("input", { type: "checkbox", style: "width: 22px; height: 22px; accent-color: var(--green-dark)" });
    marketingBox.checked = me.marketing_opt_in;

    const prefMsg = el("p", { role: "status", hidden: true });
    const saveBtn = el("button", { type: "submit", class: "btn btn-dark", text: "Save settings" });
    const prefs = el("form", { class: "stack-sm" },
      el("div", { class: "rows" },
        el("div", { class: "row", style: "flex-direction: column; align-items: stretch; padding: 12px 0; gap: 6px" },
          el("label", { for: "display_name", class: "small", style: "font-weight: 700", text: "Name" }), nameInput),
        el("label", { class: "row", style: "cursor: pointer" },
          el("span", {}, el("strong", { text: "Daily reminder" }), el("br"), el("span", { class: "tiny muted", text: "An email to nudge you to reflect (coming soon)" })),
          remindersBox),
        timeRow,
        el("label", { class: "row", style: "cursor: pointer" },
          el("span", {}, el("strong", { text: "Marketing emails" }), el("br"), el("span", { class: "tiny muted", text: "BBOpEx and Knowing–Being–Doing® news" })),
          marketingBox)
      ),
      prefMsg,
      saveBtn
    );
    prefs.addEventListener("submit", async (event) => {
      event.preventDefault();
      saveBtn.disabled = true;
      try {
        await api("/me", {
          method: "PATCH",
          body: { display_name: nameInput.value.trim(), reminders_enabled: remindersBox.checked, reminder_time: timeInput.value || "07:00", marketing_opt_in: marketingBox.checked },
        });
        showMsg("notice", "Settings saved.");
      } catch (err) {
        showMsg("error", err.message);
      }
      saveBtn.disabled = false;
    });
    function showMsg(cls, text) {
      prefMsg.className = cls;
      prefMsg.textContent = text;
      prefMsg.hidden = false;
    }

    // ---- Delete account (with confirmation)
    const askDelete = el("button", { type: "button", class: "row-btn", style: "color: var(--red-text)", text: "Delete my account" });
    const confirmInput = el("input", { id: "confirm", class: "input", autocomplete: "off" });
    const delError = el("p", { class: "error", role: "alert", hidden: true });
    const delBtn = el("button", { type: "button", class: "btn btn-danger", text: "Delete" });
    const confirmBox = el("div", { class: "card", role: "alertdialog", "aria-labelledby": "del-title", style: "border-color: var(--red-text); margin: 12px 0", hidden: true },
      el("strong", { id: "del-title", text: "Delete your account and all reflections?" }),
      el("span", { class: "small muted", text: "This removes your account, journal and progress straight away, and from backups within 30 days. Any subscription is cancelled. Download your journal first if you want a copy." }),
      el("div", { class: "field" }, el("label", { for: "confirm", text: "Type DELETE to confirm" }), confirmInput),
      delError,
      el("div", { style: "display: flex; gap: 10px" },
        el("button", { type: "button", class: "btn btn-outline", text: "Keep account", onclick: () => { confirmBox.hidden = true; askDelete.hidden = false; } }),
        delBtn
      )
    );
    askDelete.addEventListener("click", () => { askDelete.hidden = true; confirmBox.hidden = false; });
    delBtn.addEventListener("click", async () => {
      delError.hidden = true;
      delBtn.disabled = true;
      delBtn.textContent = "Deleting…";
      try {
        await api("/me", { method: "DELETE", body: { confirm: confirmInput.value } });
        location.replace("index.html?deleted=1");
      } catch (err) {
        delBtn.disabled = false;
        delBtn.textContent = "Delete";
        delError.textContent = err.message;
        delError.hidden = false;
      }
    });

    const dataRows = el("div", { class: "rows" },
      el("a", { href: "/api/export", class: "row-btn row", download: "", text: "Download my journal (JSON)" }),
      el("a", { href: "print.html", class: "row-btn row", text: "Printable journal (save as PDF)" }),
      el("a", { href: "privacy.html", class: "row-btn row", text: "Privacy notice and my data" }),
      el("div", { class: "row", style: "display: block" }, askDelete, confirmBox)
    );

    const signOutBtn = el("button", { type: "button", class: "btn btn-outline", text: "Sign out" });
    signOutBtn.addEventListener("click", async () => {
      await api("/auth/signout", { method: "POST" });
      location.replace("index.html");
    });

    render(
      el("h1", { class: "title", text: "Settings" }),
      planRows,
      prefs,
      el("h2", { class: "eyebrow muted", style: "margin-top: 8px", text: "Privacy & data" }),
      dataRows,
      signOutBtn
    );
  } catch (err) {
    showError(err);
  }
})();
