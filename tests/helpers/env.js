'use strict';

// Test database configuration and safety guard.
//
// Tests ONLY talk to the database in TEST_DATABASE_URL (a separate Neon branch).
// They never use DATABASE_URL (the shared dev database). Set TEST_DATABASE_URL in the shell
// or in a gitignored `.env.test` file (see `.env.test.example`).

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env.test'), quiet: true });
// Also read .env, only to be able to compare against the dev URL below. Existing variables win.
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env'), quiet: true });

function endpointOf(url) {
    const u = new URL(url);
    return `${u.hostname}${u.pathname}`;
}

function getTestDatabaseUrl() {
    const testUrl = process.env.TEST_DATABASE_URL;
    if (!testUrl) {
        throw new Error(
            'TEST_DATABASE_URL is not set. Create a separate Neon branch for tests and put its '
            + 'connection string in .env.test (see .env.test.example).'
        );
    }
    const devUrl = process.env.DEV_DATABASE_URL || process.env.DATABASE_URL;
    if (devUrl && endpointOf(devUrl) === endpointOf(testUrl)) {
        throw new Error(
            'TEST_DATABASE_URL points at the same database as DATABASE_URL. '
            + 'Refusing to run: the tests wipe the database. Use a separate Neon branch.'
        );
    }
    return testUrl;
}

// Point the app (backend/passwordService.js reads DATABASE_URL) at the test database.
// Must run BEFORE the backend is required.
function useTestDatabase() {
    const testUrl = getTestDatabaseUrl();
    process.env.DEV_DATABASE_URL = process.env.DEV_DATABASE_URL || process.env.DATABASE_URL || '';
    process.env.DATABASE_URL = testUrl;
    return testUrl;
}

module.exports = { getTestDatabaseUrl, useTestDatabase };
