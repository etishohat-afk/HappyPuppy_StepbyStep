// Page opened from the "forgot my password" link: /reset-password?token=...
const dialog = document.querySelector(".auth-dialog");
const form = document.querySelector(".reset-form");
const message = document.querySelector(".form-message");
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;
const PASSWORD_SYMBOL_RE = /[\x21-\x2F\x3A-\x40\x5B-\x60\x7B-\x7E]/;

// Take the token from the address, then remove it from the address bar and history.
const token = new URLSearchParams(window.location.search).get("token") || "";
window.history.replaceState(null, "", window.location.pathname);

function showMessage(text, isError) {
    message.textContent = text;
    message.classList.toggle("form-message-error", isError);
}

function getPasswordProblem(password) {
    if (password.length < MIN_PASSWORD_LENGTH) return `הסיסמה צריכה להכיל לפחות ${MIN_PASSWORD_LENGTH} תווים.`;
    if (password.length > MAX_PASSWORD_LENGTH) return `הסיסמה יכולה להכיל עד ${MAX_PASSWORD_LENGTH} תווים.`;
    if (!/[A-Za-z]/.test(password)) return "הסיסמה חייבת לכלול לפחות אות אחת באנגלית.";
    if (!/[0-9]/.test(password)) return "הסיסמה חייבת לכלול לפחות מספר אחד.";
    if (!PASSWORD_SYMBOL_RE.test(password)) return "הסיסמה חייבת לכלול לפחות סימן מיוחד אחד.";
    return "";
}

const passwordInput = form.elements.password;
const confirmInput = form.elements.confirm;
const resetPasswordErrorEl = document.querySelector('#reset-password-error');
const resetConfirmErrorEl = document.querySelector('#reset-confirm-error');

function showResetFieldError(errorEl, input, msg) {
    if (!errorEl) return;
    errorEl.hidden = !msg;
    const textEl = errorEl.querySelector('.field-error-text');
    if (textEl) textEl.textContent = msg || '';
    input.setAttribute('aria-invalid', msg ? 'true' : 'false');
}

function getResetPasswordError(value) {
    if (!value) return 'יש להזין סיסמה חדשה.';
    return getPasswordProblem(value);
}

function getResetConfirmError(passwordValue, confirmValue) {
    if (!confirmValue) return 'יש להזין אימות סיסמה.';
    return passwordValue !== confirmValue ? 'הסיסמאות אינן זהות.' : '';
}

passwordInput.addEventListener('input', () => {
    showResetFieldError(resetPasswordErrorEl, passwordInput, getResetPasswordError(passwordInput.value));
});
passwordInput.addEventListener('blur', () => {
    showResetFieldError(resetPasswordErrorEl, passwordInput, getResetPasswordError(passwordInput.value));
});
confirmInput.addEventListener('input', () => {
    showResetFieldError(resetConfirmErrorEl, confirmInput, getResetConfirmError(passwordInput.value, confirmInput.value));
});
confirmInput.addEventListener('blur', () => {
    showResetFieldError(resetConfirmErrorEl, confirmInput, getResetConfirmError(passwordInput.value, confirmInput.value));
});

form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const password = form.elements.password.value;
    const pwErr = getResetPasswordError(password);
    showResetFieldError(resetPasswordErrorEl, passwordInput, pwErr);
    if (pwErr) return;
    const confirmErr = getResetConfirmError(password, confirmInput.value);
    showResetFieldError(resetConfirmErrorEl, confirmInput, confirmErr);
    if (confirmErr) return;

    const button = form.querySelector(".form-submit");
    button.disabled = true;
    showMessage("", false);
    try {
        const response = await fetch("/api/reset-password", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token, password }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) return showMessage(data.error || "אירעה שגיאה. נסו שוב.", true);
        form.hidden = true;
        showMessage("הסיסמה עודכנה. אפשר להתחבר עם הסיסמה החדשה.", false);
        document.querySelector(".auth-switch").innerHTML = '<a href="/">להתחברות</a>';
    } catch {
        showMessage("לא ניתן להתחבר לשרת. נסו שוב מאוחר יותר.", true);
    } finally {
        button.disabled = false;
    }
});

dialog.addEventListener("cancel", (event) => event.preventDefault());
dialog.showModal();
