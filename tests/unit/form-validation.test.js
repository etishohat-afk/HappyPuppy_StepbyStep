'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

// These tests verify the client-side validation regex patterns used in app.js, index.js and
// reset-password.js — the same patterns that drive inline Hebrew error messages on form fields.

const isValidEmail = (value) =>
    /^[^\s@]+@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,}|xn--[a-z0-9-]{2,})$/i.test(value);

const isValidPhone = (value) => /^05\d{8}$/.test(value);

const isValidWeight = (value) =>
    /^(0\.[0-9]{1,2}|[1-9][0-9]?(\.[0-9]{1,2})?)$/.test(String(value).trim());

const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;
const PASSWORD_SYMBOL_RE = /[\x21-\x2F\x3A-\x40\x5B-\x60\x7B-\x7E]/;
function getPasswordProblem(password) {
    if (password.length < MIN_PASSWORD_LENGTH) return `הסיסמה צריכה להכיל לפחות ${MIN_PASSWORD_LENGTH} תווים.`;
    if (password.length > MAX_PASSWORD_LENGTH) return `הסיסמה יכולה להכיל עד ${MAX_PASSWORD_LENGTH} תווים.`;
    if (!/[A-Za-z]/.test(password)) return "הסיסמה חייבת לכלול לפחות אות אחת באנגלית.";
    if (!/[0-9]/.test(password)) return "הסיסמה חייבת לכלול לפחות מספר אחד.";
    if (!PASSWORD_SYMBOL_RE.test(password)) return "הסיסמה חייבת לכלול לפחות סימן מיוחד אחד.";
    return "";
}

// Email validation
test('email: accepts standard address', () => assert.equal(isValidEmail('user@example.com'), true));
test('email: accepts co.il domain', () => assert.equal(isValidEmail('user@example.co.il'), true));
test('email: rejects missing @', () => assert.equal(isValidEmail('notanemail'), false));
test('email: rejects empty string', () => assert.equal(isValidEmail(''), false));
test('email: rejects single-part TLD (localhost)', () => assert.equal(isValidEmail('user@localhost'), false));
test('email: rejects missing domain part', () => assert.equal(isValidEmail('user@'), false));

// Phone validation
test('phone: accepts valid 05x number', () => assert.equal(isValidPhone('0501234567'), true));
test('phone: rejects too short', () => assert.equal(isValidPhone('050123456'), false));
test('phone: rejects too long', () => assert.equal(isValidPhone('05012345678'), false));
test('phone: rejects non-05 prefix', () => assert.equal(isValidPhone('0601234567'), false));
test('phone: rejects empty string', () => assert.equal(isValidPhone(''), false));

// Password validation
test('password: accepts valid password', () => assert.equal(getPasswordProblem('Abc123!@#'), ''));
test('password: rejects too short', () => assert.notEqual(getPasswordProblem('Ab1!'), ''));
test('password: rejects no English letter', () => assert.notEqual(getPasswordProblem('12345678!'), ''));
test('password: rejects no digit', () => assert.notEqual(getPasswordProblem('Abcdefgh!'), ''));
test('password: rejects no symbol', () => assert.notEqual(getPasswordProblem('Abcdefg1'), ''));
test('password: rejects empty string', () => assert.notEqual(getPasswordProblem(''), ''));

// Dog weight validation
test('weight: accepts integer', () => assert.equal(isValidWeight('10'), true));
test('weight: accepts decimal', () => assert.equal(isValidWeight('12.5'), true));
test('weight: accepts fractional under 1', () => assert.equal(isValidWeight('0.50'), true));
test('weight: rejects zero', () => assert.equal(isValidWeight('0'), false));
test('weight: rejects three-digit value', () => assert.equal(isValidWeight('100'), false));
test('weight: rejects empty string', () => assert.equal(isValidWeight(''), false));
