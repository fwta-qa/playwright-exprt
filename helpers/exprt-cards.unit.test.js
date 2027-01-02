// Unit tests for exprt-cards.js. No files, network, clock or .env.
// Run: npm run test:exprt:unit
const test = require('node:test');
const assert = require('node:assert');
const {
  referenceFromCard, statusFromCard, referenceFromForm, applicationIdFromUrl, referenceForId,
  typeFromCard, dateFromCard, msicFromCard, placeFromCard, isSorted, referencesForApplicant, referencesForMsic,
} = require('./exprt-cards');

const APPROVED = 'APPROVED NEW PAID Application No. EP HR54E7 Date Applied 21/09/2026 Sector Service MSIC Code 96099 - OTHER SERVICE ACTIVITIES N.E.C Place of Employment BLOCK B, KUCHING BUSINESS PARK, OFF JALAN ROCK, 93000, SARAWAK 1 Expatriates 1 worker';
const DRAFT = 'DRAFT RENEW Application No. EP CWY2XL Date Saved 31/12/2026 Sector Service MSIC Code - Place of Employment - 0 Expatriates Delete';

test('reads the type, date, MSIC code and place of employment from a card', () => {
  assert.strictEqual(typeFromCard(APPROVED), 'NEW');
  assert.strictEqual(typeFromCard(DRAFT), 'RENEW');
  assert.deepStrictEqual(dateFromCard(APPROVED), { kind: 'Applied', iso: '2026-09-21' });
  assert.deepStrictEqual(dateFromCard(DRAFT), { kind: 'Saved', iso: '2026-12-31' });
  assert.strictEqual(msicFromCard(APPROVED), '96099 - OTHER SERVICE ACTIVITIES N.E.C');
  assert.strictEqual(msicFromCard(DRAFT), null);
  assert.strictEqual(placeFromCard(APPROVED), 'BLOCK B, KUCHING BUSINESS PARK, OFF JALAN ROCK, 93000, SARAWAK');
  assert.strictEqual(placeFromCard(DRAFT), null);
  assert.strictEqual(typeFromCard('No applications found'), null);
});

test('checks the order of dates', () => {
  assert.strictEqual(isSorted(['2026-12-31', '2026-12-31', '2026-12-23', '2026-09-21'], 'Descending'), true);
  assert.strictEqual(isSorted(['2026-09-21', '2026-12-23', '2026-12-31'], 'Ascending'), true);
  assert.strictEqual(isSorted(['2026-09-21', '2026-12-23'], 'Descending'), false);
  assert.strictEqual(isSorted([], 'Ascending'), true);
});

test('finds the applications of an expatriate in the list API answer', () => {
  const list = { expat_applications: [
    { expat_application: { application_no: 'HR54E7', company_msic: '96099' }, applicants: [{ name: 'Mutusamy Gupta', passport_no: 'A21418856', ic_no: null }] },
    { expat_application: { application_no: '2ENY80', company_msic: '96099' }, applicants: [{ name: 'Farid Hassan', passport_no: 'A68920428', ic_no: '991014123446' }] },
    { expat_application: { application_no: 'CWY2XL', company_msic: null }, expat_application_data: { msic: '96099 - OTHER' }, applicants: [] },
    { expat_application: { application_no: 'ABC123', company_msic: '47111' }, applicants: [] },
  ] };
  assert.deepStrictEqual(referencesForApplicant(list, 'name', 'gupta'), ['HR54E7']);
  assert.deepStrictEqual(referencesForApplicant(list, 'passport_no', 'A6892'), ['2ENY80']);
  assert.deepStrictEqual(referencesForApplicant(list, 'ic_no', '991014123446'), ['2ENY80']);
  assert.deepStrictEqual(referencesForApplicant(list, 'ic_no', '000000000000'), []);
  assert.deepStrictEqual(referencesForMsic(list, '96099'), ['HR54E7', '2ENY80', 'CWY2XL']);
  assert.deepStrictEqual(referencesForMsic(null, '96099'), []);
});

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

test('reads the licence number and status from a licence card', () => {
  const { licenceNumberFromCard, licenceStatusFromCard, licenceStatusInTab } = require('./exprt-cards');
  const LICENCE = 'EP 9UT6S5-JWO-01 KUCHING Block B, Kuching Business Park, Petra Jaya District, 93000, KUCHING, KUCHING, SARAWAK SUBMITTED Sector Services Job Position Sales Manager Date Applied 2 January, 2027 Approval Letter 9UT6S5 Indonesia';
  assert.strictEqual(licenceNumberFromCard(LICENCE), '9UT6S5-JWO-01');
  assert.strictEqual(licenceStatusFromCard(LICENCE), 'SUBMITTED');
  assert.strictEqual(licenceStatusFromCard(LICENCE.replace('SUBMITTED', 'APPROVED')), 'APPROVED');
  assert.strictEqual(licenceNumberFromCard('No licence found'), null);
  assert.strictEqual(licenceStatusFromCard('No licence found'), null);
  assert.strictEqual(statusFromCard(LICENCE), null, 'the application reader does not fit licence cards');
  assert.ok(licenceStatusInTab('SUBMITTED', 'In Progress'));
  assert.ok(licenceStatusInTab('approved', 'Approved'));
  assert.ok(!licenceStatusInTab('SUBMITTED', 'Approved'));
  assert.ok(!licenceStatusInTab('SUBMITTED', 'Unknown tab'));
});

test('finds the applications of a division in the list data', () => {
  const { referencesForDivision } = require('./exprt-cards');
  const list = { expat_applications: [
    { expat_application: { application_no: '9FY1MH', division: 'KUCHING' } },
    { expat_application: { application_no: 'AAAAAA', division: 'Miri' } },
    { expat_application: { application_no: 'BBBBBB', division: null } },
    { expat_application: { application_no: 'CCCCCC', division: 'kuching' } },
  ] };
  assert.deepStrictEqual(referencesForDivision(list, 'KUCHING'), ['9FY1MH', 'CCCCCC']);
  assert.deepStrictEqual(referencesForDivision(null, 'KUCHING'), []);
});
