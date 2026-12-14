'use strict';

// Small CSV helpers used by the journal export (spec 5.3.6).

// Quotes one CSV cell. Cells that start with = + - @ (or tab/CR) are prefixed with ' so a
// spreadsheet won't run them as a formula (CSV injection): notes are free text from users.
function csvCell(value) {
    let text = value === null || value === undefined ? '' : String(value);
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
}

// Builds the whole file: a header row plus data rows (arrays of values), CRLF line endings,
// and a UTF-8 BOM at the start so Excel reads Hebrew correctly.
function toCsv(header, rows) {
    const lines = [header, ...rows].map((row) => row.map(csvCell).join(','));
    return '﻿' + lines.join('\r\n') + '\r\n';
}

module.exports = { csvCell, toCsv };
