const userName = document.querySelector("#user-name");
const appMessage = document.querySelector("#app-message");
const logoutButtons = document.querySelectorAll("#logout-button, #header-logout-button");
const dogSetup = document.querySelector("#dog-setup");
const dogForm = document.querySelector("#dog-form");
const dogFormMessage = document.querySelector("#dog-form-message");
const dogSetupTitle = document.querySelector("#dog-setup-title");
const dogEditBack = document.querySelector("#dog-edit-back");
const dogType = document.querySelector("#dog-type");
const dogSubtype = document.querySelector("#dog-subtype");
const medicationFields = [
    dogForm.elements.medicationName,
    dogForm.elements.medicationFrequency,
    dogForm.elements.medicationDosage,
    dogForm.elements.medicationUnit,
];
const medicationNotes = dogForm.elements.medicationNotes;
const dogRequiredFields = Array.from(dogForm.querySelectorAll("[required]"));
const existingDogs = document.querySelector("#existing-dogs");
const existingDogSelect = document.querySelector("#existing-dog-select");
const growthPlan = document.querySelector("#growth-plan");
const dogPlanSummary = document.querySelector("#dog-plan-summary");
const updateActionsButton = document.querySelector("#update-actions-button");
const menuActionsButton = document.querySelector("#menu-update-actions");
const menuRemindersButton = document.querySelector("#menu-reminders");
const openRemindersButton = document.querySelector("#open-reminders-button");
const dogSetupMode = new URLSearchParams(window.location.search).get("setup") === "dog";
const appUrlParams = new URLSearchParams(window.location.search);
const dogIdFromUrl = appUrlParams.get("dogId");
const menuActionFromUrl = appUrlParams.get("menuAction");
let currentDogId = null;
let currentUser = null;
let editingDogId = null;
let pendingDogUpdate = null;
let existingDogsVisibleBeforeEditing = false;
// Snapshot of the dog form taken when it opens for editing/adding. If the form no longer matches
// it, the user has unsaved changes. null = no snapshot (e.g. the very first dog's form).
let dogFormBaseline = null;
const dogUpdateDialog = document.querySelector("#dog-update-dialog");
const confirmDogUpdateButton = document.querySelector("#confirm-dog-update");

// Shared validation helpers for inline field-level errors
function getFieldErrorEl(input) {
    const id = input.getAttribute('aria-describedby');
    return id ? document.querySelector(`#${id}`) : null;
}

function showFieldError(input, message) {
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
    const errorEl = getFieldErrorEl(input);
    if (!errorEl) return;
    errorEl.hidden = !message;
    const textEl = errorEl.querySelector('.field-error-text');
    if (textEl) textEl.textContent = message || '';
}

function clearFieldError(input) {
    showFieldError(input, '');
}

function getEmailError(value) {
    if (!value) return 'יש להזין כתובת דוא״ל.';
    const valid = /^[^\s@]+@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,}|xn--[a-z0-9-]{2,})$/i.test(value);
    return valid ? '' : 'יש להזין כתובת דוא״ל תקינה.';
}

function getPhoneError(value) {
    if (!value) return 'יש להזין מספר טלפון.';
    return /^05\d{8}$/.test(value) ? '' : 'יש להזין מספר טלפון נייד בן 10 ספרות, למשל 0501234567.';
}

const menuToggle = document.querySelector("#app-menu-toggle");
const menuClose = document.querySelector("#app-menu-close");
const menuBackdrop = document.querySelector("#app-menu-backdrop");

function dogFormDirty() {
    return dogFormBaseline !== null && !dogSetup.hidden &&
        UnsavedChanges.formState(dogForm) !== dogFormBaseline;
}

// True if it is fine to leave the dog form: nothing changed, or the user chose to discard.
async function confirmDiscardDogForm() {
    return !dogFormDirty() || UnsavedChanges.confirmLeave();
}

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
UnsavedChanges.guardLink(document.querySelector(".brand"), dogFormDirty);
menuClose.addEventListener("click", closeMenu);
menuBackdrop.addEventListener("click", closeMenu);
document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeMenu();
});

async function loadCurrentUser() {
    const response = await fetch("/api/me");
    if (response.status === 401) {
        window.location.replace("/");
        return false;
    }
    if (!response.ok) {
        throw new Error("Could not load the current user");
    }

    const data = await response.json();
    currentUser = data.user;
    showUserName(data.user.name);
    return true;
}

function showUserName(name) {
    userName.textContent = name;
    document.querySelector("#dog-owner-name").textContent = name;
}

function addOption(select, value, label) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    select.append(option);
}

function addSummaryItem(label, value) {
    const item = document.createElement("div");
    if (["מין", "כלב ראשון", "מסורס/מעוקרת"].includes(label)) {
        item.className = "plan-summary-compact";
    }
    const term = document.createElement("dt");
    const description = document.createElement("dd");
    term.textContent = label;
    description.textContent = value;
    item.append(term, description);
    dogPlanSummary.append(item);
}

function addMessageItem(list, message) {
    const item = document.createElement("li");
    item.textContent = message;
    list.replaceChildren(item);
}

function updatePlanActivityUpdatedAt(value) {
    const note = document.querySelector("#program-last-updated");
    const time = document.querySelector("#program-last-updated-time");
    if (!value) {
        note.hidden = true;
        time.textContent = "";
        time.removeAttribute("datetime");
        return;
    }
    const date = new Date(value);
    time.dateTime = date.toISOString();
    time.textContent = new Intl.DateTimeFormat("he-IL", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
    }).format(date);
    note.hidden = false;
}

function renderGrowthPlan(data) {
    const { dog } = data;
    currentDogId = dog.id;
    menuRemindersButton.disabled = false;
    window.HappyPuppyReminderNotifications.setDogId(dog.id);
    updatePlanActivityUpdatedAt(data.lastUpdated);
    menuActionsButton.disabled = false;
    menuJournalButton.disabled = false;
    // The owner and co-owners ("managers") can edit and share the dog. A sitter can only view it
    // and tick its daily checklist (the server enforces this too). Everyone can give up their access.
    const isSitter = dog.role === "sitter";
    document.querySelector("#menu-update-dog").disabled = isSitter;
    document.querySelector("#menu-share-dog").disabled = isSitter;
    document.querySelector("#menu-leave-dog").disabled = false;
    document.querySelector("#shared-dog-note").hidden = !isSitter;
    document.querySelector("#program-dog-name").textContent = dog.name;
    document.querySelector("#welcome-intro").textContent = `הנה התוכנית האישית של ${dog.name}.`;
    document.querySelector("#activity-plan-title").textContent = `פעילויות מומלצות ל${dog.name}`;
    document.querySelector("#training-plan-title").textContent = `אילוף נדרש ומומלץ ל${dog.name}`;
    appMessage.textContent = "";

    dogPlanSummary.replaceChildren();
    addSummaryItem("סוג ותת-סוג", [dog.type, dog.subtype].filter(Boolean).join(" — "));
    addSummaryItem(
        "גיל",
        dog.age_months < 1 ? "פחות מחודש" : `${dog.age_months} חודשים (${dog.age_name})`
    );
    const weightLevelName = ({
        1: "מתחת לטווח ",
        2: "בתוך הטווח ",
        3: "מעל הטווח ",
    })[dog.weight_level] || "טווח לא זמין";
    addSummaryItem("משקל לפי טווח הסוג", `${dog.weight} ק״ג — ${weightLevelName}`);
    addSummaryItem("רמת פעילות", ({ 1: "לא פעיל", 2: "פעיל", 3: "פעיל מאוד" })[dog.activity_level]);
    addSummaryItem("מין", dog.is_male ? "זכר" : "נקבה");
    addSummaryItem("כלב ראשון", dog.is_first ? "כן" : "לא");
    addSummaryItem("מסורס/מעוקרת", dog.is_spayed ? "כן" : "לא");

    document.querySelector("#program-food").textContent = dog.food_and_feeding ||
        "עדיין אין במאגר התאמת מזון לכלב בגיל זה. לא נציג המלצה משוערת.";

    const activities = document.querySelector("#program-activities");
    if (data.activities.length === 0) {
        addMessageItem(activities, "לא נמצאו פעילויות מתאימות במאגר.");
    } else {
        activities.replaceChildren(...data.activities.map((activity) => {
            const item = document.createElement("li");
            item.textContent = activity.type ? `${activity.name} — ${activity.type}` : activity.name;
            return item;
        }));
    }

    const training = document.querySelector("#program-training");
    if (data.training.length === 0) {
        addMessageItem(training, "כל תרגילי האילוף שבמאגר סומנו כהושלמו.");
    } else {
        const levelNames = { 1: "נדרש", 2: "מומלץ", 3: "העשרה" };
        training.replaceChildren(...data.training.map((exercise) => {
            const item = document.createElement("li");
            const title = document.createElement("strong");
            title.textContent = `${exercise.name} (${levelNames[exercise.level] || "אילוף"})`;
            item.append(title);
            if (exercise.description) {
                const description = document.createElement("span");
                description.textContent = exercise.description;
                item.append(description);
            }
            return item;
        }));
    }

    dogSetup.hidden = true;
    growthPlan.hidden = false;
}

function updateMedicationRequirements() {
    const medicationNameEntered = medicationFields[0].value.trim() !== "";
    const otherMedicationDetailsEntered = medicationFields.slice(1)
        .some((field) => field.value.trim() !== "") || medicationNotes.value.trim() !== "";
    medicationFields.forEach((field, index) => {
        field.required = index === 0
            ? !medicationNameEntered && otherMedicationDetailsEntered
            : medicationNameEntered;
    });
}

function setDogEditingMode(isEditing) {
    dogRequiredFields.forEach((field) => { field.required = !isEditing; });
    dogForm.elements.name.readOnly = isEditing;
    updateMedicationRequirements();
}

const dogFieldErrors = {
    name: { input: () => dogForm.elements.name, message: () => dogForm.elements.name.value.trim() ? '' : 'יש להזין שם כלב.' },
    type: { input: () => dogType, message: () => dogType.value ? '' : 'יש לבחור סוג כלב.' },
    subtype: { input: () => dogSubtype, message: () => (!dogSubtype.disabled && !dogSubtype.value) ? 'יש לבחור תת-סוג כלב.' : '' },
    weight: { input: () => dogForm.elements.weight, message: () => {
        const v = dogForm.elements.weight.value.trim();
        if (!v) return 'יש להזין משקל.';
        return /^(0\.[0-9]{1,2}|[1-9][0-9]?(\.[0-9]{1,2})?)$/.test(v) ? '' : 'יש להזין משקל תקין בין 0.01 ל-99.99 (לדוגמה 12.5).';
    }},
    birthdate: { input: () => dogForm.elements.birthdate, message: () => dogForm.elements.birthdate.value ? '' : 'יש להזין תאריך לידה.' },
    activityLevel: { input: () => dogForm.elements.activityLevel, message: () => dogForm.elements.activityLevel.value ? '' : 'יש לבחור רמת פעילות.' },
};

function validateDogField(key, showError) {
    const { input, message } = dogFieldErrors[key];
    const el = input();
    const msg = el.required ? message() : '';
    showFieldError(el, showError ? msg : '');
    return !msg;
}

function validateDogGenderField(showError) {
    const firstRadio = dogForm.querySelector('[name="isMale"]');
    const msg = firstRadio && firstRadio.required && !dogForm.querySelector('[name="isMale"]:checked') ? 'יש לבחור מין.' : '';
    const errorEl = document.querySelector('#dog-gender-error');
    if (errorEl) {
        errorEl.hidden = !showError || !msg;
        const textEl = errorEl.querySelector('.field-error-text');
        if (textEl) textEl.textContent = showError ? msg : '';
    }
    if (firstRadio) firstRadio.setAttribute('aria-invalid', showError && msg ? 'true' : 'false');
    return !msg;
}

function validateDogForm(showErrors) {
    let valid = true;
    for (const key of Object.keys(dogFieldErrors)) {
        if (!validateDogField(key, showErrors)) valid = false;
    }
    if (!validateDogGenderField(showErrors)) valid = false;
    return valid;
}

function clearDogFormErrors() {
    Object.keys(dogFieldErrors).forEach((key) => clearFieldError(dogFieldErrors[key].input()));
    const genderError = document.querySelector('#dog-gender-error');
    if (genderError) genderError.hidden = true;
    dogForm.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
}

updateActionsButton.addEventListener("click", () => {
    if (currentDogId === null) return;
    window.location.assign(`/app/actions?dogId=${encodeURIComponent(currentDogId)}`);
});

// The journal screen (view the last week / month / year and download it as CSV).
const journalButton = document.querySelector("#journal-button");
const menuJournalButton = document.querySelector("#menu-journal");

journalButton.addEventListener("click", () => {
    if (currentDogId === null) return;
    window.location.assign(`/app/journal?dogId=${encodeURIComponent(currentDogId)}`);
});

menuJournalButton.addEventListener("click", async () => {
    if (currentDogId === null) return;
    closeMenu();
    if (!(await confirmDiscardDogForm())) return;
    window.location.assign(`/app/journal?dogId=${encodeURIComponent(currentDogId)}`);
});

async function startDogEdit() {
    if (currentDogId === null) return;
    closeMenu();
    if (!(await confirmDiscardDogForm())) return;
    try {
        await openDogEditor(currentDogId);
    } catch {
        appMessage.textContent = "לא ניתן לטעון את פרטי הכלב לעריכה. נסו שוב.";
    }
}

document.querySelector("#menu-update-dog").addEventListener("click", startDogEdit);

menuActionsButton.addEventListener("click", async () => {
    if (currentDogId === null) return;
    closeMenu();
    if (!(await confirmDiscardDogForm())) return;
    window.location.assign(`/app/actions?dogId=${encodeURIComponent(currentDogId)}`);
});

function openReminders() {
    if (currentDogId === null) return;
    window.location.assign(`/app/reminders?dogId=${encodeURIComponent(currentDogId)}`);
}

openRemindersButton.addEventListener("click", openReminders);
menuRemindersButton.addEventListener("click", async () => {
    closeMenu();
    if (!(await confirmDiscardDogForm())) return;
    openReminders();
});

document.addEventListener("reminder-completed", async () => {
    if (currentDogId === null) return;
    try {
        const response = await fetch(`/api/dogs/${encodeURIComponent(currentDogId)}/program`);
        const data = await response.json().catch(() => ({}));
        if (response.status === 401) {
            window.location.replace("/");
            return;
        }
        if (!response.ok) throw new Error(data.error || "Could not refresh the plan activity time");
        updatePlanActivityUpdatedAt(data.lastUpdated);
    } catch {
        appMessage.textContent = "הפעילות עודכנה, אך לא ניתן לרענן את שעת העדכון בתוכנית.";
    }
});

dogEditBack.addEventListener("click", async () => {
    if (!(await confirmDiscardDogForm())) return;
    dogFormBaseline = null;
    editingDogId = null;
    dogSetup.hidden = true;
    // Only show the plan if a dog was actually chosen; otherwise the user returns to the dog picker.
    growthPlan.hidden = currentDogId === null;
    existingDogs.hidden = !existingDogsVisibleBeforeEditing;
    dogEditBack.hidden = true;
    setDogEditingMode(false);
    dogSetupTitle.textContent = "ספרו לנו על הכלב שלכם";
    dogForm.querySelector(".dog-submit").textContent = "שמירת פרטי הכלב";
});

// "Add a dog" (side menu): opens an empty dog form for an existing user. Saving it goes through
// the normal POST /api/dogs flow, because editingDogId stays null.
async function openDogCreator() {
    closeMenu();
    // The form is already open for creating the first dog; nothing to switch.
    if (!dogSetup.hidden && editingDogId === null && dogFormBaseline === null) return;
    if (!(await confirmDiscardDogForm())) return;

    await loadDogTypes();
    existingDogsVisibleBeforeEditing = editingDogId !== null
        ? existingDogsVisibleBeforeEditing
        : !existingDogs.hidden;
    editingDogId = null;
    dogForm.reset();
    dogType.dispatchEvent(new Event("change"));
    clearDogFormErrors();
    setDogEditingMode(false);
    dogSetupTitle.textContent = "הוספת כלב חדש";
    dogForm.querySelector(".dog-submit").textContent = "שמירת פרטי הכלב";
    dogForm.querySelector(".dog-submit").disabled = false;
    dogEditBack.hidden = false;
    growthPlan.hidden = true;
    existingDogs.hidden = true;
    dogSetup.hidden = false;
    dogFormMessage.textContent = "";
    appMessage.textContent = "";
    dogFormBaseline = UnsavedChanges.formState(dogForm);
    dogSetup.scrollIntoView({ behavior: "smooth", block: "start" });
}

async function startDogAdd() {
    try {
        await openDogCreator();
    } catch {
        appMessage.textContent = "לא ניתן לפתוח את טופס הכלב. נסו שוב.";
    }
}

document.querySelector("#menu-add-dog").addEventListener("click", startDogAdd);

async function openDogEditor(dogId) {
    const [profileResponse] = await Promise.all([
        fetch(`/api/dogs/${encodeURIComponent(dogId)}/profile`),
        loadDogTypes(),
    ]);
    const profile = await profileResponse.json().catch(() => ({}));
    if (!profileResponse.ok) throw new Error(profile.error || "Could not load dog profile");

    const dog = profile.dog;
    const updatedNote = document.querySelector("#dog-updated-note");
    if (dog.updatedAt) {
        const date = new Date(dog.updatedAt);
        const dateText = new Intl.DateTimeFormat("he-IL", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            hourCycle: "h23",
        }).format(date);
        updatedNote.textContent = `עודכן לאחרונה ב ${dateText}${dog.updatedByName ? ` ע"י ${dog.updatedByName}` : ""}`;
        updatedNote.hidden = false;
    } else {
        updatedNote.textContent = "";
        updatedNote.hidden = true;
    }
    editingDogId = dog.id;
    dogForm.elements.name.value = dog.name;
    dogType.value = dog.type;
    dogType.dispatchEvent(new Event("change"));
    dogSubtype.value = String(dog.typeId);
    dogForm.elements.weight.value = dog.weight;
    dogForm.elements.birthdate.value = dog.birthdate;
    dogForm.elements.isFirst.checked = dog.isFirst;
    dogForm.elements.activityLevel.value = String(dog.activityLevel);
    dogForm.querySelector(`[name="isMale"][value="${dog.isMale ? "1" : "0"}"]`).checked = true;
    dogForm.elements.isSpayed.checked = dog.isSpayed;
    dogForm.elements.medicationName.value = dog.medication?.name || "";
    dogForm.elements.medicationFrequency.value = dog.medication?.frequency || "";
    dogForm.elements.medicationDosage.value = dog.medication?.dosage || "";
    dogForm.elements.medicationUnit.value = dog.medication?.unit || "";
    medicationNotes.value = dog.medication?.notes || "";
    setDogEditingMode(true);
    dogSetupTitle.textContent = `עדכון פרטי ${dog.name}`;
    dogForm.querySelector(".dog-submit").textContent = "שמירת שינויים";
    // Creating the dog leaves the button disabled (no double submit); editing needs it enabled again.
    dogForm.querySelector(".dog-submit").disabled = false;
    dogEditBack.hidden = false;
    growthPlan.hidden = true;
    existingDogsVisibleBeforeEditing = !existingDogs.hidden;
    existingDogs.hidden = true;
    dogSetup.hidden = false;
    dogFormMessage.textContent = "";
    dogFormBaseline = UnsavedChanges.formState(dogForm);
    dogSetup.scrollIntoView({ behavior: "smooth", block: "start" });
}

document.querySelector("#menu-ai-assistant").addEventListener("click", () => {
    closeMenu();
    document.querySelector("[data-ai-launcher]").click();
});

const accountDeleteDialog = document.querySelector("#account-delete-dialog");
const accountDeleteForm = document.querySelector("#account-delete-form");
const accountDeleteMessage = document.querySelector("#account-delete-message");
const delEmailInput = accountDeleteForm.elements.email;
const delPasswordInput = accountDeleteForm.elements.password;
const delConfirmInput = accountDeleteForm.elements.confirm;

function getDelEmailError() { return getEmailError(delEmailInput.value.trim()); }
function getDelPasswordError() { return delPasswordInput.value ? '' : 'יש להזין סיסמה.'; }
function getDelConfirmError() { return delConfirmInput.checked ? '' : 'יש לאשר שהמחיקה סופית.'; }

delEmailInput.addEventListener('input', () => showFieldError(delEmailInput, getDelEmailError()));
delEmailInput.addEventListener('blur', () => showFieldError(delEmailInput, getDelEmailError()));
delPasswordInput.addEventListener('input', () => showFieldError(delPasswordInput, getDelPasswordError()));
delPasswordInput.addEventListener('blur', () => showFieldError(delPasswordInput, getDelPasswordError()));
delConfirmInput.addEventListener('change', () => showFieldError(delConfirmInput, getDelConfirmError()));

function validateAccountDeleteForm(showErrors) {
    const emailErr = getDelEmailError();
    const passwordErr = getDelPasswordError();
    const confirmErr = getDelConfirmError();
    if (showErrors) {
        showFieldError(delEmailInput, emailErr);
        showFieldError(delPasswordInput, passwordErr);
        showFieldError(delConfirmInput, confirmErr);
    }
    return !emailErr && !passwordErr && !confirmErr;
}

document.querySelector("#menu-delete-account").addEventListener("click", () => {
    closeMenu();
    accountDeleteForm.reset();
    [delEmailInput, delPasswordInput, delConfirmInput].forEach(clearFieldError);
    accountDeleteMessage.textContent = "";
    accountDeleteDialog.showModal();
});

function closeAccountDeleteDialog() {
    accountDeleteDialog.close();
}

document.querySelector("#account-delete-close").addEventListener("click", closeAccountDeleteDialog);
document.querySelector("#account-delete-cancel").addEventListener("click", closeAccountDeleteDialog);

accountDeleteForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!validateAccountDeleteForm(true)) return;

    const submitButton = accountDeleteForm.querySelector(".account-delete-submit");
    const formData = new FormData(accountDeleteForm);
    submitButton.disabled = true;
    accountDeleteMessage.textContent = "";
    try {
        const response = await fetch("/api/delete-account", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                email: formData.get("email"),
                password: formData.get("password"),
            }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            accountDeleteMessage.textContent = data.error || "לא ניתן למחוק את החשבון. בדקו את הפרטים ונסו שוב.";
            return;
        }
        accountDeleteDialog.close();
        window.location.assign("/");
    } catch {
        accountDeleteMessage.textContent = "לא ניתן להתחבר לשרת. נסו שוב.";
    } finally {
        submitButton.disabled = false;
    }
});

const userUpdateDialog = document.querySelector("#user-update-dialog");
const userUpdateForm = document.querySelector("#user-update-form");
const userUpdateMessage = document.querySelector("#user-update-message");
let userFormBaseline = null;

function userFormDirty() {
    return userFormBaseline !== null && UnsavedChanges.formState(userUpdateForm) !== userFormBaseline;
}

document.querySelector("#menu-update-user").addEventListener("click", () => {
    if (!currentUser) return;
    closeMenu();
    userUpdateForm.reset();
    userUpdateForm.elements.name.value = currentUser.name;
    userUpdateForm.elements.email.value = currentUser.email;
    userUpdateForm.elements.phone.value = currentUser.phone;
    userUpdateMessage.textContent = "";
    Object.keys(userUpdateFieldErrors).forEach((key) => clearFieldError(userUpdateFieldErrors[key].input()));
    userFormBaseline = UnsavedChanges.formState(userUpdateForm);
    userUpdateDialog.showModal();
});

// Closing with unsaved edits asks first. This also covers the Escape key.
async function closeUserUpdateDialog() {
    if (userFormDirty() && !(await UnsavedChanges.confirmLeave())) return;
    userUpdateDialog.close();
}

userUpdateDialog.addEventListener("cancel", (event) => {
    if (!userFormDirty()) return;
    event.preventDefault();
    closeUserUpdateDialog();
});
userUpdateDialog.addEventListener("close", () => { userFormBaseline = null; });

document.querySelector("#user-update-close").addEventListener("click", closeUserUpdateDialog);
document.querySelector("#user-update-cancel").addEventListener("click", closeUserUpdateDialog);

const userUpdateFieldErrors = {
    name: { input: () => userUpdateForm.elements.name, message: () => userUpdateForm.elements.name.value.trim() ? '' : 'יש להזין שם משתמש.' },
    email: { input: () => userUpdateForm.elements.email, message: () => getEmailError(userUpdateForm.elements.email.value.trim()) },
    phone: { input: () => userUpdateForm.elements.phone, message: () => getPhoneError(userUpdateForm.elements.phone.value.trim()) },
};

function validateUserUpdateForm(showErrors) {
    let valid = true;
    for (const key of Object.keys(userUpdateFieldErrors)) {
        const { input, message } = userUpdateFieldErrors[key];
        const el = input();
        const msg = message();
        showFieldError(el, showErrors ? msg : '');
        if (msg) valid = false;
    }
    return valid;
}

Object.keys(userUpdateFieldErrors).forEach((key) => {
    const el = userUpdateFieldErrors[key].input();
    el.addEventListener('input', () => showFieldError(el, userUpdateFieldErrors[key].message()));
    el.addEventListener('blur', () => showFieldError(el, userUpdateFieldErrors[key].message()));
});

// ---- Sharing the dog (side menu "שיתוף הכלב", owner only) ----
// The owner enters the email of a registered user; that user can then see the dog and tick its
// daily checklist (GET/POST /api/dogs/:dogId/shares, DELETE /api/dogs/:dogId/shares/:userId).
const dogShareDialog = document.querySelector("#dog-share-dialog");
const dogShareForm = document.querySelector("#dog-share-form");
const dogShareMessage = document.querySelector("#dog-share-message");
const dogShareList = document.querySelector("#dog-share-list");
const dogShareEmpty = document.querySelector("#dog-share-empty");
const dogShareBackButton = document.querySelector("#dog-share-back");
let sharingDogId = null;

const SHARE_ROLE_LABELS = { owner: "בעלים", coowner: "בעלים משותף", sitter: "מטפל/ת" };

// Lists the owner first, then everyone the dog is shared with. Only sitters get a remove button:
// an owner or co-owner can't be removed by someone else, they can only give up their own ownership.
function renderShares(owner, shares) {
    dogShareList.replaceChildren();
    dogShareEmpty.hidden = shares.length > 0;
    for (const person of owner ? [owner, ...shares] : shares) {
        const item = document.createElement("li");
        item.append(`${person.name} (${person.email}) — ${SHARE_ROLE_LABELS[person.role]} `);
        if (person.role === "sitter") {
            const removeButton = document.createElement("button");
            removeButton.type = "button";
            removeButton.className = "secondary-button";
            removeButton.textContent = "הסרה";
            removeButton.addEventListener("click", () => removeShare(person.userId));
            item.append(removeButton);
        }
        dogShareList.append(item);
    }
}

async function loadShares() {
    const response = await fetch(`/api/dogs/${encodeURIComponent(sharingDogId)}/shares`);
    if (response.status === 401) {
        window.location.replace("/");
        return;
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "לא ניתן לטעון את רשימת השיתופים.");
    renderShares(data.owner, data.shares);
}

async function removeShare(userId) {
    dogShareMessage.textContent = "";
    try {
        const response = await fetch(
            `/api/dogs/${encodeURIComponent(sharingDogId)}/shares/${encodeURIComponent(userId)}`,
            { method: "DELETE" });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "לא ניתן להסיר את השיתוף.");
        await loadShares();
        dogShareMessage.textContent = "השיתוף הוסר.";
    } catch (error) {
        dogShareMessage.textContent = error.message;
    }
}

document.querySelector("#menu-share-dog").addEventListener("click", async () => {
    if (currentDogId === null) return;
    closeMenu();
    if (!(await confirmDiscardDogForm())) return;
    sharingDogId = currentDogId;
    document.querySelector("#dog-share-dog-name").textContent =
        document.querySelector("#program-dog-name").textContent;
    dogShareForm.reset();
    clearFieldError(shareEmailInput);
    dogShareMessage.textContent = "";
    dogShareBackButton.hidden = true;
    renderShares(null, []);
    dogShareDialog.showModal();
    try {
        await loadShares();
    } catch (error) {
        dogShareMessage.textContent = error.message;
    }
});

document.querySelector("#dog-share-close").addEventListener("click", () => dogShareDialog.close());
dogShareBackButton.addEventListener("click", () => {
    dogShareDialog.close();
    growthPlan.scrollIntoView({ behavior: "smooth", block: "start" });
});

const shareEmailInput = dogShareForm.elements.email;
function getShareEmailError() { return getEmailError(shareEmailInput.value.trim()); }
shareEmailInput.addEventListener('input', () => showFieldError(shareEmailInput, getShareEmailError()));
shareEmailInput.addEventListener('blur', () => showFieldError(shareEmailInput, getShareEmailError()));

dogShareForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const shareEmailErr = getShareEmailError();
    showFieldError(shareEmailInput, shareEmailErr);
    if (shareEmailErr) return;
    const submitButton = dogShareForm.querySelector("[type=submit]");
    submitButton.disabled = true;
    dogShareMessage.textContent = "";
    try {
        const response = await fetch(`/api/dogs/${encodeURIComponent(sharingDogId)}/shares`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                email: dogShareForm.elements.email.value,
                role: dogShareForm.elements.role.value,
            }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "לא ניתן לשתף את הכלב.");
        dogShareForm.reset();
        await loadShares();
        dogShareMessage.textContent =
            `הכלב שותף עם ${data.share.name} (${SHARE_ROLE_LABELS[data.share.role]}).`;
        dogShareBackButton.hidden = false;
    } catch (error) {
        dogShareMessage.textContent = error.message;
    } finally {
        submitButton.disabled = false;
    }
});

// ---- Giving up the dog (side menu "הסרת מעקב על הכלב") ----
// Sitters and co-owners just lose their access. The owner can give up only if the dog has a
// co-owner, who then becomes the owner; otherwise the server answers 409 and we show why.
const leaveDogConfirmDialog = document.querySelector("#leave-dog-confirm-dialog");
const leaveDogConfirmMessage = document.querySelector("#leave-dog-confirm-message");
const leaveDogResultDialog = document.querySelector("#leave-dog-result-dialog");
const leaveDogResultMessage = document.querySelector("#leave-dog-result-message");

document.querySelector("#cancel-leave-dog").addEventListener("click", () => leaveDogConfirmDialog.close());
document.querySelector("#close-leave-dog-result").addEventListener("click", () => leaveDogResultDialog.close());

document.querySelector("#menu-leave-dog").addEventListener("click", async () => {
    if (currentDogId === null) return;
    closeMenu();
    if (!(await confirmDiscardDogForm())) return;
    const dogName = document.querySelector("#program-dog-name").textContent;
    leaveDogConfirmMessage.textContent =
        `להסיר את המעקב על ${dogName}? הכלב יוסר מהחשבון שלך.`;
    leaveDogConfirmDialog.showModal();
});

document.querySelector("#confirm-leave-dog").addEventListener("click", async () => {
    if (currentDogId === null) return;
    leaveDogConfirmDialog.close();
    const confirmButton = document.querySelector("#confirm-leave-dog");
    confirmButton.disabled = true;
    try {
        const response = await fetch(`/api/dogs/${encodeURIComponent(currentDogId)}/leave`, { method: "POST" });
        const data = await response.json().catch(() => ({}));
        if (response.status === 401) {
            window.location.replace("/");
            return;
        }
        if (!response.ok) throw new Error(data.error || "לא ניתן להסיר את המעקב על הכלב.");
        window.location.assign("/app");
    } catch (error) {
        appMessage.textContent = error.message;
        leaveDogResultMessage.textContent = error.message;
        leaveDogResultDialog.showModal();
    } finally {
        confirmButton.disabled = false;
    }
});

userUpdateForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!validateUserUpdateForm(true)) return;

    const submitButton = userUpdateForm.querySelector("[type=submit]");
    const formData = new FormData(userUpdateForm);
    submitButton.disabled = true;
    userUpdateMessage.textContent = "";
    try {
        const response = await fetch("/api/me", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                name: formData.get("name"),
                email: formData.get("email"),
                phone: formData.get("phone"),
                newPassword: formData.get("newPassword"),
                currentPassword: formData.get("currentPassword"),
            }),
        });
        const data = await response.json().catch(() => ({}));
        if (response.status === 401) {
            window.location.replace("/");
            return;
        }
        if (!response.ok) {
            userUpdateMessage.textContent = data.error || "לא ניתן לעדכן את הפרטים. נסו שוב.";
            return;
        }
        currentUser = data.user;
        showUserName(currentUser.name);
        userUpdateDialog.close();
        appMessage.textContent = "פרטי המשתמש עודכנו.";
    } catch {
        userUpdateMessage.textContent = "לא ניתן להתחבר לשרת. נסו שוב.";
    } finally {
        submitButton.disabled = false;
    }
});

async function loadGrowthPlan(dogId) {
    const response = await fetch(`/api/dogs/${encodeURIComponent(dogId)}/program`);
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) {
        window.location.replace("/");
        return;
    }
    if (!response.ok) {
        throw new Error(data.error || "Could not load the growth plan");
    }
    renderGrowthPlan(data);
}

async function loadDogTypes() {
    const response = await fetch("/api/dogs/params");
    if (response.status === 401) {
        window.location.replace("/");
        return;
    }
    if (!response.ok) {
        throw new Error("Could not load dog types");
    }

    const data = await response.json();
    const byType = new Map();
    for (const breed of data.breeds) {
        if (!byType.has(breed.type)) {
            byType.set(breed.type, []);
        }
        byType.get(breed.type).push(breed);
    }

    dogType.replaceChildren(new Option("בחרו סוג כלב", ""));
    dogType.dataset.breeds = JSON.stringify(Array.from(byType.entries()));
    for (const type of byType.keys()) {
        addOption(dogType, type, type);
    }
}

// Fills the "choose a dog" dropdown. It is only shown when the user has more than one dog.
function populateDogSelect(dogs) {
    if (dogs.length > 1) {
        // The placeholder only shows until a dog is chosen; it can't be picked again from the list.
        const placeholder = new Option("בחרו כלב", "", true, true);
        placeholder.disabled = true;
        placeholder.hidden = true;
        existingDogSelect.replaceChildren(placeholder);
        for (const dog of dogs) {
            addOption(existingDogSelect, dog.id, dog.role === "owner" ? dog.name : `${dog.name} (משותף)`);
        }
        existingDogs.hidden = false;
    } else {
        existingDogs.hidden = true;
    }
}

// After a new dog is saved, reload the user's dogs so the dropdown includes it.
async function refreshDogSelect(selectedDogId) {
    try {
        const response = await fetch("/api/dogs");
        if (!response.ok) return;
        const data = await response.json();
        if (!Array.isArray(data.dogs)) return;
        populateDogSelect(data.dogs);
        existingDogSelect.value = String(selectedDogId);
    } catch {
        // The plan itself still loads; the dropdown is refreshed on the next page load.
    }
}

async function loadExistingDogs() {
    const response = await fetch("/api/dogs");
    if (response.status === 401) {
        window.location.replace("/");
        return;
    }
    if (!response.ok) {
        throw new Error("Could not load the user's dogs");
    }

    const data = await response.json();
    if (!Array.isArray(data.dogs)) {
        throw new Error("The dog list response is invalid");
    }

    if (data.dogs.length === 0) {
        window.history.replaceState(null, "", "/app");
        existingDogs.hidden = true;
        growthPlan.hidden = true;
        dogSetup.hidden = false;
        document.querySelector("#welcome-intro").textContent =
            "הוסיפו את פרטי הכלב כדי לקבל תוכנית גידול אישית.";
        await loadDogTypes();
        return;
    }

    dogSetup.hidden = true;
    populateDogSelect(data.dogs);

    if (dogIdFromUrl !== null) {
        const dogId = Number(dogIdFromUrl);
        if (!Number.isSafeInteger(dogId) || dogId < 1) {
            appMessage.textContent = "קישור התוכנית אינו תקין.";
            return;
        }
        existingDogSelect.value = String(dogId);
        await loadGrowthPlan(dogId);
        return;
    }

    if (data.dogs.length === 1) {
        const dogId = data.dogs[0].id;
        window.history.replaceState(null, "", `/app?dogId=${encodeURIComponent(dogId)}`);
        await loadGrowthPlan(dogId);
        return;
    }

    document.querySelector("#welcome-intro").textContent =
        "בחרו כלב כדי לצפות בתוכנית הגידול האישית.";
}

if (dogSetupMode) {
    dogSetup.hidden = false;
    document.querySelector("#welcome-intro").textContent =
        "ברוכים הבאים! ספרו לנו קצת על הכלב שלכם כדי שנתחיל.";
    loadDogTypes().catch(() => {
        dogFormMessage.textContent = "לא ניתן לטעון את רשימת סוגי הכלבים. נסו לרענן את הדף.";
    });
}

// Coming from another page with "update dog" / "add dog", the plan is kept out of sight until the
// form is ready, so the user doesn't see the plan flash by first (see body.menu-action-pending).
if (["dog", "add-dog"].includes(menuActionFromUrl)) {
    document.body.classList.add("menu-action-pending");
}

loadCurrentUser()
    .then(async (authenticated) => {
        if (!authenticated || dogSetupMode) return;
        await loadExistingDogs();
        await openRequestedMenuAction();
    })
    .catch(() => {
        const message = dogSetupMode || !dogSetup.hidden ? dogFormMessage : appMessage;
        message.textContent = "לא ניתן לטעון את פרטי החשבון או הכלבים. נסו לרענן את הדף.";
    })
    .finally(() => {
        document.body.classList.remove("menu-action-pending");
    });

async function openRequestedMenuAction() {
    const menuActionButtons = {
        user: "#menu-update-user",
        dog: "#menu-update-dog",
        "add-dog": "#menu-add-dog",
        share: "#menu-share-dog",
        leave: "#menu-leave-dog",
        delete: "#menu-delete-account",
        ai: "#menu-ai-assistant",
    };
    const selector = menuActionButtons[menuActionFromUrl];
    if (!selector) return;

    const url = new URL(window.location.href);
    url.searchParams.delete("menuAction");
    window.history.replaceState(null, "", `${url.pathname}${url.search}`);
    if (menuActionFromUrl === "dog") {
        await startDogEdit();
    } else if (menuActionFromUrl === "add-dog") {
        await startDogAdd();
    } else {
        document.querySelector(selector).click();
    }
}

// Choosing a dog in the dropdown opens its plan right away (there is no "show" button).
existingDogSelect.addEventListener("change", async () => {
    const dogId = Number(existingDogSelect.value);
    if (!Number.isSafeInteger(dogId) || dogId < 1) return;

    existingDogSelect.disabled = true;
    window.history.replaceState(null, "", `/app?dogId=${encodeURIComponent(dogId)}`);
    appMessage.textContent = "טוענים את התוכנית האישית...";
    try {
        await loadGrowthPlan(dogId);
        growthPlan.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch {
        appMessage.textContent = "לא ניתן לטעון את התוכנית. נסו לרענן את הדף.";
    } finally {
        existingDogSelect.disabled = false;
    }
});

dogType.addEventListener("change", () => {
    const breeds = new Map(JSON.parse(dogType.dataset.breeds || "[]"));
    const matches = breeds.get(dogType.value) || [];
    dogSubtype.replaceChildren(new Option("בחרו תת-סוג", ""));
    dogSubtype.disabled = matches.length === 0;
    for (const breed of matches) {
        addOption(dogSubtype, breed.id, breed.subtype || "ללא תת-סוג");
    }
});

// Live validation for dog form required fields
Object.keys(dogFieldErrors).forEach((key) => {
    const el = dogFieldErrors[key].input();
    const eventType = el.tagName === 'SELECT' ? 'change' : 'input';
    el.addEventListener(eventType, () => { if (el.required) validateDogField(key, true); });
    el.addEventListener('blur', () => { if (el.required) validateDogField(key, true); });
});
dogForm.querySelectorAll('[name="isMale"]').forEach((radio) => {
    radio.addEventListener('change', () => validateDogGenderField(true));
});

medicationFields.forEach((input) => {
    input.addEventListener("input", updateMedicationRequirements);
});
dogForm.elements.medicationUnit.addEventListener("change", updateMedicationRequirements);
medicationNotes.addEventListener("input", updateMedicationRequirements);

dogForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!validateDogForm(true) || !dogForm.checkValidity()) {
        return;
    }

    const formData = new FormData(dogForm);
    const medicationName = formData.get("medicationName").trim();
    const subtype = formData.get("subtype");
    const activityLevel = formData.get("activityLevel");
    const isMale = formData.get("isMale");
    const body = {
        name: formData.get("name").trim(),
        typeId: subtype ? Number(subtype) : undefined,
        weight: formData.get("weight"),
        birthdate: formData.get("birthdate"),
        isFirst: formData.has("isFirst"),
        activityLevel: activityLevel ? Number(activityLevel) : undefined,
        isMale: isMale === null ? undefined : isMale === "1",
        isSpayed: formData.has("isSpayed"),
        medication: medicationName || medicationNotes.value.trim() ? {
            name: formData.get("medicationName"),
            frequency: formData.get("medicationFrequency"),
            dosage: formData.get("medicationDosage"),
            unit: formData.get("medicationUnit"),
            notes: medicationNotes.value,
        } : null,
    };

    if (editingDogId !== null) {
        pendingDogUpdate = body;
        dogUpdateDialog.showModal();
        return;
    }

    const submitButton = dogForm.querySelector(".dog-submit");
    submitButton.disabled = true;
    dogFormMessage.textContent = "";
    let dogSaved = false;
    try {
        const response = await fetch("/api/dogs", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            dogFormMessage.textContent = data.error || "לא ניתן לשמור את פרטי הכלב. נסו שוב.";
            return;
        }

        dogSaved = true;
        dogFormBaseline = null;
        window.history.replaceState(null, "", `/app?dogId=${encodeURIComponent(data.dogId)}`);
        dogSetup.hidden = true;
        dogEditBack.hidden = true;
        dogSetupTitle.textContent = "ספרו לנו על הכלב שלכם";
        await refreshDogSelect(data.dogId);
        appMessage.textContent = "פרטי הכלב נשמרו. טוענים את התוכנית האישית...";
        try {
            await loadGrowthPlan(data.dogId);
            growthPlan.scrollIntoView({ behavior: "smooth", block: "start" });
        } catch {
            appMessage.textContent = "פרטי הכלב נשמרו, אך לא ניתן לטעון את התוכנית. רעננו את הדף כדי לנסות שוב.";
        }
    } catch {
        if (dogSaved) {
            appMessage.textContent = "פרטי הכלב נשמרו, אך לא ניתן לטעון את התוכנית. רעננו את הדף כדי לנסות שוב.";
        } else {
            dogFormMessage.textContent = "לא ניתן להתחבר לשרת. נסו שוב.";
        }
    } finally {
        submitButton.disabled = dogSaved;
    }
});

// "Back to editing": close the dialog and keep the edit form exactly as the user left it,
// so they can fix their changes. Nothing is saved.
document.querySelector("#cancel-dog-update").addEventListener("click", () => {
    pendingDogUpdate = null;
    dogUpdateDialog.close();
});

confirmDogUpdateButton.addEventListener("click", async () => {
    if (editingDogId === null || pendingDogUpdate === null) return;
    confirmDogUpdateButton.disabled = true;
    dogFormMessage.textContent = "";
    try {
        const response = await fetch(`/api/dogs/${encodeURIComponent(editingDogId)}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(pendingDogUpdate),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            dogUpdateDialog.close();
            dogFormMessage.textContent = data.error || "לא ניתן לעדכן את פרטי הכלב. נסו שוב.";
            return;
        }
        dogUpdateDialog.close();
        pendingDogUpdate = null;
        dogFormBaseline = null;
        existingDogs.hidden = !existingDogsVisibleBeforeEditing;
        dogEditBack.hidden = true;
        setDogEditingMode(false);
        dogForm.querySelector(".dog-submit").textContent = "שמירת פרטי הכלב";
        dogSetupTitle.textContent = "ספרו לנו על הכלב שלכם";
        window.history.replaceState(null, "", `/app?dogId=${encodeURIComponent(data.dogId)}`);
        appMessage.textContent = "התוכנית עודכנה. טוענים את התוכנית האישית...";
        await loadGrowthPlan(data.dogId);
        editingDogId = null;
        growthPlan.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch {
        dogUpdateDialog.close();
        dogFormMessage.textContent = "לא ניתן להתחבר לשרת או לטעון את התוכנית. נסו לרענן את הדף.";
    } finally {
        confirmDogUpdateButton.disabled = false;
    }
});

logoutButtons.forEach((button) => {
    button.addEventListener("click", async () => {
        logoutButtons.forEach((logoutButton) => { logoutButton.disabled = true; });
        appMessage.textContent = "";
        try {
            const response = await fetch("/api/logout", { method: "POST" });
            if (!response.ok) {
                throw new Error("Could not log out");
            }
            window.location.assign("/");
        } catch {
            appMessage.textContent = "לא ניתן להתנתק כרגע. נסו שוב.";
            logoutButtons.forEach((logoutButton) => { logoutButton.disabled = false; });
        }
    });
});
