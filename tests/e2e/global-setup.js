'use strict';

// Runs once before the whole Playwright run (configured in playwright.config.js):
// puts the test database into its known starting state before the browser tests begin.
const { resetTestDatabase } = require('../db/reset');

module.exports = async () => {
    await resetTestDatabase();
};
