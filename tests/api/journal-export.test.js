'use strict';

// Spec 5.3.5 (period filter) and 5.3.6 (export):
// GET /api/dogs/:dogId/journal/export?period=week|month|year  ->  CSV file.
// The SQL function dogjournal_period() does the filtering (also tested in tests/db/functions.test.js);
// these tests check the route around it: login, ownership, validation, CSV format and content.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, createClient, newUser, pool } = require('./helpers');

let server;
let owner;
let stranger;
let dogId;      // Rex: has entries in all three sources and at many ages
let emptyDogId; // Ghost: belongs to the same owner but has no journal rows
let otherDogId; // belongs to the stranger and has its own secret entry
let walkTypeId;

const exportUrl = (id, period) => `/api/dogs/${id}/journal/export${period === undefined ? '' : `?period=${period}`}`;

// Reads the CSV text into an array of rows (arrays of cells). Handles "quoted, cells" and ""
// escapes, which is all the export produces. The BOM at the start is dropped first.
function parseCsv(text) {
    const rows = [];
    let row = [];
    let cell = '';
    let quoted = false;
    const input = text.replace(/^﻿/, '');
    for (let i = 0; i < input.length; i++) {
        const ch = input[i];
        if (quoted) {
            if (ch === '"' && input[i + 1] === '"') { cell += '"'; i++; }
            else if (ch === '"') quoted = false;
            else cell += ch;
        } else if (ch === '"') quoted = true;
        else if (ch === ',') { row.push(cell); cell = ''; }
        else if (ch === '\r' && input[i + 1] === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; i++; }
        else cell += ch;
    }
    return rows;
}

const addActivity = (dog, notes, interval, completed = 1) => pool.query(
    `INSERT INTO public.dogactivitylog (actlog_dogid, actlog_type, actlog_notes, actlog_date, actlog_completed)
     VALUES ($1, $2, $3, now() - $4::interval, $5)`,
    [dog, walkTypeId, notes, interval, completed]);

const detailsOf = async (id, period) => parseCsv((await owner.get(exportUrl(id, period))).text).slice(1).map((r) => r[3]);

async function createDog(client, name) {
    const breeds = await client.get('/api/dogs/params');
    const dog = await client.post('/api/dogs', {
        name, typeId: breeds.json.breeds[0].id, weight: '12.5', birthdate: '2024-01-15',
        activityLevel: 2, isMale: true, isFirst: true, isSpayed: false, hasSpecialNeeds: false,
    });
    assert.equal(dog.status, 201);
    return dog.json.dogId;
}

test.before(async () => {
    server = await startServer();
    owner = createClient(server.base);
    assert.equal((await owner.post('/api/signup', newUser())).status, 201);
    stranger = createClient(server.base);
    assert.equal((await stranger.post('/api/signup', newUser())).status, 201);

    dogId = await createDog(owner, 'Rex');
    emptyDogId = await createDog(owner, 'Ghost');
    otherDogId = await createDog(stranger, 'Secret');

    walkTypeId = (await pool.query(`SELECT acttype_id FROM public.activitytype WHERE acttype_name = 'הליכה'`)).rows[0].acttype_id;

    // Activities at different ages. The notes of the 20-day entry test CSV escaping.
    await addActivity(dogId, 'today, "quoted"', '0 days');
    await addActivity(dogId, '=HYPERLINK("http://evil")', '20 days');
    await addActivity(dogId, 'six days ago', '6 days');
    await addActivity(dogId, 'eight days ago', '8 days');
    await addActivity(dogId, 'forty days ago', '40 days');
    await addActivity(dogId, 'three hundred days ago', '300 days');
    await addActivity(dogId, 'ancient', '3 years');
    await addActivity(dogId, null, '1 day', 0);          // not done, no notes
    await addActivity(dogId, '+1 plus', '2 days');
    await addActivity(dogId, '-1 minus', '3 days');
    await addActivity(dogId, '@at sign', '4 days');
    await addActivity(otherDogId, 'stranger secret', '0 days');

    // One weighing and one medication dose, to check the other two sources.
    await pool.query(
        `INSERT INTO public.dogweightlog (wl_dogid, wl_weight, wl_date) VALUES ($1, 13.5, now() - interval '1 day')`,
        [dogId]);
    const med = await pool.query(
        `INSERT INTO public.dogmedications (dogmed_dogid, dogmed_medication, dogmed_dosage, dogmed_unit, dogmed_startdt)
         VALUES ($1, 'Mock pill', 10, 'mg', current_date) RETURNING dogmed_id`, [dogId]);
    await pool.query(
        `INSERT INTO public.dogmedicationlog (medlog_medid, medlog_givendt) VALUES ($1, now() - interval '2 days')`,
        [med.rows[0].dogmed_id]);
});

test.after(async () => { await server.close(); });

// ---- File format ----

test('export: returns a CSV file with BOM, header and escaped cells', async () => {
    const res = await owner.get(exportUrl(dogId, 'month'));
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /^text\/csv; charset=utf-8/);
    assert.ok(res.text.startsWith('﻿"תאריך","סוג","אירוע","פרטים"'));
    assert.ok(res.text.includes('"today, ""quoted"""'), 'commas and quotes are escaped');
    assert.ok(res.text.includes(`"'=HYPERLINK(`), 'formula-looking text is neutralised');
});

test('export: the download headers name the dog and the period and forbid caching', async () => {
    for (const period of ['week', 'month', 'year']) {
        const res = await owner.get(exportUrl(dogId, period));
        assert.equal(res.headers.get('content-disposition'), `attachment; filename="journal-${dogId}-${period}.csv"`);
        assert.equal(res.headers.get('cache-control'), 'no-store');
    }
});

test('export: every row has 4 cells, uses CRLF line breaks and ends with a line break', async () => {
    const res = await owner.get(exportUrl(dogId, 'year'));
    assert.ok(res.text.endsWith('\r\n'));
    const rows = parseCsv(res.text);
    assert.ok(rows.length > 1);
    assert.ok(rows.every((r) => r.length === 4), 'all rows have the same number of cells');
});

test('export: dates look like YYYY-MM-DD HH:MM and rows are newest first', async () => {
    const rows = parseCsv((await owner.get(exportUrl(dogId, 'year'))).text).slice(1);
    for (const r of rows) assert.match(r[0], /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
    const dates = rows.map((r) => r[0]);
    assert.deepEqual(dates, [...dates].sort().reverse());
});

// ---- Content ----

test('export: weighings, activities and medication doses appear with their own type and detail', async () => {
    const rows = parseCsv((await owner.get(exportUrl(dogId, 'week'))).text).slice(1);
    const weight = rows.find((r) => r[1] === 'שקילה');
    assert.ok(weight, 'a weighing row exists');
    assert.equal(weight[2], 'משקל');
    assert.match(weight[3], /^13\.50 /);
    const pill = rows.find((r) => r[1] === 'תרופה');
    assert.ok(pill, 'a medication row exists');
    assert.equal(pill[2], 'Mock pill');
    assert.equal(pill[3], '10 mg');
    const walk = rows.find((r) => r[1] === 'פעילות' && r[3] === 'six days ago');
    assert.ok(walk, 'an activity row exists');
    assert.equal(walk[2], 'הליכה');
});

test('export: an activity that was not done is marked "לא בוצע"', async () => {
    assert.ok((await detailsOf(dogId, 'week')).includes('לא בוצע'));
});

test('export: text starting with + - @ is neutralised too', async () => {
    const details = await detailsOf(dogId, 'week');
    for (const text of ["'+1 plus", "'-1 minus", "'@at sign"]) {
        assert.ok(details.includes(text), `${text} is in the file with a leading '`);
    }
});

test('export: the file carries no data of other dogs', async () => {
    for (const period of ['week', 'month', 'year']) {
        assert.ok(!(await owner.get(exportUrl(dogId, period))).text.includes('stranger secret'));
    }
    assert.ok((await stranger.get(exportUrl(otherDogId, 'week'))).text.includes('stranger secret'));
});

// ---- Period filter ----

test('period week: includes the last 7 days only', async () => {
    const details = await detailsOf(dogId, 'week');
    assert.ok(details.includes('six days ago'));
    assert.ok(!details.includes('eight days ago'));
    assert.ok(!details.includes('forty days ago'));
});

test('period month: includes the last month, not older entries', async () => {
    const details = await detailsOf(dogId, 'month');
    assert.ok(details.includes('eight days ago'));
    assert.ok(details.includes("'=HYPERLINK(\"http://evil\")"));
    assert.ok(!details.includes('forty days ago'));
});

test('period year: includes the last year, not older entries', async () => {
    const details = await detailsOf(dogId, 'year');
    assert.ok(details.includes('forty days ago'));
    assert.ok(details.includes('three hundred days ago'));
    assert.ok(!details.includes('ancient'));
});

test('period: a longer period never has fewer rows than a shorter one', async () => {
    const count = async (p) => parseCsv((await owner.get(exportUrl(dogId, p))).text).length;
    const [week, month, year] = [await count('week'), await count('month'), await count('year')];
    assert.ok(week < month && month < year, `${week} < ${month} < ${year}`);
});

test('export: a dog without journal rows gets a file with only the header', async () => {
    const res = await owner.get(exportUrl(emptyDogId, 'year'));
    assert.equal(res.status, 200);
    assert.equal(res.text, '﻿"תאריך","סוג","אירוע","פרטים"\r\n');
});

test('export: a row added later shows up in the next export', async () => {
    assert.ok(!(await detailsOf(emptyDogId, 'week')).includes('brand new'));
    await addActivity(emptyDogId, 'brand new', '0 days');
    assert.ok((await detailsOf(emptyDogId, 'week')).includes('brand new'));
});

// ---- Validation ----

test('export: a missing period is rejected with 400 and a message', async () => {
    const res = await owner.get(exportUrl(dogId));
    assert.equal(res.status, 400);
    assert.ok(res.json.error);
});

test('export: unknown, wrong-case, empty or odd periods are rejected', async () => {
    for (const period of ['decade', 'WEEK', 'Week', '', ' week', 'week%20', 'day', "week'%20OR%201=1", '1', 'all']) {
        assert.equal((await owner.get(exportUrl(dogId, period))).status, 400, `period ${JSON.stringify(period)}`);
    }
});

test('export: a repeated period parameter is rejected', async () => {
    assert.equal((await owner.get(`${exportUrl(dogId, 'week')}&period=month`)).status, 400);
});

test('export: a bad dog id is rejected with 400', async () => {
    for (const id of ['abc', '0', '-1', '1.5', '99999999999999999999', ' ']) {
        const res = await owner.get(`/api/dogs/${encodeURIComponent(id)}/journal/export?period=week`);
        assert.equal(res.status, 400, `dog id ${JSON.stringify(id)}`);
    }
});

test('export: a bad request returns JSON, not a CSV file', async () => {
    const res = await owner.get(exportUrl(dogId, 'decade'));
    assert.match(res.headers.get('content-type'), /json/);
    assert.equal(res.headers.get('content-disposition'), null);
});

// ---- Access ----

test('export: needs a login (401, no data)', async () => {
    const anonymous = createClient(server.base);
    const res = await anonymous.get(exportUrl(dogId, 'week'));
    assert.equal(res.status, 401);
    assert.ok(!res.text.includes('six days ago'));
});

test('export: a garbage session cookie is treated as logged out', async () => {
    const forged = createClient(server.base);
    forged.token = 'not-a-real-token';
    assert.equal((await forged.get(exportUrl(dogId, 'week'))).status, 401);
});

test("export: another user's dog is 404 and leaks nothing", async () => {
    for (const period of ['week', 'month', 'year']) {
        const res = await stranger.get(exportUrl(dogId, period));
        assert.equal(res.status, 404);
        assert.ok(!res.text.includes('six days ago'));
    }
    assert.equal((await owner.get(exportUrl(otherDogId, 'week'))).status, 404);
});

test('export: a dog that does not exist is 404', async () => {
    assert.equal((await owner.get(exportUrl(2147483000, 'week'))).status, 404);
});

test('export: after logout the same request is 401', async () => {
    const user = newUser();
    const client = createClient(server.base);
    assert.equal((await client.post('/api/signup', user)).status, 201);
    const id = await createDog(client, 'Temp');
    assert.equal((await client.get(exportUrl(id, 'week'))).status, 200);
    assert.equal((await client.post('/api/logout')).status, 200);
    assert.equal((await client.get(exportUrl(id, 'week'))).status, 401);
});

test('export: only GET is allowed on the route', async () => {
    const res = await owner.post(exportUrl(dogId, 'week'), {});
    assert.ok([404, 405].includes(res.status), `status ${res.status}`);
});

test('export: deleting the account removes the dog and its journal rows from the database', async () => {
    const user = newUser();
    const client = createClient(server.base);
    assert.equal((await client.post('/api/signup', user)).status, 201);
    const id = await createDog(client, 'Gone');
    await addActivity(id, 'soon deleted', '0 days');
    await pool.query('DELETE FROM public.users WHERE user_email = $1', [user.email]);
    assert.equal((await pool.query('SELECT 1 FROM public.dogs WHERE dog_id = $1', [id])).rowCount, 0);
    assert.equal((await pool.query('SELECT 1 FROM public.dogactivitylog WHERE actlog_dogid = $1', [id])).rowCount, 0);
});

// ======================================================================================
// The journal SCREEN: GET /api/dogs/:dogId/journal (JSON for the table) and the page /app/journal.
// Same rules as the export (login, owner only, period), but the answer is JSON.
// ======================================================================================

const journalUrl = (id, period) => `/api/dogs/${id}/journal${period === undefined ? '' : `?period=${period}`}`;

test('journal json: returns the dog, the period and the entries with all fields', async () => {
    const res = await owner.get(journalUrl(dogId, 'week'));
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /json/);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.deepEqual(res.json.dog, { id: dogId, name: 'Rex', role: 'owner' });
    assert.equal(res.json.period, 'week');
    assert.ok(Array.isArray(res.json.entries) && res.json.entries.length > 0);
    for (const entry of res.json.entries) {
        assert.deepEqual(Object.keys(entry).sort(), ['date', 'detail', 'event', 'source', 'type']);
        assert.match(entry.date, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
        assert.ok(['activity', 'weight', 'medication'].includes(entry.source));
    }
});

test('journal json: the three sources have their Hebrew type label and detail', async () => {
    const { entries } = (await owner.get(journalUrl(dogId, 'week'))).json;
    const weight = entries.find((e) => e.source === 'weight');
    assert.equal(weight.type, 'שקילה');
    assert.equal(weight.event, 'משקל');
    assert.match(weight.detail, /^13\.50 /);
    const pill = entries.find((e) => e.source === 'medication');
    assert.equal(pill.type, 'תרופה');
    assert.equal(pill.event, 'Mock pill');
    assert.equal(pill.detail, '10 mg');
    const missed = entries.find((e) => e.detail === 'לא בוצע');
    assert.equal(missed.type, 'פעילות');
});

test('journal json: entries are newest first and match the period', async () => {
    const week = (await owner.get(journalUrl(dogId, 'week'))).json.entries;
    const year = (await owner.get(journalUrl(dogId, 'year'))).json.entries;
    const dates = year.map((e) => e.date);
    assert.deepEqual(dates, [...dates].sort().reverse());
    assert.ok(week.length < year.length);
    assert.ok(week.some((e) => e.detail === 'six days ago'));
    assert.ok(!week.some((e) => e.detail === 'eight days ago'));
    assert.ok(!year.some((e) => e.detail === 'ancient'));
});

test('journal json: text is returned as it was typed (no CSV quote or formula changes)', async () => {
    const { entries } = (await owner.get(journalUrl(dogId, 'month'))).json;
    assert.ok(entries.some((e) => e.detail === 'today, "quoted"'));
    assert.ok(entries.some((e) => e.detail === '=HYPERLINK("http://evil")'),
        'the formula guard belongs to the CSV only; the screen shows the real text');
});

test('journal json: has exactly the same rows as the CSV export for the same period', async () => {
    for (const period of ['week', 'month', 'year']) {
        const json = (await owner.get(journalUrl(dogId, period))).json.entries;
        const csv = parseCsv((await owner.get(exportUrl(dogId, period))).text).slice(1);
        assert.equal(csv.length, json.length, period);
        assert.deepEqual(csv.map((r) => r[0]), json.map((e) => e.date));
        assert.deepEqual(csv.map((r) => r[1]), json.map((e) => e.type));
        assert.deepEqual(csv.map((r) => r[2]), json.map((e) => e.event));
    }
});

test('journal json: a dog without rows gets an empty list, not an error', async () => {
    const id = await createDog(owner, 'Blank');
    const res = await owner.get(journalUrl(id, 'year'));
    assert.equal(res.status, 200);
    assert.deepEqual(res.json.entries, []);
    assert.equal(res.json.dog.name, 'Blank');
});

test('journal json: never contains other dogs', async () => {
    for (const period of ['week', 'month', 'year']) {
        assert.ok(!(await owner.get(journalUrl(dogId, period))).text.includes('stranger secret'));
    }
    assert.ok((await stranger.get(journalUrl(otherDogId, 'week'))).text.includes('stranger secret'));
});

test('journal json: bad or missing period and bad dog ids are 400', async () => {
    for (const period of [undefined, 'decade', 'WEEK', '', 'all']) {
        assert.equal((await owner.get(journalUrl(dogId, period))).status, 400, `period ${JSON.stringify(period)}`);
    }
    assert.equal((await owner.get(`${journalUrl(dogId, 'week')}&period=month`)).status, 400);
    for (const id of ['abc', '0', '-1', '1.5']) {
        assert.equal((await owner.get(`/api/dogs/${id}/journal?period=week`)).status, 400, `dog id ${id}`);
    }
    assert.ok((await owner.get(journalUrl(dogId, 'decade'))).json.error);
});

test('journal json: login required; only the owner may read the dog (401 / 404)', async () => {
    assert.equal((await createClient(server.base).get(journalUrl(dogId, 'week'))).status, 401);
    const forged = createClient(server.base);
    forged.token = 'not-a-real-token';
    assert.equal((await forged.get(journalUrl(dogId, 'week'))).status, 401);
    const denied = await stranger.get(journalUrl(dogId, 'week'));
    assert.equal(denied.status, 404);
    assert.ok(!denied.text.includes('six days ago'));
    assert.equal((await owner.get(journalUrl(2147483000, 'week'))).status, 404);
});

test('journal json: only GET is allowed', async () => {
    const res = await owner.post(journalUrl(dogId, 'week'), {});
    assert.ok([404, 405].includes(res.status), `status ${res.status}`);
});

test('journal page: /app/journal redirects to the landing page when logged out, serves the page when logged in', async () => {
    const anonymous = await createClient(server.base).get(`/app/journal?dogId=${dogId}`);
    assert.equal(anonymous.status, 302);
    assert.equal(anonymous.headers.get('location'), '/');
    const page = await owner.get(`/app/journal?dogId=${dogId}`);
    assert.equal(page.status, 200);
    assert.match(page.headers.get('content-type'), /html/);
    assert.equal(page.headers.get('cache-control'), 'no-store');
    assert.ok(page.text.includes('id="journal-rows"'));
});

test('journal page: its script is served and no other file leaks through the same names', async () => {
    const script = await createClient(server.base).get('/journal.js');
    assert.equal(script.status, 200);
    assert.ok(script.text.includes('/journal/export'));
    assert.notEqual((await createClient(server.base).get('/journal.html')).status, 200,
        'the page is only reachable through the logged-in route');
});
