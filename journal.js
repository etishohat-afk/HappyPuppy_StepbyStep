// The dog journal screen: shows the journal of one dog for the last week / month / year
// (GET /api/dogs/:dogId/journal) and lets the user download the same period as a CSV file
// (GET /api/dogs/:dogId/journal/export).
const params = new URLSearchParams(window.location.search);
const dogId = params.get("dogId");
const periodSelect = document.querySelector("#journal-period");
const exportButton = document.querySelector("#journal-export-button");
const controls = document.querySelector("#journal-controls");
const tableWrap = document.querySelector("#journal-table-wrap");
const rowsBody = document.querySelector("#journal-rows");
const emptyNote = document.querySelector("#journal-empty");
const countNote = document.querySelector("#journal-count");
const message = document.querySelector("#journal-message");
const logoutButtons = document.querySelectorAll("#logout-button, #header-logout-button");
const menuToggle = document.querySelector("#app-menu-toggle");
const menuClose = document.querySelector("#app-menu-close");
const menuBackdrop = document.querySelector("#app-menu-backdrop");

// ---- Side menu (same behaviour as on the other app pages) ----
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

document.querySelector("#menu-ai-assistant").addEventListener("click", () => {
    closeMenu();
    document.querySelector("[data-ai-launcher]").click();
});

function openAppMenuAction(action) {
    window.location.assign(`/app?dogId=${encodeURIComponent(dogId)}&menuAction=${action}`);
}
document.querySelector("#menu-update-user").addEventListener("click", () => openAppMenuAction("user"));
document.querySelector("#menu-update-dog").addEventListener("click", () => openAppMenuAction("dog"));
document.querySelector("#menu-add-dog").addEventListener("click", () => openAppMenuAction("add-dog"));
document.querySelector("#menu-share-dog").addEventListener("click", () => openAppMenuAction("share"));
document.querySelector("#menu-leave-dog").addEventListener("click", () => openAppMenuAction("leave"));
document.querySelector("#menu-delete-account").addEventListener("click", () => openAppMenuAction("delete"));
document.querySelector("#menu-update-actions").addEventListener("click", () => {
    window.location.assign(`/app/actions?dogId=${encodeURIComponent(dogId)}`);
});
document.querySelector("#menu-journal").addEventListener("click", closeMenu);
document.querySelector("#menu-reminders").addEventListener("click", () => {
    window.location.assign(`/app/reminders?dogId=${encodeURIComponent(dogId)}`);
});

logoutButtons.forEach((button) => {
    button.addEventListener("click", async () => {
        logoutButtons.forEach((b) => { b.disabled = true; });
        try {
            const response = await fetch("/api/logout", { method: "POST" });
            if (!response.ok) throw new Error("Could not log out");
            window.location.assign("/");
        } catch {
            logoutButtons.forEach((b) => { b.disabled = false; });
            showMessage("לא ניתן להתנתק כרגע. נסו שוב.", true);
        }
    });
});

// ---- Journal ----
function showMessage(text, isError = false) {
    message.textContent = text;
    message.classList.toggle("error", isError);
}

function validDogId() {
    return Boolean(dogId) && /^\d+$/.test(dogId) && Number(dogId) >= 1;
}

function renderEntries(entries) {
    // textContent only: notes are free text typed by users and must never be parsed as HTML.
    rowsBody.replaceChildren(...entries.map((entry) => {
        const row = document.createElement("tr");
        row.dataset.source = entry.source;
        const dateParts = String(entry.date ?? "").trim().split(/\s+/);
        const values = [dateParts, entry.type, entry.event, entry.detail];
        for (const value of values) {
            const cell = document.createElement("td");
            if (Array.isArray(value)) {
                const dateLine = document.createElement("span");
                dateLine.className = "journal-date";
                dateLine.textContent = value[0] || "";
                const timeLine = document.createElement("span");
                timeLine.className = "journal-time";
                timeLine.textContent = value[1] || "";
                cell.append(dateLine, timeLine);
            } else {
                cell.textContent = value ?? "";
            }
            row.append(cell);
        }
        return row;
    }));
    const hasEntries = entries.length > 0;
    tableWrap.hidden = !hasEntries;
    emptyNote.hidden = hasEntries;
    countNote.hidden = !hasEntries;
    countNote.textContent = `${entries.length} רשומות`;
}

// Latest request wins: if the user switches the period quickly, an older, slower answer must
// not overwrite the newer one.
let loadCounter = 0;

async function loadJournal() {
    const myLoad = ++loadCounter;
    showMessage("");
    const response = await fetch(
        `/api/dogs/${encodeURIComponent(dogId)}/journal?period=${encodeURIComponent(periodSelect.value)}`);
    const data = await response.json().catch(() => ({}));
    if (myLoad !== loadCounter) return;
    if (response.status === 401) {
        window.location.replace("/");
        return;
    }
    if (!response.ok) throw new Error(data.error || "לא ניתן לטעון את היומן.");
    document.querySelector("#journal-dog-name").textContent = data.dog.name;
    document.querySelector("#back-to-plan").href = `/app?dogId=${encodeURIComponent(data.dog.id)}`;
    document.querySelector("#back-to-plan").hidden = false;
    document.querySelector("#menu-reminders").disabled = false;
    window.HappyPuppyReminderNotifications.setDogId(data.dog.id);
    for (const id of ["#menu-update-actions", "#menu-journal", "#menu-leave-dog"]) {
        document.querySelector(id).disabled = false;
    }
    // Only the owner and co-owners may edit or share the dog; a sitter can still view the journal.
    for (const id of ["#menu-update-dog", "#menu-share-dog"]) {
        document.querySelector(id).disabled = data.dog.role === "sitter";
    }
    controls.hidden = false;
    renderEntries(data.entries);
}

async function refresh() {
    try {
        await loadJournal();
    } catch (error) {
        tableWrap.hidden = true;
        emptyNote.hidden = true;
        countNote.hidden = true;
        showMessage(error.message || "לא ניתן לטעון את היומן.", true);
    }
}

periodSelect.addEventListener("change", refresh);

exportButton.addEventListener("click", async () => {
    showMessage("");
    exportButton.disabled = true;
    try {
        const period = periodSelect.value;
        const response = await fetch(
            `/api/dogs/${encodeURIComponent(dogId)}/journal/export?period=${encodeURIComponent(period)}`);
        if (response.status === 401) {
            window.location.assign("/");
            return;
        }
        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            showMessage(data.error || "הייצוא נכשל. נסו שוב.", true);
            return;
        }
        const url = URL.createObjectURL(await response.blob());
        const link = document.createElement("a");
        link.href = url;
        link.download = `journal-${dogId}-${period}.csv`;
        document.body.append(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
        showMessage("הקובץ הורד.");
    } catch {
        showMessage("הייצוא נכשל. נסו שוב.", true);
    } finally {
        exportButton.disabled = false;
    }
});

if (validDogId()) {
    refresh();
} else {
    showMessage("קישור הכלב אינו תקין.", true);
}
