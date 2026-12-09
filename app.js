const userName = document.querySelector("#user-name");
const appMessage = document.querySelector("#app-message");
const logoutButton = document.querySelector("#logout-button");
const dogSetup = document.querySelector("#dog-setup");
const appHome = document.querySelector("#app-home");
const dogForm = document.querySelector("#dog-form");
const dogFormMessage = document.querySelector("#dog-form-message");
const dogType = document.querySelector("#dog-type");
const dogSubtype = document.querySelector("#dog-subtype");
const dogSetupMode = new URLSearchParams(window.location.search).get("setup") === "dog";

async function loadCurrentUser() {
    const response = await fetch("/api/me");
    if (response.status === 401) {
        window.location.replace("/");
        return;
    }
    if (!response.ok) {
        throw new Error("Could not load the current user");
    }

    const data = await response.json();
    userName.textContent = data.user.name;
    document.querySelector("#dog-owner-name").textContent = data.user.name;
}

loadCurrentUser().catch(() => {
    const message = dogSetupMode ? dogFormMessage : appMessage;
    message.textContent = "לא ניתן לטעון את פרטי החשבון. נסו לרענן את הדף.";
});

function addOption(select, value, label) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    select.append(option);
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

if (dogSetupMode) {
    dogSetup.hidden = false;
    appHome.hidden = true;
    document.querySelector("#welcome-intro").textContent =
        "ברוכים הבאים! ספרו לנו קצת על הכלב שלכם כדי שנתחיל.";
    loadDogTypes().catch(() => {
        dogFormMessage.textContent = "לא ניתן לטעון את רשימת סוגי הכלבים. נסו לרענן את הדף.";
    });
}

dogType.addEventListener("change", () => {
    const breeds = new Map(JSON.parse(dogType.dataset.breeds || "[]"));
    const matches = breeds.get(dogType.value) || [];
    dogSubtype.replaceChildren(new Option("בחרו תת-סוג", ""));
    dogSubtype.disabled = matches.length === 0;
    for (const breed of matches) {
        addOption(dogSubtype, breed.id, breed.subtype || "ללא תת-סוג");
    }
});

dogForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!dogForm.reportValidity()) {
        return;
    }

    const formData = new FormData(dogForm);
    const body = {
        name: formData.get("name").trim(),
        typeId: Number(formData.get("subtype")),
        weight: formData.get("weight"),
        birthdate: formData.get("birthdate"),
        isFirst: formData.has("isFirst"),
        hasSpecialNeeds: formData.has("hasSpecialNeeds"),
        activityLevel: Number(formData.get("activityLevel")),
        isMale: formData.get("isMale") === "1",
        isSpayed: formData.has("isSpayed"),
    };

    const submitButton = dogForm.querySelector(".dog-submit");
    submitButton.disabled = true;
    dogFormMessage.textContent = "";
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

        window.history.replaceState(null, "", "/app");
        dogSetup.hidden = true;
        appHome.hidden = false;
        document.querySelector("#profile-title").textContent = "פרטי הכלב נשמרו בהצלחה";
        appHome.querySelector(".intro").textContent = "אפשר להמשיך להשתמש בחשבון.";
        appMessage.textContent = `הפרטים של ${body.name} נשמרו.`;
    } catch {
        dogFormMessage.textContent = "לא ניתן להתחבר לשרת. נסו שוב.";
    } finally {
        submitButton.disabled = false;
    }
});

logoutButton.addEventListener("click", async () => {
    logoutButton.disabled = true;
    appMessage.textContent = "";
    try {
        const response = await fetch("/api/logout", { method: "POST" });
        if (!response.ok) {
            throw new Error("Could not log out");
        }
        window.location.assign("/");
    } catch {
        appMessage.textContent = "לא ניתן להתנתק כרגע. נסו שוב.";
        logoutButton.disabled = false;
    }
});
