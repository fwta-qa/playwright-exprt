// Unit tests for exprt-cards.js. No files, network, clock or .env.
// Run: npm run test:exprt:unit
const test = require('node:test');
const assert = require('node:assert');
const { referenceFromCard, statusFromCard, referenceFromForm, applicationIdFromUrl, referenceForId } = require('./exprt-cards');

test('reads the application number from a card, with or without spaces', () => {
  assert.strictEqual(referenceFromCard('DRAFT NEW Application No. EP QJNBLI Date Saved 21/09/2026'), 'QJNBLI');
  // textContent has no spaces between the parts
  assert.strictEqual(referenceFromCard('DRAFTnewApplication No.EPIE68P4Date Saved31/12/2026'), 'IE68P4');
  assert.strictEqual(referenceFromCard('APPROVED NEW PAID Application No. PVP 2ENY80 Date Applied'), '2ENY80');
  assert.strictEqual(referenceFromCard('No applications found'), null);
  assert.strictEqual(referenceFromCard(undefined), null);
});

test('reads the status shown first on a card', () => {
  assert.strictEqual(statusFromCard('DRAFT NEW Application No. EP QJNBLI'), 'DRAFT');
  assert.strictEqual(statusFromCard('  Approved NEW PAID Application No.'), 'APPROVED');
  assert.strictEqual(statusFromCard('PENDING ACTION RENEW Application No.'), 'PENDING ACTION');
  assert.strictEqual(statusFromCard('Application No. EP QJNBLI'), null);
});

test('reads the application number from the form header', () => {
  assert.strictEqual(referenceFromForm('< Back Add New Application No. OMLOEJ Credit Balance'), 'OMLOEJ');
  assert.strictEqual(referenceFromForm('Add Renewal Application No.MB115ZCredit'), 'MB115Z');
  assert.strictEqual(referenceFromForm('Add Renewal Application Loading, please wait...'), null);
  // "No. of Employees" on Application Details is not an application number
  assert.strictEqual(referenceFromForm('Application No. HR54E7 Application Type EP No. of Employees 1/1'), 'HR54E7');
});

test('reads the application id from the form address', () => {
  assert.strictEqual(
    applicationIdFromUrl('https://x/sansols/expat/applications/ap/?id=A39791B8-9DA5-4DAF-B9B5-690ED8AE9AB3&application_status=renew'),
    'a39791b8-9da5-4daf-b9b5-690ed8ae9ab3'
  );
  assert.strictEqual(applicationIdFromUrl('https://x/sansols/expat/applications/'), null);
  assert.strictEqual(applicationIdFromUrl('https://x/?id=1481'), null);
});

test('finds the application number for an id in the list API answer', () => {
  const list = { expat_applications: [
    { expat_application: { id: 'a2cbd1f0-8d11-481c-a171-228ec787edc2', application_no: 'QJNBLI' } },
    { expat_application: { id: 'a39791aa-f496-4743-a319-88439b4e9a10', application_no: 'IE68P4' } },
  ] };
  assert.strictEqual(referenceForId(list, 'A39791AA-F496-4743-A319-88439B4E9A10'), 'IE68P4');
  assert.strictEqual(referenceForId(list, 'a0000000-0000-0000-0000-000000000000'), null);
  assert.strictEqual(referenceForId(null, 'x'), null);
});
