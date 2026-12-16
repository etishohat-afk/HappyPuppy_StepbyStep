'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('database seed uses the Shani persona consistently', () => {
    const seedPath = path.join(__dirname, '..', '..', 'database_backup.sql');
    const seed = fs.readFileSync(seedPath, 'utf8');

    assert.match(seed, /'שני'/u);
    assert.match(seed, /Shani@gmail\.com/i);
    assert.match(seed, /user_profile integer DEFAULT 2 NOT NULL,\s+user_person integer DEFAULT 3 NOT NULL/);
    assert.match(seed, /VALUES \('2', 'רועי', '0500000001', 'roy@gmail\.com', 2, 3,/u);
    assert.match(seed, /VALUES \('3', 'אתי', '0500000002', 'eti@gmail\.com', 2, 3,/u);
});
