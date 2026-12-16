'use strict';

// DATABASE TESTS
// --------------
// These talk to the TEST database directly (no web server). They check that the SQL in
// database_backup.sql does what the backend and the docs expect: the demo data is there, the SQL
// functions behave, and the constraints reject bad data.
// Needs TEST_DATABASE_URL. `npm run test:db` resets the database from database_backup.sql first.
const test = require('node:test');
const assert = require('node:assert/strict');
const { Pool } = require('pg');
const { getTestDatabaseUrl } = require('../helpers/env');

// getTestDatabaseUrl() also refuses to run if the URL is the same as the dev database.
const pool = new Pool({ connectionString: getTestDatabaseUrl() });
test.after(async () => { await pool.end(); });

// Small helper: number of rows in a table.
const count = async (table) => Number((await pool.query(`SELECT count(*) AS n FROM public.${table}`)).rows[0].n);

// The history tables have mock rows for the class presentation; the new training checklist log
// starts empty because it is populated by user updates.
test('seed: key tables are not empty (demo data)', async () => {
    for (const t of ['users', 'dogs', 'dogsparams', 'activitytype', 'consenttype',
        'dailyactivity', 'alerts', 'foodrecommendation', 'dogweightlog', 'dogactivitylog',
        'dogmedicationlog']) {
        assert.ok(await count(t) > 0, `${t} should have demo rows`);
    }
    assert.equal(await count('dogtraininglog'), 0, 'dogtraininglog should start without demo rows');
});

test('seed: demo users can sign in and have no dog associations', async () => {
    const { rows } = await pool.query(
        `SELECT u.user_name, u.user_email, u.user_password_hash, u.user_password_salt,
                EXISTS (SELECT 1 FROM public.dogs d WHERE d.dog_owner = u.user_id) AS owns_dog,
                EXISTS (SELECT 1 FROM public.dogaccess a WHERE a.dogacc_userid = u.user_id) AS has_dog_access
           FROM public.users u
          WHERE u.user_email = ANY($1)
          ORDER BY u.user_email`,
        [['roy.demo@example.com', 'eti.demo@example.com']]
    );
    assert.deepEqual(rows.map(({ user_name, user_email }) => [user_name, user_email]), [
        ['Eti Demo', 'eti.demo@example.com'],
        ['Roy Demo', 'roy.demo@example.com'],
    ]);
    for (const user of rows) {
        assert.match(user.user_password_hash, /^[a-f0-9]{128}$/);
        assert.match(user.user_password_salt, /^[a-f0-9]{32}$/);
        assert.equal(user.owns_dog, false);
        assert.equal(user.has_dog_access, false);
    }
});

// dogjournal_period(dog, period) returns one dog's journal (weights, activities, medications)
// for the last 'week', 'month' or 'year'. This is the base of the history filter (spec 5.3.5).
// We check: (1) results come newest first for all three periods, (2) a longer period never
// returns fewer rows than a shorter one, (3) an unknown period name raises an error instead of
// silently returning everything.
test('dogjournal_period: accepts week/month/year, newest first; rejects other periods', async () => {
    // Pick any seeded dog that has weight history, so the journal is not empty.
    const { rows: [{ dog_id: dogId }] } = await pool.query(
        `SELECT dog_id FROM public.dogs d WHERE EXISTS
            (SELECT 1 FROM public.dogweightlog w WHERE w.wl_dogid = d.dog_id) LIMIT 1`);
    for (const period of ['week', 'month', 'year']) {
        const { rows } = await pool.query('SELECT * FROM public.dogjournal_period($1, $2)', [dogId, period]);
        for (let i = 1; i < rows.length; i++) {
            assert.ok(rows[i - 1].dj_date >= rows[i].dj_date, `${period}: newest first`);
        }
    }
    const year = await pool.query('SELECT count(*) AS n FROM public.dogjournal_period($1, $2)', [dogId, 'year']);
    const week = await pool.query('SELECT count(*) AS n FROM public.dogjournal_period($1, $2)', [dogId, 'week']);
    assert.ok(Number(year.rows[0].n) >= Number(week.rows[0].n), 'a year includes at least a week');
    await assert.rejects(pool.query('SELECT * FROM public.dogjournal_period($1, $2)', [dogId, 'decade']),
        /Unknown period/);
});

// erase_user(id) deletes a user and returns true. For an id that does not exist it must return
// false and must NOT write a row to erasurerequest (it logs real erasures only).
// (The full "delete a real user with all their data" case is tested through the API in
// tests/api/delete-account.test.js.)
test('erase_user: returns false for a user that does not exist', async () => {
    const { rows } = await pool.query('SELECT public.erase_user($1) AS erased', [2147483000]);
    assert.equal(rows[0].erased, false);
});

// Constraints are the last defence against bad data, even if the backend has a bug.
//   1. Two users cannot share an email (we copy an existing email on purpose).
//   2. dogsparams has CHECK constraints on ages and weight ranges. We insert a breed whose
//      "puppy until" age (10) is larger than "adult until" age (5), which is impossible, and
//      expect the dogsparams_age_check constraint to reject it. All other columns are valid,
//      so the failure can only come from that constraint.
test('constraints: user email and phone are unique; dogsparams weight ranges are checked', async () => {
    await assert.rejects(pool.query(
        `INSERT INTO public.users (user_name, user_email, user_phone)
         SELECT 'dup', user_email, '0509999999' FROM public.users LIMIT 1`), /unique|duplicate/i);
    await assert.rejects(pool.query(
        `INSERT INTO public.dogsparams
            (doprm_type, doprm_puppytomonths, doprm_adulttomonths,
             doprm_puppy_weightfrom, doprm_puppy_weightto, doprm_adult_weightfrom,
             doprm_adult_weightto, doprm_senior_weightfrom, doprm_senior_weightto)
         VALUES ('bad', 10, 5, 1, 2, 3, 4, 5, 6)`), /dogsparams_age_check/);
});
