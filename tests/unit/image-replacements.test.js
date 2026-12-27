'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');

test('AI launcher uses Dog_AI.png', () => {
    const html = fs.readFileSync(path.join(root, 'app.html'), 'utf8');
    assert.match(html, /ai-launcher-mark[\s\S]*?src="Dog_AI\.png"/u);
    assert.doesNotMatch(html, /AI_dog\.jpg/u);
});

test('reminder notifications map each type to its own image', () => {
    const js = fs.readFileSync(path.join(root, 'reminder-notifications.js'), 'utf8');
    const expected = {
        'האכלה': 'Dog_Food.png',
        'פעילות': 'Dog_Active.png',
        'אילוף': 'Dog_Training.png',
        'תרופה': 'Dog_Medication.png',
        'וטרינר': 'Dog_Vet.png',
    };
    for (const [type, file] of Object.entries(expected)) {
        assert.ok(js.includes(file), `reminder-notifications.js should reference ${file} for ${type}`);
    }
    assert.match(js, /image\.src\s*=\s*reminderImages/u,
        'image src should be set from the reminderImages map before showing the dialog');
});

test('server static file allowlist includes all new images', () => {
    const server = fs.readFileSync(path.join(root, 'backend', 'server.js'), 'utf8');
    for (const img of ['Dog_AI.png', 'Dog_Food.png', 'Dog_Active.png', 'Dog_Training.png', 'Dog_Medication.png', 'Dog_Vet.png', 'App_Reg.png', 'App_Login.png', 'Reg_End.png']) {
        assert.ok(server.includes(`'${img}'`), `server.js static allowlist should include ${img}`);
    }
});

test('home page uses separate signup and login images and includes the registration-complete image', () => {
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    assert.match(html, /<article class="choice-card">[\s\S]*?src="App_Reg\.png"[\s\S]*?data-auth="signup"/u);
    assert.match(html, /<article class="choice-card returning-owner">[\s\S]*?src="App_Login\.png"[\s\S]*?data-auth="signin"/u);
    assert.match(html, /class="registration-complete-dialog"[\s\S]*?src="Reg_End\.png"/u);
});

test('index page footer is pushed to the bottom via CSS', () => {
    const css = fs.readFileSync(path.join(root, 'index.css'), 'utf8');
    assert.match(css, /body:not\(\.app-layout\).*\.page-shell[\s\S]*?flex-direction:\s*column/u,
        'page-shell on the landing page should be a flex column');
    assert.match(css, /body:not\(\.app-layout\).*\.site-footer[\s\S]*?margin-top:\s*auto/u,
        'site-footer on the landing page should have margin-top: auto');
});

test('site-wide typography uses the Fredoka font', () => {
    const css = fs.readFileSync(path.join(root, 'index.css'), 'utf8');
    assert.match(css, /fonts\.googleapis\.com\/css2\?family=Fredoka/u);
    assert.match(css, /font-family:\s*"Fredoka"/u);
    assert.doesNotMatch(css, /family=Heebo|font-family:\s*"Heebo"/u);
});
