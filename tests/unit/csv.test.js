'use strict';

// Unit tests for the CSV helpers (backend/csv.js). No database needed.
const test = require('node:test');
const assert = require('node:assert/strict');
const { csvCell, toCsv } = require('../../backend/csv');

test('csvCell: always wraps the value in double quotes', () => {
    assert.equal(csvCell('abc'), '"abc"');
    assert.equal(csvCell(12.5), '"12.5"');
    assert.equal(csvCell(0), '"0"');
});

test('csvCell: null and undefined become an empty cell', () => {
    assert.equal(csvCell(null), '""');
    assert.equal(csvCell(undefined), '""');
});

test('csvCell: doubles inner quotes and keeps commas and line breaks inside the cell', () => {
    assert.equal(csvCell('say "hi"'), '"say ""hi"""');
    assert.equal(csvCell('a,b'), '"a,b"');
    assert.equal(csvCell('line1\nline2'), '"line1\nline2"');
});

test('csvCell: neutralises spreadsheet formulas (CSV injection)', () => {
    for (const text of ['=1+1', '+1', '-1', '@SUM(A1)', '\t=1', '\r=1']) {
        assert.equal(csvCell(text), `"'${text}"`, `${JSON.stringify(text)} gets a leading '`);
    }
});

test('csvCell: only a LEADING formula character is touched', () => {
    assert.equal(csvCell('1+1=2'), '"1+1=2"');
    assert.equal(csvCell('a-b'), '"a-b"');
    assert.equal(csvCell('mail@example.com'), '"mail@example.com"');
});

test('csvCell: Hebrew text is kept as is', () => {
    assert.equal(csvCell('הליכה'), '"הליכה"');
});

test('toCsv: BOM, header first, CRLF line endings, trailing newline', () => {
    const csv = toCsv(['a', 'b'], [['1', '2'], ['3', '4']]);
    assert.equal(csv, '﻿"a","b"\r\n"1","2"\r\n"3","4"\r\n');
});

test('toCsv: no rows gives only the header', () => {
    assert.equal(toCsv(['a'], []), '﻿"a"\r\n');
});

test('toCsv: a row keeps its column count when values are empty', () => {
    assert.equal(toCsv(['a', 'b', 'c'], [['x', null, '']]), '﻿"a","b","c"\r\n"x","",""\r\n');
});
