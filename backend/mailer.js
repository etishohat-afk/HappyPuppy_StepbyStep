'use strict';

// MOCK email delivery (course project): no real email is sent. The reset link is printed to the server
// console, so whoever runs the server can copy it into the browser. To send real email later, replace
// the body of sendResetLink with a call to an email service; nothing else has to change.
// Printing is on by default and off in production, unless MOCK_EMAIL=true is set explicitly.

function mockMailEnabled() {
    if (process.env.MOCK_EMAIL === 'true') return true;
    if (process.env.MOCK_EMAIL === 'false') return false;
    return process.env.NODE_ENV !== 'production';
}

function sendResetLink(email, url) {
    if (!mockMailEnabled()) return;
    console.log(`[mock mail] Password reset link for ${email}: ${url}`);
}

function logNoAccount(email) {
    if (!mockMailEnabled()) return;
    console.log(`[mock mail] Password reset requested, but no account exists for ${email}`);
}

module.exports = { sendResetLink, logNoAccount, mockMailEnabled };
