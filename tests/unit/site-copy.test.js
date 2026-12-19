'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('landing copy, reminder days, and activity reminder text match the requested wording', () => {
    const root = path.join(__dirname, '..', '..');
    const landing = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const reminders = fs.readFileSync(path.join(root, 'reminders.html'), 'utf8');
    const seed = fs.readFileSync(path.join(root, 'database_backup.sql'), 'utf8');
    const dayChoices = [...reminders.matchAll(/name="days" value="(\d+)"><span>([^<]+)<\/span>/gu)]
        .map(([, value, label]) => [Number(value), label]);

    assert.match(landing, /יותר כישכושים\.<br><span>פחות דאגות\.<\/span>/u);
    assert.doesNotMatch(landing, /חיים שמחים יותר, כישכוש אחד בכל פעם|החבר שלכם לטיפול בכלב|המון אהבה|טיפול טוב יותר/u);
    assert.deepEqual(dayChoices, [
        [7, 'יום ראשון'], [1, 'יום שני'], [2, 'יום שלישי'], [3, 'יום רביעי'],
        [4, 'יום חמישי'], [5, 'יום שישי'], [6, 'שבת'],
    ]);
    assert.match(seed, /'<שם הכלב> רוצה לצאת לטיול'/u);
});
