// helpers/exprt-cards.js
// Reads the application cards on the EXPRT lists. Pure: text in, values out (unit tested).

// "DRAFT NEW Application No. EP QJNBLI Date Saved 21/09/2026 ..." -> "QJNBLI"
function referenceFromCard(text) {
  // Application numbers are always 6 characters, so take exactly six (the text may run on without a space).
  const match = String(text || '').match(/Application No\.\s*(?:EP|PVP)?\s*([A-Z0-9]{6})/);
  return match ? match[1] : null;
}

// The status shown first on a card: "DRAFT", "APPROVED", "PENDING ACTION" ...
function statusFromCard(text) {
  const match = String(text || '').trim().match(/^(DRAFT|PENDING ACTION|IN PROGRESS|APPROVED|REJECTED|SUBMITTED|EXPIRED)\b/i);
  return match ? match[1].toUpperCase() : null;
}

// The application form header: "< Back Add New Application ... No. OMLOEJ" -> "OMLOEJ"
function referenceFromForm(text) {
  const match = String(text || '').match(/\bNo\.\s*([A-Z0-9]{6})/);
  return match ? match[1] : null;
}

// The application id from a form address: ".../ap/?id=<uuid>&application_status=new" -> "<uuid>"
function applicationIdFromUrl(url) {
  const match = String(url || '').match(/[?&]id=([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
  return match ? match[1].toLowerCase() : null;
}

// From the list API (GET /api/expat_application/index): the application number for an id.
function referenceForId(listJson, id) {
  const items = (listJson && listJson.expat_applications) || [];
  const found = items.map(x => x.expat_application || x).find(a => String(a.id).toLowerCase() === String(id).toLowerCase());
  return found ? found.application_no : null;
}

// "DRAFT RENEW Application No. ..." -> "RENEW"; "APPROVED NEW PAID ..." -> "NEW"
function typeFromCard(text) {
  const match = String(text || '').match(/\b(NEW|RENEW)\b/i);
  return match ? match[1].toUpperCase() : null;
}

// "Date Saved 21/09/2026" or "Date Applied 21/09/2026" -> { kind: 'Applied', iso: '2026-09-21' }
function dateFromCard(text) {
  const match = String(text || '').match(/Date (Saved|Applied)\s*(\d{2})\/(\d{2})\/(\d{4})/);
  return match ? { kind: match[1], iso: `${match[4]}-${match[3]}-${match[2]}` } : null;
}

// "... MSIC Code 96099 - OTHER SERVICE ACTIVITIES N.E.C Place of Employment ..." -> "96099 - OTHER SERVICE ACTIVITIES N.E.C"
function msicFromCard(text) {
  const match = String(text || '').match(/MSIC Code\s*(.*?)\s*Place of Employment/);
  return match && match[1] !== '-' ? match[1] : null;
}

// "... Place of Employment BLOCK B, KUCHING BUSINESS PARK ... 1 Expatriates ..." -> "BLOCK B, KUCHING BUSINESS PARK ..."
function placeFromCard(text) {
  const match = String(text || '').match(/Place of Employment\s*(.*?)\s*\d+\s*Expatriates?/);
  return match && match[1] !== '-' ? match[1] : null;
}

// True when the ISO dates are in the given order (equal dates may be in any order).
function isSorted(isoDates, direction) {
  return isoDates.every((d, i) => i === 0 || (direction === 'Descending' ? isoDates[i - 1] >= d : isoDates[i - 1] <= d));
}

// From the list API: the applications (by number) whose expatriates match a name, passport or NRIC filter,
// matched the way the list does it (part of the value, any case).
function referencesForApplicant(listJson, field, value) {
  const wanted = String(value || '').toLowerCase();
  return ((listJson && listJson.expat_applications) || [])
    .filter(x => (x.applicants || []).some(a => String(a[field] || '').toLowerCase().includes(wanted)))
    .map(x => (x.expat_application || x).application_no);
}

// From the list API: the applications whose MSIC code starts with the code.
function referencesForMsic(listJson, code) {
  return ((listJson && listJson.expat_applications) || [])
    .filter(x => {
      const a = x.expat_application || x;
      const data = x.expat_application_data || {};
      return [a.company_msic, data.msic_activity, data.msic].some(m => String(m || '').startsWith(code));
    })
    .map(x => (x.expat_application || x).application_no);
}

// Licence cards (Licences listing) read differently from application cards, learned on demo (2 Jan 2027):
// "EP 9UT6S5-JWO-01 KUCHING Block B, ... SUBMITTED Sector Services Job Position ... Approval Letter 9UT6S5 Indonesia".
// The licence number is the approval letter number plus a suffix.
function licenceNumberFromCard(text) {
  const match = String(text || '').match(/\b([A-Z0-9]{6}-[A-Z0-9]{2,4}-\d{2})\b/);
  return match ? match[1] : null;
}

// The status on a licence card. It is not the first word (the pass type is), so take the status word before "Sector".
function licenceStatusFromCard(text) {
  const match = String(text || '').match(/\b(PENDING ACTION|IN PROGRESS|SUBMITTED|APPROVED|REJECTED|EXPIRED)\s*Sector\b/i);
  return match ? match[1].toUpperCase() : null;
}

// The Licences status tab a card status is listed under. Seen on demo: a SUBMITTED licence is under In Progress.
const LICENCE_TAB_STATUSES = {
  'Pending Action': ['PENDING ACTION'],
  'In Progress': ['IN PROGRESS', 'SUBMITTED'],
  Approved: ['APPROVED'],
  Rejected: ['REJECTED'],
};
const licenceStatusInTab = (status, tab) => (LICENCE_TAB_STATUSES[tab] || []).includes(String(status || '').toUpperCase());

// From the list API: the applications whose division matches (any case). Used instead of the card text: a card
// with several workers shows "Place of Employment -", while the Division filter still matches it (seen on demo,
// 3 Jan 2027: 9FY1MH with 2 workers in Kuching).
function referencesForDivision(listJson, division) {
  const wanted = String(division || '').toUpperCase();
  return ((listJson && listJson.expat_applications) || [])
    .filter(x => String((x.expat_application || x).division || '').toUpperCase() === wanted)
    .map(x => (x.expat_application || x).application_no);
}

module.exports = {
  referencesForDivision,
  referenceFromCard, statusFromCard, referenceFromForm, applicationIdFromUrl, referenceForId,
  typeFromCard, dateFromCard, msicFromCard, placeFromCard, isSorted, referencesForApplicant, referencesForMsic,
  licenceNumberFromCard, licenceStatusFromCard, licenceStatusInTab,
};
