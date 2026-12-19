'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('all site pages use the Happy Puppy palette', () => {
    const root = path.join(__dirname, '..', '..');
    const palette = {
        primary: '#D9748D',
        secondary: '#7A9E7A',
        accent: '#D0824B',
        'text-primary': '#734635',
        blush: '#EEA8A7',
        'pink-light': '#FBE8ED',
        'green-light': '#E5EFE3',
        cream: '#FAE8D1',
        background: '#FFFAF5',
        surface: '#FFFFFF',
        'primary-dark': '#B65370',
        'secondary-dark': '#537653',
    };
    const styles = [
        fs.readFileSync(path.join(root, 'index.css'), 'utf8'),
        fs.readFileSync(path.join(root, 'database_schema.html'), 'utf8'),
    ];

    for (const style of styles) {
        for (const [name, color] of Object.entries(palette)) {
            assert.match(style, new RegExp(`--${name}: ${color};`, 'u'), `missing --${name}`);
        }
    }

    const pages = ['app.html', 'checklist.html', 'index.html', 'journal.html', 'reminders.html', 'reset-password.html', 'database_schema.html'];
    for (const page of pages) {
        const html = fs.readFileSync(path.join(root, page), 'utf8');
        assert.match(html, /<meta name="theme-color" content="#FFFAF5">/u, `${page} theme-color is outdated`);
    }
});
