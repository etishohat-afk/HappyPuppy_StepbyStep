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
});
