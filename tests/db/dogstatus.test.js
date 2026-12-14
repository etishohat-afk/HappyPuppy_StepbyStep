'use strict';

// DATABASE TESTS FOR THE VIEW public.dogstatus
// --------------------------------------------
// dogstatus gives every dog an age_level (1 puppy, 2 adult, 3 senior) and a weight_level
// (1 below the breed's range, 2 inside, 3 above). The personal plan and the food recommendation
// are built from these two numbers, so a wrong level means a wrong plan.
//
// To know the exact limits, the tests create their OWN breed row in dogsparams (mock values below)
// and insert dogs directly, with a birthdate calculated from today (current_date - N months).
// Needs TEST_DATABASE_URL. `npm run test:db` resets the database from database_backup.sql first.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { Pool } = require('pg');
const { getTestDatabaseUrl } = require('../helpers/env');

const pool = new Pool({ connectionString: getTestDatabaseUrl() });

// MOCK breed limits (made up for the tests). Puppy until 6 months, adult until 24 months.
// The three weight ranges are all different, so mixing up the ranges of two age levels is noticed.
const PUPPY_TO = 6;
const ADULT_TO = 24;
const RANGES = {
    1: { from: 2.00, to: 5.00, months: 3 },    // puppy
    2: { from: 10.00, to: 20.00, months: 12 }, // adult
    3: { from: 8.00, to: 18.00, months: 60 },  // senior
};

let breedId;
let ownerId;

test.before(async () => {
    const suffix = crypto.randomBytes(4).toString('hex');
    ({ rows: [{ doprm_id: breedId }] } = await pool.query(
        `INSERT INTO public.dogsparams
            (doprm_type, doprm_puppytomonths, doprm_adulttomonths,
             doprm_puppy_weightfrom, doprm_puppy_weightto,
             doprm_adult_weightfrom, doprm_adult_weightto,
             doprm_senior_weightfrom, doprm_senior_weightto)
         VALUES ($1, $2, $3, 2, 5, 10, 20, 8, 18) RETURNING doprm_id`,
        [`test-breed-${suffix}`, PUPPY_TO, ADULT_TO]));
    ({ rows: [{ user_id: ownerId }] } = await pool.query(
        `INSERT INTO public.users (user_name, user_phone, user_email)
         VALUES ('dogstatus test', $1, $2) RETURNING user_id`,
        [`05${Math.floor(Math.random() * 1e8).toString().padStart(8, '0')}`, `dogstatus-${suffix}@example.com`]));
});

// Remove what this file created, then close the pool.
test.after(async () => {
    await pool.query('DELETE FROM public.dogs WHERE dog_owner = $1', [ownerId]);
    await pool.query('DELETE FROM public.users WHERE user_id = $1', [ownerId]);
    await pool.query('DELETE FROM public.dogsparams WHERE doprm_id = $1', [breedId]);
    await pool.end();
});

// Inserts a dog of the test breed and returns its row from dogstatus.
// `birth` is a SQL date expression, e.g. "current_date - (6 * interval '1 month')".
async function statusOf(birth, weight = 3) {
    const { rows: [{ dog_id: dogId }] } = await pool.query(
        `INSERT INTO public.dogs
            (dog_owner, dog_name, dog_type, dog_weight, dog_birthdate, dog_isfirst,
             dog_isspecialneeds, dog_isactive, dog_activitylevel, dog_ismale, dog_isspayed)
         VALUES ($1, 'Test', $2, $3, ${birth}, 0, 0, 1, 2, 1, 0) RETURNING dog_id`,
        [ownerId, breedId, weight]);
    const { rows } = await pool.query('SELECT * FROM public.dogstatus WHERE dog_id = $1', [dogId]);
    assert.equal(rows.length, 1, 'every dog has exactly one dogstatus row');
    return rows[0];
}
const monthsAgo = (n) => `current_date - (${n} * interval '1 month')`;

// Age levels. The limits are inclusive: a dog exactly "puppy until 6 months" old is still a puppy,
// one month more is an adult. A dog younger than one month has no level at all (NULL).
test('dogstatus age_level: boundaries at 1 month, puppy-until and adult-until', async () => {
    const cases = [
        // [birthdate expression, expected age_months, expected age_level]
        ['current_date', 0, null],                          // born today
        ['current_date - 20', 0, null],                     // under 1 month
        [monthsAgo(1), 1, 1],                               // exactly 1 month -> first puppy month
        [monthsAgo(PUPPY_TO), PUPPY_TO, 1],                 // exactly "puppy until" -> still puppy
        [monthsAgo(PUPPY_TO + 1), PUPPY_TO + 1, 2],         // one month more -> adult
        [monthsAgo(ADULT_TO), ADULT_TO, 2],                 // exactly "adult until" -> still adult
        [monthsAgo(ADULT_TO + 1), ADULT_TO + 1, 3],         // one month more -> senior
    ];
    for (const [birth, months, level] of cases) {
        const s = await statusOf(birth);
        assert.equal(s.age_months, months, `age_months for ${birth}`);
        assert.equal(s.age_level, level, `age_level for ${birth}`);
    }
});

// The Hebrew age name is shown to the user, so it must match the level (NULL level -> no name).
// (Only checks that the three names differ and are missing for NULL; the text itself is not compared.)
test('dogstatus age_name: one different name per level, none without a level', async () => {
    const names = [];
    for (const months of [3, 12, 60]) names.push((await statusOf(monthsAgo(months))).age_name);
    assert.equal(new Set(names).size, 3, 'puppy, adult and senior have different names');
    names.forEach((n) => assert.ok(n && n.length > 0));
    assert.equal((await statusOf('current_date')).age_name, null);
});

// age_months counts COMPLETE months. For a dog born on the last day of a month (28/29/30/31) the
// result must be the biggest n for which "birthdate + n months" is not after today
// (PostgreSQL clamps Jan 31 + 1 month to the end of February). The expected value is calculated
// separately, in SQL, from that definition. We try the last day of each of the last 14 months.
test('dogstatus age_months: dogs born on the last day of a month', async () => {
    for (let back = 1; back <= 14; back++) {
        const birth = `(date_trunc('month', current_date - (${back} * interval '1 month'))
                        + interval '1 month' - interval '1 day')::date`;
        const s = await statusOf(birth);
        const { rows: [{ expected }] } = await pool.query(
            `SELECT max(n) AS expected
               FROM generate_series(0, 400) n, (SELECT dog_birthdate AS b FROM public.dogs WHERE dog_id = $1) d
              WHERE (d.b + n * interval '1 month')::date <= current_date`, [s.dog_id]);
        const { rows: [{ dog_birthdate }] } = await pool.query(
            'SELECT dog_birthdate::text FROM public.dogs WHERE dog_id = $1', [s.dog_id]);
        assert.equal(s.age_months, Number(expected), `age_months for a dog born on ${dog_birthdate}`);
    }
});

// Weight levels, for each of the three age levels (each level has its own range).
// Both edges of the range are "inside" (2); 0.01 below the lower edge -> 1; 0.01 above the upper -> 3.
test('dogstatus weight_level: below / inside / above, edges inclusive, for every age level', async () => {
    for (const [ageLevel, { from, to, months }] of Object.entries(RANGES)) {
        const mid = (from + to) / 2;
        const cases = [
            [from - 0.01, 1], [from, 2], [mid, 2], [to, 2], [to + 0.01, 3],
        ];
        for (const [weight, expected] of cases) {
            const s = await statusOf(monthsAgo(months), weight.toFixed(2));
            assert.equal(s.age_level, Number(ageLevel), `age level of a ${months}-month-old dog`);
            assert.equal(s.weight_level, expected, `age level ${ageLevel}, weight ${weight.toFixed(2)}`);
        }
    }
});

// The same weight can be "normal" for one age level and "too high" for another, because each
// level uses its own range. 15 kg is too heavy for a puppy (2-5) but normal for an adult (10-20).
// 19 kg is normal for an adult (10-20) but too heavy for a senior (8-18).
test('dogstatus weight_level: each age level uses its own range', async () => {
    assert.equal((await statusOf(monthsAgo(3), 15)).weight_level, 3, 'puppy, 15 kg is too heavy');
    assert.equal((await statusOf(monthsAgo(12), 15)).weight_level, 2, 'adult, 15 kg is normal');
    assert.equal((await statusOf(monthsAgo(60), 19)).weight_level, 3, 'senior, 19 kg is too heavy');
    assert.equal((await statusOf(monthsAgo(12), 19)).weight_level, 2, 'adult, 19 kg is still normal');
});

// A dog under one month has no age level, so it also gets no weight level, even for a normal weight.
test('dogstatus: no age level means no weight level', async () => {
    const s = await statusOf('current_date', 3);
    assert.equal(s.age_level, null);
    assert.equal(s.weight_level, null);
});

// foodrecommendation must have a row for every (age_level, weight_level) pair, otherwise the plan
// shows "food_and_feeding: null" for dogs of that combination.
test('foodrecommendation: has a row for every age level x weight level', async () => {
    const { rows } = await pool.query(
        `SELECT a, w FROM generate_series(1, 3) a CROSS JOIN generate_series(1, 3) w
          WHERE NOT EXISTS (SELECT 1 FROM public.foodrecommendation f
                             WHERE f.forec_agelevel = a AND f.forec_weightlevel = w)`);
    assert.deepEqual(rows, [], 'missing (age level, weight level) pairs');
});

// Same check on real data: every seeded dog that has levels finds a food recommendation.
test('dogstatus + foodrecommendation: every seeded dog with levels gets a recommendation', async () => {
    const { rows } = await pool.query(
        `SELECT s.dog_id FROM public.dogstatus s
          WHERE s.age_level IS NOT NULL AND s.dog_id IN (SELECT dog_id FROM public.dogs WHERE dog_owner <> $1)
            AND NOT EXISTS (SELECT 1 FROM public.foodrecommendation f
                             WHERE f.forec_agelevel = s.age_level AND f.forec_weightlevel = s.weight_level)`,
        [ownerId]);
    assert.deepEqual(rows, [], 'dogs without a food recommendation');
});
