'use strict';

// API TESTS: sharing a dog (extension of spec 5.4.5 "share information"; new feature, not yet in the spec).
// The owner (or a co-owner) shares a dog with another registered user (found by email) as either
//   - a "coowner": a second owner who can do everything the owner can, or
//   - a "sitter": can see everything and tick the daily checklist, and nothing else.
// Rules under test: nobody can remove an owner or co-owner (they can only give up their own
// ownership), a dog is never left without an owner, and everyone else gets 404.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, createClient, newUser, pool } = require('./helpers');

let server;
let owner;
let coowner;
let sitter;
let stranger;
let users = {};   // name -> { user, id, email }
let breedId;
let dogId;

async function signUp(name) {
    const user = newUser();
    const client = createClient(server.base);
    assert.equal((await client.post('/api/signup', user)).status, 201);
    const id = (await pool.query('SELECT user_id FROM public.users WHERE user_email = $1', [user.email])).rows[0].user_id;
    users[name] = { user, id, email: user.email };
    return client;
}

const dogBody = (name = 'Rex') => ({
    name, typeId: breedId, weight: '12.5', birthdate: '2024-01-15',
    activityLevel: 2, isMale: true, isFirst: true, isSpayed: false, hasSpecialNeeds: false,
});

async function createDog(client, name) {
    const dog = await client.post('/api/dogs', dogBody(name));
    assert.equal(dog.status, 201);
    return dog.json.dogId;
}

const ownerOf = async (id) =>
    (await pool.query('SELECT dog_owner FROM public.dogs WHERE dog_id = $1', [id])).rows[0]?.dog_owner;
const accessRows = async (id) =>
    (await pool.query('SELECT dogacc_userid AS id, dogacc_role AS role FROM public.dogaccess WHERE dogacc_dogid = $1 ORDER BY dogacc_id', [id])).rows;
const share = (client, dog, email, role) => client.post(`/api/dogs/${dog}/shares`, role === undefined ? { email } : { email, role });

// One owner with one dog, plus a future co-owner, a future sitter and a stranger, shared by all tests.
// The tests run in order and build on each other (share, use, remove, leave).
test.before(async () => {
    server = await startServer();
    owner = await signUp('owner');
    coowner = await signUp('coowner');
    sitter = await signUp('sitter');
    stranger = await signUp('stranger');
    breedId = (await owner.get('/api/dogs/params')).json.breeds[0].id;
    dogId = await createDog(owner, 'Rex');
});
test.after(async () => { await server.close(); });

test('sharing: before it is shared, others cannot see or use the dog', async () => {
    for (const other of [coowner, sitter, stranger]) {
        assert.deepEqual((await other.get('/api/dogs')).json.dogs, []);
        assert.equal((await other.get(`/api/dogs/${dogId}/program`)).status, 404);
        assert.equal((await other.get(`/api/dogs/${dogId}/checklist`)).status, 404);
        assert.equal((await other.get(`/api/dogs/${dogId}/journal?period=week`)).status, 404);
    }
});

test('sharing: the share routes need a login and a valid dog id', async () => {
    const anon = createClient(server.base);
    assert.equal((await anon.get(`/api/dogs/${dogId}/shares`)).status, 401);
    assert.equal((await anon.post(`/api/dogs/${dogId}/shares`, { email: 'a@b.co' })).status, 401);
    assert.equal((await anon.post(`/api/dogs/${dogId}/leave`)).status, 401);
    assert.equal((await owner.get('/api/dogs/abc/shares')).status, 400);
    assert.equal((await owner.post('/api/dogs/abc/leave')).status, 400);
});

test('sharing: a user without manager rights cannot list or add shares (404)', async () => {
    const target = users.sitter.email;
    assert.equal((await stranger.get(`/api/dogs/${dogId}/shares`)).status, 404);
    assert.equal((await share(stranger, dogId, target, 'sitter')).status, 404);
    assert.deepEqual(await accessRows(dogId), []);
});

test('sharing: email and role are validated; no sharing with yourself or with the owner', async () => {
    assert.equal((await share(owner, dogId, 'not-an-email')).status, 400);
    assert.equal((await owner.post(`/api/dogs/${dogId}/shares`, {})).status, 400);
    assert.equal((await share(owner, dogId, 'nobody-here@example.com', 'sitter')).status, 404);

    // The role must be one of the two allowed values ("owner" can't be given away this way).
    for (const role of ['owner', 'admin', '', null, 5]) {
        assert.equal((await share(owner, dogId, users.sitter.email, role)).status, 400, `role ${role}`);
    }
    assert.equal((await share(owner, dogId, users.owner.email, 'coowner')).status, 400, 'self');
    assert.deepEqual(await accessRows(dogId), []);
});

test('sharing: the owner shares as sitter (default role, any letter case); a second share is refused', async () => {
    const res = await share(owner, dogId, users.sitter.email.toUpperCase());   // role left out = sitter
    assert.equal(res.status, 201);
    assert.equal(res.json.share.userId, users.sitter.id);
    assert.equal(res.json.share.role, 'sitter');

    // Same person again, even with another role: 409 (remove the sitter first to change the role).
    assert.equal((await share(owner, dogId, users.sitter.email, 'sitter')).status, 409);
    assert.equal((await share(owner, dogId, users.sitter.email, 'coowner')).status, 409);

    const list = await owner.get(`/api/dogs/${dogId}/shares`);
    assert.equal(list.status, 200);
    assert.equal(list.json.owner.userId, users.owner.id);
    assert.equal(list.json.youAreOwner, true);
    assert.deepEqual(list.json.shares.map((s) => [s.userId, s.role]), [[users.sitter.id, 'sitter']]);
});

test('sharing: the dog appears in the sitter\'s list with role sitter; the owner keeps role owner', async () => {
    assert.deepEqual((await sitter.get('/api/dogs')).json.dogs, [{ id: dogId, name: 'Rex', role: 'sitter' }]);
    assert.deepEqual((await owner.get('/api/dogs')).json.dogs, [{ id: dogId, name: 'Rex', role: 'owner' }]);
    assert.deepEqual((await stranger.get('/api/dogs')).json.dogs, []);
});

test('sharing: a sitter can view the plan, checklist and journal (and export)', async () => {
    const program = await sitter.get(`/api/dogs/${dogId}/program`);
    assert.equal(program.status, 200);
    assert.equal(program.json.dog.role, 'sitter');
    assert.equal((await owner.get(`/api/dogs/${dogId}/program`)).json.dog.role, 'owner');

    const checklist = await sitter.get(`/api/dogs/${dogId}/checklist`);
    assert.equal(checklist.status, 200);
    assert.equal(checklist.json.dog.role, 'sitter');

    const journal = await sitter.get(`/api/dogs/${dogId}/journal?period=week`);
    assert.equal(journal.status, 200);
    assert.equal(journal.json.dog.role, 'sitter');
    assert.equal((await sitter.get(`/api/dogs/${dogId}/journal/export?period=week`)).status, 200);
});

test('sharing: a sitter can tick the daily checklist, and the owner sees it', async () => {
    const before = await sitter.get(`/api/dogs/${dogId}/checklist`);
    const save = await sitter.post(`/api/dogs/${dogId}/checklist`, {
        activities: before.json.activities.map((a, i) => ({ id: a.id, completed: i === 0 })),
        training: before.json.training.map((t) => ({ id: t.id, completed: false })),
        feedings: [true, false, false, false, false],
        medications: [],
    });
    assert.equal(save.status, 200);

    const seen = await owner.get(`/api/dogs/${dogId}/checklist`);
    assert.equal(seen.json.activities[0].completed, true);
    assert.equal(seen.json.feedings[0].completed, true);
});

test('sharing: a sitter cannot read the edit form, edit the dog, or share it on', async () => {
    assert.equal((await sitter.get(`/api/dogs/${dogId}/profile`)).status, 404);
    assert.equal((await sitter.put(`/api/dogs/${dogId}`, { ...dogBody(), activityLevel: 3 })).status, 404);
    assert.equal(await activityLevelOf(dogId), 2, 'the dog was not changed');
    assert.equal((await sitter.get(`/api/dogs/${dogId}/shares`)).status, 404);
    assert.equal((await share(sitter, dogId, users.stranger.email, 'coowner')).status, 404);
    assert.equal((await sitter.delete(`/api/dogs/${dogId}/shares/${users.sitter.id}`)).status, 404);
});
const activityLevelOf = async (id) =>
    (await pool.query('SELECT dog_activitylevel FROM public.dogs WHERE dog_id = $1', [id])).rows[0].dog_activitylevel;

test('sharing: a stranger still cannot use the dog', async () => {
    assert.equal((await stranger.get(`/api/dogs/${dogId}/program`)).status, 404);
    assert.equal((await stranger.get(`/api/dogs/${dogId}/checklist`)).status, 404);
    assert.equal((await stranger.post(`/api/dogs/${dogId}/checklist`, {
        activities: [], training: [], feedings: [false, false, false, false, false], medications: [],
    })).status, 404);
});

test('co-owner: the owner can add a co-owner, who then has the owner\'s rights', async () => {
    const res = await share(owner, dogId, users.coowner.email, 'coowner');
    assert.equal(res.status, 201);
    assert.equal(res.json.share.role, 'coowner');
    assert.deepEqual((await coowner.get('/api/dogs')).json.dogs, [{ id: dogId, name: 'Rex', role: 'coowner' }]);
    assert.equal((await coowner.get(`/api/dogs/${dogId}/program`)).json.dog.role, 'coowner');

    // Can read the edit form and edit the dog.
    assert.equal((await coowner.get(`/api/dogs/${dogId}/profile`)).status, 200);
    // (A dog's name can't be changed through the edit route, so the test changes the activity level.)
    assert.equal((await coowner.put(`/api/dogs/${dogId}`, { ...dogBody(), activityLevel: 3 })).status, 200);
    assert.equal(await activityLevelOf(dogId), 3);
    assert.equal((await owner.put(`/api/dogs/${dogId}`, dogBody())).status, 200);
    assert.equal(await activityLevelOf(dogId), 2);

    // Can see who the dog is shared with, and knows they are not the owner.
    const list = await coowner.get(`/api/dogs/${dogId}/shares`);
    assert.equal(list.status, 200);
    assert.equal(list.json.youAreOwner, false);
    assert.equal(list.json.owner.userId, users.owner.id);
    assert.deepEqual(list.json.shares.map((s) => s.role).sort(), ['coowner', 'sitter']);
});

test('co-owner: can share the dog and remove sitters, but not add the owner or themselves', async () => {
    assert.equal((await share(coowner, dogId, users.owner.email, 'coowner')).status, 400);   // the owner
    assert.equal((await share(coowner, dogId, users.coowner.email, 'sitter')).status, 400);  // themselves

    assert.equal((await share(coowner, dogId, users.stranger.email, 'sitter')).status, 201);
    assert.deepEqual((await stranger.get('/api/dogs')).json.dogs, [{ id: dogId, name: 'Rex', role: 'sitter' }]);
    assert.equal((await coowner.delete(`/api/dogs/${dogId}/shares/${users.stranger.id}`)).status, 200);
    assert.deepEqual((await stranger.get('/api/dogs')).json.dogs, []);
});

test('ownership: nobody can remove an owner or co-owner (403), and nothing changes', async () => {
    // owner -> co-owner, co-owner -> owner (the owner has no dogaccess row), co-owner -> themselves
    assert.equal((await owner.delete(`/api/dogs/${dogId}/shares/${users.coowner.id}`)).status, 403);
    assert.equal((await coowner.delete(`/api/dogs/${dogId}/shares/${users.owner.id}`)).status, 403);
    assert.equal((await coowner.delete(`/api/dogs/${dogId}/shares/${users.coowner.id}`)).status, 403);
    // A user who has no share at all is 404, and a sitter can't remove anyone (see above).
    assert.equal((await owner.delete(`/api/dogs/${dogId}/shares/${users.stranger.id}`)).status, 404);
    assert.equal((await owner.delete(`/api/dogs/${dogId}/shares/abc`)).status, 400);

    assert.equal(await ownerOf(dogId), users.owner.id);
    assert.deepEqual((await accessRows(dogId)).map((r) => r.role).sort(), ['coowner', 'sitter']);
    assert.equal((await coowner.get(`/api/dogs/${dogId}/profile`)).status, 200);
});

test('leave: a sitter can give up their own access; a stranger gets 404', async () => {
    assert.equal((await stranger.post(`/api/dogs/${dogId}/leave`)).status, 404);
    assert.equal((await sitter.post(`/api/dogs/${dogId}/leave`)).status, 200);
    assert.deepEqual((await sitter.get('/api/dogs')).json.dogs, []);
    assert.equal((await sitter.get(`/api/dogs/${dogId}/program`)).status, 404);
    assert.equal((await sitter.post(`/api/dogs/${dogId}/leave`)).status, 404);
});

test('leave: a sole owner cannot give up the dog (409); the dog stays as it was', async () => {
    const soloDog = await createDog(stranger, 'Solo');
    const res = await stranger.post(`/api/dogs/${soloDog}/leave`);
    assert.equal(res.status, 409);
    assert.ok(res.json.error);
    assert.equal(await ownerOf(soloDog), users.stranger.id);
    assert.equal((await stranger.get(`/api/dogs/${soloDog}/program`)).status, 200);

    // A sitter alone does not count as another owner.
    assert.equal((await share(stranger, soloDog, users.sitter.email, 'sitter')).status, 201);
    assert.equal((await stranger.post(`/api/dogs/${soloDog}/leave`)).status, 409);
    assert.equal(await ownerOf(soloDog), users.stranger.id);
});

test('leave: the owner can give up the dog when there is a co-owner, who becomes the owner', async () => {
    assert.equal((await owner.post(`/api/dogs/${dogId}/leave`)).status, 200);

    assert.equal(await ownerOf(dogId), users.coowner.id);
    assert.deepEqual(await accessRows(dogId), [], 'the new owner has no access row any more');
    assert.deepEqual((await coowner.get('/api/dogs')).json.dogs, [{ id: dogId, name: 'Rex', role: 'owner' }]);
    // The former owner has no access at all now.
    assert.deepEqual((await owner.get('/api/dogs')).json.dogs, []);
    assert.equal((await owner.get(`/api/dogs/${dogId}/program`)).status, 404);
    assert.equal((await owner.get(`/api/dogs/${dogId}/profile`)).status, 404);
    // And the new (only) owner can no longer leave.
    assert.equal((await coowner.post(`/api/dogs/${dogId}/leave`)).status, 409);
});

test('leave: a co-owner can give up their ownership; the owner stays', async () => {
    // coowner (now the owner) adds the former owner back as co-owner, who then leaves again.
    assert.equal((await share(coowner, dogId, users.owner.email, 'coowner')).status, 201);
    assert.equal((await owner.post(`/api/dogs/${dogId}/leave`)).status, 200);
    assert.equal(await ownerOf(dogId), users.coowner.id);
    assert.deepEqual(await accessRows(dogId), []);
});

// Deleting an account must not leave a dog without an owner: the dog goes to its oldest co-owner.
// Dogs without a co-owner are still deleted with their owner (tests/api/delete-account.test.js).
test('account deletion: a dog with a co-owner is handed over; one without is deleted', async () => {
    const a = await signUp('a');
    const b = await signUp('b');
    const c = await signUp('c');
    const handedDog = await createDog(a, 'Handed');
    const aloneDog = await createDog(a, 'Alone');
    assert.equal((await share(a, handedDog, users.b.email, 'coowner')).status, 201);
    assert.equal((await share(a, handedDog, users.c.email, 'coowner')).status, 201);

    assert.equal((await pool.query('CALL public.erase_user($1, NULL)', [users.a.id])).rows[0].p_erased, true);

    assert.equal(await ownerOf(handedDog), users.b.id, 'the oldest co-owner becomes the owner');
    assert.deepEqual(await accessRows(handedDog), [{ id: users.c.id, role: 'coowner' }]);
    assert.equal(await ownerOf(aloneDog), undefined, 'a dog with no co-owner is deleted with its owner');
    assert.deepEqual((await b.get('/api/dogs')).json.dogs, [{ id: handedDog, name: 'Handed', role: 'owner' }]);
    assert.deepEqual((await c.get('/api/dogs')).json.dogs, [{ id: handedDog, name: 'Handed', role: 'coowner' }]);
});

test('account deletion: deleting a co-owner or sitter removes their access but keeps the dog', async () => {
    const d = await signUp('d');
    const e = await signUp('e');
    const f = await signUp('f');
    const dog = await createDog(d, 'Kept');
    assert.equal((await share(d, dog, users.e.email, 'coowner')).status, 201);
    assert.equal((await share(d, dog, users.f.email, 'sitter')).status, 201);

    await pool.query('CALL public.erase_user($1, NULL)', [users.e.id]);
    await pool.query('CALL public.erase_user($1, NULL)', [users.f.id]);

    assert.deepEqual(await accessRows(dog), []);
    assert.equal(await ownerOf(dog), users.d.id);
    assert.equal((await d.get(`/api/dogs/${dog}/program`)).status, 200);
    assert.equal((await e.get('/api/me')).status, 401);
    assert.equal((await f.get('/api/me')).status, 401);
});

test('account deletion: reapply_erasures also hands the dog over', async () => {
    const g = await signUp('g');
    const h = await signUp('h');
    const dog = await createDog(g, 'Restored');
    assert.equal((await share(g, dog, users.h.email, 'coowner')).status, 201);

    // Simulates "restore a backup, then re-delete users erased since": the id is in erasurerequest
    // while the user still exists.
    await pool.query('INSERT INTO public.erasurerequest (ers_userid) VALUES ($1)', [users.g.id]);
    await pool.query('SELECT public.reapply_erasures()');

    assert.equal(await ownerOf(dog), users.h.id);
    assert.deepEqual((await h.get('/api/dogs')).json.dogs, [{ id: dog, name: 'Restored', role: 'owner' }]);
});
