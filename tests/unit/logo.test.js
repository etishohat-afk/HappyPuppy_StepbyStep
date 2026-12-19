'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('application headers use the logo image without duplicate text', () => {
    const root = path.join(__dirname, '..', '..');
    const pages = ['app.html', 'checklist.html', 'index.html', 'journal.html', 'reminders.html', 'reset-password.html'];

    for (const page of pages) {
        const html = fs.readFileSync(path.join(root, page), 'utf8');
        const brand = html.match(/<a class="brand"[\s\S]*?<\/a>/u)?.[0];

        assert.ok(brand, `${page} should contain a .brand link`);
        assert.match(brand, /(?:src=["']\/?logo\.png["'])/u, `${page} should use logo.png`);
        assert.doesNotMatch(brand, />happy puppy</iu, `${page} should not contain separate brand text`);
    }
});
