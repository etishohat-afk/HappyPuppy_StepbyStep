const authDialog = document.querySelector(".auth-dialog");
const emailForm = document.querySelector(".email-form");
const nameField = document.querySelector(".name-field");
const nameInput = emailForm.elements.name;
const emailInput = emailForm.elements.email;
const passwordField = emailForm.elements.password;
const consentField = document.querySelector(".consent-field");
const consentData = emailForm.elements.consent_data;
const consentNotifications = emailForm.elements.consent_notifications;
const consentError = document.querySelector("#consent-error");
const fieldErrors = {
    name: document.querySelector("#name-error"),
    email: document.querySelector("#email-error"),
    password: document.querySelector("#password-error"),
};
const authMessage = document.querySelector(".form-message");
const authSwitch = document.querySelector(".auth-switch");
let currentMode = "signup";
let currentAudience = "new-owner";

function showAuth(mode, audience = currentAudience) {
    currentMode = mode;
    const signingUp = mode === "signup";
    const deleting = mode === "delete";
    if (signingUp) {
        currentAudience = audience;
    }

    document.querySelector("#dialog-title").textContent = signingUp
        ? "יצירת חשבון"
        : deleting
            ? "מחיקת חשבון"
            : "שמחים שחזרתם";
    document.querySelector("#dialog-description").textContent = deleting
        ? "הזינו את הדוא״ל והסיסמה כדי לאשר. לאחר מכן תתבקשו לאשר שוב, כי המחיקה סופית."
        : signingUp
        ? currentAudience === "experienced"
            ? "הצטרפו ל-Happy Puppy וקבלו כלים וטיפים להמשך הדרך שלכם עם הכלב."
            : "הצטרפו למשפחת Happy Puppy והתחילו את המסע שלכם עם הכלב."
        : "התחברו כדי להמשיך במסע שלכם עם החבר הכי טוב.";
    nameField.hidden = !signingUp;
    nameInput.required = signingUp;
    consentField.hidden = !signingUp;
    consentData.required = signingUp;
    passwordField.autocomplete = signingUp ? "new-password" : "current-password";
    passwordField.placeholder = signingUp ? "לפחות 8 תווים" : "הסיסמה שלכם";
    emailForm.querySelector(".form-submit").textContent = signingUp
        ? "יצירת חשבון"
        : deleting
            ? "מחיקת החשבון"
            : "התחברות";
    authSwitch.innerHTML = signingUp
        ? 'כבר יש לכם חשבון? <button type="button" data-switch="signin">התחברות</button>'
        : deleting
            ? '<button type="button" data-switch="signin">חזרה להתחברות</button>'
            : 'חדשים ב-Happy Puppy? <button type="button" data-switch="signup">יצירת חשבון</button>'
                + ' · <button type="button" data-switch="delete">מחיקת חשבון</button>';
    authMessage.textContent = "";
    emailForm.reset();
    delete emailForm.dataset.submitted;
    nameInput.setCustomValidity("");
    emailInput.setCustomValidity("");
    passwordField.setCustomValidity("");
    [nameInput, emailInput, passwordField].forEach((input) => {
        input.removeAttribute("aria-invalid");
    });
    Object.values(fieldErrors).forEach((error) => {
        error.hidden = true;
        error.querySelector(".field-error-text").textContent = "";
    });
    consentData.removeAttribute("aria-invalid");
    consentError.hidden = true;
    consentError.querySelector(".field-error-text").textContent = "";
    authDialog.showModal();
}

document.querySelectorAll("[data-auth]").forEach((button) => {
    button.addEventListener("click", () => showAuth(button.dataset.auth, button.dataset.audience));
});

document.querySelector(".close-button").addEventListener("click", () => {
    authDialog.close();
});

const privacyDialog = document.querySelector(".privacy-dialog");
document.querySelectorAll("[data-privacy]").forEach((button) => {
    button.addEventListener("click", () => privacyDialog.showModal());
});

authSwitch.addEventListener("click", (event) => {
    const button = event.target.closest("[data-switch]");
    if (button) {
        showAuth(button.dataset.switch);
    }
});

document.querySelectorAll("[data-provider]").forEach((button) => {
    button.addEventListener("click", () => {
        authMessage.textContent = `התחברות באמצעות ${button.dataset.provider} תתאפשר לאחר הגדרת OAuth בשרת.`;
    });
});

function getFieldError(input) {
    if (input === nameInput) {
        if (!input.required) {
            return "";
        }
        if (!input.value) {
            return "יש להזין שם משתמש.";
        }
        if (input.value.length > 50) {
            return "שם המשתמש יכול להכיל עד 50 תווים.";
        }
        return /^\S+$/.test(input.value)
            ? ""
            : "יש להזין שם משתמש ללא רווחים.";
    }

    if (input === emailInput) {
        if (!input.value) {
            return "יש להזין כתובת דוא״ל.";
        }
        if (input.validity.typeMismatch) {
            return "יש להזין כתובת דוא״ל תקינה.";
        }
        const validEmailDomain =
            /^[^\s@]+@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,}|xn--[a-z0-9-]{2,})$/i.test(input.value);
        return validEmailDomain
            ? ""
            : "יש להזין סיומת דוא״ל תקינה, למשל ‎.com או ‎.co.il";
    }

    if (!input.value) {
        return "יש להזין סיסמה.";
    }
    return input.value.length < 8
        ? "הסיסמה צריכה להכיל לפחות 8 תווים."
        : "";
}

function validateField(input, showError) {
    const message = getFieldError(input);
    input.setCustomValidity(message);
    input.setAttribute("aria-invalid", showError && message ? "true" : "false");
    const error = fieldErrors[input.name];
    error.hidden = !showError || !message;
    error.querySelector(".field-error-text").textContent = showError ? message : "";
}

function validateConsent(showError) {
    const missing = consentData.required && !consentData.checked;
    consentData.setCustomValidity(missing ? "יש לאשר את איסוף המידע." : "");
    consentData.setAttribute("aria-invalid", showError && missing ? "true" : "false");
    consentError.hidden = !showError || !missing;
    consentError.querySelector(".field-error-text").textContent =
        showError && missing ? "כדי ליצור חשבון יש לאשר את איסוף ועיבוד המידע." : "";
}

function validateForm(showErrors) {
    validateField(nameInput, showErrors && nameInput.required);
    validateField(emailInput, showErrors);
    validateField(passwordField, showErrors);
    validateConsent(showErrors);
}

consentData.addEventListener("change", () => validateConsent(true));

[nameInput, emailInput, passwordField].forEach((input) => {
    input.addEventListener("input", () => {
        validateField(input, input === nameInput ? nameInput.required : true);
    });
    input.addEventListener("blur", () => {
        validateField(input, input === nameInput ? nameInput.required : true);
    });
});

emailForm.addEventListener("invalid", (event) => {
    event.preventDefault();
    emailForm.dataset.submitted = "true";
    validateForm(true);
}, true);

emailForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    emailForm.dataset.submitted = "true";
    validateForm(true);
    if (!emailForm.checkValidity()) {
        return;
    }

    const signingUp = currentMode === "signup";
    const submitButton = emailForm.querySelector(".form-submit");
    const body = signingUp
        ? {
            name: nameInput.value,
            email: emailInput.value.trim(),
            password: passwordField.value,
            consent: { data_collection: consentData.checked, notifications: consentNotifications.checked },
        }
        : { email: emailInput.value.trim(), password: passwordField.value };

    submitButton.disabled = true;
    authMessage.textContent = "";
    try {
        // In delete mode this call only checks the password; nothing is deleted until the user confirms.
        const response = await fetch(signingUp ? "/api/signup" : "/api/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            authMessage.textContent = data.error || "אירעה שגיאה. נסו שוב.";
            return;
        }
        if (currentMode === "delete") {
            pendingDeletion = body;
            deleteMessage.textContent = "";
            deleteDialog.showModal();
        } else if (signingUp) {
            // Sessions are not implemented, so signup does not log in: send the user to the sign-in form.
            showAuth("signin");
            authMessage.textContent = "החשבון נוצר בהצלחה. אפשר להתחבר.";
        } else {
            authMessage.textContent = "התחברתם בהצלחה.";
        }
    } catch {
        authMessage.textContent = "לא ניתן להתחבר לשרת. נסו שוב מאוחר יותר.";
    } finally {
        submitButton.disabled = false;
    }
});

// Second step of account deletion: a warning window that appears only after the password was accepted.
const deleteDialog = document.querySelector(".delete-dialog");
const deleteMessage = document.querySelector(".delete-message");
const deleteConfirm = document.querySelector(".delete-confirm");
let pendingDeletion = null;

document.querySelector(".delete-cancel").addEventListener("click", () => {
    pendingDeletion = null;
    deleteDialog.close();
});

deleteDialog.addEventListener("close", () => {
    pendingDeletion = null;
});

deleteConfirm.addEventListener("click", async () => {
    if (!pendingDeletion) return;
    deleteConfirm.disabled = true;
    deleteMessage.textContent = "";
    try {
        const response = await fetch("/api/delete-account", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(pendingDeletion),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            deleteMessage.textContent = data.error || "אירעה שגיאה. נסו שוב.";
            return;
        }
        deleteDialog.close();
        emailForm.reset();
        authMessage.textContent = "החשבון וכל המידע נמחקו לצמיתות.";
    } catch {
        deleteMessage.textContent = "לא ניתן להתחבר לשרת. נסו שוב מאוחר יותר.";
    } finally {
        deleteConfirm.disabled = false;
    }
});

authDialog.addEventListener("click", (event) => {
    if (event.target === authDialog) {
        authDialog.close();
    }
});
