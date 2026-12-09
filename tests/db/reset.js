'use strict';

// Wipes the TEST database and reloads database_backup.sql into it.
// Run with: npm run test:db:reset  (the other DB-backed test scripts run it first).
//
// Why it exists: every test run must start from the same known state (the schema plus the demo
// rows from database_backup.sql). It also proves that database_backup.sql still runs on an empty
// database from start to finish, which AGENTS.md requires.

const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const { getTestDatabaseUrl } = require('../helpers/env');

const SQL_FILE = path.join(__dirname, '..', '..', 'database_backup.sql');

async function resetTestDatabase() {
    // getTestDatabaseUrl() throws if the URL is missing or equals the dev database URL, so this
    // function can never wipe the shared dev database.
    const client = new Client({ connectionString: getTestDatabaseUrl() });
    await client.connect();
    try {
        // Reset lives here (not in database_backup.sql, which must contain no DROP statements).
        await client.query('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;');
        // The whole file runs as one script on one connection, exactly like the Neon SQL Editor
        // does. (The file sets search_path to empty for the session, which is why all names in
        // it are written as public.<name>.)
        await client.query(fs.readFileSync(SQL_FILE, 'utf8'));
    } finally {
        await client.end();
    }
}

module.exports = { resetTestDatabase };

// When run directly (npm run test:db:reset) do the reset and print the result.
if (require.main === module) {
    resetTestDatabase()
        .then(() => console.log('Test database reset from database_backup.sql'))
        .catch((err) => {
            // Connection failures are an AggregateError with an empty message, so show the codes too.
            const codes = (err.errors || []).map((e) => e.code).filter(Boolean);
            console.error(err.message || `${err.name} ${err.code || ''} ${codes.join(',')}`.trim());
            process.exit(1);
        });
}
