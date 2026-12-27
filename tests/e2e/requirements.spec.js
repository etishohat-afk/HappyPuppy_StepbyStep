// END-TO-END TESTS (Playwright): one test per functional requirement of the spec (chapter 5).
// ---------------------------------------------------------------------------------------
// These drive a real browser (Chrome and Firefox) against the real app and the test database,
// the way a user would: click, type, read the screen. Each test name starts with the
// requirement ID from the spec, which gives the traceability the course asks for
// (requirement -> screen -> API route -> SQL).
//
// Requirements that the app does not implement yet are listed at the bottom as `fixme`. They
// show up as "skipped" in the report, so the report doubles as a list of what is still missing.
const crypto = require('crypto');
const fs = require('fs');
const { test, expect } = require('@playwright/test');

// Unique valid signup data for each test. Email and phone must be unique in the database, and
// the same test runs in two browsers at the same time, so the digits are random. Phone is 05 + 8 digits.
function uniqueUser() {
    const n = String(crypto.randomInt(0, 1e8)).padStart(8, '0');
    return { name: `e2e${n}`, email: `e2e${n}@example.com`, phone: `05${n}`, password: 'Puppy123!' };
}

// On a phone-sized screen the account menu is hidden behind the hamburger button, and choosing
// a menu item closes it again. Open it first when it is hidden (does nothing on a wide screen).
async function openMenuIfCollapsed(page) {
    const toggle = page.locator('#app-menu-toggle');
    if (await toggle.isVisible() && (await toggle.getAttribute('aria-expanded')) !== 'true') {
        await toggle.click();
    }
}

// Fills in the signup dialog on the landing page and submits it. After a successful signup the
// app sends the user to /app?setup=dog (the dog form), so we wait for that URL.
async function signUp(page, u) {
    await page.goto('/');
    await page.locator('[data-auth="signup"]').click();   // the "create account" button
    const form = page.locator('form.email-form');
    await form.locator('[name=name]').fill(u.name);
    await form.locator('[name=email]').fill(u.email);
    await form.locator('[name=phone]').fill(u.phone);
    await form.locator('[name=password]').fill(u.password);
    await form.locator('[name=consent_data]').check();     // mandatory privacy consent
    await form.locator('.form-submit').click();
    await page.waitForURL('**/app?setup=dog');
}

// Fills in the dog form on /app?setup=dog and submits it. The type dropdown is filled from the
// database (dogsparams), so we choose "the first real option" (index 1; index 0 is the
// placeholder) instead of a hard-coded breed name. The subtype dropdown is disabled until a
// type is chosen, so we wait until it is enabled before picking from it.
async function fillDog(page, name) {
    const form = page.locator('#dog-form');
    await form.locator('[name=name]').fill(name);
    await form.locator('[name=type]').selectOption({ index: 1 });
    await expect(form.locator('[name=subtype]')).toBeEnabled();
    await form.locator('[name=subtype]').selectOption({ index: 1 });
    await form.locator('[name=weight]').fill('12.5');
    await form.locator('[name=birthdate]').fill('2024-01-15');
    await form.locator('[name=activityLevel]').selectOption('2');
    await form.locator('[name=isMale][value="1"]').check();
    await form.locator('.dog-submit').click();
}

// Persona 1: Naama, the new puppy parent (spec 4.2 and 5.1).
test.describe('5.1 New puppy parent (Naama)', () => {
    test('landing page shows the updated welcome copy', async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto('/');
        await expect(page.locator('.header-note')).toHaveCount(0);
        await expect(page.locator('.welcome .eyebrow')).toHaveCount(0);
        await expect(page.locator('#welcome-title')).toContainText('יותר כישכושים.');
        await expect(page.locator('#welcome-title')).toContainText('פחות דאגות.');
        await expect(page.locator('#welcome-title')).not.toContainText('המון אהבה');
        await expect(page.locator('#welcome-title')).not.toContainText('טיפול טוב יותר');
    });

    test('signup shows the completion image for two seconds before dog setup', async ({ page }) => {
        const u = uniqueUser();
        await page.goto('/');
        await page.locator('[data-auth="signup"]').click();
        const form = page.locator('form.email-form');
        await form.locator('[name=name]').fill(u.name);
        await form.locator('[name=email]').fill(u.email);
        await form.locator('[name=phone]').fill(u.phone);
        await form.locator('[name=password]').fill(u.password);
        await form.locator('[name=consent_data]').check();
        await form.locator('.form-submit').click();

        const completionDialog = page.locator('.registration-complete-dialog');
        await expect(completionDialog).toBeVisible();
        await expect(completionDialog.locator('img')).toHaveAttribute('src', 'Reg_End.png');
        const imageShownAt = Date.now();
        await page.waitForURL('**/app?setup=dog');
        expect(Date.now() - imageShownAt).toBeGreaterThanOrEqual(1900);
    });

    // The main user journey: register, fill in the dog's details, then see the personalized
    // plan. Reloading the plan URL must load the same owner's saved data.
    test('5.1.1-5.1.2 dog onboarding: sign up, save profile and view its plan', async ({ page }) => {
        const u = uniqueUser();
        await signUp(page, u);
        await expect(page.locator('#user-name')).toHaveText(u.name);
        await expect(page.locator('#dog-setup')).toBeVisible();
        await fillDog(page, 'Rex');
        await expect(page.locator('#dog-setup')).toBeHidden();
        await expect(page.locator('#growth-plan')).toBeVisible();
        await expect(page.locator('#program-dog-name')).toHaveText('Rex');
        await expect(page.locator('#program-food')).not.toBeEmpty();
        await expect(page.locator('#program-activities li')).not.toHaveCount(0);
        await expect(page).toHaveURL(/\/app\?dogId=\d+/);

        await page.reload();
        await expect(page.locator('#growth-plan')).toBeVisible();
        await expect(page.locator('#program-dog-name')).toHaveText('Rex');
    });

    // Negative path: everything is filled in except the mandatory privacy checkbox. The form
    // must not go through, so the user must stay off the /app pages.
    test('5.1.1 onboarding is blocked when the privacy consent is not ticked', async ({ page }) => {
        const u = uniqueUser();
        await page.goto('/');
        await page.locator('[data-auth="signup"]').click();
        const form = page.locator('form.email-form');
        await form.locator('[name=name]').fill(u.name);
        await form.locator('[name=email]').fill(u.email);
        await form.locator('[name=phone]').fill(u.phone);
        await form.locator('[name=password]').fill(u.password);
        await form.locator('.form-submit').click();
        await expect(page).not.toHaveURL(/\/app/);
    });

    test('signup duplicate email and phone errors are shown in red', async ({ page }) => {
        const existing = uniqueUser();
        await signUp(page, existing);
        await page.locator('#logout-button').click();
        await expect(page).toHaveURL(/\/$/);

        const attempt = uniqueUser();
        await page.locator('[data-auth="signup"]').click();
        const form = page.locator('form.email-form');
        const message = page.locator('.auth-dialog .form-message:not(.delete-message)');
        await form.locator('[name=name]').fill(attempt.name);
        await form.locator('[name=email]').fill(existing.email);
        await form.locator('[name=phone]').fill(attempt.phone);
        await form.locator('[name=password]').fill(attempt.password);
        await form.locator('[name=consent_data]').check();
        await form.locator('.form-submit').click();
        await expect(message).toContainText('כתובת הדוא״ל כבר רשומה');
        await expect(message).toHaveClass(/form-message-error/);
        await expect(message).toHaveCSS('color', 'rgb(182, 83, 112)');

        await form.locator('[name=email]').fill(attempt.email);
        await form.locator('[name=phone]').fill(existing.phone);
        await form.locator('.form-submit').click();
        await expect(message).toContainText('מספר הטלפון כבר רשום');
        await expect(message).toHaveClass(/form-message-error/);
        await expect(message).toHaveCSS('color', 'rgb(182, 83, 112)');
    });

    // The app screen (/app) is only for logged-in users: an anonymous visitor is sent back to
    // the landing page; after signing up, the welcome screen is available.
    test('5.1.4 central home screen is shown after login, and requires login', async ({ page }) => {
        await page.goto('/app');
        await expect(page).toHaveURL(/\/$/); // anonymous users are sent to the landing page

        const u = uniqueUser();
        await signUp(page, u);
        await page.goto('/app');
        await expect(page.locator('#welcome-title')).toBeVisible();
        await expect(page.locator('#growth-plan')).toBeHidden();
    });

    test('account menu adapts to mobile and opens existing features', async ({ page }) => {
        const u = uniqueUser();
        await signUp(page, u);
        await fillDog(page, 'Rex');
        await expect(page.locator('#growth-plan')).toBeVisible();
        await expect(page.locator('#menu-update-actions')).toBeEnabled();
        await expect(page.locator('#app-sidebar')).toBeVisible();
        await expect(page.locator('#app-menu-toggle')).toBeHidden();

        await page.locator('#menu-update-actions').click();
        await expect(page).toHaveURL(/\/app\/actions\?dogId=\d+/);

        await page.goto('/app');
        await page.setViewportSize({ width: 390, height: 844 });
        await expect(page.locator('#app-menu-toggle')).toBeVisible();
        await expect(page.locator('#app-sidebar')).toBeHidden();
        await page.locator('#app-menu-toggle').click();
        await expect(page.locator('#app-menu-toggle')).toHaveAttribute('aria-expanded', 'true');
        await expect(page.locator('#app-sidebar')).toBeVisible();
        await expect(page.getByRole('button', { name: /עדכון פרטי משתמש/ })).toBeEnabled();
        await page.locator('#menu-delete-account').click();
        await expect(page.locator('#account-delete-dialog')).toBeVisible();
        await page.locator('#account-delete-cancel').click();
        await page.locator('#app-menu-toggle').click();
        await page.locator('#menu-ai-assistant').click();
        await expect(page.locator('#ai-dialog')).toBeVisible();
    });

    test('actions page has a sidebar with logout as its last option', async ({ page }) => {
        const u = uniqueUser();
        await signUp(page, u);
        await fillDog(page, 'Rex');
        await page.locator('#menu-update-actions').click();
        await expect(page).toHaveURL(/\/app\/actions\?dogId=\d+/);
        await expect(page.locator('#checklist-form')).toBeVisible();
        await expect(page.locator('#app-sidebar')).toBeVisible();
        await expect(page.locator('#header-logout-button')).toBeVisible();
        for (const id of ['menu-update-user', 'menu-update-dog', 'menu-update-actions', 'menu-delete-account', 'menu-ai-assistant']) {
            await expect(page.locator(`#${id}`)).toBeEnabled();
        }
        const dogId = new URL(page.url()).searchParams.get('dogId');
        await page.locator('#menu-update-user').click();
        await expect(page.locator('#user-update-dialog')).toBeVisible();
        await page.locator('#user-update-cancel').click();
        await page.locator('#menu-update-dog').click();
        await expect(page.locator('#dog-setup')).toBeVisible();
        await page.locator('#dog-edit-back').click();

        await page.goto(`/app/actions?dogId=${dogId}`);
        await page.locator('#menu-delete-account').click();
        await expect(page.locator('#account-delete-dialog')).toBeVisible();
        await page.locator('#account-delete-cancel').click();
        await page.locator('#menu-ai-assistant').click();
        await expect(page.locator('#ai-dialog')).toBeVisible();
        // The AI dialog has a close button in both the consent and the chat view; click the visible one.
        await page.locator('[data-ai-close]:visible').click();

        await page.goto(`/app/actions?dogId=${dogId}`);
        await page.setViewportSize({ width: 390, height: 844 });
        await expect(page.locator('#app-menu-toggle')).toBeVisible();
        await expect(page.locator('#app-sidebar')).toBeHidden();
        await page.locator('#app-menu-toggle').click();
        await expect(page.locator('#app-sidebar')).toBeVisible();
        await expect(page.locator('.app-menu > :last-child')).toHaveId('logout-button');

        await page.locator('#logout-button').click();
        await expect(page).toHaveURL(/\/$/);
        await expect(page.locator('[data-auth="signin"]')).toBeVisible();
    });

    // Not tied to one requirement ID: a full cycle through the UI. Sign up, log out (we land
    // on the landing page again), then log in with the same email and password and check we
    // are on /app with our own name.
    test('login and logout round trip', async ({ page }) => {
        const u = uniqueUser();
        await signUp(page, u);
        await expect(page.locator('#header-logout-button')).toBeVisible();
        await page.locator('#header-logout-button').click();
        await expect(page).toHaveURL(/\/$/);

        await page.locator('[data-auth="signin"]').click();
        const form = page.locator('form.email-form');
        await form.locator('[name=email]').fill(u.email);
        await form.locator('[name=password]').fill(u.password);
        await form.locator('.form-submit').click();
        await page.waitForURL(/\/app(?:\?dogId=\d+)?$/);
        await expect(page.locator('#user-name')).toHaveText(u.name);
        await expect(page.locator('#dog-setup')).toBeVisible();
    });

    test('sign-in switch places all account options below the heading on web and mobile', async ({ page }) => {
        for (const viewport of [
            { width: 1280, height: 800 },
            { width: 390, height: 844 },
        ]) {
            await page.setViewportSize(viewport);
            await page.goto('/');
            await page.locator('[data-auth="signin"]').click();

            const primary = page.locator('.auth-switch-primary');
            const secondary = page.locator('.auth-switch-secondary');
            await expect(primary).toContainText('חדשים ב-Happy Puppy');
            await expect(secondary).toContainText('יצירת חשבון');
            await expect(secondary).toContainText('שכחתי סיסמה');
            await expect(secondary).toContainText('מחיקת חשבון');

            const primaryBox = await primary.boundingBox();
            const secondaryBox = await secondary.boundingBox();
            expect(primaryBox).not.toBeNull();
            expect(secondaryBox).not.toBeNull();
            expect(secondaryBox.y).toBeGreaterThan(primaryBox.y);
        }
    });

    test('existing user with one dog sees its personal plan after login', async ({ page }) => {
        const u = uniqueUser();
        await signUp(page, u);
        await fillDog(page, 'Rex');
        await expect(page.locator('#growth-plan')).toBeVisible();

        await page.locator('#logout-button').click();
        await expect(page).toHaveURL(/\/$/);
        await page.locator('[data-auth="signin"]').click();
        const form = page.locator('form.email-form');
        await form.locator('[name=email]').fill(u.email);
        await form.locator('[name=password]').fill(u.password);
        await form.locator('.form-submit').click();
        await page.waitForURL(/\/app(?:\?dogId=\d+)?$/);

        await expect(page.locator('#growth-plan')).toBeVisible();
        await expect(page.locator('#program-dog-name')).toHaveText('Rex');
    });

    test('existing user can choose a plan when multiple dogs are registered', async ({ page }) => {
        const u = uniqueUser();
        await signUp(page, u);
        await fillDog(page, 'Rex');
        await expect(page.locator('#growth-plan')).toBeVisible();

        const secondDogStatus = await page.evaluate(async () => {
            const params = await fetch('/api/dogs/params').then((response) => response.json());
            const response = await fetch('/api/dogs', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: 'Buddy',
                    typeId: params.breeds[0].id,
                    weight: '8',
                    birthdate: '2024-01-15',
                    activityLevel: 2,
                    isMale: true,
                    isFirst: false,
                    isSpayed: false,
                    hasSpecialNeeds: false,
                }),
            });
            return response.status;
        });
        expect(secondDogStatus).toBe(201);

        await page.locator('#logout-button').click();
        await expect(page).toHaveURL(/\/$/);
        await page.locator('[data-auth="signin"]').click();
        const loginForm = page.locator('form.email-form');
        await loginForm.locator('[name=email]').fill(u.email);
        await loginForm.locator('[name=password]').fill(u.password);
        await loginForm.locator('.form-submit').click();
        await page.waitForURL(/\/app(?:\?dogId=\d+)?$/);

        await expect(page.locator('#existing-dogs')).toBeVisible();
        // Choosing a dog opens its plan immediately: there is no "show plan" button.
        await expect(page.locator('#existing-dog-form button')).toHaveCount(0);

        // No dog chosen yet: add-dog then "back" must return to the picker, not an empty plan.
        await page.locator('#menu-add-dog').click();
        await expect(page.locator('#dog-setup')).toBeVisible();
        await page.locator('#dog-edit-back').click();
        await expect(page.locator('#existing-dogs')).toBeVisible();
        await expect(page.locator('#growth-plan')).toBeHidden();

        await page.locator('#existing-dog-select').selectOption({ label: 'Buddy' });
        await expect(page.locator('#growth-plan')).toBeVisible();
        // Once a dog is chosen, "בחרו כלב" is only a disabled placeholder: it can't be picked again.
        await expect(page.locator('#existing-dog-select option[value=""]')).toBeDisabled();
        await expect(page.locator('#existing-dog-select')).toHaveValue(/^\d+$/);
        await expect(page.locator('#program-dog-name')).toHaveText('Buddy');
    });

    // "הוספת כלב" in the side menu lets an existing user add another dog through the UI.
    // After saving, the new dog's plan opens and both dogs appear in the dog picker.
    test('existing user can add another dog from the side menu', async ({ page }) => {
        const u = uniqueUser();
        await signUp(page, u);
        await fillDog(page, 'Rex');
        await expect(page.locator('#program-dog-name')).toHaveText('Rex');
        await expect(page.locator('#existing-dogs')).toBeHidden();

        await page.locator('#menu-add-dog').click();
        await expect(page.locator('#dog-setup')).toBeVisible();
        await expect(page.locator('#dog-setup-title')).toHaveText('הוספת כלב חדש');
        await expect(page.locator('#dog-form [name=name]')).toHaveValue('');
        await expect(page.locator('#dog-form [name=name]')).not.toHaveAttribute('readonly', '');

        // Cancelling returns to the current dog's plan without creating anything.
        await page.locator('#dog-edit-back').click();
        await expect(page.locator('#growth-plan')).toBeVisible();
        await expect(page.locator('#program-dog-name')).toHaveText('Rex');

        await page.locator('#menu-add-dog').click();
        await fillDog(page, 'Buddy');
        await expect(page.locator('#growth-plan')).toBeVisible();
        await expect(page.locator('#program-dog-name')).toHaveText('Buddy');
        await expect(page.locator('#dog-edit-back')).toBeHidden();
        await expect(page).toHaveURL(/\/app\?dogId=\d+/);

        // The picker now lists both dogs, and Rex's plan is still intact.
        await expect(page.locator('#existing-dogs')).toBeVisible();
        await expect(page.locator('#existing-dog-select option', { hasText: 'Rex' })).toHaveCount(1);
        await expect(page.locator('#existing-dog-select option', { hasText: 'Buddy' })).toHaveCount(1);
        await page.locator('#existing-dog-select').selectOption({ label: 'Rex' });
        await expect(page.locator('#program-dog-name')).toHaveText('Rex');
    });

    // Opening the "add dog" form must not show validation errors before the user has attempted to save.
    test('add-dog form opens without showing dog-type error', async ({ page }) => {
        const u = uniqueUser();
        await signUp(page, u);
        await fillDog(page, 'Rex');
        await expect(page.locator('#program-dog-name')).toHaveText('Rex');

        await openMenuIfCollapsed(page);
        await page.locator('#menu-add-dog').click();
        await expect(page.locator('#dog-setup')).toBeVisible();

        // The dog-type select must not have aria-invalid="true" on form open.
        await expect(page.locator('#dog-type')).not.toHaveAttribute('aria-invalid', 'true');
    });

    // Saving the dog form with empty required fields must show custom inline errors, not the
    // browser's native validation popup. The form must have novalidate so the browser stays out.
    test('dog form shows custom inline errors when saving empty, not browser popup', async ({ page }) => {
        await signUp(page, uniqueUser());
        // The form opens immediately after signup for first-dog setup.
        await expect(page.locator('#dog-form')).toBeVisible();
        await expect(page.locator('#dog-form')).toHaveAttribute('novalidate');

        // Click save without filling anything — custom errors must appear.
        await page.locator('#dog-form .dog-submit').click();
        await expect(page.locator('#dog-form [name=name]')).toHaveAttribute('aria-invalid', 'true');
        await expect(page.locator('#dog-form [name=type]')).toHaveAttribute('aria-invalid', 'true');
        await expect(page.locator('#dog-name-error')).toBeVisible();
        await expect(page.locator('#dog-type-error')).toBeVisible();
        // Page must not navigate away — validation blocked the submit.
        await expect(page).toHaveURL(/setup=dog/);
    });

    // The weight field is a plain text field that only accepts a dot for fractions (12.5),
    // so it looks the same in every browser language. A comma is rejected.
    test('dog weight uses a dot for fractions, not a comma', async ({ page }) => {
        await signUp(page, uniqueUser());
        const weight = page.locator('#dog-form [name=weight]');
        await expect(weight).toHaveAttribute('type', 'text');
        const isValid = () => weight.evaluate((input) => input.checkValidity());

        for (const bad of ['12,5', '0', '100', 'abc', '12.555']) {
            await weight.fill(bad);
            expect(await isValid(), `"${bad}" should be rejected`).toBe(false);
        }
        for (const good of ['12.5', '8', '0.5', '99.99']) {
            await weight.fill(good);
            expect(await isValid(), `"${good}" should be accepted`).toBe(true);
        }
    });

    // Unsaved-changes pop-up: leaving a form that was edited asks the user first. "חזרה לעריכה"
    // keeps the screen as it is; "יציאה בלי לשמור" leaves and nothing is saved.
    test('unsaved changes: editing a dog warns before going back to the plan', async ({ page }) => {
        await signUp(page, uniqueUser());
        await fillDog(page, 'Rex');
        await expect(page.locator('#growth-plan')).toBeVisible();
        const warning = page.locator('#unsaved-changes-dialog');

        // Nothing changed: going back is immediate, with no warning.
        await page.locator('#menu-update-dog').click();
        await page.locator('#dog-edit-back').click();
        await expect(page.locator('#growth-plan')).toBeVisible();
        await expect(warning).toHaveCount(0);

        // Changed: the warning appears; "back to editing" keeps the typed value.
        await page.locator('#menu-update-dog').click();
        await page.locator('#dog-form [name=weight]').fill('30');
        await page.locator('#dog-edit-back').click();
        await expect(warning).toBeVisible();
        await page.locator('#unsaved-stay').click();
        await expect(warning).toBeHidden();
        await expect(page.locator('#dog-setup')).toBeVisible();
        await expect(page.locator('#dog-form [name=weight]')).toHaveValue('30');

        // The logo is guarded too; "leave without saving" returns to the plan, nothing saved.
        await page.locator('.brand').click();
        await expect(warning).toBeVisible();
        await page.locator('#unsaved-leave').click();
        await expect(page.locator('#growth-plan')).toBeVisible();
        await page.locator('#menu-update-dog').click();
        await expect(page.locator('#dog-form [name=weight]')).toHaveValue(/^12\.5/);
    });

    test('unsaved changes: adding a dog warns before going back, and the user form too', async ({ page }) => {
        await signUp(page, uniqueUser());
        await fillDog(page, 'Rex');
        await expect(page.locator('#growth-plan')).toBeVisible();
        const warning = page.locator('#unsaved-changes-dialog');

        await page.locator('#menu-add-dog').click();
        await page.locator('#dog-form [name=name]').fill('Buddy');
        await page.locator('#dog-edit-back').click();
        await expect(warning).toBeVisible();
        await page.locator('#unsaved-leave').click();
        await expect(page.locator('#growth-plan')).toBeVisible();
        await expect(page.locator('#program-dog-name')).toHaveText('Rex');

        // Personal details dialog: untouched closes silently, edited asks first.
        await page.locator('#menu-update-user').click();
        await page.locator('#user-update-cancel').click();
        await expect(page.locator('#user-update-dialog')).toBeHidden();
        await expect(warning).toHaveCount(1);   // created earlier above, but must stay closed
        await expect(warning).toBeHidden();

        await page.locator('#menu-update-user').click();
        await page.locator('#user-update-form [name=name]').fill('Changed Name');
        await page.locator('#user-update-cancel').click();
        await expect(warning).toBeVisible();
        await page.locator('#unsaved-stay').click();
        await expect(page.locator('#user-update-dialog')).toBeVisible();
        await expect(page.locator('#user-update-form [name=name]')).toHaveValue('Changed Name');
        await page.locator('#user-update-cancel').click();
        await page.locator('#unsaved-leave').click();
        await expect(page.locator('#user-update-dialog')).toBeHidden();
    });

    test('unsaved changes: the daily-actions page warns before going back to the plan', async ({ page }) => {
        await signUp(page, uniqueUser());
        await fillDog(page, 'Rex');
        await expect(page.locator('#growth-plan')).toBeVisible();
        // While the checklist is still loading, the back link must not show on its own.
        await page.route('**/api/dogs/*/checklist', async (route) => {
            await new Promise((resolve) => setTimeout(resolve, 1500));
            await route.continue();
        });
        await page.locator('#menu-update-actions').click();
        await expect(page).toHaveURL(/\/app\/actions/);
        await expect(page.locator('#checklist-form')).toBeHidden();
        await expect(page.locator('#back-to-plan')).toBeHidden();
        await expect(page.locator('#checklist-form')).toBeVisible();
        await expect(page.locator('#back-to-plan')).toBeVisible();
        await page.unroute('**/api/dogs/*/checklist');
        const warning = page.locator('#unsaved-changes-dialog');

        // Untouched: the back link goes straight to the plan.
        await page.locator('#back-to-plan').click();
        await expect(page).toHaveURL(/\/app\?dogId=\d+$/);
        await expect(warning).toHaveCount(0);

        await page.locator('#menu-update-actions').click();
        await expect(page.locator('#checklist-form')).toBeVisible();
        await page.locator('#feeding-items input[type=checkbox]').first().check();
        await page.locator('#back-to-plan').click();
        await expect(warning).toBeVisible();
        await page.locator('#unsaved-stay').click();
        await expect(page).toHaveURL(/\/app\/actions/);
        await expect(page.locator('#feeding-items input[type=checkbox]').first()).toBeChecked();

        // After saving there is nothing left to lose, so the logo leaves silently.
        await page.locator('#save-checklist').click();
        await expect(page.locator('#checklist-message')).toContainText('נשמרו');
        await page.locator('.brand').click();
        await expect(page).toHaveURL(/\/app\?dogId=\d+$/);
    });

    // Going from the daily-actions page to "update dog details" must not flash the personal plan
    // (or its back button) on the way: the plan stays hidden while the edit form is loading.
    test('update dog from the daily-actions page does not flash the plan', async ({ page }) => {
        await signUp(page, uniqueUser());
        await fillDog(page, 'Rex');
        await page.locator('#menu-update-actions').click();
        await expect(page.locator('#checklist-form')).toBeVisible();

        // Slow the profile request so the "plan is loaded, form is not yet" window is long.
        await page.route('**/api/dogs/*/profile', async (route) => {
            await new Promise((resolve) => setTimeout(resolve, 1500));
            await route.continue();
        });
        const planLoaded = page.waitForResponse((r) => /\/api\/dogs\/\d+\/program/.test(r.url()));
        await page.locator('#menu-update-dog').click();
        await planLoaded;
        await page.waitForTimeout(300);
        // Non-retrying checks: the plan must already be hidden at this moment, not just later.
        expect(await page.locator('#growth-plan').isVisible()).toBe(false);
        expect(await page.locator('#dog-edit-back').isVisible()).toBe(false);

        await expect(page.locator('#dog-setup')).toBeVisible();
        await expect(page.locator('#dog-edit-back')).toBeVisible();
        await expect(page.locator('#growth-plan')).toBeHidden();
        // Going back afterwards still shows the plan.
        await page.locator('#dog-edit-back').click();
        await expect(page.locator('#growth-plan')).toBeVisible();
    });

    // The same menu item on the daily-actions page opens the add-dog form on /app.
    test('add dog is also available from the daily-actions page', async ({ page }) => {
        await signUp(page, uniqueUser());
        await fillDog(page, 'Rex');
        await page.locator('#menu-update-actions').click();
        await expect(page).toHaveURL(/\/app\/actions\?dogId=\d+/);
        await page.locator('#menu-add-dog').click();
        await expect(page).toHaveURL(/\/app\?dogId=\d+$/);
        await expect(page.locator('#dog-setup-title')).toHaveText('הוספת כלב חדש');
        await expect(page.locator('#dog-setup')).toBeVisible();
    });

    test('dog update replaces the plan and the checklist has AI and readable feeding labels', async ({ page }) => {
        const u = uniqueUser();
        await signUp(page, u);
        await page.locator('#menu-update-user').click();
        const passwordFieldNames = await page.locator('#user-update-form .dog-field input[type=password]').evaluateAll(
            (inputs) => inputs.map((input) => input.name)
        );
        expect(passwordFieldNames).toEqual(['currentPassword', 'newPassword']);
        await page.setViewportSize({ width: 390, height: 844 });
        const submit = page.locator('#user-update-form .user-update-submit');
        await expect(submit).toHaveCSS('background-color', 'rgb(122, 158, 122)');
        await expect(submit).toHaveCSS('font-size', '12px');
        await expect(submit).toHaveCSS('min-height', '44px');
        const submitWidth = await submit.evaluate((button) => {
            return button.getBoundingClientRect().width === button.parentElement.getBoundingClientRect().width;
        });
        expect(submitWidth).toBe(true);
        await page.locator('#user-update-cancel').click();
        await expect(page.locator('.dog-owner')).toContainText('שם משתמש');
        // Playwright's toBeDisabled() ignores a disabled <fieldset> itself, so check the attribute.
        await expect(page.locator('#dog-form .dog-special-needs')).toHaveAttribute('disabled', '');
        await expect(page.locator('#dog-form .dog-special-needs')).toContainText('יהיה פעיל בהמשך');
        await expect(page.locator('#dog-form [name=hasSpecialNeeds]')).toHaveCount(0);
        await expect(page.locator('#dog-form [name=medicationUnit] option[value]:not([value=""])')).toHaveCount(2);
        await expect(page.locator('#dog-form [name=medicationUnit] option[value]:not([value=""])')).toHaveText(['גרם', 'מ״ל']);
        await expect(page.locator('#dog-form [name=medicationUnit]')).toHaveValue('');
        await expect(page.locator('#dog-form [name=medicationNotes]')).toBeVisible();
        await page.locator('#dog-form [name=medicationNotes]').fill('Notes need a medication name');
        await expect(page.locator('#dog-form [name=medicationName]')).toHaveJSProperty('required', true);
        await page.locator('#dog-form [name=medicationNotes]').fill('');
        await expect(page.locator('#dog-form [name=medicationFrequency]')).toHaveJSProperty('required', false);
        await page.locator('#dog-form [name=medicationName]').fill('Mock treatment');
        await expect(page.locator('#dog-form [name=medicationFrequency]')).toHaveJSProperty('required', true);
        await expect(page.locator('#dog-form [name=medicationDosage]')).toHaveJSProperty('required', true);
        await expect(page.locator('#dog-form [name=medicationUnit]')).toHaveJSProperty('required', true);
        await page.locator('#dog-form [name=medicationFrequency]').fill('4');
        await page.locator('#dog-form [name=medicationDosage]').fill('500');
        await page.locator('#dog-form [name=medicationUnit]').selectOption('גרם');
        await page.locator('#dog-form [name=medicationNotes]').fill('Initial treatment notes');
        await fillDog(page, 'Rex');
        await expect(page.locator('#growth-plan')).toBeVisible();
        await expect(page.locator('#dog-plan-summary .plan-summary-compact')).toHaveCount(3);
        const compactTopPositions = await page.locator('#dog-plan-summary .plan-summary-compact').evaluateAll(
            (items) => items.map((item) => item.getBoundingClientRect().top)
        );
        expect(new Set(compactTopPositions).size).toBe(1);
        await expect(page.locator('#dog-edit-back')).toBeHidden();

        await openMenuIfCollapsed(page);
        await page.locator('#menu-update-dog').click();
        await expect(page.locator('#dog-form')).toBeVisible();
        await expect(page.locator('#dog-updated-note')).toContainText('עודכן לאחרונה ב');
        await expect(page.locator('#dog-updated-note')).toContainText('ע"י');
        await expect(page.locator('#dog-form [name=name]')).toHaveAttribute('readonly', '');
        await expect(page.locator('#dog-form [name=name]')).toHaveCSS(
            'background-color',
            await page.locator('#dog-owner-name').evaluate((element) => getComputedStyle(element).backgroundColor)
        );
        // Playwright's toBeDisabled() ignores a disabled <fieldset> itself, so check the attribute.
        await expect(page.locator('#dog-form .dog-special-needs')).toHaveAttribute('disabled', '');
        await expect(page.locator('#dog-form .dog-special-needs')).toHaveCSS('color', 'rgb(115, 70, 53)');
        await expect(page.locator('#dog-form [name=hasSpecialNeeds]')).toHaveCount(0);
        await expect(page.locator('#dog-form [name=medicationName]')).toHaveValue('Mock treatment');
        await expect(page.locator('#dog-form [name=medicationUnit]')).toHaveValue('גרם');
        await expect(page.locator('#dog-form [name=medicationUnit]')).toHaveJSProperty('required', true);
        await expect(page.locator('#dog-form [name=medicationNotes]')).toHaveValue('Initial treatment notes');
        await expect(page.locator('#dog-form [name=medicationFrequency]')).toHaveJSProperty('required', true);
        await expect(page.locator('#dog-form [name=birthdate]')).toHaveValue('2024-01-15');
        await expect(page.locator('#dog-edit-back')).toBeVisible();
        await expect(page.locator('#dog-edit-back')).toHaveCSS('background-color', 'rgb(122, 158, 122)');
        expect(await page.locator('#dog-edit-back').evaluate((button) =>
            button === button.form.lastElementChild)).toBe(true);
        await page.locator('#dog-form [name=medicationUnit]').selectOption('מ״ל');
        await page.locator('#dog-form [name=medicationNotes]').fill('Updated treatment notes');
        await page.locator('#dog-form .dog-submit').click();
        await expect(page.locator('#dog-update-dialog')).toBeVisible();
        await expect(page.locator('#dog-update-dialog > p')).toHaveText(
            'שמירת השינויים תחליף את התוכנית האישית הנוכחית ותעדכן את המעקב היומי בהתאם. התוכנית הישנה לא תישמר.'
        );
        for (const buttonId of ['confirm-dog-update', 'cancel-dog-update']) {
            for (const property of [
                'font-family', 'font-size', 'font-weight', 'color', 'background-color',
            ]) {
                await expect(page.locator(`#${buttonId}`)).toHaveCSS(
                    property,
                    await page.locator('#update-actions-button').evaluate((button, cssProperty) =>
                        getComputedStyle(button).getPropertyValue(cssProperty), property)
                );
            }
            await expect(page.locator(`#${buttonId}`)).toHaveCSS('text-decoration-line', 'none');
        }
        // "Back" in the confirmation dialog returns to the edit form with the user's changes
        // still filled in, so they can fix them. Nothing is saved yet.
        await page.locator('#cancel-dog-update').click();
        await expect(page.locator('#dog-update-dialog')).toBeHidden();
        await expect(page.locator('#dog-setup')).toBeVisible();
        await expect(page.locator('#growth-plan')).toBeHidden();
        await expect(page.locator('#dog-form [name=medicationNotes]')).toHaveValue('Updated treatment notes');
        await expect(page.locator('#dog-form [name=medicationUnit]')).toHaveValue('מ״ל');
        await expect(page.locator('#dog-form [name=name]')).toHaveAttribute('readonly', '');
        await page.locator('#dog-form .dog-submit').click();
        await expect(page.locator('#dog-update-dialog')).toBeVisible();
        await page.locator('#confirm-dog-update').click();
        // The dog is called "Rex" before and after the update, so its name can't show that the save
        // is finished. Wait until the app has swapped the edit form for the updated plan; otherwise
        // the plan can replace the form again right after the next step opens it (slow in Firefox).
        await expect(page.locator('#dog-setup')).toBeHidden();
        await expect(page.locator('#growth-plan')).toBeVisible();
        await expect(page.locator('#program-dog-name')).toHaveText('Rex');
        await openMenuIfCollapsed(page);
        await page.locator('#menu-update-dog').click();
        await expect(page.locator('#dog-form [name=medicationUnit]')).toHaveValue('מ״ל');
        await expect(page.locator('#dog-form [name=medicationNotes]')).toHaveValue('Updated treatment notes');
        await page.locator('#dog-edit-back').click();

        await page.setViewportSize({ width: 390, height: 844 });
        await expect(page.locator('#update-actions-button')).toBeVisible();
        await page.locator('#update-actions-button').click();
        await expect(page.locator('#checklist-form')).toBeVisible();
        const trainingItem = page.locator('#training-items .checklist-item-training')
            .filter({ has: page.locator('.checklist-description') }).first();
        await expect(trainingItem).toBeVisible();
        const trainingCopyIsAligned = await trainingItem.evaluate((item) => {
            const title = item.querySelector(':scope > span:first-of-type').getBoundingClientRect();
            const description = item.querySelector(':scope > .checklist-description').getBoundingClientRect();
            return getComputedStyle(item).display === 'grid'
                && Math.abs(title.right - description.right) < 1
                && description.top >= title.bottom;
        });
        expect(trainingCopyIsAligned).toBe(true);
        await expect(page.locator('#back-to-plan')).toHaveCSS('background-color', 'rgb(122, 158, 122)');
        await expect(page.locator('#back-to-plan')).toHaveCSS('text-decoration-line', 'none');
        const backMatchesSave = await page.evaluate(() => {
            const back = getComputedStyle(document.querySelector('#back-to-plan'));
            const save = getComputedStyle(document.querySelector('#save-checklist'));
            return ['color', 'fontFamily', 'fontSize', 'fontWeight'].every(
                (property) => back[property] === save[property]
            );
        });
        expect(backMatchesSave).toBe(true);
        expect(await page.locator('#back-to-plan').evaluate((link) =>
            link === link.parentElement.lastElementChild)).toBe(true);
        await expect(page.locator('#feeding-items .checklist-item')).toHaveText([
            'האכלה ראשונה', 'האכלה שניה', 'האכלה שלישית', 'האכלה רביעית', 'האכלה חמישית',
        ]);
        const medicationDoses = page.locator('#medication-items [data-kind="medication"]');
        await expect(medicationDoses).toHaveCount(4);
        await expect(page.locator('#medication-items .checklist-medication-group .checklist-item')).toHaveText([
            'מתן תרופה 1', 'מתן תרופה 2', 'מתן תרופה 3', 'מתן תרופה 4',
        ]);
        await medicationDoses.nth(0).check();
        await medicationDoses.nth(1).check();
        await page.locator('#save-checklist').click();
        const checklistMessage = page.locator('#checklist-message');
        await expect(checklistMessage).toContainText('הפעילויות נשמרו');
        const messageIsBelowSave = await checklistMessage.evaluate((message) => {
            const messageTop = message.getBoundingClientRect().top;
            const saveBottom = document.querySelector('#save-checklist').getBoundingClientRect().bottom;
            const backTop = document.querySelector('#back-to-plan').getBoundingClientRect().top;
            return message.previousElementSibling.id === 'checklist-form'
                && messageTop >= saveBottom
                && messageTop < backTop;
        });
        expect(messageIsBelowSave).toBe(true);
        await expect(medicationDoses.nth(0)).toBeChecked();
        await expect(medicationDoses.nth(1)).toBeChecked();
        await expect(medicationDoses.nth(2)).not.toBeChecked();
        await expect(medicationDoses.nth(3)).not.toBeChecked();
        await expect(page.locator('[data-ai-launcher]')).toBeVisible();

        await page.evaluate(() => fetch('/api/ai/consent', { method: 'POST' }));
        await page.locator('[data-ai-launcher]').click();
        await expect(page.locator('#ai-chat')).toBeVisible();
        await expect(page.locator('#ai-consent')).toBeHidden();
    });

    // Spec 7.3 (consent management): the explicit consent checkbox must be shown in the signup
    // dialog. (The API tests check that signup is refused without it.)
    test('7.3 consent: signup shows the privacy checkbox', async ({ page }) => {
        await page.goto('/');
        await page.locator('[data-auth="signup"]').click();
        await expect(page.locator('[name=consent_data]')).toBeVisible();
    });
});

// Persona 3: Shani, the experienced owner (spec 4.2 and 5.3). The journal screen: view the last
// week / month / year and download it as a CSV file.
test.describe('5.3 Dog journal screen: period filter and CSV export (Shani)', () => {
    const HEADER = '\uFEFF"תאריך","סוג","אירוע","פרטים"';

    // Signs up, creates a dog and waits for its plan page. Returns the dog id from the URL.
    async function openPlan(page, dogName = 'Rex') {
        await signUp(page, uniqueUser());
        await fillDog(page, dogName);
        await expect(page.locator('#growth-plan')).toBeVisible();
        await expect(page).toHaveURL(/\/app\?dogId=\d+/);
        return Number(new URL(page.url()).searchParams.get('dogId'));
    }

    // Plan page -> journal screen, through the button the user sees.
    async function openJournal(page, dogName = 'Rex') {
        const dogId = await openPlan(page, dogName);
        // The button ignores clicks until app.js knows the current dog, so retry the click
        // instead of assuming the first one navigates (flaky in Firefox on a slow database).
        await expect(async () => {
            await page.locator('#journal-button').click();
            await page.waitForURL(`**/app/journal?dogId=${dogId}`, { timeout: 5000 });
        }).toPass({ timeout: 25000 });
        await expect(page.locator('#journal-controls')).toBeVisible();
        return dogId;
    }

    // Documents one activity in the daily checklist (through the API, with the browser's session).
    async function saveOneActivity(page, dogId) {
        const checklist = await (await page.request.get(`/api/dogs/${dogId}/checklist`)).json();
        const saved = await page.request.post(`/api/dogs/${dogId}/checklist`, {
            data: {
                activities: checklist.activities.map((item, i) => ({ id: item.id, completed: i === 0 })),
                training: checklist.training.map((item) => ({ id: item.id, completed: false })),
                feedings: [false, false, false, false, false],
                medications: [],
            },
        });
        expect(saved.ok()).toBe(true);
    }

    // Clicks the download button and returns the downloaded file's name and text.
    async function downloadCsv(page) {
        const [download] = await Promise.all([
            page.waitForEvent('download'),
            page.locator('#journal-export-button').click(),
        ]);
        return { filename: download.suggestedFilename(), text: fs.readFileSync(await download.path(), 'utf8') };
    }

    const entry = (over = {}) => ({ date: '2026-01-02 10:30', source: 'activity', type: 'פעילות', event: 'הליכה', detail: 'x', ...over });
    const journalJson = (entries, period = 'month') => JSON.stringify({ dog: { id: 1, name: 'Rex' }, period, entries });

    // ---- Getting to the screen ----

    test('5.3.2 the plan page has a journal button that opens the journal screen of the dog', async ({ page }) => {
        const dogId = await openPlan(page);
        await expect(page.locator('#journal-button')).toBeVisible();
        await page.locator('#journal-button').click();
        await expect(page).toHaveURL(new RegExp(`/app/journal\\?dogId=${dogId}$`));
        await expect(page.locator('#journal-dog-name')).toHaveText('Rex');
    });

    test('5.3.2 the side menu has a journal item that opens the screen', async ({ page }) => {
        const dogId = await openPlan(page);
        // On a desktop-size window the sidebar is always open (the toggle is only for phones).
        await expect(page.locator('#app-sidebar')).toBeVisible();
        await expect(page.locator('#menu-journal')).toBeEnabled();
        await page.locator('#menu-journal').click();
        await expect(page).toHaveURL(new RegExp(`/app/journal\\?dogId=${dogId}$`));
    });

    test('5.3.2 the journal menu item also works from the daily checklist page, and back', async ({ page }) => {
        const dogId = await openPlan(page);
        await page.goto(`/app/actions?dogId=${dogId}`);
        await expect(page.locator('#checklist-form')).toBeVisible();
        await page.locator('#menu-journal').click();
        await expect(page).toHaveURL(new RegExp(`/app/journal\\?dogId=${dogId}$`));
        await page.locator('#menu-update-actions').click();
        await expect(page).toHaveURL(new RegExp(`/app/actions\\?dogId=${dogId}$`));
    });

    test('5.3.2 the back link returns to the personal plan of the same dog', async ({ page }) => {
        const dogId = await openJournal(page);
        await page.locator('#back-to-plan').click();
        await expect(page).toHaveURL(new RegExp(`/app\\?dogId=${dogId}$`));
        await expect(page.locator('#growth-plan')).toBeVisible();
    });

    test('5.3.2 the journal button is not shown while the new-dog form is open', async ({ page }) => {
        await signUp(page, uniqueUser());
        await expect(page.locator('#dog-setup')).toBeVisible();
        await expect(page.locator('#journal-button')).toBeHidden();
    });

    test('5.3.2 a visitor who is not logged in is sent to the landing page', async ({ page }) => {
        await page.goto('/app/journal?dogId=1');
        await expect(page).toHaveURL((url) => url.pathname === '/');
        await expect(page.locator('[data-auth="signup"]')).toBeVisible();
    });

    test('5.3.2 a broken dog id in the link shows a message and no table', async ({ page }) => {
        await openPlan(page);
        await page.goto('/app/journal?dogId=abc');
        await expect(page.locator('#journal-message')).toHaveText('קישור הכלב אינו תקין.');
        await expect(page.locator('#journal-table-wrap')).toBeHidden();
        await expect(page.locator('#journal-controls')).toBeHidden();
    });

    test("5.3.2 another user's dog cannot be opened (message, no table, no download)", async ({ page, browser }) => {
        const dogId = await openPlan(page, 'Mine');
        const other = await browser.newContext({ baseURL: page.url().split('/app')[0] });
        const otherPage = await other.newPage();
        await signUp(otherPage, uniqueUser());
        await otherPage.goto(`/app/journal?dogId=${dogId}`);
        await expect(otherPage.locator('#journal-message')).toHaveText('לא נמצא כלב בחשבון הזה.');
        await expect(otherPage.locator('#journal-table-wrap')).toBeHidden();
        await expect(otherPage.locator('#journal-controls')).toBeHidden();
        expect((await otherPage.request.get(`/api/dogs/${dogId}/journal/export?period=week`)).status()).toBe(404);
        await other.close();
    });

    // ---- What the screen shows ----

    test('5.3.5 the period choice is week / month / year and month is the default', async ({ page }) => {
        await openJournal(page);
        const select = page.locator('#journal-period');
        await expect(select.locator('option')).toHaveText(['שבוע אחרון', 'חודש אחרון', 'שנה אחרונה']);
        await expect(select).toHaveValue('month');
        await expect(page.locator('#journal-export-button')).toBeEnabled();
        await page.setViewportSize({ width: 390, height: 844 });
        await expect(page.locator('.journal-period-field')).toHaveCSS('width', '358px');
        await expect(page.locator('#journal-export-button')).toHaveCSS('width', '358px');
    });

    test('5.3.2 a dog without entries shows an empty-state note, not an empty table', async ({ page }) => {
        await openJournal(page);
        await expect(page.locator('#journal-empty')).toBeVisible();
        await expect(page.locator('#journal-table-wrap')).toBeHidden();
        await expect(page.locator('#journal-count')).toBeHidden();
    });

    test('5.3.2 an action documented in the checklist appears as a row in the table', async ({ page }) => {
        const dogId = await openPlan(page);
        await saveOneActivity(page, dogId);
        await page.locator('#journal-button').click();
        const rows = page.locator('#journal-rows tr');
        await expect(rows).not.toHaveCount(0);
        await expect(page.locator('#journal-empty')).toBeHidden();
        await expect(page.locator('#journal-table')).toBeVisible();
        await expect(page.locator('#journal-table thead th')).toHaveText(['תאריך', 'סוג', 'אירוע', 'פרטים']);
        const first = rows.first().locator('td');
        await expect(first).toHaveCount(4);
        await expect(first.nth(0).locator('.journal-date')).toHaveText(/^\d{4}-\d{2}-\d{2}$/);
        await expect(first.nth(0).locator('.journal-time')).toHaveText(/^\d{2}:\d{2}$/);
        await expect(first.nth(1)).toHaveText('פעילות');
        await expect(page.locator('#journal-count')).toHaveText(`${await rows.count()} רשומות`);
    });

    test('5.3.5 the table follows the chosen period', async ({ page }) => {
        await openJournal(page);
        const asked = [];
        await page.route('**/api/dogs/*/journal?*', (route) => {
            const period = new URL(route.request().url()).searchParams.get('period');
            asked.push(period);
            const entries = { week: [entry({ detail: 'w1' })], month: [entry({ detail: 'm1' }), entry({ detail: 'm2' })],
                year: [entry({ detail: 'y1' }), entry({ detail: 'y2' }), entry({ detail: 'y3' })] }[period];
            return route.fulfill({ status: 200, contentType: 'application/json', body: journalJson(entries, period) });
        });
        for (const [value, count] of [['week', 1], ['year', 3], ['month', 2]]) {
            await page.locator('#journal-period').selectOption(value);
            await expect(page.locator('#journal-rows tr')).toHaveCount(count);
            await expect(page.locator('#journal-count')).toHaveText(`${count} רשומות`);
        }
        expect(asked).toEqual(['week', 'year', 'month']);
    });

    test('5.3.5 a slow older answer does not overwrite the newer period', async ({ page }) => {
        await openJournal(page);
        let releaseWeek;
        const weekGate = new Promise((resolve) => { releaseWeek = resolve; });
        await page.route('**/api/dogs/*/journal?*', async (route) => {
            const period = new URL(route.request().url()).searchParams.get('period');
            if (period === 'week') await weekGate;
            const detail = period === 'week' ? 'WEEK-DATA' : 'YEAR-DATA';
            await route.fulfill({ status: 200, contentType: 'application/json', body: journalJson([entry({ detail })], period) });
        });
        await page.locator('#journal-period').selectOption('week');
        await page.locator('#journal-period').selectOption('year');
        await expect(page.locator('#journal-rows')).toContainText('YEAR-DATA');
        releaseWeek();
        await page.waitForTimeout(300);
        await expect(page.locator('#journal-rows')).toContainText('YEAR-DATA');
        await expect(page.locator('#journal-rows')).not.toContainText('WEEK-DATA');
    });

    // Notes are typed by users. They must be shown as text, never run as HTML.
    test('5.3.2 text from the journal is shown as text, not as HTML', async ({ page }) => {
        await openJournal(page);
        await page.route('**/api/dogs/*/journal?*', (route) => route.fulfill({
            status: 200, contentType: 'application/json',
            body: journalJson([entry({ detail: '<b id="injected">bold</b><img src=x onerror="window.hacked=1">' })]),
        }));
        await page.locator('#journal-period').selectOption('week');
        await expect(page.locator('#journal-rows')).toContainText('<b id="injected">bold</b>');
        await expect(page.locator('#injected')).toHaveCount(0);
        expect(await page.evaluate(() => window.hacked)).toBeUndefined();
    });

    test('5.3.2 an entry with no detail shows an empty cell, not "null"', async ({ page }) => {
        await openJournal(page);
        await page.route('**/api/dogs/*/journal?*', (route) => route.fulfill({
            status: 200, contentType: 'application/json', body: journalJson([entry({ detail: null })]),
        }));
        await page.locator('#journal-period').selectOption('year');
        await expect(page.locator('#journal-rows tr td').nth(3)).toHaveText('');
    });

    test('5.3.2 a server error while loading shows the message and hides the old table', async ({ page }) => {
        const dogId = await openPlan(page);
        await saveOneActivity(page, dogId);
        await page.locator('#journal-button').click();
        await expect(page.locator('#journal-rows tr')).not.toHaveCount(0);
        await page.route('**/api/dogs/*/journal?*', (route) => route.fulfill({
            status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'שגיאת שרת' }),
        }));
        await page.locator('#journal-period').selectOption('week');
        await expect(page.locator('#journal-message')).toHaveText('שגיאת שרת');
        await expect(page.locator('#journal-table-wrap')).toBeHidden();
        await expect(page.locator('#journal-empty')).toBeHidden();
    });

    test('5.3.2 an expired session while changing the period sends the user to the login page', async ({ page, context }) => {
        await openJournal(page);
        await context.clearCookies();
        await page.locator('#journal-period').selectOption('week');
        await page.waitForURL((url) => url.pathname === '/');
        await expect(page.locator('[data-auth="signup"]')).toBeVisible();
    });

    // ---- CSV download ----

    test('5.3.6 the download button saves a CSV file named after the dog and the period', async ({ page }) => {
        const dogId = await openJournal(page);
        const { filename, text } = await downloadCsv(page);
        expect(filename).toBe(`journal-${dogId}-month.csv`);
        expect(text.startsWith(HEADER)).toBe(true);
        await expect(page.locator('#journal-message')).toHaveText('הקובץ הורד.');
        await expect(page.locator('#journal-export-button')).toBeEnabled();
    });

    test('5.3.6 the file is for the period chosen on the screen', async ({ page }) => {
        const dogId = await openJournal(page);
        for (const value of ['week', 'year', 'month']) {
            await page.locator('#journal-period').selectOption(value);
            const requested = page.waitForRequest((r) => r.url().includes('/journal/export'));
            const { filename } = await downloadCsv(page);
            expect(new URL((await requested).url()).searchParams.get('period')).toBe(value);
            expect(filename).toBe(`journal-${dogId}-${value}.csv`);
        }
    });

    test('5.3.6 the file has the same rows as the table', async ({ page }) => {
        const dogId = await openPlan(page);
        await saveOneActivity(page, dogId);
        await page.locator('#journal-button').click();
        await expect(page.locator('#journal-rows tr')).not.toHaveCount(0);
        const shown = await page.locator('#journal-rows tr').count();
        const { text } = await downloadCsv(page);
        expect(text.trim().split('\r\n').length - 1).toBe(shown);
        expect(text).toContain('"פעילות"');
    });

    test('5.3.6 a dog with no entries downloads a valid header-only file', async ({ page }) => {
        await openJournal(page);
        const { text } = await downloadCsv(page);
        expect(text).toBe(HEADER + '\r\n');
    });

    test('5.3.6 a server error shows a message and downloads nothing', async ({ page }) => {
        await openJournal(page);
        await page.route('**/journal/export*', (route) => route.fulfill({
            status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'לא נמצא כלב בחשבון הזה.' }),
        }));
        let downloaded = false;
        page.on('download', () => { downloaded = true; });
        await page.locator('#journal-export-button').click();
        await expect(page.locator('#journal-message')).toHaveText('לא נמצא כלב בחשבון הזה.');
        await expect(page.locator('#journal-export-button')).toBeEnabled();
        expect(downloaded).toBe(false);
    });

    test('5.3.6 an error without a JSON body shows the generic message', async ({ page }) => {
        await openJournal(page);
        await page.route('**/journal/export*', (route) => route.fulfill({ status: 500, contentType: 'text/plain', body: 'boom' }));
        await page.locator('#journal-export-button').click();
        await expect(page.locator('#journal-message')).toHaveText('הייצוא נכשל. נסו שוב.');
    });

    test('5.3.6 a network failure shows the generic message and re-enables the button', async ({ page }) => {
        await openJournal(page);
        await page.route('**/journal/export*', (route) => route.abort());
        await page.locator('#journal-export-button').click();
        await expect(page.locator('#journal-message')).toHaveText('הייצוא נכשל. נסו שוב.');
        await expect(page.locator('#journal-export-button')).toBeEnabled();
    });

    // The session is really removed (cookie cleared). Faking only the 401 would not work: "/"
    // sends a logged-in user straight back to /app.
    test('5.3.6 an expired session during the download sends the user to the login page', async ({ page, context }) => {
        await openJournal(page);
        await context.clearCookies();
        await page.locator('#journal-export-button').click();
        await page.waitForURL((url) => url.pathname === '/');
        await expect(page.locator('[data-auth="signup"]')).toBeVisible();
    });

    test('5.3.6 the button is disabled while the file is being prepared', async ({ page }) => {
        await openJournal(page);
        let release;
        const gate = new Promise((resolve) => { release = resolve; });
        await page.route('**/journal/export*', async (route) => { await gate; await route.continue(); });
        await page.locator('#journal-export-button').click();
        await expect(page.locator('#journal-export-button')).toBeDisabled();
        release();
        await expect(page.locator('#journal-export-button')).toBeEnabled();
    });

    test('5.3.6 the message of a previous download is cleared when the period changes', async ({ page }) => {
        await openJournal(page);
        await downloadCsv(page);
        await expect(page.locator('#journal-message')).toHaveText('הקובץ הורד.');
        await page.locator('#journal-period').selectOption('week');
        await expect(page.locator('#journal-message')).toHaveText('');
    });
});

// Sharing a dog (extension of 5.4.5, not in the spec yet). A single owner who presses "הסרת מעקב על הכלב"
// must be told that it is not possible, and the dog must stay in the account.
test.describe('Dog sharing: giving up a dog', () => {
    test('a sole owner who gives up the dog gets an error message and keeps the dog', async ({ page }) => {
        const u = uniqueUser();
        await signUp(page, u);
        await fillDog(page, 'Rex');
        await expect(page.locator('#growth-plan')).toBeVisible();
        const dogUrl = page.url();

        // Styled confirmation and result dialogs replace the native confirm/alert pop-ups.
        await page.locator('#menu-leave-dog').click();
        await expect(page.locator('#leave-dog-confirm-dialog')).toBeVisible();
        await expect(page.locator('#leave-dog-confirm-message')).toContainText('Rex');
        await page.locator('#confirm-leave-dog').click();
        await expect(page.locator('#leave-dog-result-dialog')).toBeVisible();
        await expect(page.locator('#leave-dog-result-message')).toContainText('אין לכלב בעלים נוסף');
        await page.locator('#close-leave-dog-result').click();

        // Nothing changed: still on the dog's plan, and the dog is still there after a reload.
        await expect(page).toHaveURL(dogUrl);
        await expect(page.locator('#app-message')).toContainText('אין לכלב בעלים נוסף');
        await page.reload();
        await expect(page.locator('#program-dog-name')).toHaveText('Rex');
    });
});

// Sharing a dog with other people (extension of 5.4.5, not in the spec yet): the owner shares the
// dog as a "sitter" (view + tick the daily checklist) or a "co-owner" (same rights as the owner).
// Several people means several browsers, so each extra person gets their own browser context
// (their own cookies = their own login).
test.describe('Dog sharing: sitter and co-owner', () => {
    // Signs a new person up in a separate browser context and leaves them logged in.
    async function newPerson(browser, baseURL) {
        const context = await browser.newContext({ baseURL, locale: 'he-IL' });
        const page = await context.newPage();
        const u = uniqueUser();
        await signUp(page, u);
        return { context, page, u };
    }

    // Creates an account without a browser, for a person who only needs to exist to be shared with.
    async function registerOnly(request) {
        const u = uniqueUser();
        const res = await request.post('/api/signup', {
            data: { ...u, consent: { privacy: true, marketing: false } },
        });
        expect(res.status()).toBe(201);
        return u;
    }

    // Uses the share dialog (side menu "שיתוף הכלב"). The dialog stays open afterwards.
    async function shareDog(page, person, role) {
        const dialog = page.locator('#dog-share-dialog');
        if (!(await dialog.isVisible())) {
            await openMenuIfCollapsed(page);
            await page.locator('#menu-share-dog').click();
        }
        await expect(dialog).toBeVisible();
        await dialog.locator('[name=email]').fill(person.email);
        await dialog.locator('[name=role]').selectOption(role);
        await dialog.locator('[type=submit]').click();
        await expect(page.locator('#dog-share-message')).toContainText(`הכלב שותף עם ${person.name}`);
    }

    test('a sitter sees the shared dog, ticks the checklist, and cannot edit or share it', async ({ page, browser, baseURL }) => {
        const sitter = await newPerson(browser, baseURL);
        try {
            await page.setViewportSize({ width: 390, height: 844 });
            await signUp(page, uniqueUser());               // the owner
            await fillDog(page, 'Rex');
            await expect(page.locator('#growth-plan')).toBeVisible();
            const dogId = new URL(page.url()).searchParams.get('dogId');
            await fillDog(sitter.page, 'Buddy');            // the sitter has a dog of their own, too
            await expect(sitter.page.locator('#growth-plan')).toBeVisible();

            await shareDog(page, sitter.u, 'sitter');
            await expect(page.locator('#dog-share-list li', { hasText: sitter.u.name })).toContainText('מטפל/ת');
            const roleFieldBox = await page.locator('#dog-share-form [name=role]').boundingBox();
            const shareButtonBox = await page.locator('#dog-share-form [type=submit]').boundingBox();
            expect(shareButtonBox.y).toBeGreaterThanOrEqual(roleFieldBox.y + roleFieldBox.height);
            await expect(page.locator('#dog-share-back')).toBeVisible();
            await page.locator('#dog-share-back').click();
            await expect(page.locator('#dog-share-dialog')).toBeHidden();
            await expect(page.locator('#growth-plan')).toBeVisible();

            // The sitter's dog list has both dogs; the shared one is marked.
            await sitter.page.goto('/app');
            const picker = sitter.page.locator('#existing-dog-select');
            await expect(picker.locator('option', { hasText: 'Rex (משותף)' })).toHaveCount(1);
            await expect(picker.locator('option', { hasText: 'Buddy' })).toHaveCount(1);
            await picker.selectOption({ label: 'Rex (משותף)' });
            await expect(sitter.page.locator('#program-dog-name')).toHaveText('Rex');

            // Read-only plan: a note, no edit, no sharing; giving up their access stays possible.
            await expect(sitter.page.locator('#shared-dog-note')).toBeVisible();
            await expect(sitter.page.locator('#menu-update-dog')).toBeDisabled();
            await expect(sitter.page.locator('#menu-share-dog')).toBeDisabled();
            await expect(sitter.page.locator('#menu-leave-dog')).toBeEnabled();

            // The sitter can tick the daily checklist (and the same menu rules apply on that page).
            await sitter.page.locator('#menu-update-actions').click();
            await expect(sitter.page.locator('#checklist-form')).toBeVisible();
            await expect(sitter.page.locator('#menu-update-dog')).toBeDisabled();
            await expect(sitter.page.locator('#menu-share-dog')).toBeDisabled();
            await sitter.page.locator('#activity-items input[type="checkbox"]').first().check();
            await sitter.page.locator('#save-checklist').click();
            await expect(sitter.page.locator('#checklist-message')).toContainText('הפעילויות נשמרו');

            // The owner sees what the sitter ticked.
            await page.goto(`/app/actions?dogId=${dogId}`);
            await expect(page.locator('#activity-items input[type="checkbox"]').first()).toBeChecked();

            // The journal page also locks edit and share for the sitter.
            await sitter.page.goto(`/app/journal?dogId=${dogId}`);
            await expect(sitter.page.locator('#journal-dog-name')).toHaveText('Rex');
            await expect(sitter.page.locator('#menu-update-dog')).toBeDisabled();
            await expect(sitter.page.locator('#menu-share-dog')).toBeDisabled();
        } finally {
            await sitter.context.close();
        }
    });

    test('only sitters can be removed from the share list; owner and co-owner have no remove button', async ({ page, request }) => {
        const coowner = await registerOnly(request);
        const sitter = await registerOnly(request);
        await signUp(page, uniqueUser());
        await fillDog(page, 'Rex');
        await expect(page.locator('#growth-plan')).toBeVisible();

        await shareDog(page, coowner, 'coowner');
        await shareDog(page, sitter, 'sitter');

        // Three rows (owner, co-owner, sitter), and a remove button only on the sitter's row.
        const rows = page.locator('#dog-share-list li');
        await expect(rows).toHaveCount(3);
        await expect(rows.nth(0)).toContainText('בעלים');
        await expect(page.locator('#dog-share-list li button')).toHaveCount(1);
        await expect(rows.filter({ hasText: coowner.name }).locator('button')).toHaveCount(0);
        await expect(rows.filter({ hasText: sitter.name }).locator('button')).toHaveCount(1);

        await rows.filter({ hasText: sitter.name }).locator('button').click();
        await expect(page.locator('#dog-share-message')).toHaveText('השיתוף הוסר.');
        await expect(rows).toHaveCount(2);
        await expect(page.locator('#dog-share-list li button')).toHaveCount(0);
    });

    test('a co-owner has the owner\'s rights, and when the owner gives up the dog the co-owner becomes the owner', async ({ page, browser, baseURL }) => {
        const co = await newPerson(browser, baseURL);
        try {
            await signUp(page, uniqueUser());               // the owner
            await fillDog(page, 'Rex');
            await expect(page.locator('#growth-plan')).toBeVisible();
            await shareDog(page, co.u, 'coowner');
            await page.locator('#dog-share-close').click();

            // The co-owner sees the dog as their own: no sitter note, edit and share are enabled.
            await co.page.goto('/app');
            await expect(co.page.locator('#program-dog-name')).toHaveText('Rex');
            await expect(co.page.locator('#shared-dog-note')).toBeHidden();
            await expect(co.page.locator('#menu-update-dog')).toBeEnabled();
            await expect(co.page.locator('#menu-share-dog')).toBeEnabled();

            // The owner gives up the dog (there is a co-owner, so it is allowed) and has no dog left.
            await page.locator('#menu-leave-dog').click();
            await page.locator('#confirm-leave-dog').click();          // "are you sure?" dialog
            await expect(page).toHaveURL(/\/app$/);
            await expect(page.locator('#dog-setup')).toBeVisible();

            // The former co-owner now owns the dog alone: the share list shows only them.
            await co.page.reload();
            await expect(co.page.locator('#program-dog-name')).toHaveText('Rex');
            await co.page.locator('#menu-share-dog').click();
            await expect(co.page.locator('#dog-share-list li')).toHaveCount(1);
            await expect(co.page.locator('#dog-share-list li')).toContainText(co.u.name);
            await expect(co.page.locator('#dog-share-empty')).toBeVisible();
        } finally {
            await co.context.close();
        }
    });
});

// ---- Not implemented yet (no screen / route / SQL wiring in the app). ----
// Each entry becomes a test that is skipped on purpose (`test.fixme`). When you build one of
// these features, delete its line here and write a real test for it above, in the same style
// (name starting with the requirement ID). Personas: 5.1 Naama, 5.2 Daniel, 5.3 Shani, 5.4 Uri.
const NOT_IMPLEMENTED = [
    '5.1.3 reminders for vaccinations, treatments, feeding and weighing',
    '5.1.5 alert when an important action was not done on time',
    '5.2.1 quick logging of routine actions',
    '5.2.2 smart defaults from usage habits',
    '5.2.3 adjustable, non-intrusive reminders',
    '5.2.4 common actions on the home screen',
    '5.2.5 reuse of previously entered information',
    '5.2.6 one-click completion of daily tasks',
    '5.3.1 health data over time (weight, nutrition, activity)',
    '5.3.3 trends and significant changes',
    '5.3.4 nutrition plan recommendations',
    '5.4.1 medical file',
    '5.4.2 medications and treatments log',
    '5.4.3 medical reminders from the treatment plan',
    '5.4.4 abnormal health metrics',
    '5.4.5 share medical information with a vet',
    '5.4.6 record symptoms and abnormal events',
];
for (const title of NOT_IMPLEMENTED) {
    test(title, async () => {
        test.fixme(true, 'not implemented yet');
    });
}
