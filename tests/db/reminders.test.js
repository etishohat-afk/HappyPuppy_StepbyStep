'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { Pool } = require('pg');
const { getTestDatabaseUrl } = require('../helpers/env');

const pool = new Pool({ connectionString: getTestDatabaseUrl() });
test.after(async () => { await pool.end(); });

test('reminders: seeded catalogue and dog reminders have the required fields and relationships', async () => {
    const catalogue = await pool.query(
        'SELECT reminder_name, reminder_description FROM public.reminders ORDER BY reminder_id'
    );
    assert.deepEqual(catalogue.rows.map((row) => row.reminder_name),
        ['האכלה', 'פעילות', 'אילוף', 'תרופה', 'וטרינר']);
    assert.deepEqual(Object.fromEntries(catalogue.rows.map((row) =>
        [row.reminder_name, row.reminder_description])), {
        האכלה: '<שם הכלב> מחכה למנת היום',
        פעילות: '<שם הכלב> רוצה לצאת לטיול',
        אילוף: 'הגיעה שעת הלימוד של <שם הכלב>',
        תרופה: 'שעת התרופה של <שם הכלב> הגיעה',
        וטרינר: 'זוהי תזכורת לתור לוטרינר של <שם הכלב>',
    });
    assert.ok((await pool.query('SELECT 1 FROM public.dogreminder LIMIT 1')).rowCount > 0);

    const columns = await pool.query(
        `SELECT table_name, column_name
           FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name IN ('reminders', 'dogreminder')`
    );
    const reminderColumns = new Set(columns.rows
        .filter((row) => row.table_name === 'reminders').map((row) => row.column_name));
    const dogReminderColumns = new Set(columns.rows
        .filter((row) => row.table_name === 'dogreminder').map((row) => row.column_name));
    for (const column of ['reminder_id', 'reminder_name', 'reminder_description']) {
        assert.ok(reminderColumns.has(column), `public.reminders needs ${column}`);
    }
    for (const column of [
        'dogreminder_id', 'dogreminder_dogid', 'dogreminder_isrecurring', 'dogreminder_days',
        'dogreminder_times', 'dogreminder_onceat', 'dogreminder_reminderid',
        'dogreminder_last_completed_at', 'dogreminder_feedingslot', 'dogreminder_dailyactivityid',
        'dogreminder_trainingid', 'dogreminder_medicationid',
    ]) {
        assert.ok(dogReminderColumns.has(column), `public.dogreminder needs ${column}`);
    }
    assert.equal(dogReminderColumns.has('user_id'), false);

    const foreignKeys = await pool.query(
        `SELECT conname, confdeltype
           FROM pg_constraint
          WHERE conrelid = 'public.dogreminder'::regclass AND contype = 'f'`
    );
    assert.deepEqual(Object.fromEntries(foreignKeys.rows.map((row) => [row.conname, row.confdeltype])), {
        dogreminder_dogid_fkey: 'c',
        dogreminder_reminderid_fkey: 'r',
        dogreminder_dailyactivityid_fkey: 'c',
        dogreminder_trainingid_fkey: 'c',
        dogreminder_medicationid_fkey: 'c',
    });
});

test('reminders: response records are shared by reminder occurrence and user', async () => {
    const responseTable = await pool.query(
        `SELECT column_name
           FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'dogreminderresponse'`
    );
    assert.deepEqual(responseTable.rows.map((row) => row.column_name).sort(), [
        'drr_dogreminderid', 'drr_occurrence', 'drr_response', 'drr_userid',
    ]);
    const constraints = await pool.query(
        `SELECT conname
           FROM pg_constraint
          WHERE conrelid = 'public.dogreminderresponse'::regclass
            AND contype IN ('p', 'f')`
    );
    assert.deepEqual(constraints.rows.map((row) => row.conname).sort(), [
        'dogreminderresponse_pkey',
        'dogreminderresponse_reminderid_fkey',
        'dogreminderresponse_userid_fkey',
    ]);
});

test('reminders: schedule and target constraints reject incomplete records', async () => {
    const reminderId = (await pool.query(
        "SELECT reminder_id FROM public.reminders WHERE reminder_name = 'וטרינר'"
    )).rows[0].reminder_id;
    await assert.rejects(
        pool.query(
            `INSERT INTO public.dogreminder
                (dogreminder_dogid, dogreminder_reminderid, dogreminder_isrecurring)
             VALUES (1, $1, true)`,
            [reminderId]),
        /dogreminder_schedule_check/
    );
    await assert.rejects(
        pool.query(
            `INSERT INTO public.dogreminder
                (dogreminder_dogid, dogreminder_reminderid, dogreminder_isrecurring,
                 dogreminder_days, dogreminder_times)
             VALUES (1, $1, true, ARRAY[8]::smallint[], ARRAY[time '09:00']::time[])`,
            [reminderId]),
        /dogreminder_days_check/
    );
    await assert.rejects(
        pool.query(
            `INSERT INTO public.dogreminder
                (dogreminder_dogid, dogreminder_reminderid, dogreminder_isrecurring,
                 dogreminder_onceat, dogreminder_feedingslot, dogreminder_dailyactivityid)
             VALUES (1, $1, false, current_timestamp, 1, 1)`,
            [reminderId]),
        /dogreminder_target_check/
    );
});
