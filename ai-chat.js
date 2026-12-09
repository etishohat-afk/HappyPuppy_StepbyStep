const aiDialog = document.querySelector("#ai-dialog");
const aiConsent = document.querySelector("#ai-consent");
const aiChat = document.querySelector("#ai-chat");
const aiConfirmation = document.querySelector("#ai-confirmation");
const aiAccept = document.querySelector("[data-ai-accept]");
const aiMessages = document.querySelector("#ai-messages");
const aiStatus = document.querySelector("#ai-status");
const aiChatForm = document.querySelector("#ai-chat-form");
const aiMessageInput = document.querySelector("#ai-message-input");
const aiSend = document.querySelector(".ai-send");
const aiConversation = [];
let aiConsentGiven = false;
let hasShownGreeting = false;

function openAIChat() {
    if (aiConsentGiven) {
        aiConsent.hidden = true;
        aiChat.hidden = false;
        aiDialog.setAttribute("aria-labelledby", "ai-chat-title");
    } else {
        aiConsent.hidden = false;
        aiChat.hidden = true;
        aiDialog.setAttribute("aria-labelledby", "ai-dialog-title");
    }
    if (!aiDialog.open) {
        aiDialog.showModal();
    }
    if (aiConsentGiven) {
        aiMessageInput.focus();
    }
}

document.querySelectorAll("[data-ai-launcher]").forEach((button) => {
    button.addEventListener("click", openAIChat);
});

aiConfirmation.addEventListener("change", () => {
    aiAccept.disabled = !aiConfirmation.checked;
});

aiAccept.addEventListener("click", () => {
    if (!aiConfirmation.checked) return;
    aiConsentGiven = true;
    aiConsent.hidden = true;
    aiChat.hidden = false;
    aiDialog.setAttribute("aria-labelledby", "ai-chat-title");
    if (!hasShownGreeting) {
        addAIMessage("assistant", "שלום! אני כאן כדי לעזור בשאלות כלליות, בעיקר על כלבים. במה אפשר לעזור?");
        hasShownGreeting = true;
    }
    aiMessageInput.focus();
});

document.querySelectorAll("[data-ai-close], [data-ai-decline]").forEach((button) => {
    button.addEventListener("click", () => aiDialog.close());
});

aiDialog.addEventListener("click", (event) => {
    if (event.target === aiDialog) {
        aiDialog.close();
    }
});

aiDialog.addEventListener("close", () => {
    if (!aiConsentGiven) {
        aiConfirmation.checked = false;
        aiAccept.disabled = true;
    }
});

function addAIMessage(role, text, failed = false) {
    const message = document.createElement("p");
    message.className = `ai-message ai-message-${role}${failed ? " ai-message-failed" : ""}`;
    message.dir = "auto";
    message.textContent = text;
    aiMessages.append(message);
    aiMessages.scrollTop = aiMessages.scrollHeight;
    return message;
}

aiChatForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!aiChatForm.reportValidity()) return;

    const content = aiMessageInput.value.trim();
    if (!content) return;
    const userMessage = addAIMessage("user", content);
    aiMessageInput.value = "";
    aiStatus.textContent = "מנסח/ת תשובה...";
    aiSend.disabled = true;
    aiMessageInput.disabled = true;

    try {
        const messages = aiConversation.slice(-20).concat({ role: "user", content });
        const response = await fetch("/api/ai/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ messages }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(data.error || "לא ניתן לקבל תשובה כרגע. נסו שוב מאוחר יותר.");
        }

        addAIMessage("assistant", data.answer);
        aiConversation.push({ role: "user", content }, { role: "assistant", content: data.answer });
        aiStatus.textContent = "";
    } catch (error) {
        userMessage.classList.add("ai-message-failed");
        aiMessageInput.value = content;
        aiStatus.textContent = error.message || "לא ניתן להתחבר כרגע. נסו שוב מאוחר יותר.";
    } finally {
        aiSend.disabled = false;
        aiMessageInput.disabled = false;
        if (aiDialog.open) aiMessageInput.focus();
    }
});
