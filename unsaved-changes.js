// Shared "unsaved changes" warning, used by app.html and checklist.html.
// - formState(form): a string describing the current values of a form. Comparing it with a
//   string taken earlier tells us whether the user changed anything.
// - confirmLeave(): shows a pop-up. Resolves true if the user chose to leave without saving,
//   false if they chose to go back and keep editing.
// - guardLink(link, isDirty): makes a link ask first when isDirty() is true.
(function () {
    let dialog = null;

    function formState(form) {
        return JSON.stringify(Array.from(form.elements, (field) =>
            field.type === "checkbox" || field.type === "radio" ? field.checked : field.value));
    }

    function buildDialog() {
        const element = document.createElement("dialog");
        element.className = "account-delete-dialog dog-update-dialog";
        element.id = "unsaved-changes-dialog";
        element.setAttribute("aria-labelledby", "unsaved-changes-title");
        element.innerHTML = `
            <h2 id="unsaved-changes-title">יש שינויים שלא נשמרו</h2>
            <p>אם תעזבו עכשיו, השינויים שביצעתם לא יישמרו.</p>
            <form method="dialog" class="dog-update-actions">
                <button class="primary-button" id="unsaved-stay" type="submit" value="stay">חזרה לעריכה</button>
                <button class="secondary-button" id="unsaved-leave" type="submit" value="leave">יציאה בלי לשמור</button>
            </form>`;
        document.body.append(element);
        return element;
    }

    function confirmLeave() {
        dialog = dialog || buildDialog();
        dialog.returnValue = "";
        return new Promise((resolve) => {
            dialog.addEventListener("close", () => resolve(dialog.returnValue === "leave"), { once: true });
            dialog.showModal();
        });
    }

    function guardLink(link, isDirty) {
        link.addEventListener("click", async (event) => {
            if (!isDirty()) return;
            event.preventDefault();
            if (await confirmLeave()) window.location.assign(link.href);
        });
    }

    window.UnsavedChanges = { formState, confirmLeave, guardLink };
})();
