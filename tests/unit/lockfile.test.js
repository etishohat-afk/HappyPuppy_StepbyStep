// Guards against internal/private registry URLs in package-lock.json,
// which break installs on Render (e.g. npm.apple.com is unreachable there).
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

test('package-lock.json only resolves packages from the public npm registry', () => {
  const lock = JSON.parse(fs.readFileSync(path.join(__dirname, '../../package-lock.json'), 'utf8'));
  const bad = Object.entries(lock.packages)
    .filter(([, p]) => p.resolved && !p.resolved.startsWith('https://registry.npmjs.org/'))
    .map(([name, p]) => `${name} -> ${p.resolved}`);
  assert.deepStrictEqual(bad, []);
});
