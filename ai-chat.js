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
const aiNewChat = document.querySelector("[data-ai-new]");
const aiHistoryButton = document.querySelector("[data-ai-history]");
const aiHistory = document.querySelector("#ai-history");
const aiHistoryList = document.querySelector("#ai-history-list");
const aiHistoryEmpty = document.querySelector("#ai-history-empty");
const aiConsentStatus = document.querySelector("#ai-consent-status");
// The server keeps the conversations and sends only the last few messages to the AI (saves tokens).
let aiConversationId = null; // null = a new conversation that is not saved yet
const AI_GREETING = "שלום! אני כאן כדי לעזור בשאלות כלליות, בעיקר על כלבים. במה אפשר לעזור?";
let aiConsentGiven = false;
let hasShownGreeting = false;
let aiConsentChecked = false;

// The consent is saved in the database (userconsent). It is asked only the first time:
// afterwards the server says it was already granted and the consent screen is skipped.
async function loadAIConsent() {
    if (aiConsentChecked) return;
    try {
        const response = await fetch("/api/ai/consent");
        const data = await response.json().catch(() => ({}));
        if (response.ok && data.granted) {
            aiConsentGiven = true;
        }
        aiConsentChecked = response.ok;
    } catch {
        // Offline or server error: show the consent screen and check again next time.
    }
}

function showAIChat() {
    aiConsent.hidden = true;
    aiChat.hidden = false;
    aiDialog.setAttribute("aria-labelledby", "ai-chat-title");
    if (!hasShownGreeting) {
        addAIMessage("assistant", AI_GREETING);
        hasShownGreeting = true;
    }
    aiMessageInput.focus();
}

async function openAIChat() {
    if (!aiDialog.open) {
        aiDialog.showModal();
    }
    await loadAIConsent();
    if (aiConsentGiven) {
        showAIChat();
    } else {
        aiConsent.hidden = false;
        aiChat.hidden = true;
        aiDialog.setAttribute("aria-labelledby", "ai-dialog-title");
    }
}

document.querySelectorAll("[data-ai-launcher]").forEach((button) => {
    button.addEventListener("click", openAIChat);
});

aiConfirmation.addEventListener("change", () => {
    aiAccept.disabled = !aiConfirmation.checked;
});

aiAccept.addEventListener("click", async () => {
    if (!aiConfirmation.checked) return;
    aiAccept.disabled = true;
    aiConsentStatus.textContent = "";
    try {
        const response = await fetch("/api/ai/consent", { method: "POST" });
        if (!response.ok) throw new Error();
    } catch {
        aiConsentStatus.textContent = "לא ניתן לשמור את האישור כרגע. נסו שוב מאוחר יותר.";
        aiAccept.disabled = !aiConfirmation.checked;
        return;
    }
    aiConsentGiven = true;
    aiConsentChecked = true;
    showAIChat();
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

// The history panel replaces the messages and the input while it is open.
function setHistoryOpen(open) {
    aiHistory.hidden = !open;
    aiMessages.hidden = open;
    aiChatForm.hidden = open;
    aiStatus.hidden = open;
    aiHistoryButton.setAttribute("aria-expanded", String(open));
}

function startNewAIChat() {
    aiConversationId = null;
    aiMessages.replaceChildren();
    aiStatus.textContent = "";
    aiMessageInput.value = "";
    setHistoryOpen(false);
    addAIMessage("assistant", AI_GREETING);
    aiMessageInput.focus();
}

aiNewChat.addEventListener("click", startNewAIChat);

async function openAIConversation(id) {
    try {
        const response = await fetch(`/api/ai/conversations/${id}`);
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error);
        aiConversationId = data.id;
        aiMessages.replaceChildren();
        data.messages.forEach((message) => addAIMessage(message.role, message.content));
        aiStatus.textContent = "";
        aiMessageInput.value = "";
        setHistoryOpen(false);
        aiMessageInput.focus();
    } catch (error) {
        aiHistoryEmpty.textContent = error.message || "לא ניתן לטעון את השיחה כרגע.";
        aiHistoryEmpty.hidden = false;
    }
}

async function showAIHistory() {
    if (!aiHistory.hidden) {
        setHistoryOpen(false); // the button also closes the list
        return;
    }
    setHistoryOpen(true);
    aiHistoryList.replaceChildren();
    aiHistoryEmpty.textContent = "טוען שיחות...";
    aiHistoryEmpty.hidden = false;
    try {
        const response = await fetch("/api/ai/conversations");
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error();
        aiHistoryEmpty.textContent = "עדיין אין שיחות קודמות.";
        aiHistoryEmpty.hidden = data.conversations.length > 0;
        data.conversations.forEach((conversation) => {
            const item = document.createElement("li");
            const button = document.createElement("button");
            button.type = "button";
            button.className = "ai-history-item";
            if (conversation.id === aiConversationId) button.setAttribute("aria-current", "true");
            const title = document.createElement("span");
            title.dir = "auto";
            title.textContent = conversation.title;
            const date = document.createElement("span");
            date.className = "ai-history-date";
            date.textContent = new Date(conversation.updatedAt).toLocaleString("he-IL");
            button.append(title, date);
            button.addEventListener("click", () => openAIConversation(conversation.id));
            item.append(button);
            aiHistoryList.append(item);
        });
    } catch {
        aiHistoryEmpty.textContent = "לא ניתן לטעון את השיחות כרגע.";
    }
}

aiHistoryButton.addEventListener("click", showAIHistory);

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
    aiNewChat.disabled = true;
    aiHistoryButton.disabled = true;
    aiMessageInput.disabled = true;

    try {
        const response = await fetch("/api/ai/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ message: content, conversationId: aiConversationId }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(data.error || "לא ניתן לקבל תשובה כרגע. נסו שוב מאוחר יותר.");
        }

        addAIMessage("assistant", data.answer);
        aiConversationId = data.conversationId;
        aiStatus.textContent = "";
    } catch (error) {
        userMessage.classList.add("ai-message-failed");
        aiMessageInput.value = content;
        aiStatus.textContent = error.message || "לא ניתן להתחבר כרגע. נסו שוב מאוחר יותר.";
    } finally {
        aiSend.disabled = false;
        aiNewChat.disabled = false;
        aiHistoryButton.disabled = false;
        aiMessageInput.disabled = false;
        if (aiDialog.open) aiMessageInput.focus();
    }
});
