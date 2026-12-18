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

test('seeded Roy and Eti passwords verify with the app password check', async () => {
    const { verifyPassword } = require('../../backend/passwordService');
    const seedPath = path.join(__dirname, '..', '..', 'database_backup.sql');
    const seed = fs.readFileSync(seedPath, 'utf8');

    // Demo credentials (mock): roy@gmail.com / R123456!, eti@gmail.com / E123456!
    for (const [email, password] of [['roy@gmail.com', 'R123456!'], ['eti@gmail.com', 'E123456!']]) {
        const row = seed.split('\n').find(line => line.includes(`'${email}'`) && line.startsWith('INSERT INTO public.users'));
        const [, hash, salt] = row.match(/'([0-9a-f]{128})', '([0-9a-f]{32})'\);$/);
        assert.equal(await verifyPassword(password, hash, salt), true, email);
        assert.equal(await verifyPassword(`${password}x`, hash, salt), false, email);
    }
});
