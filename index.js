const authDialog = document.querySelector(".auth-dialog");
const registrationCompleteDialog = document.querySelector(".registration-complete-dialog");
registrationCompleteDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
});
const emailForm = document.querySelector(".email-form");
const nameField = document.querySelector(".name-field");
const nameInput = emailForm.elements.name;
const emailInput = emailForm.elements.email;
const phoneField = document.querySelector(".phone-field");
const phoneInput = emailForm.elements.phone;
const passwordField = emailForm.elements.password;
const passwordLabel = document.querySelector(".password-field");
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;
const PASSWORD_SYMBOL_RE = /[\x21-\x2F\x3A-\x40\x5B-\x60\x7B-\x7E]/;
const consentField = document.querySelector(".consent-field");
const consentData = emailForm.elements.consent_data;
const consentMarketing = emailForm.elements.consent_marketing;
const consentError = document.querySelector("#consent-error");
const fieldErrors = {
    name: document.querySelector("#name-error"),
    email: document.querySelector("#email-error"),
    phone: document.querySelector("#phone-error"),
    password: document.querySelector("#password-error"),
};
const authMessage = document.querySelector(".form-message");
const authSwitch = document.querySelector(".auth-switch");
let currentMode = "signup";

function showAuth(mode) {
    currentMode = mode;
    const signingUp = mode === "signup";
    const deleting = mode === "delete";
    const forgot = mode === "forgot";

    document.querySelector("#dialog-title").textContent = signingUp
        ? "יצירת חשבון"
        : deleting
            ? "מחיקת חשבון"
            : forgot
                ? "שכחתי סיסמה"
                : "שמחים שחזרתם";
    document.querySelector("#dialog-description").textContent = forgot
        ? "הזינו את כתובת הדוא״ל של החשבון ונשלח אליה קישור לבחירת סיסמה חדשה."
        : deleting
        ? "הזינו את הדוא״ל והסיסמה כדי לאשר. לאחר מכן תתבקשו לאשר שוב, כי המחיקה סופית."
        : signingUp
            ? "הצטרפו למשפחת Happy Puppy והתחילו את המסע שלכם עם הכלב."
        : "התחברו כדי להמשיך במסע שלכם עם החבר הכי טוב.";
    nameField.hidden = !signingUp;
    nameInput.required = signingUp;
    phoneField.hidden = !signingUp;
    phoneInput.required = signingUp;
    consentField.hidden = !signingUp;
    consentData.required = signingUp;
    passwordLabel.hidden = forgot;
    passwordField.required = !forgot;
    passwordField.autocomplete = signingUp ? "new-password" : "current-password";
    passwordField.placeholder = signingUp ? "לפחות 8 תווים" : "הסיסמה שלכם";
    passwordField.title = "יש להזין לפחות 8 תווים, כולל אות באנגלית, מספר וסימן מיוחד.";
    emailForm.querySelector(".form-submit").textContent = signingUp
        ? "יצירת חשבון"
        : deleting
            ? "מחיקת החשבון"
            : forgot
                ? "שליחת קישור לאיפוס"
                : "התחברות";
    authSwitch.innerHTML = signingUp
        ? 'כבר יש לכם חשבון? <button type="button" data-switch="signin">התחברות</button>'
        : deleting || forgot
            ? '<button type="button" data-switch="signin">חזרה להתחברות</button>'
            : '<span class="auth-switch-primary">חדשים ב-Happy Puppy?</span>'
                + '<span class="auth-switch-secondary">'
                + '<button type="button" data-switch="signup">יצירת חשבון</button>'
                + '<span aria-hidden="true"> · </span>'
                + '<button type="button" data-switch="forgot">שכחתי סיסמה</button>'
                + '<span aria-hidden="true"> · </span>'
                + '<button type="button" data-switch="delete">מחיקת חשבון</button>'
                + '</span>';
    authMessage.textContent = "";
    authMessage.classList.remove("form-message-error");
    emailForm.reset();
    delete emailForm.dataset.submitted;
    nameInput.setCustomValidity("");
    emailInput.setCustomValidity("");
    phoneInput.setCustomValidity("");
    passwordField.setCustomValidity("");
    [nameInput, emailInput, phoneInput, passwordField].forEach((input) => {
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
    button.addEventListener("click", () => showAuth(button.dataset.auth));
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
        authMessage.classList.remove("form-message-error");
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

    if (input === phoneInput) {
        if (!input.required) {
            return "";
        }
        if (!input.value) {
            return "יש להזין מספר טלפון.";
        }
        return /^05\d{8}$/.test(input.value)
            ? ""
            : "יש להזין מספר טלפון נייד בן 10 ספרות, למשל 0501234567.";
    }

    if (!input.required) {
        return "";
    }
    if (!input.value) {
        return "יש להזין סיסמה.";
    }
    if (input.value.length < MIN_PASSWORD_LENGTH) {
        return `הסיסמה צריכה להכיל לפחות ${MIN_PASSWORD_LENGTH} תווים.`;
    }
    if (input.value.length > MAX_PASSWORD_LENGTH) {
        return `הסיסמה יכולה להכיל עד ${MAX_PASSWORD_LENGTH} תווים.`;
    }
    if (!/[A-Za-z]/.test(input.value)) {
        return "הסיסמה חייבת לכלול לפחות אות אחת באנגלית.";
    }
    if (!/[0-9]/.test(input.value)) {
        return "הסיסמה חייבת לכלול לפחות מספר אחד.";
    }
    if (!PASSWORD_SYMBOL_RE.test(input.value)) {
        return "הסיסמה חייבת לכלול לפחות סימן מיוחד אחד.";
    }
    return "";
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
    validateField(phoneInput, showErrors && phoneInput.required);
    validateField(passwordField, showErrors);
    validateConsent(showErrors);
}

consentData.addEventListener("change", () => validateConsent(true));

[nameInput, emailInput, phoneInput, passwordField].forEach((input) => {
    const showsError = () => (input === nameInput || input === phoneInput ? input.required : true);
    input.addEventListener("input", () => {
        validateField(input, showsError());
    });
    input.addEventListener("blur", () => {
        validateField(input, showsError());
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
    const forgot = currentMode === "forgot";
    const submitButton = emailForm.querySelector(".form-submit");
    const body = signingUp
        ? {
            name: nameInput.value,
            email: emailInput.value.trim(),
            phone: phoneInput.value.trim(),
            password: passwordField.value,
            consent: { privacy: consentData.checked, marketing: consentMarketing.checked },
        }
        : forgot
            ? { email: emailInput.value.trim() }
            : { email: emailInput.value.trim(), password: passwordField.value };

    submitButton.disabled = true;
    authMessage.textContent = "";
    authMessage.classList.remove("form-message-error");
    try {
        // In delete mode this call only checks the password; nothing is deleted until the user confirms.
        const response = await fetch(
            signingUp ? "/api/signup" : forgot ? "/api/forgot-password" : "/api/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            authMessage.textContent = data.error || "אירעה שגיאה. נסו שוב.";
            authMessage.classList.toggle(
                "form-message-error",
                response.status === 401 || (signingUp && response.status === 409)
            );
            return;
        }
        if (forgot) {
            // The server answers the same whether or not the email has an account.
            authMessage.textContent = data.message;
        } else if (currentMode === "delete") {
            pendingDeletion = body;
            deleteMessage.textContent = "";
            deleteDialog.showModal();
        } else if (signingUp) {
            authDialog.close();
            registrationCompleteDialog.showModal();
            window.setTimeout(() => {
                window.location.assign("/app?setup=dog");
            }, 2000);
        } else {
            window.location.assign("/app");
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

authDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
});
