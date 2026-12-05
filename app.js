const userName = document.querySelector("#user-name");
const appMessage = document.querySelector("#app-message");
const logoutButton = document.querySelector("#logout-button");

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
}

loadCurrentUser().catch(() => {
    appMessage.textContent = "לא ניתן לטעון את פרטי החשבון. נסו לרענן את הדף.";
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
