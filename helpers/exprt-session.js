// helpers/exprt-session.js
// When a saved employer session may be reused (see openExprt in exprt-auth.js). Pure: no files, clock or .env.

// True when the saved session belongs to this account and company, holds localStorage, and is not too old.
function isUsableSession(saved, { email, company, now, maxAgeMs }) {
  if (!saved || typeof saved !== 'object') return false;
  if (!saved.url || !Array.isArray(saved.origins) || !saved.origins.some(o => (o.localStorage || []).length)) return false;
  if (String(saved.email || '').toLowerCase() !== String(email || '').toLowerCase()) return false;
  if (String(saved.company || '') !== String(company || '')) return false;
  const age = now - Number(saved.savedAt);
  return Number.isFinite(age) && age >= 0 && age <= maxAgeMs;
}

module.exports = { isUsableSession };
