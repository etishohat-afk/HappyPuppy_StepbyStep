'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, createClient, newUser, pool } = require('./helpers');

let server;
let owner;
let sitter;
let dogId;
let activityId;
let catalog;

const localDateTime = (date) => {
    const pad = (value) => String(value).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
        `T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

test.before(async () => {
    server = await startServer();
    const ownerUser = newUser();
    owner = createClient(server.base);
    assert.equal((await owner.post('/api/signup', ownerUser)).status, 201);
    sitter = createClient(server.base);
    const sitterUser = newUser();
    assert.equal((await sitter.post('/api/signup', sitterUser)).status, 201);

    const breedId = (await owner.get('/api/dogs/params')).json.breeds[0].id;
    const dog = await owner.post('/api/dogs', {
        name: 'Rex', typeId: breedId, weight: '12.5', birthdate: '2024-01-15',
        activityLevel: 2, isMale: true, isFirst: true, isSpayed: false, hasSpecialNeeds: false,
    });
    assert.equal(dog.status, 201);
    dogId = dog.json.dogId;
    const checklist = await owner.get(`/api/dogs/${dogId}/checklist`);
    activityId = checklist.json.activities[0].id;
    const ownerShare = await owner.post(`/api/dogs/${dogId}/shares`, {
        email: sitterUser.email,
        role: 'sitter',
    });
    assert.equal(ownerShare.status, 201);
    catalog = (await owner.get(`/api/dogs/${dogId}/reminders`)).json.catalog;
});

test.after(async () => { await server.close(); });

test('reminders: the catalogue is available to shared users and includes dog-specific copy', async () => {
    // A new dog has no reminders (only the seeded demo dog does), so create one to check the copy.
    const vetReminderId = catalog.find((item) => item.name === 'וטרינר').id;
    const created = await owner.post(`/api/dogs/${dogId}/reminders`, {
        reminderId: vetReminderId,
        recurring: false,
        onceAt: localDateTime(new Date(Date.now() + 26 * 60 * 60 * 1000)),
    });
    assert.equal(created.status, 201);

    const response = await sitter.get(`/api/dogs/${dogId}/reminders`);
    assert.equal(response.status, 200);
    assert.deepEqual(response.json.catalog.map((item) => item.name),
        ['האכלה', 'פעילות', 'אילוף', 'תרופה', 'וטרינר']);
    assert.ok(response.json.reminders.some((item) => item.message.includes('Rex')));
    assert.equal((await owner.delete(`/api/dogs/${dogId}/reminders/${created.json.id}`)).status, 200);
    assert.equal(response.json.dog.role, 'sitter');
    assert.equal((await createClient(server.base).get(`/api/dogs/${dogId}/reminders`)).status, 401);
    assert.equal((await owner.get('/api/dogs/invalid/reminders')).status, 400);
    assert.equal((await owner.get('/app/reminders')).status, 200);
});

test('reminders: recurring activity reminders persist without a user id and sync completion to the dog', async () => {
    const now = new Date();
    const weekday = now.getDay() === 0 ? 7 : now.getDay();
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const activityReminderId = catalog.find((item) => item.name === 'פעילות').id;
    const saved = await owner.post(`/api/dogs/${dogId}/reminders`, {
        reminderId: activityReminderId,
        recurring: true,
        days: [weekday],
        times: [time],
        targetId: activityId,
    });
    assert.equal(saved.status, 201);

    const shared = await sitter.get(`/api/dogs/${dogId}/reminders`);
    const reminder = shared.json.reminders.find((item) => item.id === saved.json.id);
    assert.equal(reminder.name, 'פעילות');
    assert.equal(reminder.dailyActivityId, activityId);
    assert.deepEqual(reminder.days, [weekday]);
    assert.equal(reminder.times[0].slice(0, 5), time);

    const occurrence = localDateTime(now);
    const notDone = await owner.post(
        `/api/dogs/${dogId}/reminders/${saved.json.id}/response`, { occurrence });
    assert.equal(notDone.status, 200);
    const ownerView = await owner.get(`/api/dogs/${dogId}/reminders`);
    const ownerReminder = ownerView.json.reminders.find((item) => item.id === saved.json.id);
    assert.deepEqual(ownerReminder.responses, [
        { occurrence, respondedByYou: true, allResponded: false },
    ]);
    const sitterView = await sitter.get(`/api/dogs/${dogId}/reminders`);
    const sitterReminder = sitterView.json.reminders.find((item) => item.id === saved.json.id);
    assert.deepEqual(sitterReminder.responses, [
        { occurrence, respondedByYou: false, allResponded: false },
    ]);
    assert.equal(sitterReminder.lastCompletedAt, null);
    assert.equal((await pool.query(
        `SELECT count(*)::integer AS count FROM public.dogactivitylog
          WHERE actlog_dogid = $1 AND actlog_dailyid = $2 AND actlog_date::date = current_date`,
        [dogId, activityId]
    )).rows[0].count, 0, 'not done records no dog activity');

    const complete = await sitter.post(
        `/api/dogs/${dogId}/reminders/${saved.json.id}/complete`, { occurrence });
    assert.equal(complete.status, 200);
    assert.equal(complete.json.ok, true);

    const checklist = await owner.get(`/api/dogs/${dogId}/checklist`);
    assert.equal(checklist.json.activities.find((item) => item.id === activityId).completed, true);
    const updatedProgram = await owner.get(`/api/dogs/${dogId}/program`);
    assert.ok(Number.isFinite(Date.parse(updatedProgram.json.lastUpdated)));
    const duplicate = await owner.post(
        `/api/dogs/${dogId}/reminders/${saved.json.id}/complete`, { occurrence });
    assert.equal(duplicate.status, 200);
    assert.equal(duplicate.json.alreadyCompleted, true);
    const completedOwnerView = await owner.get(`/api/dogs/${dogId}/reminders`);
    assert.deepEqual(
        completedOwnerView.json.reminders.find((item) => item.id === saved.json.id).responses,
        [{ occurrence, respondedByYou: true, allResponded: true }]
    );
    const logCount = await pool.query(
        `SELECT count(*)::integer AS count FROM public.dogactivitylog
          WHERE actlog_dogid = $1 AND actlog_dailyid = $2 AND actlog_date::date = current_date`,
        [dogId, activityId]);
    assert.equal(logCount.rows[0].count, 1);
    assert.equal((await owner.delete(`/api/dogs/${dogId}/reminders/${saved.json.id}`)).status, 200);
});

test('reminders: one-time reminders require a future local date and time', async () => {
    const vetReminderId = catalog.find((item) => item.name === 'וטרינר').id;
    const future = new Date(Date.now() + 26 * 60 * 60 * 1000);
    const saved = await owner.post(`/api/dogs/${dogId}/reminders`, {
        reminderId: vetReminderId,
        recurring: false,
        onceAt: localDateTime(future),
    });
    assert.equal(saved.status, 201);
    assert.equal((await owner.delete(`/api/dogs/${dogId}/reminders/${saved.json.id}`)).status, 200);

    const past = new Date();
    past.setDate(past.getDate() - 2);
    past.setHours(12, 0, 0, 0);
    const rejected = await owner.post(`/api/dogs/${dogId}/reminders`, {
        reminderId: vetReminderId,
        recurring: false,
        onceAt: localDateTime(past),
    });
    assert.equal(rejected.status, 400);
});

test('reminders: invalid schedules and targets are rejected', async () => {
    const activityReminderId = catalog.find((item) => item.name === 'פעילות').id;
    assert.equal((await owner.post(`/api/dogs/${dogId}/reminders`, {
        reminderId: activityReminderId, recurring: true, days: [], times: ['09:00'], targetId: activityId,
    })).status, 400);
    assert.equal((await owner.post(`/api/dogs/${dogId}/reminders`, {
        reminderId: activityReminderId, recurring: true, days: [1], times: ['25:00'], targetId: activityId,
    })).status, 400);
    assert.equal((await owner.post(`/api/dogs/${dogId}/reminders`, {
        reminderId: activityReminderId, recurring: true, days: [1], times: ['09:00'], targetId: 2147483647,
    })).status, 400);
    assert.equal((await sitter.delete(`/api/dogs/${dogId}/reminders/2147483647`)).status, 404);
});
