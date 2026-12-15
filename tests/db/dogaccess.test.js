'use strict';

// DATABASE TESTS: dog sharing (table public.dogaccess and function public.hand_over_dogs).
// The API tests (tests/api/dog-sharing.test.js) cover the rules through the backend. These check
// the database itself: the constraints reject bad data even if the backend has a bug, rows
// disappear with their dog or user, and hand_over_dogs gives a dog to its oldest co-owner.
// Needs TEST_DATABASE_URL. `npm run test:db` resets the database from database_backup.sql first.
const crypto = require('crypto');
const test = require('node:test');
const assert = require('node:assert/strict');
const { Pool } = require('pg');
const { getTestDatabaseUrl } = require('../helpers/env');

const pool = new Pool({ connectionString: getTestDatabaseUrl() });
const createdUsers = [];
test.after(async () => {
    // Deleting the users also deletes their dogs and shares (ON DELETE CASCADE).
    if (createdUsers.length) {
        await pool.query('DELETE FROM public.users WHERE user_id = ANY($1::int[])', [createdUsers]);
    }
    await pool.end();
});

async function newUserId() {
    const n = String(crypto.randomInt(0, 1e8)).padStart(8, '0');
    const { rows } = await pool.query(
        `INSERT INTO public.users (user_name, user_phone, user_email)
         VALUES ($1, $2, $3) RETURNING user_id`,
        [`dbtest${n}`, `05${n}`, `dbtest${n}@example.com`]);
    createdUsers.push(rows[0].user_id);
    return rows[0].user_id;
}

async function newDogId(ownerId, name = 'DbDog') {
    const { rows } = await pool.query(
        `INSERT INTO public.dogs
            (dog_owner, dog_name, dog_type, dog_weight, dog_birthdate, dog_isfirst, dog_isspecialneeds,
             dog_isactive, dog_activitylevel, dog_ismale, dog_isspayed)
         VALUES ($1, $2, (SELECT min(doprm_id) FROM public.dogsparams), 10, '2024-01-15', 0, 0, 1, 2, 1, 0)
         RETURNING dog_id`,
        [ownerId, name]);
    return rows[0].dog_id;
}

const addAccess = (dogId, userId, role) => pool.query(
    'INSERT INTO public.dogaccess (dogacc_dogid, dogacc_userid, dogacc_role) VALUES ($1, $2, $3)',
    [dogId, userId, role]);
const accessOf = async (dogId) => (await pool.query(
    'SELECT dogacc_userid AS id, dogacc_role AS role FROM public.dogaccess WHERE dogacc_dogid = $1 ORDER BY dogacc_id',
    [dogId])).rows;
const ownerOf = async (dogId) => (await pool.query(
    'SELECT dog_owner FROM public.dogs WHERE dog_id = $1', [dogId])).rows[0]?.dog_owner;

test('dogaccess: only the roles coowner and sitter are allowed', async () => {
    const owner = await newUserId();
    const other = await newUserId();
    const dog = await newDogId(owner);
    await addAccess(dog, other, 'sitter');                      // allowed
    await pool.query('DELETE FROM public.dogaccess WHERE dogacc_dogid = $1', [dog]);
    await addAccess(dog, other, 'coowner');                     // allowed
    await pool.query('DELETE FROM public.dogaccess WHERE dogacc_dogid = $1', [dog]);
    for (const role of ['owner', 'admin', '']) {
        await assert.rejects(addAccess(dog, other, role), /dogaccess_dogacc_role_check/, `role "${role}"`);
    }
});

test('dogaccess: a user can have a dog shared with them only once', async () => {
    const owner = await newUserId();
    const other = await newUserId();
    const dog = await newDogId(owner);
    await addAccess(dog, other, 'sitter');
    await assert.rejects(addAccess(dog, other, 'coowner'), /dogaccess_dog_user_key|unique|duplicate/i);
    assert.deepEqual(await accessOf(dog), [{ id: other, role: 'sitter' }]);
});

test('dogaccess: rows must point to a real dog and a real user', async () => {
    const owner = await newUserId();
    const dog = await newDogId(owner);
    await assert.rejects(addAccess(dog, 2147483000, 'sitter'), /foreign key|dogaccess_dogacc_userid_fkey/i);
    await assert.rejects(addAccess(2147483000, owner, 'sitter'), /foreign key|dogaccess_dogacc_dogid_fkey/i);
});

test('dogaccess: rows are deleted with their dog or their user, and the dog stays when a user goes', async () => {
    const owner = await newUserId();
    const sitter = await newUserId();
    const coowner = await newUserId();
    const dog = await newDogId(owner);
    await addAccess(dog, sitter, 'sitter');
    await addAccess(dog, coowner, 'coowner');

    await pool.query('DELETE FROM public.users WHERE user_id = $1', [sitter]);
    assert.deepEqual(await accessOf(dog), [{ id: coowner, role: 'coowner' }]);
    assert.equal(await ownerOf(dog), owner, 'the dog stays when a shared user is deleted');

    await pool.query('DELETE FROM public.dogs WHERE dog_id = $1', [dog]);
    assert.deepEqual(await accessOf(dog), []);
});

// hand_over_dogs(user): every dog the user owns that has a co-owner goes to its OLDEST co-owner,
// who no longer needs an access row. Other co-owners, sitters and dogs without a co-owner are
// untouched. It does not delete the user (erase_user does that afterwards).
test('hand_over_dogs: gives each dog to its oldest co-owner and leaves everything else alone', async () => {
    const owner = await newUserId();
    const first = await newUserId();
    const second = await newUserId();
    const sitter = await newUserId();
    const handedDog = await newDogId(owner, 'Handed');
    const soloDog = await newDogId(owner, 'Solo');
    const sitterOnlyDog = await newDogId(owner, 'SitterOnly');
    await addAccess(handedDog, sitter, 'sitter');
    await addAccess(handedDog, first, 'coowner');               // added first = oldest
    await addAccess(handedDog, second, 'coowner');
    await addAccess(sitterOnlyDog, sitter, 'sitter');

    await pool.query('SELECT public.hand_over_dogs($1)', [owner]);

    assert.equal(await ownerOf(handedDog), first);
    assert.deepEqual(await accessOf(handedDog), [
        { id: sitter, role: 'sitter' }, { id: second, role: 'coowner' },
    ]);
    // No co-owner: the dog still belongs to the user (it is deleted later together with the user).
    assert.equal(await ownerOf(soloDog), owner);
    assert.equal(await ownerOf(sitterOnlyDog), owner, 'a sitter does not take over a dog');
    assert.deepEqual(await accessOf(sitterOnlyDog), [{ id: sitter, role: 'sitter' }]);

    // Safe to run again: nothing left to hand over for the dogs that already changed owner.
    await pool.query('SELECT public.hand_over_dogs($1)', [owner]);
    assert.equal(await ownerOf(handedDog), first);
});
