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

module.exports = { referenceFromCard, statusFromCard, referenceFromForm, applicationIdFromUrl, referenceForId };
