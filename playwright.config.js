'use strict';

// Playwright (browser end-to-end tests) configuration.
const { defineConfig, devices } = require('@playwright/test');
// Throws if TEST_DATABASE_URL is missing or equals the dev database, so a misconfigured run
// stops here instead of touching shared data.
const { getTestDatabaseUrl } = require('./tests/helpers/env');

// A port that differs from the app's normal one (5500), so tests don't clash with `npm start`.
const PORT = 5599;

module.exports = defineConfig({
    testDir: './tests/e2e',
    // Runs once before all tests: resets the test database from database_backup.sql.
    globalSetup: './tests/e2e/global-setup.js',
    // Tests in a file may run in parallel; they use unique users, so they don't interfere.
    fullyParallel: true,
    // Console list + an HTML report in playwright-report/ (gitignored). `npx playwright show-report` opens it.
    reporter: [['list'], ['html', { open: 'never' }]],
    use: {
        baseURL: `http://localhost:${PORT}`,
        locale: 'he-IL',               // the app is in Hebrew
        trace: 'retain-on-failure',    // keep a step-by-step recording of failed tests
    },
    // Spec 7.6: the app must work in Chrome and Firefox. Every test runs in both browsers.
    projects: [
        { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
        { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    ],
    // Playwright starts the real app before the tests and stops it after. It is started with
    // DATABASE_URL set to the TEST database, so the browser tests never touch the dev database.
    webServer: {
        command: 'node backend/server.js',
        url: `http://localhost:${PORT}/`,
        reuseExistingServer: false,     // never attach to an already-running (possibly dev-DB) server
        env: { PORT: String(PORT), DATABASE_URL: getTestDatabaseUrl() },
    },
});
