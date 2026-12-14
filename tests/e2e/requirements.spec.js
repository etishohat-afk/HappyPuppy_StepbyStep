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
const { test, expect } = require('@playwright/test');

// Unique valid signup data for each test. Email and phone must be unique in the database, and
// the same test runs in two browsers at the same time, so the digits are random. Phone is 05 + 8 digits.
function uniqueUser() {
    const n = String(crypto.randomInt(0, 1e8)).padStart(8, '0');
    return { name: `e2e${n}`, email: `e2e${n}@example.com`, phone: `05${n}`, password: 'Puppy123!' };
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
        await expect(message).toHaveCSS('color', 'rgb(182, 56, 56)');

        await form.locator('[name=email]').fill(attempt.email);
        await form.locator('[name=phone]').fill(existing.phone);
        await form.locator('.form-submit').click();
        await expect(message).toContainText('מספר הטלפון כבר רשום');
        await expect(message).toHaveClass(/form-message-error/);
        await expect(message).toHaveCSS('color', 'rgb(182, 56, 56)');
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
        await expect(page.locator('#dog-edit-back')).toBeHidden();

        await page.locator('#menu-update-dog').click();
        await expect(page.locator('#dog-form')).toBeVisible();
        await expect(page.locator('#dog-form [name=name]')).toHaveAttribute('readonly', '');
        await expect(page.locator('#dog-form [name=name]')).toHaveCSS(
            'background-color',
            await page.locator('#dog-owner-name').evaluate((element) => getComputedStyle(element).backgroundColor)
        );
        // Playwright's toBeDisabled() ignores a disabled <fieldset> itself, so check the attribute.
        await expect(page.locator('#dog-form .dog-special-needs')).toHaveAttribute('disabled', '');
        await expect(page.locator('#dog-form .dog-special-needs')).toHaveCSS('color', 'rgb(146, 152, 141)');
        await expect(page.locator('#dog-form [name=hasSpecialNeeds]')).toHaveCount(0);
        await expect(page.locator('#dog-form [name=medicationName]')).toHaveValue('Mock treatment');
        await expect(page.locator('#dog-form [name=medicationUnit]')).toHaveValue('גרם');
        await expect(page.locator('#dog-form [name=medicationUnit]')).toHaveJSProperty('required', true);
        await expect(page.locator('#dog-form [name=medicationNotes]')).toHaveValue('Initial treatment notes');
        await expect(page.locator('#dog-form [name=medicationFrequency]')).toHaveJSProperty('required', true);
        await expect(page.locator('#dog-form [name=birthdate]')).toHaveValue('2024-01-15');
        await expect(page.locator('#dog-edit-back')).toBeVisible();
        await expect(page.locator('#dog-edit-back')).toHaveCSS('background-color', 'rgb(83, 124, 96)');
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
        await expect(page.locator('#program-dog-name')).toHaveText('Rex');
        await page.locator('#menu-update-dog').click();
        await expect(page.locator('#dog-form [name=medicationUnit]')).toHaveValue('מ״ל');
        await expect(page.locator('#dog-form [name=medicationNotes]')).toHaveValue('Updated treatment notes');
        await page.locator('#dog-edit-back').click();

        await page.setViewportSize({ width: 390, height: 844 });
        await expect(page.locator('#update-actions-button')).toBeVisible();
        await page.locator('#update-actions-button').click();
        await expect(page.locator('#checklist-form')).toBeVisible();
        await expect(page.locator('#back-to-plan')).toHaveCSS('background-color', 'rgb(83, 124, 96)');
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

// ---- Not implemented yet (no screen / route / SQL wiring in the app). ----
// Each entry becomes a test that is skipped on purpose (`test.fixme`). When you build one of
// these features, delete its line here and write a real test for it above, in the same style
// (name starting with the requirement ID). Personas: 5.1 Naama, 5.2 Daniel, 5.3 Michal, 5.4 Uri.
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
    '5.3.2 activity journal',
    '5.3.3 trends and significant changes',
    '5.3.4 nutrition plan recommendations',
    '5.3.5 filter history by week / month / year',
    '5.3.6 export dog data (CSV / PDF)',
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
