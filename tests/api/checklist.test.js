'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, createClient, newUser, pool } = require('./helpers');

let server;
let client;
let ownerName;
let dogId;
let supportedMedicationId;
let unsupportedMedicationId;

test.before(async () => {
    server = await startServer();
    client = createClient(server.base);
    const user = newUser();
    ownerName = user.name;
    assert.equal((await client.post('/api/signup', user)).status, 201);

    const breeds = await client.get('/api/dogs/params');
    const dog = await client.post('/api/dogs', {
        name: 'Rex',
        typeId: breeds.json.breeds[0].id,
        weight: '12.5',
        birthdate: '2024-01-15',
        activityLevel: 2,
        isMale: true,
        isFirst: true,
        isSpayed: false,
        hasSpecialNeeds: false,
    });
    assert.equal(dog.status, 201);
    dogId = dog.json.dogId;

    const supported = await pool.query(
        `INSERT INTO public.dogmedications
            (dogmed_dogid, dogmed_medication, dogmed_frequency, dogmed_dosage, dogmed_unit, dogmed_startdt)
         VALUES ($1, 'Mock medication', 4, 10, 'mg', current_date)
         RETURNING dogmed_id`,
        [dogId]);
    supportedMedicationId = supported.rows[0].dogmed_id;
    const unsupported = await pool.query(
        `INSERT INTO public.dogmedications
            (dogmed_dogid, dogmed_medication, dogmed_frequency, dogmed_dosage, dogmed_unit, dogmed_startdt)
         VALUES ($1, 'Unsupported schedule', NULL, 5, 'mg', current_date)
         RETURNING dogmed_id`,
        [dogId]);
    unsupportedMedicationId = unsupported.rows[0].dogmed_id;

    await pool.query(
        `INSERT INTO public.dogactivitylog (actlog_dogid, actlog_type, actlog_notes)
         SELECT $1, acttype_id, 'unrelated journal entry'
           FROM public.activitytype WHERE acttype_name = 'הליכה'`,
        [dogId]);
});

test.after(async () => { await server.close(); });

test('checklist: save_dog_checklist procedure writes the checklist snapshot', async () => {
    const initial = await client.get(`/api/dogs/${dogId}/checklist`);
    assert.equal(initial.status, 200);
    const ownerRow = await pool.query(
        'SELECT dog_owner FROM public.dogs WHERE dog_id = $1',
        [dogId]
    );
    assert.ok(ownerRow.rows[0]);

    const activityIds = initial.json.activities.map((item) => item.id);
    const activityCompleted = initial.json.activities.map((item, index) => index === 0 ? 1 : 0);
    const trainingIds = initial.json.training.map((item) => item.id);
    const trainingCompleted = initial.json.training.map((item, index) => index === 0 ? 1 : 0);
    const medication = initial.json.medications.find((item) => item.dailyDoses !== null);
    const medicationIds = medication ? [medication.id] : [];
    const medicationDoses = medication ? [2] : [];
    const saved = await pool.query(
        `CALL public.save_dog_checklist(
            $1, $2, $3::integer[], $4::smallint[],
            ARRAY[true, false, true, false, false]::boolean[],
            $5::integer[], $6::smallint[],
            $7::integer[], $8::integer[],
            NULL::timestamp, NULL::text[]
         )`,
        [dogId, ownerRow.rows[0].dog_owner, activityIds, activityCompleted,
         trainingIds, trainingCompleted, medicationIds, medicationDoses]
    );
    assert.ok(saved.rows[0].p_saved_at);

    const owner = await pool.query(
        'SELECT dog_owner FROM public.dogs WHERE dog_id = $1',
        [dogId]
    );
    assert.ok(owner.rows[0]);
    await pool.query(
        `DELETE FROM public.dogactivitylog
          WHERE actlog_dogid = $1
            AND (actlog_dailyid IS NOT NULL OR actlog_notes ~ '^האכלה [1-5]$')`,
        [dogId]
    );
    await pool.query(
        `DELETE FROM public.dogmedicationlog
          WHERE medlog_medid IN (
              SELECT dogmed_id FROM public.dogmedications WHERE dogmed_dogid = $1
          )`,
        [dogId]
    );
    await pool.query('DELETE FROM public.dogtraininglog WHERE dtrnlog_dogid = $1', [dogId]);
    await pool.query('DELETE FROM public.dogtraining WHERE dtrn_dogid = $1', [dogId]);
});

test('checklist: owner can save and reload the latest state without replacing unrelated journal entries', async () => {
    const initial = await client.get(`/api/dogs/${dogId}/checklist`);
    assert.equal(initial.status, 200);
    assert.equal(initial.json.lastUpdated, null);
    assert.equal(initial.json.dog.ownerName, ownerName);
    assert.ok(initial.json.activities.length > 0);
    assert.ok(initial.json.training.length > 0);
    assert.ok(initial.json.activities.every((item) => !item.completed));
    assert.ok(initial.json.training.every((item) => !item.completed));
    assert.deepEqual(initial.json.feedings.map((item) => item.slot), [1, 2, 3, 4, 5]);
    assert.ok(initial.json.feedings.every((item) => !item.completed));
    assert.equal(initial.json.medications.find((item) => item.id === supportedMedicationId).dailyDoses, 4);
    assert.equal(initial.json.medications.find((item) => item.id === unsupportedMedicationId).dailyDoses, null);

    const firstSave = await client.post(`/api/dogs/${dogId}/checklist`, {
        activities: initial.json.activities.map((item, index) => ({ id: item.id, completed: index === 0 })),
        training: initial.json.training.map((item, index) => ({ id: item.id, completed: index === 0 })),
        feedings: [true, false, true, false, false],
        medications: [{ id: supportedMedicationId, doses: 2 }],
    });
    assert.equal(firstSave.status, 200);
    assert.ok(Number.isFinite(Date.parse(firstSave.json.lastUpdated)));
    assert.equal(firstSave.json.warnings.length, 1);
    assert.match(firstSave.json.warnings[0], /Unsupported schedule/);
    const updatedProgram = await client.get(`/api/dogs/${dogId}/program`);
    assert.equal(updatedProgram.status, 200);
    assert.equal(updatedProgram.json.training.some((item) => item.id === initial.json.training[0].id), false);

    await pool.query(
        `INSERT INTO public.dogactivitylog
            (actlog_dogid, actlog_type, actlog_date, actlog_notes, actlog_completed, actlog_dailyid)
         SELECT $1, dact_type, CURRENT_TIMESTAMP::timestamp - interval '1 day', dact_name, 0, dact_id
           FROM public.dailyactivity WHERE dact_id = $2`,
        [dogId, initial.json.activities[0].id]);
    await pool.query(
        `INSERT INTO public.dogmedicationlog (medlog_medid, medlog_givendt)
         SELECT $1, CURRENT_TIMESTAMP::timestamp - interval '1 day'
           FROM generate_series(1, 3)`,
        [supportedMedicationId]);

    const checklist = await client.get(`/api/dogs/${dogId}/checklist`);
    assert.equal(checklist.status, 200);
    assert.equal(checklist.json.activities[0].completed, true);
    assert.equal(checklist.json.activities.slice(1).some((item) => item.completed), false);
    assert.deepEqual(checklist.json.feedings.map((item) => item.completed), [true, false, true, false, false]);
    assert.equal(checklist.json.training[0].id, initial.json.training[0].id);
    assert.equal(checklist.json.training[0].completed, true);
    assert.equal(checklist.json.medications.find((item) => item.id === supportedMedicationId).completedDoses, 2);

    const countsAfterFirstSave = await pool.query(
        `SELECT
            (SELECT count(*) FROM public.dogactivitylog WHERE actlog_dogid = $1 AND actlog_dailyid IS NOT NULL)::integer AS activity_rows,
            (SELECT count(*) FROM public.dogactivitylog WHERE actlog_dogid = $1 AND actlog_notes ~ '^האכלה [1-5]$')::integer AS feeding_rows,
            (SELECT count(*) FROM public.dogmedicationlog WHERE medlog_medid = $2)::integer AS medication_rows,
            (SELECT count(*) FROM public.dogtraininglog WHERE dtrnlog_dogid = $1)::integer AS training_rows,
            (SELECT count(*) FROM public.dogweightlog WHERE wl_dogid = $1)::integer AS weight_rows,
            (SELECT count(*) FROM public.dogactivitylog WHERE actlog_dogid = $1 AND actlog_notes = 'unrelated journal entry')::integer AS unrelated_rows`,
        [dogId, supportedMedicationId]);
    assert.equal(countsAfterFirstSave.rows[0].activity_rows, initial.json.activities.length + 1);
    assert.equal(countsAfterFirstSave.rows[0].feeding_rows, 2);
    assert.equal(countsAfterFirstSave.rows[0].medication_rows, 5);
    assert.equal(countsAfterFirstSave.rows[0].training_rows, initial.json.training.length);
    assert.equal(countsAfterFirstSave.rows[0].weight_rows, 0);
    assert.equal(countsAfterFirstSave.rows[0].unrelated_rows, 1);

    const secondSave = await client.post(`/api/dogs/${dogId}/checklist`, {
        activities: checklist.json.activities.map((item) => ({ id: item.id, completed: false })),
        training: checklist.json.training.map((item) => ({ id: item.id, completed: false })),
        feedings: [false, false, false, false, true],
        medications: [{ id: supportedMedicationId, doses: 1 }],
    });
    assert.equal(secondSave.status, 200);
    const latest = await client.get(`/api/dogs/${dogId}/checklist`);
    assert.equal(latest.json.activities.some((item) => item.completed), false);
    assert.deepEqual(latest.json.feedings.map((item) => item.completed), [false, false, false, false, true]);
    assert.equal(latest.json.medications.find((item) => item.id === supportedMedicationId).completedDoses, 1);

    const invalid = await client.post(`/api/dogs/${dogId}/checklist`, {
        activities: [],
        training: [],
        feedings: [false, false, false, false, false],
        medications: [],
    });
    assert.equal(invalid.status, 400);
    const stillLatest = await client.get(`/api/dogs/${dogId}/checklist`);
    assert.deepEqual(stillLatest.json.feedings.map((item) => item.completed), [false, false, false, false, true]);
});

test('checklist: previous-day activity, feeding, and training states start unchecked today', async () => {
    const breeds = await client.get('/api/dogs/params');
    const saved = await client.post('/api/dogs', {
        name: 'Daily',
        typeId: breeds.json.breeds[0].id,
        weight: '9',
        birthdate: '2024-01-15',
        activityLevel: 2,
        isMale: false,
        isFirst: false,
        isSpayed: false,
        hasSpecialNeeds: false,
    });
    assert.equal(saved.status, 201);
    const freshDogId = saved.json.dogId;
    const initial = await client.get(`/api/dogs/${freshDogId}/checklist`);
    const feedingType = await pool.query(
        "SELECT acttype_id FROM public.activitytype WHERE acttype_name = 'האכלה'"
    );
    await pool.query(
        `INSERT INTO public.dogactivitylog
            (actlog_dogid, actlog_type, actlog_date, actlog_notes, actlog_completed, actlog_dailyid)
         SELECT $1, dact_type, CURRENT_DATE - interval '1 day', dact_name, 1, dact_id
           FROM public.dailyactivity WHERE dact_id = $2`,
        [freshDogId, initial.json.activities[0].id]);
    await pool.query(
        `INSERT INTO public.dogactivitylog
            (actlog_dogid, actlog_type, actlog_date, actlog_notes, actlog_completed)
         VALUES ($1, $2, CURRENT_DATE - interval '1 day', 'האכלה 1', 1)`,
        [freshDogId, feedingType.rows[0].acttype_id]);
    await pool.query(
        `INSERT INTO public.dogtraininglog
            (dtrnlog_dogid, dtrnlog_trainingid, dtrnlog_date, dtrnlog_completed)
         VALUES ($1, $2, CURRENT_DATE - 1, 1)`,
        [freshDogId, initial.json.training[0].id]);

    const today = await client.get(`/api/dogs/${freshDogId}/checklist`);
    assert.equal(today.json.activities[0].completed, false);
    assert.equal(today.json.feedings[0].completed, false);
    assert.equal(today.json.training[0].completed, false);
});

test('checklist: requires login and only the owner can load or save it', async () => {
    const anonymous = createClient(server.base);
    assert.equal((await anonymous.get(`/api/dogs/${dogId}/checklist`)).status, 401);
    assert.equal((await anonymous.get(`/app/actions?dogId=${dogId}`)).status, 302);

    assert.equal((await client.get(`/app/actions?dogId=${dogId}`)).status, 200);
    const other = createClient(server.base);
    assert.equal((await other.post('/api/signup', newUser())).status, 201);
    assert.equal((await other.get(`/api/dogs/${dogId}/checklist`)).status, 404);
    assert.equal((await other.post(`/api/dogs/${dogId}/checklist`, {
        activities: [],
        training: [],
        feedings: [false, false, false, false, false],
        medications: [],
    })).status, 404);
});
