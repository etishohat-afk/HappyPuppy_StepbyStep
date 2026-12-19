const params = new URLSearchParams(window.location.search);
const dogId = params.get("dogId");
const checklistForm = document.querySelector("#checklist-form");
const checklistMessage = document.querySelector("#checklist-message");
const saveButton = document.querySelector("#save-checklist");
const logoutButtons = document.querySelectorAll("#logout-button, #header-logout-button");
// Snapshot of the form when it was loaded or last saved; a difference means unsaved changes.
let checklistBaseline = null;
function checklistDirty() {
    return checklistBaseline !== null && !checklistForm.hidden &&
        UnsavedChanges.formState(checklistForm) !== checklistBaseline;
}
const menuToggle = document.querySelector("#app-menu-toggle");
const menuClose = document.querySelector("#app-menu-close");
const menuBackdrop = document.querySelector("#app-menu-backdrop");

function closeMenu() {
    document.body.classList.remove("menu-open");
    menuToggle.setAttribute("aria-expanded", "false");
    menuToggle.setAttribute("aria-label", "פתיחת התפריט");
}

function toggleMenu() {
    const isOpen = document.body.classList.toggle("menu-open");
    menuToggle.setAttribute("aria-expanded", String(isOpen));
    menuToggle.setAttribute("aria-label", isOpen ? "סגירת התפריט" : "פתיחת התפריט");
}

menuToggle.addEventListener("click", toggleMenu);
menuClose.addEventListener("click", closeMenu);
menuBackdrop.addEventListener("click", closeMenu);
document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeMenu();
});

document.querySelector("#menu-ai-assistant").addEventListener("click", () => {
    closeMenu();
    document.querySelector("[data-ai-launcher]").click();
});

UnsavedChanges.guardLink(document.querySelector(".brand"), checklistDirty);
UnsavedChanges.guardLink(document.querySelector("#back-to-plan"), checklistDirty);

async function openAppMenuAction(action) {
    if (checklistDirty() && !(await UnsavedChanges.confirmLeave())) return;
    window.location.assign(`/app?dogId=${encodeURIComponent(dogId)}&menuAction=${action}`);
}

document.querySelector("#menu-update-user").addEventListener("click", () => openAppMenuAction("user"));
document.querySelector("#menu-update-dog").addEventListener("click", () => openAppMenuAction("dog"));
document.querySelector("#menu-add-dog").addEventListener("click", () => openAppMenuAction("add-dog"));
document.querySelector("#menu-share-dog").addEventListener("click", () => openAppMenuAction("share"));
document.querySelector("#menu-leave-dog").addEventListener("click", () => openAppMenuAction("leave"));
document.querySelector("#menu-delete-account").addEventListener("click", () => openAppMenuAction("delete"));
document.querySelector("#menu-journal").addEventListener("click", async () => {
    if (checklistDirty() && !(await UnsavedChanges.confirmLeave())) return;
    window.location.assign(`/app/journal?dogId=${encodeURIComponent(dogId)}`);
});
document.querySelector("#menu-reminders").addEventListener("click", async () => {
    if (checklistDirty() && !(await UnsavedChanges.confirmLeave())) return;
    window.location.assign(`/app/reminders?dogId=${encodeURIComponent(dogId)}`);
});
document.querySelector("#menu-update-actions").addEventListener("click", () => {
    closeMenu();
    checklistForm.scrollIntoView({ behavior: "smooth", block: "start" });
    checklistForm.querySelector("input:not(:disabled)")?.focus();
});

logoutButtons.forEach((button) => {
    button.addEventListener("click", async () => {
        logoutButtons.forEach((logoutButton) => { logoutButton.disabled = true; });
        try {
            const response = await fetch("/api/logout", { method: "POST" });
            if (!response.ok) throw new Error("Could not log out");
            window.location.assign("/");
        } catch {
            logoutButtons.forEach((logoutButton) => { logoutButton.disabled = false; });
            showMessage("לא ניתן להתנתק כרגע. נסו שוב.", true);
        }
    });
});

function showMessage(message, isError = false) {
    checklistMessage.textContent = message;
    checklistMessage.classList.toggle("error", isError);
}

function createChecklistItem(labelText, checked, kind, id) {
    const label = document.createElement("label");
    label.className = "checklist-item";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = checked;
    input.dataset.kind = kind;
    input.value = String(id);
    const text = document.createElement("span");
    text.textContent = labelText;
    label.append(input, text);
    return label;
}

function renderActivities(activities) {
    const list = document.querySelector("#activity-items");
    if (activities.length === 0) {
        list.textContent = "לא נמצאו פעילויות מומלצות.";
        return;
    }
    list.replaceChildren(...activities.map((activity) =>
        createChecklistItem(activity.name, activity.completed, "activity", activity.id)));
}

function renderFeedings(feedings) {
    const list = document.querySelector("#feeding-items");
    const labels = ["ראשונה", "שניה", "שלישית", "רביעית", "חמישית"];
    list.replaceChildren(...feedings.map((feeding) =>
        createChecklistItem(`האכלה ${labels[feeding.slot - 1]}`, feeding.completed, "feeding", feeding.slot)));
}

function renderTraining(training) {
    const list = document.querySelector("#training-items");
    if (training.length === 0) {
        list.textContent = "כל תרגילי האילוף שבתוכנית כבר הושלמו.";
        return;
    }
    list.replaceChildren(...training.map((exercise) => {
        const label = createChecklistItem(exercise.name, exercise.completed, "training", exercise.id);
        label.classList.add("checklist-item-training");
        if (exercise.description) {
            const description = document.createElement("span");
            description.className = "checklist-description";
            description.textContent = exercise.description;
            label.append(description);
        }
        return label;
    }));
}

function renderMedications(medications) {
    const list = document.querySelector("#medication-items");
    if (medications.length === 0) {
        list.textContent = "לא הוגדרו תרופות פעילות לכלב.";
        return;
    }
    list.replaceChildren(...medications.map((medication) => {
        const row = document.createElement("div");
        row.className = "checklist-medication-group";
        row.dataset.id = String(medication.id);
        row.setAttribute("role", "group");
        row.setAttribute("aria-label", `מנות של ${medication.name || "תרופה ללא שם"}`);
        const details = document.createElement("div");
        details.className = "checklist-medication-details";
        const name = document.createElement("strong");
        name.textContent = medication.name || "תרופה ללא שם";
        const dosage = document.createElement("span");
        dosage.dir = "rtl";
        dosage.textContent = [
            medication.dosage && medication.unit ? `${medication.dosage} ${medication.unit}` : medication.dosage,
            medication.frequency ? `${medication.frequency} פעמים ביום` : "",
        ].filter(Boolean).join(", ");
        details.append(name, dosage);

        row.append(details);
        if (medication.dailyDoses === null) {
            const warning = document.createElement("small");
            warning.textContent = "תדירות לא מזוהה; התרופה לא תישמר עד לעדכון התדירות.";
            details.append(warning);
        } else {
            const doses = document.createElement("div");
            doses.className = "checklist-items";
            doses.append(...Array.from({ length: medication.dailyDoses }, (_, index) =>
                createChecklistItem(`מתן תרופה ${index + 1}`, index < medication.completedDoses,
                    "medication", medication.id)));
            row.append(doses);
        }
        return row;
    }));
}

function updateLastSaved(value, userName) {
    const time = document.querySelector("#checklist-updated-at");
    if (!value) {
        time.textContent = "עדיין לא נשמר";
        time.removeAttribute("datetime");
        return;
    }
    const date = new Date(value);
    time.dateTime = date.toISOString();
    const dateText = new Intl.DateTimeFormat("he-IL", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
    }).format(date);
    const timeText = new Intl.DateTimeFormat("he-IL", {
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
    }).format(date);
    // The logs do not record who saved, so for a shared dog (sitter view) no name is shown.
    time.textContent = `${dateText}, בשעה ${timeText}${userName ? ` ע"י ${userName}` : ""}`;
}

async function loadChecklist() {
    if (!dogId || !/^\d+$/.test(dogId) || Number(dogId) < 1) {
        throw new Error("קישור הכלב אינו תקין.");
    }
    const response = await fetch(`/api/dogs/${encodeURIComponent(dogId)}/checklist`);
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) {
        window.location.replace("/");
        return;
    }
    if (!response.ok) {
        throw new Error(data.error || "לא ניתן לטעון את הפעילויות.");
    }

    document.querySelector("#checklist-dog-name").textContent = data.dog.name;
    document.querySelector("#checklist-updated-at").dataset.userName = data.dog.role === "owner" ? data.dog.ownerName : "";
    document.querySelector("#back-to-plan").href = `/app?dogId=${encodeURIComponent(data.dog.id)}`;
    // Only the owner and co-owners may edit or share the dog; a sitter (dog.role) can still tick
    // the checklist. Everyone can give up their access.
    document.querySelector("#menu-update-dog").disabled = data.dog.role === "sitter";
    document.querySelector("#menu-share-dog").disabled = data.dog.role === "sitter";
    document.querySelector("#menu-leave-dog").disabled = false;
    document.querySelector("#menu-update-actions").disabled = false;
    document.querySelector("#menu-journal").disabled = false;
    document.querySelector("#menu-reminders").disabled = false;
    window.HappyPuppyReminderNotifications.setDogId(data.dog.id);
    renderActivities(data.activities);
    renderFeedings(data.feedings);
    renderTraining(data.training);
    renderMedications(data.medications);
    updateLastSaved(data.lastUpdated, data.dog.ownerName);
    checklistForm.hidden = false;
    // Shown only once the form is there, so it never appears alone while loading.
    document.querySelector("#back-to-plan").hidden = false;
    checklistBaseline = UnsavedChanges.formState(checklistForm);

    const unsupportedCount = data.medications.filter((medication) => medication.dailyDoses === null).length;
    if (unsupportedCount > 0) {
        showMessage(`לא ניתן לפענח תדירות של ${unsupportedCount} תרופה/ות. התרופות האלה לא יישמרו.`, true);
    }
}

checklistForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!checklistForm.reportValidity()) return;

    const body = {
        activities: Array.from(checklistForm.querySelectorAll('[data-kind="activity"]'), (input) => ({
            id: Number(input.value),
            completed: input.checked,
        })),
        training: Array.from(checklistForm.querySelectorAll('[data-kind="training"]'), (input) => ({
            id: Number(input.value),
            completed: input.checked,
        })),
        feedings: Array.from(checklistForm.querySelectorAll('[data-kind="feeding"]'), (input) => input.checked),
        medications: Array.from(checklistForm.querySelectorAll(".checklist-medication-group"))
            .filter((group) => group.querySelector('[data-kind="medication"]'))
            .map((group) => ({
                id: Number(group.dataset.id),
                doses: Array.from(group.querySelectorAll('[data-kind="medication"]'))
                    .filter((input) => input.checked).length,
            })),
    };

    saveButton.disabled = true;
    showMessage("שומרים את העדכון...");
    try {
        const response = await fetch(`/api/dogs/${encodeURIComponent(dogId)}/checklist`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
        });
        const data = await response.json().catch(() => ({}));
        if (response.status === 401) {
            window.location.replace("/");
            return;
        }
        if (!response.ok) {
            throw new Error(data.error || "לא ניתן לשמור את העדכון.");
        }
        try {
            await loadChecklist();
        } catch {
            updateLastSaved(data.lastUpdated, document.querySelector("#checklist-updated-at").dataset.userName);
            checklistBaseline = UnsavedChanges.formState(checklistForm);
            showMessage("העדכון נשמר, אך לא ניתן לרענן את הטופס. רעננו את הדף כדי לטעון את המצב השמור.", true);
            return;
        }
        showMessage(Array.isArray(data.warnings) && data.warnings.length > 0
            ? `הפעילויות נשמרו. ${data.warnings.join(" ")}`
            : "הפעילויות נשמרו בהצלחה.");
    } catch (error) {
        showMessage(error.message || "לא ניתן לשמור את העדכון. נסו שוב.", true);
    } finally {
        saveButton.disabled = false;
    }
});

function markReminderCompletedInChecklist(reminder) {
    if (!reminder) return;
    let input = null;
    if (reminder.feedingSlot) {
        input = checklistForm.querySelector(`[data-kind="feeding"][value="${reminder.feedingSlot}"]`);
    } else if (reminder.dailyActivityId) {
        input = checklistForm.querySelector(`[data-kind="activity"][value="${reminder.dailyActivityId}"]`);
    } else if (reminder.trainingId) {
        input = checklistForm.querySelector(`[data-kind="training"][value="${reminder.trainingId}"]`);
    } else if (reminder.medicationId) {
        const group = checklistForm.querySelector(`.checklist-medication-group[data-id="${reminder.medicationId}"]`);
        input = Array.from(group?.querySelectorAll('[data-kind="medication"]') || [])
            .find((dose) => !dose.checked) || null;
    }
    if (input) input.checked = true;
}

document.addEventListener("reminder-completed", (event) => {
    if (checklistDirty()) {
        markReminderCompletedInChecklist(event.detail);
        showMessage("התזכורת עודכנה לכלב. הטופס נשאר פתוח כדי לשמור על שינויים שלא נשמרו; בדקו אותו לפני שמירה.");
        return;
    }
    loadChecklist().catch((error) => showMessage(error.message || "לא ניתן לרענן את הפעילויות.", true));
});

loadChecklist().catch((error) => {
    showMessage(error.message || "לא ניתן לטעון את הפעילויות. נסו שוב.", true);
    checklistForm.hidden = true;
    // Loading failed: keep a way back to the plan.
    document.querySelector("#back-to-plan").hidden = false;
});
