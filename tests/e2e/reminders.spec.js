'use strict';

const crypto = require('crypto');
const { test, expect } = require('@playwright/test');

function uniqueUser() {
    const n = String(crypto.randomInt(0, 1e8)).padStart(8, '0');
    return { name: `reminder${n}`, email: `reminder${n}@example.com`, phone: `05${n}`, password: 'Puppy123!' };
}

async function signUp(page, user) {
    await page.goto('/');
    await page.locator('[data-auth="signup"]').click();
    const form = page.locator('form.email-form');
    await form.locator('[name=name]').fill(user.name);
    await form.locator('[name=email]').fill(user.email);
    await form.locator('[name=phone]').fill(user.phone);
    await form.locator('[name=password]').fill(user.password);
    await form.locator('[name=consent_data]').check();
    await form.locator('.form-submit').click();
    await page.waitForURL('**/app?setup=dog');
}

async function addDog(page) {
    const form = page.locator('#dog-form');
    await form.locator('[name=name]').fill('Rex');
    await form.locator('[name=type]').selectOption({ index: 1 });
    await expect(form.locator('[name=subtype]')).toBeEnabled();
    await form.locator('[name=subtype]').selectOption({ index: 1 });
    await form.locator('[name=weight]').fill('12.5');
    await form.locator('[name=birthdate]').fill('2024-01-15');
    await form.locator('[name=activityLevel]').selectOption('2');
    await form.locator('[name=isMale][value="1"]').check();
    await form.locator('.dog-submit').click();
    await expect(page.locator('#growth-plan')).toBeVisible();
}

test('my reminders: mobile plan button opens creation page, reminders can be saved and deleted', async ({ page }) => {
    // Two in-app popups are each found by the 15-second reminder poll, so 30s is not enough.
    test.setTimeout(90000);
    await page.setViewportSize({ width: 390, height: 844 });
    await signUp(page, uniqueUser());
    await addDog(page);

    await page.locator('#open-reminders-button').click();
    await expect(page).toHaveURL(/\/app\/reminders\?dogId=\d+/);
    await expect(page.locator('#reminders-title')).toContainText('Rex');
    await expect(page.locator('#reminder-recurring-fields .reminder-days .dog-checkbox span')).toHaveText([
        'יום ראשון', 'יום שני', 'יום שלישי', 'יום רביעי', 'יום חמישי', 'יום שישי', 'שבת',
    ]);
    await expect(page.locator('#create-reminder-button')).toBeEnabled();
    await expect(page.locator('#open-ai-assistant')).toBeVisible();
    await expect(page.locator('#open-ai-assistant')).toHaveAttribute('href', /menuAction=ai/);

    await page.locator('#reminder-type').selectOption({ label: 'פעילות' });
    await page.locator('#reminder-target-select').selectOption({ index: 1 });
    const future = await page.evaluate(() => {
        const date = new Date(Date.now() + 2 * 60 * 60 * 1000);
        const pad = (value) => String(value).padStart(2, '0');
        return {
            date: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
            time: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
        };
    });
    await page.locator('#reminder-once-date').fill(future.date);
    await page.locator('#reminder-once-time').fill(future.time);
    await page.locator('#create-reminder-button').click();
    const reminder = page.locator('.reminder-card').filter({ hasText: 'פעילות' });
    await expect(reminder).toBeVisible();
    await expect(reminder).toContainText('Rex');

    await reminder.locator('.reminder-delete').click();
    const deleteDialog = page.locator('#reminder-delete-dialog');
    await expect(deleteDialog).toBeVisible();
    await expect(deleteDialog.locator('#reminder-delete-message')).toContainText('פעילות');
    await page.locator('#cancel-reminder-delete').click();
    await expect(deleteDialog).toBeHidden();
    await expect(reminder).toBeVisible();
    await reminder.locator('.reminder-delete').click();
    await page.locator('#confirm-reminder-delete').click();
    await expect(page.locator('.reminder-card')).toHaveCount(0);

    const setDueDateTime = async () => {
        const due = await page.evaluate(() => {
            const date = new Date();
            const pad = (value) => String(value).padStart(2, '0');
            return {
                date: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
                time: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
            };
        });
        await page.locator('#reminder-once-date').fill(due.date);
        await page.locator('#reminder-once-time').fill(due.time);
    };

    await page.locator('#reminder-type').selectOption({ label: 'פעילות' });
    await page.locator('#reminder-target-select').selectOption({ index: 1 });
    await setDueDateTime();
    await page.locator('#create-reminder-button').click();
    const popup = page.locator('.reminder-alert-dialog');
    await expect(popup).toBeVisible({ timeout: 20000 });
    await expect(popup.locator('img')).toHaveAttribute('src', '/Puf2.jpeg');
    await popup.getByRole('button', { name: 'לא בוצע' }).click();
    await expect(popup).toBeHidden();

    await page.locator('#reminder-type').selectOption({ label: 'וטרינר' });
    await setDueDateTime();
    await page.locator('#create-reminder-button').click();
    await expect(popup).toBeVisible({ timeout: 20000 });
    await popup.getByRole('button', { name: 'בוצע', exact: true }).click();
    await expect(popup).toBeHidden();

    await page.locator('#back-to-plan').click();
    await expect(page.locator('#growth-plan')).toBeVisible();
    await expect(page.locator('#program-last-updated')).toBeVisible();
    const menuToggle = page.locator('#app-menu-toggle');
    await menuToggle.click();
    await page.locator('#menu-reminders').click();
    await expect(page).toHaveURL(/\/app\/reminders\?dogId=\d+/);
});
