'use strict';

// DATABASE TESTS for the dog journal (spec 5.3.2 journal, 5.3.5 period filter, 5.3.6 export source).
// They check the view dogjournal and the function dogjournal_period() directly in SQL, with
// rows whose age is controlled by the test (so they don't depend on the demo data aging).
// Needs TEST_DATABASE_URL. `npm run test:db` resets the database from database_backup.sql first.
const test = require('node:test');
const assert = require('node:assert/strict');
const { Pool } = require('pg');
const { getTestDatabaseUrl } = require('../helpers/env');

const pool = new Pool({ connectionString: getTestDatabaseUrl() });

let dogId;       // test dog with rows of every kind and age
let otherDogId;  // second dog: its rows must never show up for the first
let walkTypeId;

const journal = (dog, period) => pool.query('SELECT * FROM public.dogjournal_period($1, $2)', [dog, period]);
const notesOf = async (dog, period) => (await journal(dog, period)).rows.map((r) => r.dj_detail);

async function createDog(name) {
    // Owner: the demo user (id 1). Same columns the backend fills when it creates a dog.
    const { rows } = await pool.query(
        `INSERT INTO public.dogs
             (dog_owner, dog_name, dog_type, dog_weight, dog_birthdate, dog_isfirst,
              dog_isspecialneeds, dog_isactive, dog_activitylevel, dog_ismale, dog_isspayed)
         SELECT 1, $1, doprm_id, 10, '2024-01-01', 1, 0, 1, 2, 1, 0
           FROM public.dogsparams ORDER BY doprm_id LIMIT 1
         RETURNING dog_id`, [name]);
    return rows[0].dog_id;
}

const addActivity = (dog, notes, interval, completed = 1) => pool.query(
    `INSERT INTO public.dogactivitylog (actlog_dogid, actlog_type, actlog_notes, actlog_date, actlog_completed)
     VALUES ($1, $2, $3, now() - $4::interval, $5)`, [dog, walkTypeId, notes, interval, completed]);

test.before(async () => {
    walkTypeId = (await pool.query(`SELECT acttype_id FROM public.activitytype WHERE acttype_name = 'הליכה'`)).rows[0].acttype_id;
    dogId = await createDog('JournalTest');
    otherDogId = await createDog('JournalOther');

    await addActivity(dogId, 'now', '0 seconds');
    await addActivity(dogId, 'six days', '6 days');
    await addActivity(dogId, 'eight days', '8 days');
    await addActivity(dogId, 'twenty days', '20 days');
    await addActivity(dogId, 'forty days', '40 days');
    await addActivity(dogId, 'three hundred days', '300 days');
    await addActivity(dogId, 'four hundred days', '400 days');
    await addActivity(dogId, 'not done', '1 day', 0);
    await addActivity(dogId, null, '1 day', 0);
    await addActivity(dogId, 'in the future', '-2 days');
    await addActivity(otherDogId, 'other dog', '0 seconds');

    await pool.query(`INSERT INTO public.dogweightlog (wl_dogid, wl_weight, wl_date) VALUES ($1, 11.25, now() - interval '3 days')`, [dogId]);
    const med = await pool.query(
        `INSERT INTO public.dogmedications (dogmed_dogid, dogmed_medication, dogmed_dosage, dogmed_unit)
         VALUES ($1, 'Mock pill', 5, 'ml') RETURNING dogmed_id`, [dogId]);
    await pool.query(`INSERT INTO public.dogmedicationlog (medlog_medid, medlog_givendt) VALUES ($1, now() - interval '4 days')`, [med.rows[0].dogmed_id]);
    // A medication without a unit must not make the row disappear or print "null".
    const med2 = await pool.query(
        `INSERT INTO public.dogmedications (dogmed_dogid, dogmed_medication, dogmed_dosage)
         VALUES ($1, 'No unit pill', 2) RETURNING dogmed_id`, [dogId]);
    await pool.query(`INSERT INTO public.dogmedicationlog (medlog_medid, medlog_givendt) VALUES ($1, now() - interval '5 days')`, [med2.rows[0].dogmed_id]);
});

test.after(async () => {
    // Deleting the dogs also deletes their log rows (ON DELETE CASCADE).
    await pool.query('DELETE FROM public.dogs WHERE dog_id = ANY($1)', [[dogId, otherDogId]]);
    await pool.end();
});

test('dogjournal view: has the three sources, each with its own event text', async () => {
    const { rows } = await pool.query('SELECT * FROM public.dogjournal WHERE dj_dogid = $1', [dogId]);
    const sources = new Set(rows.map((r) => r.dj_source));
    assert.deepEqual([...sources].sort(), ['activity', 'medication', 'weight']);
    assert.equal(rows.find((r) => r.dj_source === 'weight').dj_event, 'משקל');
    assert.equal(rows.find((r) => r.dj_source === 'activity').dj_event, 'הליכה');
    assert.equal(rows.find((r) => r.dj_source === 'medication' && r.dj_event === 'Mock pill').dj_event, 'Mock pill');
});

test('dogjournal view: detail text for weight, medication and a missed activity', async () => {
    const { rows } = await pool.query('SELECT * FROM public.dogjournal WHERE dj_dogid = $1', [dogId]);
    assert.equal(rows.find((r) => r.dj_source === 'weight').dj_detail, '11.25 ק"ג');
    assert.equal(rows.find((r) => r.dj_event === 'Mock pill').dj_detail, '5 ml');
    assert.equal(rows.find((r) => r.dj_event === 'No unit pill').dj_detail, '2', 'no unit: just the dose');
    const details = rows.map((r) => r.dj_detail);
    assert.ok(details.includes('not done | לא בוצע'), 'notes and the missed marker are joined');
    assert.ok(details.includes('לא בוצע'), 'a missed activity without notes shows only the marker');
});

test('dogjournal view: a medication without a log row does not appear', async () => {
    const { rows } = await pool.query(
        `INSERT INTO public.dogmedications (dogmed_dogid, dogmed_medication, dogmed_dosage)
         VALUES ($1, 'Never given', 1) RETURNING dogmed_id`, [dogId]);
    const found = await pool.query(`SELECT 1 FROM public.dogjournal WHERE dj_dogid = $1 AND dj_event = 'Never given'`, [dogId]);
    assert.equal(found.rowCount, 0);
    await pool.query('DELETE FROM public.dogmedications WHERE dogmed_id = $1', [rows[0].dogmed_id]);
});

test('dogjournal_period week: 6 days old is in, 8 days old is out', async () => {
    const notes = await notesOf(dogId, 'week');
    assert.ok(notes.includes('six days'));
    assert.ok(notes.includes('now'));
    assert.ok(!notes.includes('eight days'));
    assert.ok(!notes.includes('twenty days'));
});

test('dogjournal_period month: 20 days old is in, 40 days old is out', async () => {
    const notes = await notesOf(dogId, 'month');
    assert.ok(notes.includes('eight days') && notes.includes('twenty days'));
    assert.ok(!notes.includes('forty days'));
});

test('dogjournal_period year: 300 days old is in, 400 days old is out', async () => {
    const notes = await notesOf(dogId, 'year');
    assert.ok(notes.includes('forty days') && notes.includes('three hundred days'));
    assert.ok(!notes.includes('four hundred days'));
});

test('dogjournal_period: each longer period contains every row of the shorter one', async () => {
    const ids = async (p) => (await journal(dogId, p)).rows.map((r) => `${r.dj_source}|${r.dj_date.toISOString()}|${r.dj_detail}`);
    const [week, month, year] = [await ids('week'), await ids('month'), await ids('year')];
    for (const row of week) assert.ok(month.includes(row));
    for (const row of month) assert.ok(year.includes(row));
    assert.ok(week.length < month.length && month.length < year.length);
});

test('dogjournal_period: rows come newest first, mixed across the three sources', async () => {
    const { rows } = await journal(dogId, 'year');
    for (let i = 1; i < rows.length; i++) assert.ok(rows[i - 1].dj_date >= rows[i].dj_date);
    const firstRows = rows.slice(0, 12).map((r) => r.dj_source);
    assert.ok(new Set(firstRows).size >= 2, 'weighings, doses and activities are interleaved by date');
});

test('dogjournal_period: only the asked dog is returned', async () => {
    for (const p of ['week', 'month', 'year']) {
        const { rows } = await journal(dogId, p);
        assert.ok(rows.every((r) => r.dj_dogid === dogId));
        assert.ok(!rows.some((r) => r.dj_detail === 'other dog'));
    }
    assert.deepEqual(await notesOf(otherDogId, 'year'), ['other dog']);
});

test('dogjournal_period: a dog without rows or that does not exist gives zero rows, not an error', async () => {
    const empty = await createDog('JournalEmpty');
    try {
        assert.equal((await journal(empty, 'year')).rowCount, 0);
    } finally {
        await pool.query('DELETE FROM public.dogs WHERE dog_id = $1', [empty]);
    }
    assert.equal((await journal(2147483000, 'year')).rowCount, 0);
});

test('dogjournal_period: unknown, wrong-case, empty or NULL periods raise an error', async () => {
    for (const bad of ['decade', 'Week', 'WEEK', ' week', '', 'day', null]) {
        await assert.rejects(journal(dogId, bad), /Unknown period/, `period ${JSON.stringify(bad)}`);
    }
});

test('dogjournal_period: a row dated in the future is still listed (no upper bound)', async () => {
    assert.ok((await notesOf(dogId, 'week')).includes('in the future'));
});

test('dogjournal_period: deleting a dog removes its journal', async () => {
    const temp = await createDog('JournalTemp');
    await addActivity(temp, 'temp row', '0 seconds');
    assert.equal((await journal(temp, 'week')).rowCount, 1);
    await pool.query('DELETE FROM public.dogs WHERE dog_id = $1', [temp]);
    assert.equal((await journal(temp, 'week')).rowCount, 0);
    const left = await pool.query('SELECT 1 FROM public.dogactivitylog WHERE actlog_dogid = $1', [temp]);
    assert.equal(left.rowCount, 0);
});
