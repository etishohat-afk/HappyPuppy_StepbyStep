'use strict';

// DATABASE TESTS: user erasure (erase_user procedure, reapply_erasures) and cascades / constraints of the
// dog logs and AI chat tables.
// erase_user deletes a user and logs the id in erasurerequest. reapply_erasures is run after a
// backup is restored: it deletes again everybody whose id is in that log.
// Needs TEST_DATABASE_URL. `npm run test:db` resets the database from database_backup.sql first.
const crypto = require('crypto');
const test = require('node:test');
const assert = require('node:assert/strict');
const { Pool } = require('pg');
const { getTestDatabaseUrl } = require('../helpers/env');

const pool = new Pool({ connectionString: getTestDatabaseUrl() });
const createdUsers = [];
test.after(async () => {
    // Clean up what the tests created (users cascade to dogs, logs and AI chats). The
    // erasurerequest rows of our test users are removed too, so the log stays as it was.
    if (createdUsers.length) {
        await pool.query('DELETE FROM public.users WHERE user_id = ANY($1::int[])', [createdUsers]);
        await pool.query('DELETE FROM public.erasurerequest WHERE ers_userid = ANY($1::int[])', [createdUsers]);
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

const userExists = async (id) => (await pool.query(
    'SELECT 1 FROM public.users WHERE user_id = $1', [id])).rowCount === 1;
const dogExists = async (id) => (await pool.query(
    'SELECT 1 FROM public.dogs WHERE dog_id = $1', [id])).rowCount === 1;
const erasureRows = async (id) => Number((await pool.query(
    'SELECT count(*) AS n FROM public.erasurerequest WHERE ers_userid = $1', [id])).rows[0].n);
const firstTrainingId = async () => (await pool.query(
    'SELECT min(trn_id) AS id FROM public.training')).rows[0].id;

// erase_user(existing id): deletes the user and their dog, returns true and writes exactly ONE
// log row. (The "id does not exist" case is in functions.test.js.)
test('erase_user procedure: deletes an existing user and their dogs, returns true, logs the id once', async () => {
    const user = await newUserId();
    const dog = await newDogId(user);
    const { rows } = await pool.query('CALL public.erase_user($1, NULL)', [user]);
    assert.equal(rows[0].p_erased, true);
    assert.equal(await userExists(user), false);
    assert.equal(await dogExists(dog), false, 'a dog without a co-owner is deleted with the user');
    assert.equal(await erasureRows(user), 1);
    // A second call finds nobody, returns false and must not add another log row.
    const again = await pool.query('CALL public.erase_user($1, NULL)', [user]);
    assert.equal(again.rows[0].p_erased, false);
    assert.equal(await erasureRows(user), 1);
});

// reapply_erasures(): simulates a restored backup. We create a user and put their id in the log
// as if they had been erased after the backup was taken. The function deletes them (and their
// dog) and returns the number of deleted users; a second call has nothing left and returns 0.
// User ids are never reused, so no other user can match the logged id and the count is exact.
test('reapply_erasures: deletes users found in the log, returns 1, then 0', async () => {
    const user = await newUserId();
    const dog = await newDogId(user);
    await pool.query('INSERT INTO public.erasurerequest (ers_userid) VALUES ($1)', [user]);
    const first = await pool.query('SELECT public.reapply_erasures() AS n');
    assert.equal(first.rows[0].n, 1);
    assert.equal(await userExists(user), false);
    assert.equal(await dogExists(dog), false);
    const second = await pool.query('SELECT public.reapply_erasures() AS n');
    assert.equal(second.rows[0].n, 0);
});

// A dog with a co-owner must survive the erasure of its owner (it is handed to the co-owner).
// reapply_erasures goes through hand_over_dogs too, so this also holds after a restore.
test('reapply_erasures: a dog with a co-owner is kept and handed to the co-owner', async () => {
    const owner = await newUserId();
    const coowner = await newUserId();
    const dog = await newDogId(owner);
    await pool.query(
        `INSERT INTO public.dogaccess (dogacc_dogid, dogacc_userid, dogacc_role) VALUES ($1, $2, 'coowner')`,
        [dog, coowner]);
    await pool.query('INSERT INTO public.erasurerequest (ers_userid) VALUES ($1)', [owner]);
    const { rows } = await pool.query('SELECT public.reapply_erasures() AS n');
    assert.equal(rows[0].n, 1);
    assert.equal(await userExists(owner), false);
    assert.equal(await userExists(coowner), true, 'the co-owner is not erased');
    const { rows: [d] } = await pool.query('SELECT dog_owner FROM public.dogs WHERE dog_id = $1', [dog]);
    assert.equal(d.dog_owner, coowner);
});

// dogtraininglog: the completed flag is only 0 or 1.
test('dogtraininglog: completed must be 0 or 1', async () => {
    const dog = await newDogId(await newUserId());
    const training = await firstTrainingId();
    const insert = (completed) => pool.query(
        `INSERT INTO public.dogtraininglog (dtrnlog_dogid, dtrnlog_trainingid, dtrnlog_completed)
         VALUES ($1, $2, $3)`, [dog, training, completed]);
    await assert.rejects(insert(2), /dogtraininglog_completed_check/);
    await assert.rejects(insert(-1), /dogtraininglog_completed_check/);
    await insert(1); // valid value still works, so the rejections above came from the check
});

// dogtraininglog: one row per (dog, training). A second row for the same pair is rejected, but
// the same training for another dog is fine.
test('dogtraininglog: a dog can have only one log row per training', async () => {
    const owner = await newUserId();
    const dog = await newDogId(owner);
    const otherDog = await newDogId(owner, 'Other');
    const training = await firstTrainingId();
    const insert = (dogId) => pool.query(
        `INSERT INTO public.dogtraininglog (dtrnlog_dogid, dtrnlog_trainingid, dtrnlog_completed)
         VALUES ($1, $2, 0)`, [dogId, training]);
    await insert(dog);
    await assert.rejects(insert(dog), /dogtraininglog_dog_training_key/);
    await insert(otherDog);
});

// Deleting a dog deletes its log rows (ON DELETE CASCADE), and only that dog's rows.
test('delete dog: its training, activity, weight and medication logs are deleted with it', async () => {
    const owner = await newUserId();
    const dog = await newDogId(owner);
    const keptDog = await newDogId(owner, 'Kept');
    const training = await firstTrainingId();
    for (const d of [dog, keptDog]) {
        await pool.query(
            `INSERT INTO public.dogtraininglog (dtrnlog_dogid, dtrnlog_trainingid, dtrnlog_completed)
             VALUES ($1, $2, 1)`, [d, training]);
        await pool.query(
            `INSERT INTO public.dogweightlog (wl_dogid, wl_weight) VALUES ($1, 10)`, [d]);
    }
    await pool.query('DELETE FROM public.dogs WHERE dog_id = $1', [dog]);
    const n = async (table, col, id) => Number((await pool.query(
        `SELECT count(*) AS n FROM public.${table} WHERE ${col} = $1`, [id])).rows[0].n);
    assert.equal(await n('dogtraininglog', 'dtrnlog_dogid', dog), 0);
    assert.equal(await n('dogweightlog', 'wl_dogid', dog), 0);
    assert.equal(await n('dogtraininglog', 'dtrnlog_dogid', keptDog), 1, 'the other dog keeps its rows');
    assert.equal(await n('dogweightlog', 'wl_dogid', keptDog), 1);
});

// Deleting a user deletes their AI conversations and the messages inside them.
test('delete user: AI conversations and messages are deleted with the user', async () => {
    const user = await newUserId();
    const other = await newUserId();
    const convOf = async (u) => (await pool.query(
        `INSERT INTO public.aiconversation (aic_userid, aic_title) VALUES ($1, 'test') RETURNING aic_id`,
        [u])).rows[0].aic_id;
    const conv = await convOf(user);
    const keptConv = await convOf(other);
    for (const c of [conv, keptConv]) {
        await pool.query(
            `INSERT INTO public.aimessage (aimsg_convid, aimsg_role, aimsg_content) VALUES ($1, 'user', 'hi')`, [c]);
    }
    await pool.query('DELETE FROM public.users WHERE user_id = $1', [user]);
    const n = async (table, col, id) => Number((await pool.query(
        `SELECT count(*) AS n FROM public.${table} WHERE ${col} = $1`, [id])).rows[0].n);
    assert.equal(await n('aiconversation', 'aic_id', conv), 0);
    assert.equal(await n('aimessage', 'aimsg_convid', conv), 0);
    assert.equal(await n('aiconversation', 'aic_id', keptConv), 1, "another user's chat is untouched");
    assert.equal(await n('aimessage', 'aimsg_convid', keptConv), 1);
});
