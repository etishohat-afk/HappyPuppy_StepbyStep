'use strict';

const params = new URLSearchParams(window.location.search);
const requestedDogId = params.get("dogId");
const dogPicker = document.querySelector("#reminder-dog-picker");
const dogSelect = document.querySelector("#reminder-dog-select");
const form = document.querySelector("#create-reminder-form");
const reminderType = document.querySelector("#reminder-type");
const targetWrap = document.querySelector("#reminder-target-wrap");
const targetLabel = document.querySelector("#reminder-target-label");
const targetSelect = document.querySelector("#reminder-target-select");
const targetHint = document.querySelector("#reminder-target-hint");
const onceFields = document.querySelector("#reminder-once-fields");
const recurringFields = document.querySelector("#reminder-recurring-fields");
const timeList = document.querySelector("#reminder-time-list");
const createButton = document.querySelector("#create-reminder-button");
const formMessage = document.querySelector("#reminder-form-message");
const pageMessage = document.querySelector("#reminders-message");
const remindersList = document.querySelector("#reminders-list");
const emptyNote = document.querySelector("#reminders-empty");
const deleteDialog = document.querySelector("#reminder-delete-dialog");
const deleteMessage = document.querySelector("#reminder-delete-message");
const deleteError = document.querySelector("#reminder-delete-error");
const deleteConfirmButton = document.querySelector("#confirm-reminder-delete");
let reminderToDelete = null;
const aiAssistantLink = document.querySelector("#open-ai-assistant");
const logoutButtons = document.querySelectorAll("#logout-button, #header-logout-button");
const dayNames = ["", "יום שני", "יום שלישי", "יום רביעי", "יום חמישי", "יום שישי", "שבת", "יום ראשון"];
let currentDogId = null;
let reminderData = null;

const reminderTypeErrorEl = document.querySelector('#reminder-type-error');
const reminderDateErrorEl = document.querySelector('#reminder-date-error');
const reminderTimeErrorEl = document.querySelector('#reminder-time-error');

function showReminderFieldError(errorEl, input, msg) {
    if (!errorEl) return;
    errorEl.hidden = !msg;
    const textEl = errorEl.querySelector('.field-error-text');
    if (textEl) textEl.textContent = msg || '';
    if (input) input.setAttribute('aria-invalid', msg ? 'true' : 'false');
}

const menuToggle = document.querySelector("#app-menu-toggle");
const menuClose = document.querySelector("#app-menu-close");
const menuBackdrop = document.querySelector("#app-menu-backdrop");

function closeMenu() {
    document.body.classList.remove("menu-open");
    menuToggle.setAttribute("aria-expanded", "false");
    menuToggle.setAttribute("aria-label", "פתיחת התפריט");
}

menuToggle.addEventListener("click", () => {
    const isOpen = document.body.classList.toggle("menu-open");
    menuToggle.setAttribute("aria-expanded", String(isOpen));
    menuToggle.setAttribute("aria-label", isOpen ? "סגירת התפריט" : "פתיחת התפריט");
});
menuClose.addEventListener("click", closeMenu);
menuBackdrop.addEventListener("click", closeMenu);
document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeMenu();
});

function openPage(path) {
    if (currentDogId === null) return;
    window.location.assign(`${path}?dogId=${encodeURIComponent(currentDogId)}`);
}

document.querySelector("#menu-update-actions").addEventListener("click", () => openPage("/app/actions"));
document.querySelector("#menu-journal").addEventListener("click", () => openPage("/app/journal"));
document.querySelector("#menu-reminders").addEventListener("click", closeMenu);
document.querySelector("#menu-update-user").addEventListener("click", () => openAppMenuAction("user"));
document.querySelector("#menu-update-dog").addEventListener("click", () => openAppMenuAction("dog"));
document.querySelector("#menu-share-dog").addEventListener("click", () => openAppMenuAction("share"));
document.querySelector("#menu-leave-dog").addEventListener("click", () => openAppMenuAction("leave"));
document.querySelector("#menu-add-dog").addEventListener("click", () => openAppMenuAction("add-dog"));
document.querySelector("#menu-delete-account").addEventListener("click", () => openAppMenuAction("delete"));
document.querySelector("#menu-ai-assistant").addEventListener("click", () => openAppMenuAction("ai"));
document.querySelector("#back-to-plan").addEventListener("click", (event) => {
    if (currentDogId === null) return;
    event.preventDefault();
    openPage("/app");
});
document.querySelector("#cancel-reminder-delete").addEventListener("click", () => {
    deleteDialog.close();
    reminderToDelete = null;
});

function openAppMenuAction(action) {
    if (currentDogId === null) return;
    window.location.assign(
        `/app?dogId=${encodeURIComponent(currentDogId)}&menuAction=${encodeURIComponent(action)}`);
}

logoutButtons.forEach((button) => {
    button.addEventListener("click", async () => {
        logoutButtons.forEach((item) => { item.disabled = true; });
        try {
            const response = await fetch("/api/logout", { method: "POST" });
            if (!response.ok) throw new Error("Could not log out");
            window.location.assign("/");
        } catch {
            logoutButtons.forEach((item) => { item.disabled = false; });
            pageMessage.textContent = "לא ניתן להתנתק כרגע. נסו שוב.";
            pageMessage.classList.add("error");
        }
    });
});

function setScheduleKind() {
    const recurring = form.querySelector('[name="reminderKind"]:checked').value === "recurring";
    onceFields.disabled = recurring;
    recurringFields.disabled = !recurring;
    onceFields.hidden = recurring;
    recurringFields.hidden = !recurring;
}

form.querySelectorAll('[name="reminderKind"]').forEach((input) => {
    input.addEventListener("change", setScheduleKind);
});

function setLocalDateMinimum() {
    const now = new Date();
    const localDate = [
        now.getFullYear(),
        String(now.getMonth() + 1).padStart(2, "0"),
        String(now.getDate()).padStart(2, "0"),
    ].join("-");
    document.querySelector("#reminder-once-date").min = localDate;
}

function addTimeInput() {
    const row = document.createElement("label");
    row.className = "dog-field reminder-time-field";
    const label = document.createElement("span");
    label.textContent = "שעה";
    const input = document.createElement("input");
    input.type = "time";
    input.name = "times";
    input.required = true;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "secondary-button reminder-remove-time";
    remove.textContent = "הסרת שעה";
    remove.addEventListener("click", () => {
        row.remove();
        updateRemoveTimeButtons();
    });
    row.append(label, input, remove);
    timeList.append(row);
    updateRemoveTimeButtons();
}

function updateRemoveTimeButtons() {
    const rows = timeList.querySelectorAll(".reminder-time-field");
    rows.forEach((row) => {
        const remove = row.querySelector(".reminder-remove-time");
        if (remove) remove.hidden = rows.length <= 1;
    });
}

document.querySelector("#add-reminder-time").addEventListener("click", addTimeInput);

function setOptions(select, options, placeholder, format = (item) => item.name) {
    select.replaceChildren(new Option(placeholder, ""));
    for (const item of options) {
        select.append(new Option(format(item), String(item.id)));
    }
}

function updateTargetControl() {
    if (!reminderData) return;
    const selected = reminderData.catalog.find((item) => String(item.id) === reminderType.value);
    targetSelect.replaceChildren();
    targetSelect.disabled = true;
    targetSelect.required = false;
    targetHint.hidden = true;
    if (!selected) {
        targetWrap.hidden = true;
        return;
    }

    let options = [];
    if (selected.name === "האכלה") {
        targetLabel.textContent = "בחירת מנה";
        options = reminderData.targets.feedingSlots.map((slot) => ({ id: slot, name: `האכלה ${slot}` }));
    } else if (selected.name === "פעילות") {
        targetLabel.textContent = "בחירת פעילות";
        options = reminderData.targets.activities;
    } else if (selected.name === "אילוף") {
        targetLabel.textContent = "בחירת תרגיל אילוף";
        options = reminderData.targets.training;
    } else if (selected.name === "תרופה") {
        targetLabel.textContent = "בחירת תרופה";
        options = reminderData.targets.medications
            .filter((medication) => medication.dailyDoses !== null);
    } else {
        targetWrap.hidden = true;
        return;
    }

    targetWrap.hidden = false;
    targetSelect.disabled = false;
    targetSelect.required = true;
    setOptions(targetSelect, options, options.length ? "בחרו אפשרות" : "אין אפשרויות זמינות");
    if (options.length === 0) {
        targetSelect.disabled = true;
        targetSelect.required = false;
        targetHint.textContent = selected.name === "תרופה"
            ? "כדי להגדיר תזכורת לתרופה, יש להוסיף לכלב תרופה פעילה עם תדירות יומית."
            : "לא נמצאו אפשרויות מתאימות לכלב הזה.";
        targetHint.hidden = false;
    }
}

reminderType.addEventListener("change", updateTargetControl);

reminderType.addEventListener('change', () => {
    showReminderFieldError(reminderTypeErrorEl, reminderType, reminderType.value ? '' : 'יש לבחור סוג תזכורת.');
});
document.querySelector('#reminder-once-date').addEventListener('change', () => {
    const dateInput = document.querySelector('#reminder-once-date');
    showReminderFieldError(reminderDateErrorEl, dateInput, dateInput.value ? '' : 'יש לבחור תאריך.');
});
document.querySelector('#reminder-once-time').addEventListener('change', () => {
    const timeInput = document.querySelector('#reminder-once-time');
    showReminderFieldError(reminderTimeErrorEl, timeInput, timeInput.value ? '' : 'יש לבחור שעה.');
});

function scheduleLabel(reminder) {
    if (!reminder.recurring) {
        const date = new Date(`${reminder.onceAt}:00`);
        return `חד פעמית — ${new Intl.DateTimeFormat("he-IL", {
            day: "2-digit", month: "2-digit", year: "numeric",
        }).format(date)} בשעה ${reminder.onceAt.slice(11)}`;
    }
    const days = reminder.days.map((day) => dayNames[day]).join(", ");
    const times = reminder.times.map((time) => String(time).slice(0, 5)).join(", ");
    return `קבועה — ${days}, בשעות ${times}`;
}

function renderReminders(reminders) {
    remindersList.replaceChildren(...reminders.map((reminder) => {
        const item = document.createElement("li");
        item.className = "reminder-card";
        const details = document.createElement("div");
        details.className = "reminder-card-details";
        const title = document.createElement("h3");
        title.textContent = reminder.name;
        const message = document.createElement("p");
        message.textContent = reminder.message;
        const schedule = document.createElement("p");
        schedule.className = "reminder-card-schedule";
        schedule.textContent = scheduleLabel(reminder);
        details.append(title, message, schedule);
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "secondary-button reminder-delete";
        remove.textContent = "מחיקה";
        remove.setAttribute("aria-label", `מחיקת תזכורת ${reminder.name}`);
        remove.addEventListener("click", () => deleteReminder(reminder.id));
        item.append(details, remove);
        return item;
    }));
    emptyNote.hidden = reminders.length > 0;
}

async function loadReminders(dogId) {
    currentDogId = dogId;
    window.history.replaceState(null, "", `/app/reminders?dogId=${encodeURIComponent(dogId)}`);
    pageMessage.textContent = "";
    pageMessage.classList.remove("error");
    formMessage.textContent = "";
    const response = await fetch(`/api/dogs/${encodeURIComponent(dogId)}/reminders`);
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) {
        window.location.replace("/");
        return;
    }
    if (!response.ok) throw new Error(data.error || "לא ניתן לטעון את התזכורות.");

    reminderData = data;
    document.querySelector("#reminders-title").textContent = `התזכורות שלי — ${data.dog.name}`;
    document.querySelector("#back-to-plan").href = `/app?dogId=${encodeURIComponent(dogId)}`;
    document.querySelector("#back-to-plan").hidden = false;
    aiAssistantLink.href =
        `/app?dogId=${encodeURIComponent(dogId)}&menuAction=ai`;
    aiAssistantLink.hidden = false;
    for (const id of ["#menu-update-actions", "#menu-journal", "#menu-reminders", "#menu-leave-dog"]) {
        document.querySelector(id).disabled = false;
    }
    for (const id of ["#menu-update-dog", "#menu-share-dog"]) {
        document.querySelector(id).disabled = data.dog.role === "sitter";
    }
    window.HappyPuppyReminderNotifications.setDogId(dogId);
    setOptions(reminderType, data.catalog, "בחרו תזכורת");
    form.hidden = false;
    renderReminders(data.reminders);
}

async function deleteReminder(reminderId) {
    const reminder = reminderData.reminders.find((item) => item.id === reminderId);
    if (!reminder) return;
    reminderToDelete = reminderId;
    deleteMessage.textContent = `למחוק את התזכורת "${reminder.name}"?`;
    deleteError.textContent = "";
    deleteConfirmButton.disabled = false;
    deleteDialog.showModal();
}

deleteConfirmButton.addEventListener("click", async () => {
    if (reminderToDelete === null) return;
    deleteConfirmButton.disabled = true;
    deleteError.textContent = "";
    pageMessage.textContent = "";
    try {
        const response = await fetch(
            `/api/dogs/${encodeURIComponent(currentDogId)}/reminders/${encodeURIComponent(reminderToDelete)}`,
            { method: "DELETE" });
        const data = await response.json().catch(() => ({}));
        if (response.status === 401) {
            window.location.replace("/");
            return;
        }
        if (!response.ok) throw new Error(data.error || "לא ניתן למחוק את התזכורת.");
        deleteDialog.close();
        reminderToDelete = null;
        await loadReminders(currentDogId);
        pageMessage.textContent = "התזכורת נמחקה.";
    } catch (error) {
        deleteError.textContent = error.message || "לא ניתן למחוק את התזכורת.";
    } finally {
        deleteConfirmButton.disabled = false;
    }
});

form.addEventListener("submit", async (event) => {
    event.preventDefault();
    // Validate required fields with inline errors
    const typeErr = reminderType.value ? '' : 'יש לבחור סוג תזכורת.';
    showReminderFieldError(reminderTypeErrorEl, reminderType, typeErr);
    if (typeErr) return;

    const isOnce = form.querySelector('[name="reminderKind"]:checked').value === 'once';
    if (isOnce) {
        const dateInput = document.querySelector('#reminder-once-date');
        const timeInput = document.querySelector('#reminder-once-time');
        const dateErr = dateInput.value ? '' : 'יש לבחור תאריך.';
        const timeErr = timeInput.value ? '' : 'יש לבחור שעה.';
        showReminderFieldError(reminderDateErrorEl, dateInput, dateErr);
        showReminderFieldError(reminderTimeErrorEl, timeInput, timeErr);
        if (dateErr || timeErr) return;
    }

    const kind = form.querySelector('[name="reminderKind"]:checked').value;
    if (kind === "recurring") {
        const hasEmptyTime = Array.from(form.querySelectorAll('[name="times"]')).some((t) => !t.value);
        if (hasEmptyTime) {
            formMessage.classList.add("error");
            formMessage.textContent = "יש לבחור שעה לפחות אחת.";
            return;
        }
    }
    const selectedName = reminderData.catalog.find((item) => String(item.id) === reminderType.value)?.name;
    if (kind === "recurring" && form.querySelectorAll('[name="days"]:checked').length === 0) {
        formMessage.classList.add("error");
        formMessage.textContent = "בחרו לפחות יום אחד בשבוע.";
        return;
    }
    if (targetWrap.hidden === false && targetSelect.disabled) {
        formMessage.classList.add("error");
        formMessage.textContent = targetHint.textContent;
        return;
    }
    const body = {
        reminderId: Number(reminderType.value),
        recurring: kind === "recurring",
    };
    if (kind === "recurring") {
        body.days = Array.from(form.querySelectorAll('[name="days"]:checked'), (input) => Number(input.value));
        body.times = Array.from(form.querySelectorAll('[name="times"]'), (input) => input.value);
    } else {
        body.onceAt = `${document.querySelector("#reminder-once-date").value}T${document.querySelector("#reminder-once-time").value}`;
    }
    if (selectedName === "האכלה") {
        body.feedingSlot = Number(targetSelect.value);
    } else if (["פעילות", "אילוף", "תרופה"].includes(selectedName)) {
        body.targetId = Number(targetSelect.value);
    }

    createButton.disabled = true;
    formMessage.classList.remove("error");
    formMessage.textContent = "שומרים את התזכורת...";
    try {
        const response = await fetch(`/api/dogs/${encodeURIComponent(currentDogId)}/reminders`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
        });
        const data = await response.json().catch(() => ({}));
        if (response.status === 401) {
            window.location.replace("/");
            return;
        }
        if (!response.ok) throw new Error(data.error || "לא ניתן לשמור את התזכורת.");

        form.reset();
        showReminderFieldError(reminderTypeErrorEl, reminderType, '');
        showReminderFieldError(reminderDateErrorEl, document.querySelector('#reminder-once-date'), '');
        showReminderFieldError(reminderTimeErrorEl, document.querySelector('#reminder-once-time'), '');
        while (timeList.querySelectorAll(".reminder-time-field").length > 1) {
            timeList.lastElementChild.remove();
        }
        setLocalDateMinimum();
        setScheduleKind();
        updateTargetControl();
        formMessage.textContent = "התזכורת נשמרה.";
        await loadReminders(currentDogId);
    } catch (error) {
        formMessage.classList.add("error");
        formMessage.textContent = error.message || "לא ניתן לשמור את התזכורת.";
    } finally {
        createButton.disabled = false;
    }
});

async function loadDogs() {
    const response = await fetch("/api/dogs");
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) {
        window.location.replace("/");
        return;
    }
    if (!response.ok) throw new Error(data.error || "לא ניתן לטעון את רשימת הכלבים.");
    if (!Array.isArray(data.dogs) || data.dogs.length === 0) {
        throw new Error("כדי ליצור תזכורת, יש להוסיף תחילה כלב.");
    }

    dogSelect.replaceChildren(
        new Option("בחרו כלב", ""),
        ...data.dogs.map((dog) => new Option(
            `${dog.name}${dog.role === "owner" ? "" : " (משותף)"}`, String(dog.id)))
    );
    dogPicker.hidden = data.dogs.length <= 1;
    const selected = requestedDogId && data.dogs.some((dog) => String(dog.id) === requestedDogId)
        ? requestedDogId
        : data.dogs.length === 1 ? String(data.dogs[0].id) : "";
    if (!selected) {
        throw new Error("בחרו כלב כדי לנהל את התזכורות שלו.");
    }
    dogSelect.value = selected;
    await loadReminders(selected);
}

dogSelect.addEventListener("change", async () => {
    if (!dogSelect.value) return;
    try {
        await loadReminders(dogSelect.value);
    } catch (error) {
        pageMessage.classList.add("error");
        pageMessage.textContent = error.message || "לא ניתן לטעון את התזכורות.";
    }
});

setLocalDateMinimum();
setScheduleKind();
loadDogs().catch((error) => {
    pageMessage.classList.add("error");
    pageMessage.textContent = error.message || "לא ניתן לטעון את התזכורות. נסו לרענן את הדף.";
});
