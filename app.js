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
const existingDogForm = document.querySelector("#existing-dog-form");
const existingDogSelect = document.querySelector("#existing-dog-select");
const growthPlan = document.querySelector("#growth-plan");
const dogPlanSummary = document.querySelector("#dog-plan-summary");
const updateActionsButton = document.querySelector("#update-actions-button");
const menuActionsButton = document.querySelector("#menu-update-actions");
const dogSetupMode = new URLSearchParams(window.location.search).get("setup") === "dog";
const appUrlParams = new URLSearchParams(window.location.search);
const dogIdFromUrl = appUrlParams.get("dogId");
const menuActionFromUrl = appUrlParams.get("menuAction");
let currentDogId = null;
let currentUser = null;
let editingDogId = null;
let pendingDogUpdate = null;
let existingDogsVisibleBeforeEditing = false;
const dogUpdateDialog = document.querySelector("#dog-update-dialog");
const confirmDogUpdateButton = document.querySelector("#confirm-dog-update");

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

function renderGrowthPlan(data) {
    const { dog } = data;
    currentDogId = dog.id;
    menuActionsButton.disabled = false;
    document.querySelector("#menu-update-dog").disabled = false;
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

updateActionsButton.addEventListener("click", () => {
    if (currentDogId === null) return;
    window.location.assign(`/app/actions?dogId=${encodeURIComponent(currentDogId)}`);
});

document.querySelector("#menu-update-dog").addEventListener("click", () => {
    if (currentDogId === null) return;
    closeMenu();
    openDogEditor(currentDogId).catch(() => {
        appMessage.textContent = "לא ניתן לטעון את פרטי הכלב לעריכה. נסו שוב.";
    });
});

menuActionsButton.addEventListener("click", () => {
    if (currentDogId === null) return;
    closeMenu();
    window.location.assign(`/app/actions?dogId=${encodeURIComponent(currentDogId)}`);
});

dogEditBack.addEventListener("click", () => {
    editingDogId = null;
    dogSetup.hidden = true;
    growthPlan.hidden = false;
    existingDogs.hidden = !existingDogsVisibleBeforeEditing;
    dogEditBack.hidden = true;
    setDogEditingMode(false);
    dogSetupTitle.textContent = "ספרו לנו על הכלב שלכם";
    dogForm.querySelector(".dog-submit").textContent = "שמירת פרטי הכלב";
});

async function openDogEditor(dogId) {
    const [profileResponse] = await Promise.all([
        fetch(`/api/dogs/${encodeURIComponent(dogId)}/profile`),
        loadDogTypes(),
    ]);
    const profile = await profileResponse.json().catch(() => ({}));
    if (!profileResponse.ok) throw new Error(profile.error || "Could not load dog profile");

    const dog = profile.dog;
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
    dogSetup.scrollIntoView({ behavior: "smooth", block: "start" });
}

document.querySelector("#menu-ai-assistant").addEventListener("click", () => {
    closeMenu();
    document.querySelector("[data-ai-launcher]").click();
});

const accountDeleteDialog = document.querySelector("#account-delete-dialog");
const accountDeleteForm = document.querySelector("#account-delete-form");
const accountDeleteMessage = document.querySelector("#account-delete-message");
document.querySelector("#menu-delete-account").addEventListener("click", () => {
    closeMenu();
    accountDeleteForm.reset();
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
    if (!accountDeleteForm.reportValidity()) return;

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

document.querySelector("#menu-update-user").addEventListener("click", () => {
    if (!currentUser) return;
    closeMenu();
    userUpdateForm.reset();
    userUpdateForm.elements.name.value = currentUser.name;
    userUpdateForm.elements.email.value = currentUser.email;
    userUpdateForm.elements.phone.value = currentUser.phone;
    userUpdateMessage.textContent = "";
    userUpdateDialog.showModal();
});

function closeUserUpdateDialog() {
    userUpdateDialog.close();
}

document.querySelector("#user-update-close").addEventListener("click", closeUserUpdateDialog);
document.querySelector("#user-update-cancel").addEventListener("click", closeUserUpdateDialog);

userUpdateForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!userUpdateForm.reportValidity()) return;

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
    if (data.dogs.length > 1) {
        existingDogSelect.replaceChildren(new Option("בחרו כלב", ""));
        for (const dog of data.dogs) {
            addOption(existingDogSelect, dog.id, dog.name);
        }
        existingDogs.hidden = false;
    } else {
        existingDogs.hidden = true;
    }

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

loadCurrentUser()
    .then(async (authenticated) => {
        if (!authenticated || dogSetupMode) return;
        await loadExistingDogs();
        openRequestedMenuAction();
    })
    .catch(() => {
        const message = dogSetupMode || !dogSetup.hidden ? dogFormMessage : appMessage;
        message.textContent = "לא ניתן לטעון את פרטי החשבון או הכלבים. נסו לרענן את הדף.";
    });

function openRequestedMenuAction() {
    const menuActionButtons = {
        user: "#menu-update-user",
        dog: "#menu-update-dog",
        delete: "#menu-delete-account",
        ai: "#menu-ai-assistant",
    };
    const selector = menuActionButtons[menuActionFromUrl];
    if (!selector) return;

    const url = new URL(window.location.href);
    url.searchParams.delete("menuAction");
    window.history.replaceState(null, "", `${url.pathname}${url.search}`);
    document.querySelector(selector).click();
}

existingDogForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!existingDogForm.reportValidity()) return;

    const dogId = Number(existingDogSelect.value);
    if (!Number.isSafeInteger(dogId) || dogId < 1) {
        appMessage.textContent = "בחרו כלב להצגת התוכנית.";
        return;
    }

    const submitButton = existingDogForm.querySelector(".existing-dog-submit");
    submitButton.disabled = true;
    window.history.replaceState(null, "", `/app?dogId=${encodeURIComponent(dogId)}`);
    appMessage.textContent = "טוענים את התוכנית האישית...";
    try {
        await loadGrowthPlan(dogId);
        growthPlan.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch {
        appMessage.textContent = "לא ניתן לטעון את התוכנית. נסו לרענן את הדף.";
    } finally {
        submitButton.disabled = false;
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

medicationFields.forEach((input) => {
    input.addEventListener("input", updateMedicationRequirements);
});
dogForm.elements.medicationUnit.addEventListener("change", updateMedicationRequirements);
medicationNotes.addEventListener("input", updateMedicationRequirements);

dogForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!dogForm.reportValidity()) {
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
        window.history.replaceState(null, "", `/app?dogId=${encodeURIComponent(data.dogId)}`);
        dogSetup.hidden = true;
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

document.querySelector("#cancel-dog-update").addEventListener("click", () => {
    pendingDogUpdate = null;
    dogUpdateDialog.close();
    editingDogId = null;
    dogSetup.hidden = true;
    growthPlan.hidden = false;
    existingDogs.hidden = !existingDogsVisibleBeforeEditing;
    dogEditBack.hidden = true;
    setDogEditingMode(false);
    dogForm.querySelector(".dog-submit").textContent = "שמירת פרטי הכלב";
    dogSetupTitle.textContent = "ספרו לנו על הכלב שלכם";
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
