'use strict';

(() => {
    const recentReminderWindowMs = 15 * 60 * 1000;
    let activeDogId = null;
    let currentReminder = null;
    let isChecking = false;
    let checkVersion = 0;
    let completionState = new Map();

    const dialog = document.createElement("dialog");
    dialog.className = "reminder-alert-dialog";
    dialog.setAttribute("aria-labelledby", "reminder-alert-title");
    const title = document.createElement("h2");
    title.id = "reminder-alert-title";
    title.textContent = "תזכורת";
    const reminderImages = {
        "האכלה": "/Dog_Food.png",
        "פעילות": "/Dog_Active.png",
        "אילוף": "/Dog_Training.png",
        "תרופה": "/Dog_Medication.png",
        "וטרינר": "/Dog_Vet.png",
    };
    const image = document.createElement("img");
    image.src = "/Puf2.jpeg";
    image.alt = "פוף";
    const message = document.createElement("p");
    message.className = "reminder-alert-message";
    message.setAttribute("aria-live", "polite");
    const error = document.createElement("p");
    error.className = "reminder-alert-error";
    error.setAttribute("role", "alert");
    const actions = document.createElement("div");
    actions.className = "reminder-alert-actions";
    const doneButton = document.createElement("button");
    doneButton.type = "button";
    doneButton.className = "primary-button";
    doneButton.textContent = "בוצע";
    const notDoneButton = document.createElement("button");
    notDoneButton.type = "button";
    notDoneButton.className = "secondary-button";
    notDoneButton.textContent = "לא בוצע";
    actions.append(doneButton, notDoneButton);
    dialog.append(title, image, message, error, actions);
    document.body.append(dialog);

    function localDateTime(date) {
        const datePart = [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0"),
            String(date.getDate()).padStart(2, "0"),
        ].join("-");
        const timePart = [
            String(date.getHours()).padStart(2, "0"),
            String(date.getMinutes()).padStart(2, "0"),
        ].join(":");
        return `${datePart}T${timePart}`;
    }

    function dueOccurrence(reminder, now) {
        if (!reminder.recurring) {
            if (reminder.onceAt > localDateTime(now)) return null;
            return reminder.onceAt;
        }

        const weekday = now.getDay() === 0 ? 7 : now.getDay();
        if (!reminder.days.includes(weekday)) return null;
        const today = localDateTime(now).slice(0, 10);
        for (const rawTime of reminder.times) {
            const time = String(rawTime).slice(0, 5);
            const occurrence = `${today}T${time}`;
            if (occurrence > localDateTime(now)) continue;
            const scheduled = new Date(`${occurrence}:00`);
            if (now.getTime() - scheduled.getTime() <= recentReminderWindowMs) return occurrence;
        }
        return null;
    }

    function nextDueReminder(reminders) {
        const now = new Date();
        return reminders
            .map((reminder) => {
                const occurrence = dueOccurrence(reminder, now);
                const response = reminder.responses?.find((item) => item.occurrence === occurrence);
                return occurrence && !response?.respondedByYou && !response?.allResponded
                    ? { ...reminder, occurrence }
                    : null;
            })
            .filter(Boolean)
            .sort((a, b) => a.occurrence.localeCompare(b.occurrence))[0] || null;
    }

    async function checkReminders() {
        if (activeDogId === null || isChecking || document.hidden) return;
        const version = checkVersion;
        isChecking = true;
        try {
            const response = await fetch(`/api/dogs/${encodeURIComponent(activeDogId)}/reminders`);
            if (version !== checkVersion) return;
            if (response.status === 401) {
                window.location.replace("/");
                return;
            }
            if (!response.ok) throw new Error("Could not check in-app reminders");
            const data = await response.json();
            if (version !== checkVersion) return;
            const changedCompletions = data.reminders.filter((reminder) => {
                const previous = completionState.get(reminder.id);
                completionState.set(reminder.id, reminder.lastCompletedAt);
                return previous !== undefined && reminder.lastCompletedAt &&
                    previous !== reminder.lastCompletedAt;
            });
            for (const reminder of changedCompletions) {
                document.dispatchEvent(new CustomEvent("reminder-completed", { detail: reminder }));
            }
            if (dialog.open || currentReminder) return;
            const next = nextDueReminder(data.reminders);
            if (!next) return;
            currentReminder = next;
            image.src = reminderImages[next.name] || "/Puf2.jpeg";
            message.textContent = next.message;
            error.textContent = "";
            dialog.showModal();
        } catch (requestError) {
            console.error(requestError);
        } finally {
            isChecking = false;
        }
    }

    notDoneButton.addEventListener("click", async () => {
        if (!currentReminder) return;
        doneButton.disabled = true;
        notDoneButton.disabled = true;
        error.textContent = "";
        try {
            const response = await fetch(
                `/api/dogs/${encodeURIComponent(activeDogId)}/reminders/${encodeURIComponent(currentReminder.id)}/response`,
                {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ occurrence: currentReminder.occurrence }),
                });
            const data = await response.json().catch(() => ({}));
            if (response.status === 401) {
                window.location.replace("/");
                return;
            }
            if (!response.ok) throw new Error(data.error || "לא ניתן לשמור את התגובה.");
            currentReminder = null;
            dialog.close();
            checkReminders();
        } catch (requestError) {
            error.textContent = requestError.message || "לא ניתן לשמור את התגובה. נסו שוב.";
        } finally {
            doneButton.disabled = false;
            notDoneButton.disabled = false;
        }
    });
    dialog.addEventListener("cancel", (event) => event.preventDefault());
    doneButton.addEventListener("click", async () => {
        if (!currentReminder) return;
        doneButton.disabled = true;
        notDoneButton.disabled = true;
        error.textContent = "";
        const completedReminder = currentReminder;
        try {
            const response = await fetch(
                `/api/dogs/${encodeURIComponent(activeDogId)}/reminders/${encodeURIComponent(currentReminder.id)}/complete`,
                {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ occurrence: currentReminder.occurrence }),
                });
            const data = await response.json().catch(() => ({}));
            if (response.status === 401) {
                window.location.replace("/");
                return;
            }
            if (!response.ok) throw new Error(data.error || "לא ניתן לעדכן את הפעילות.");
            currentReminder = null;
            dialog.close();
            completionState.set(completedReminder.id, completedReminder.occurrence);
            document.dispatchEvent(new CustomEvent("reminder-completed", { detail: completedReminder }));
            checkReminders();
        } catch (requestError) {
            error.textContent = requestError.message || "לא ניתן לעדכן את הפעילות. נסו שוב.";
        } finally {
            doneButton.disabled = false;
            notDoneButton.disabled = false;
        }
    });

    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) checkReminders();
    });
    window.HappyPuppyReminderNotifications = {
        setDogId(dogId) {
            if (!Number.isSafeInteger(Number(dogId)) || Number(dogId) < 1) return;
            if (activeDogId === Number(dogId)) return;
            activeDogId = Number(dogId);
            checkVersion++;
            currentReminder = null;
            completionState = new Map();
            if (dialog.open) dialog.close();
            checkReminders();
        },
    };
    window.setInterval(checkReminders, 15000);
})();
