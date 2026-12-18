'use strict';

// API TESTS: dog profile (spec 5.1.1 - "let the user define a new dog's profile through a
// structured and simple process").
// Covers the dog-related routes: GET /api/dogs/params (the breed list for the form),
// GET /api/dogs (the signed-in user's dogs), POST /api/dogs (save the dog), and
// GET /api/dogs/:dogId/program (the personal plan).
// The server re-checks every field, because the browser form can be bypassed.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, createClient, newUser, pool } = require('./helpers');

let server;
let client;
let typeId;
// One signed-in user is shared by all tests in this file (signup logs them in). We also read
// a real breed id from the seeded dogsparams table, to use as a valid typeId.
test.before(async () => {
    server = await startServer();
    client = createClient(server.base);
    await client.post('/api/signup', newUser());
    typeId = (await client.get('/api/dogs/params')).json.breeds[0].id;
});
test.after(async () => { await server.close(); });

// A complete, valid dog. Tests copy it and change one field to check one rule at a time.
const validDog = () => ({
    name: 'Rex', typeId, weight: '12.5', birthdate: '2024-01-15',
    activityLevel: 2, isMale: true, isFirst: true, isSpayed: false, hasSpecialNeeds: false,
});

// Both routes need a logged-in user. A client with no cookie must get 401.
test('5.1.1 dogs: params and creation require login', async () => {
    const anon = createClient(server.base);
    assert.equal((await anon.get('/api/dogs/params')).status, 401);
    assert.equal((await anon.get('/api/dogs')).status, 401);
    assert.equal((await anon.post('/api/dogs', validDog())).status, 401);
});

// The type/subtype dropdowns in the form are filled from this route. It must return the
// seeded breeds (so also a check that the demo data exists) in the shape the page expects.
test('5.1.1 dogs: params returns the seeded breeds', async () => {
    const res = await client.get('/api/dogs/params');
    assert.equal(res.status, 200);
    assert.ok(res.json.breeds.length > 0, 'dogsparams should have demo rows');
    assert.ok('id' in res.json.breeds[0] && 'type' in res.json.breeds[0]);
});

// GET /api/dogs returns only the signed-in user's own dogs (id and name). We use two brand-new
// users instead of the shared `client`, because other tests in this file also save dogs for the
// shared user, and this test must not depend on the order the tests run in.
//   1. Owner saves one dog and must get back exactly that dog, nothing else.
//   2. A second user, who has no dogs, must get an empty list: they must never see the
//      owner's dogs (privacy, spec 7.3).
//   3. Without a login the route answers 401.
test('5.1.1 dogs: existing-dog list is scoped to the signed-in user', async () => {
    const owner = createClient(server.base);
    assert.equal((await owner.post('/api/signup', newUser())).status, 201);
    const saved = await owner.post('/api/dogs', validDog());
    assert.equal(saved.status, 201);

    const res = await owner.get('/api/dogs');
    assert.equal(res.status, 200);
    assert.deepEqual(res.json.dogs, [{ id: saved.json.dogId, name: 'Rex', role: 'owner' }]);

    const other = createClient(server.base);
    assert.equal((await other.post('/api/signup', newUser())).status, 201);
    const otherDogs = await other.get('/api/dogs');
    assert.equal(otherDogs.status, 200);
    assert.deepEqual(otherDogs.json.dogs, []);

    assert.equal((await createClient(server.base).get('/api/dogs')).status, 401);
});

// "Add another dog": one user can own several dogs, each with its own plan, and the list
// returns all of them (the app's dog picker depends on this).
test('5.1.1 dogs: a user can add a second dog and both are listed', async () => {
    const owner = createClient(server.base);
    assert.equal((await owner.post('/api/signup', newUser())).status, 201);
    const first = await owner.post('/api/dogs', validDog());
    const second = await owner.post('/api/dogs', { ...validDog(), name: 'Buddy', isFirst: false });
    assert.equal(first.status, 201);
    assert.equal(second.status, 201);
    assert.notEqual(first.json.dogId, second.json.dogId);

    const list = await owner.get('/api/dogs');
    assert.deepEqual(list.json.dogs.map((dog) => dog.name).sort(), ['Buddy', 'Rex']);
    assert.equal((await owner.get(`/api/dogs/${second.json.dogId}/program`)).status, 200);
});

// Happy path: save a dog, then read the row back from the database to confirm what was stored.
// Note the server decides some values itself: dog_isactive is set to 1, and the owner is the
// signed-in user (it is never taken from the request, so nobody can create a dog for someone else).
// The weight is compared as text because the database returns numeric values with 2 decimals.
test('5.1.1 dogs: a valid dog is saved for the signed-in owner', async () => {
    const res = await client.post('/api/dogs', validDog());
    assert.equal(res.status, 201);
    const { rows } = await pool.query(
        `SELECT d.dog_name, d.dog_weight::text AS w, d.dog_activitylevel, d.dog_isactive,
                d.dog_ismale, d.dog_isspecialneeds
           FROM public.dogs d WHERE d.dog_id = $1`, [res.json.dogId]);
    assert.equal(rows[0].dog_name, 'Rex');
    assert.equal(rows[0].w, '12.50');
    assert.equal(rows[0].dog_activitylevel, 2);
    assert.equal(rows[0].dog_isactive, 1);
    assert.equal(rows[0].dog_isspecialneeds, 0);
});

test('dog upsert stored procedure creates and updates dog details', async () => {
    const owner = await pool.query(
        'SELECT dog_owner FROM public.dogs LIMIT 1'
    ).then(({ rows }) => rows[0]?.dog_owner);
    assert.ok(owner, 'the test setup should contain an owner');

    const created = await pool.query(
        `CALL public.upsert_dog(
            NULL::integer, $1, 'Procedure Dog'::character varying, $2,
            '14.25'::numeric, '2024-02-20'::date,
            1::smallint, 0::smallint, 3::smallint, 1::smallint, 0::smallint,
            false, false, NULL::character varying, NULL::integer, NULL::integer,
            NULL::character varying, NULL::text
         )`,
        [owner, typeId]
    );
    const dogId = created.rows[0]?.p_dog_id;
    assert.ok(dogId, 'the procedure should return the created dog id');

    await pool.query(
        `CALL public.upsert_dog(
            $1, $2, 'Procedure Dog'::character varying, $3,
            '16.75'::numeric, '2024-02-20'::date,
            0::smallint, 0::smallint, 2::smallint, 0::smallint, 1::smallint,
            false, false, NULL::character varying, NULL::integer, NULL::integer,
            NULL::character varying, NULL::text
         )`,
        [dogId, owner, typeId]
    );

    const { rows } = await pool.query(
        `SELECT dog_weight::text AS weight, dog_activitylevel, dog_isfirst,
                dog_ismale, dog_isspayed
           FROM public.dogs WHERE dog_id = $1`,
        [dogId]
    );
    assert.deepEqual(rows[0], {
        weight: '16.75',
        dog_activitylevel: 2,
        dog_isfirst: 0,
        dog_ismale: 0,
        dog_isspayed: 1,
    });
    await pool.query('DELETE FROM public.dogs WHERE dog_id = $1', [dogId]);
});

test('5.1.1 dogs: registration saves complete medication details as integer dosage', async () => {
    const saved = await client.post('/api/dogs', {
        ...validDog(),
        medication: {
            name: 'Mock treatment', frequency: '4', dosage: '500', unit: 'גרם', notes: 'Initial notes',
        },
    });
    assert.equal(saved.status, 201);

    const { rows } = await pool.query(
        `SELECT dogmed_medication, dogmed_frequency, dogmed_dosage, dogmed_unit, dogmed_notes,
                pg_typeof(dogmed_dosage)::text AS dosage_type,
                pg_typeof(dogmed_frequency)::text AS frequency_type
           FROM public.dogmedications WHERE dogmed_dogid = $1`,
        [saved.json.dogId]);
    assert.deepEqual(rows[0], {
        dogmed_medication: 'Mock treatment',
        dogmed_frequency: 4,
        dogmed_dosage: 500,
        dogmed_unit: 'גרם',
        dogmed_notes: 'Initial notes',
        dosage_type: 'integer',
        frequency_type: 'integer',
    });

    const checklist = await client.get(`/api/dogs/${saved.json.dogId}/checklist`);
    assert.equal(checklist.status, 200);
    assert.equal(checklist.json.medications[0].dailyDoses, 4);
});

test('dog profile editor reads and updates medication notes and units', async () => {
    const saved = await client.post('/api/dogs', {
        ...validDog(),
        medication: {
            name: 'Mock treatment', frequency: '4', dosage: '500', unit: 'גרם', notes: 'Before update',
        },
    });
    assert.equal(saved.status, 201);

    const profile = await client.get(`/api/dogs/${saved.json.dogId}/profile`);
    assert.deepEqual(profile.json.dog.medication, {
        name: 'Mock treatment',
        frequency: '4',
        dosage: '500',
        unit: 'גרם',
        notes: 'Before update',
    });

    const updated = await client.put(`/api/dogs/${saved.json.dogId}`, {
        medication: {
            name: 'Updated treatment', frequency: '2', dosage: '250', unit: 'מ״ל', notes: 'After update',
        },
    });
    assert.equal(updated.status, 200);
    const { rows } = await pool.query(
        `SELECT dogmed_medication, dogmed_frequency, dogmed_dosage, dogmed_unit, dogmed_notes
           FROM public.dogmedications WHERE dogmed_dogid = $1`,
        [saved.json.dogId]);
    assert.deepEqual(rows[0], {
        dogmed_medication: 'Updated treatment',
        dogmed_frequency: 2,
        dogmed_dosage: 250,
        dogmed_unit: 'מ״ל',
        dogmed_notes: 'After update',
    });
});

test('medication details without a medication name are optional and are not saved', async () => {
    const saved = await client.post('/api/dogs', {
        ...validDog(),
        medication: { frequency: '4', dosage: '500', unit: 'מ״ג' },
    });
    assert.equal(saved.status, 201);

    const { rows } = await pool.query(
        'SELECT dogmed_id FROM public.dogmedications WHERE dogmed_dogid = $1',
        [saved.json.dogId]);
    assert.deepEqual(rows, []);
});

test('5.1.2 dogs: personal plan combines profile, food, activity and training data', async () => {
    const saved = await client.post('/api/dogs', validDog());
    assert.equal(saved.status, 201);

    const res = await client.get(`/api/dogs/${saved.json.dogId}/program`);
    assert.equal(res.status, 200);
    assert.equal(res.json.dog.name, 'Rex');
    assert.equal(res.json.dog.activity_level, 2);
    assert.equal('has_special_needs' in res.json.dog, false);
    assert.equal(typeof res.json.dog.food_and_feeding, 'string');
    assert.ok(res.json.activities.length > 0);
    assert.ok(res.json.training.length > 0);

    const yesterday = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
    const puppy = await client.post('/api/dogs', { ...validDog(), name: 'Puppy', birthdate: yesterday });
    assert.equal(puppy.status, 201);
    const puppyPlan = await client.get(`/api/dogs/${puppy.json.dogId}/program`);
    assert.equal(puppyPlan.status, 200);
    assert.equal(puppyPlan.json.dog.age_level, null);
    assert.equal(puppyPlan.json.dog.food_and_feeding, null);

    const anon = createClient(server.base);
    assert.equal((await anon.get(`/api/dogs/${saved.json.dogId}/program`)).status, 401);
    assert.equal((await client.get('/api/dogs/invalid/program')).status, 400);
});

test('5.1.2 dogs: a user cannot read another owner’s plan', async () => {
    const saved = await client.post('/api/dogs', validDog());
    assert.equal(saved.status, 201);

    const other = createClient(server.base);
    assert.equal((await other.post('/api/signup', newUser())).status, 201);
    assert.equal((await other.get(`/api/dogs/${saved.json.dogId}/program`)).status, 404);
    assert.equal((await other.get(`/api/dogs/${saved.json.dogId}/profile`)).status, 404);
    assert.equal((await other.put(`/api/dogs/${saved.json.dogId}`, validDog())).status, 404);
});

test('dog profile update replaces the plan and resets completion tracking', async () => {
    const saved = await client.post('/api/dogs', {
        ...validDog(),
        hasSpecialNeeds: true,
    });
    assert.equal(saved.status, 201);
    const dogId = saved.json.dogId;
    const profile = await client.get(`/api/dogs/${dogId}/profile`);
    assert.equal(profile.status, 200);
    assert.equal(profile.json.dog.hasSpecialNeeds, true);

    const checklist = await client.get(`/api/dogs/${dogId}/checklist`);
    const completedTrainingId = checklist.json.training[0].id;
    const savedActions = await client.post(`/api/dogs/${dogId}/checklist`, {
        activities: checklist.json.activities.map((item) => ({ id: item.id, completed: true })),
        training: checklist.json.training.map((item) => ({
            id: item.id,
            completed: item.id === completedTrainingId,
        })),
        feedings: [true, false, false, false, false],
        medications: [],
    });
    assert.equal(savedActions.status, 200);
    const beforeUpdate = await client.get(`/api/dogs/${dogId}/program`);
    assert.equal(beforeUpdate.json.training.some((item) => item.id === completedTrainingId), false);

    const updated = await client.put(`/api/dogs/${dogId}`, {
        ...validDog(),
        activityLevel: 3,
        hasSpecialNeeds: true,
    });
    assert.equal(updated.status, 200);
    const afterUpdate = await client.get(`/api/dogs/${dogId}/program`);
    assert.equal(afterUpdate.json.dog.name, 'Rex');
    assert.equal(afterUpdate.json.dog.activity_level, 3);
    assert.equal(afterUpdate.json.training.some((item) => item.id === completedTrainingId), true);

    const resetChecklist = await client.get(`/api/dogs/${dogId}/checklist`);
    assert.equal(resetChecklist.json.activities.every((item) => !item.completed), true);
    assert.equal(resetChecklist.json.feedings.every((item) => !item.completed), true);
    assert.equal(resetChecklist.json.training.every((item) => !item.completed), true);
    assert.equal((await client.get(`/api/dogs/${dogId}/profile`)).json.dog.hasSpecialNeeds, true);
});

test('dog profile update preserves locked fields and optional values when omitted', async () => {
    const saved = await client.post('/api/dogs', {
        ...validDog(),
        hasSpecialNeeds: true,
    });
    assert.equal(saved.status, 201);
    const dogId = saved.json.dogId;

    const changedName = await client.put(`/api/dogs/${dogId}`, {
        ...validDog(),
        name: 'Buddy',
    });
    assert.equal(changedName.status, 400);

    const changedNeeds = await client.put(`/api/dogs/${dogId}`, {
        ...validDog(),
        hasSpecialNeeds: false,
    });
    assert.equal(changedNeeds.status, 400);

    const partialUpdate = await client.put(`/api/dogs/${dogId}`, {
        birthdate: '',
        weight: '',
        typeId: null,
        activityLevel: null,
        isMale: undefined,
    });
    assert.equal(partialUpdate.status, 200);
    const profile = await client.get(`/api/dogs/${dogId}/profile`);
    assert.equal(profile.json.dog.name, 'Rex');
    assert.equal(profile.json.dog.birthdate, '2024-01-15');
    assert.equal(profile.json.dog.weight, '12.50');
    assert.equal(profile.json.dog.hasSpecialNeeds, true);
});

// Each entry is a valid dog with ONE field broken; all must be rejected with 400. The label is
// used as the assertion message so a failure shows which rule stopped working.
test('5.1.1 dogs: invalid input returns 400', async () => {
    const future = new Date(Date.now() + 864e5 * 30).toISOString().slice(0, 10); // 30 days from now
    const cases = {
        'empty name': { name: '   ' },                  // only spaces
        'name over 15 chars': { name: 'x'.repeat(16) }, // dogs.dog_name limit
        'missing type': { typeId: undefined },
        'unknown type': { typeId: 999999 },             // not in dogsparams
        'weight zero': { weight: '0' },
        'weight too big': { weight: '100' },            // max is 99.99
        'weight as number': { weight: 12.5 },           // must be sent as a string
        'bad date format': { birthdate: '15/01/2024' },
        'impossible date': { birthdate: '2024-02-31' }, // February 31st does not exist
        'future birthdate': { birthdate: future },
        'activity out of range': { activityLevel: 4 },  // allowed: 1, 2 or 3
        'sex missing': { isMale: undefined },
        'checkbox not boolean': { isFirst: 'yes' },
        'partial medication': { medication: { name: 'Incomplete treatment' } },
        'frequency exceeds integer range': {
            medication: { name: 'Mock treatment', frequency: '2147483648', dosage: '500', unit: 'גרם' },
        },
        'unsupported medication unit': {
            medication: { name: 'Mock treatment', frequency: '4', dosage: '500', unit: 'מ״ג' },
        },
        'notes without a medication name': { medication: { notes: 'Treatment notes' } },
        'medication notes too long': {
            medication: { name: 'Mock treatment', frequency: '4', dosage: '500', unit: 'גרם', notes: 'x'.repeat(1001) },
        },
        'fractional dosage': {
            medication: { name: 'Mock treatment', frequency: '4', dosage: '1.5', unit: 'גרם' },
        },
    };
    for (const [label, override] of Object.entries(cases)) {
        const res = await client.post('/api/dogs', { ...validDog(), ...override });
        assert.equal(res.status, 400, label);
    }
});
