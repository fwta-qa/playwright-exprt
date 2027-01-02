// helpers/exprt-workers.js
// Reads the expatriate workers of an application scenario (test-files/data/exprt-scenarios.js). Pure: unit tested.
//
// A worker entry is either just its type ('specialist' | 'crossposting' | 'others'), or an object:
//   { type, job, qualifications, experiences, candidates }
//     job             'random' (default) | 'hor' | 'masco': how the Job Position is chosen
//     qualifications  Academic Qualification sections to fill (default 1; "Add More Qualification" adds more)
//     experiences     work experiences to fill (default 1; "Add more experience" adds more)
//     candidates      Local Understudy Candidates for this worker (default 0)
// Rules learned from the form (SANSOLS2.0-fe, AddExpatriateModal.js) and the autofill test:
//   - an "Others" worker has no MASCO option (its Job Position field only offers HOR);
//   - a renewal has no worker-type menu and no HOR report, so its Job Position is always a MASCO Code.

const TYPES = ['specialist', 'crossposting', 'others'];
const JOBS = ['random', 'hor', 'masco'];
const TYPE_LABELS = { specialist: 'Specialist', crossposting: 'Cross-Posting', others: 'Others' };

const count = (value, fallback, name, where, min) => {
  const n = value === undefined ? fallback : value;
  if (!Number.isInteger(n) || n < min) throw new Error(`${where}: ${name} must be a whole number of at least ${min} (got ${JSON.stringify(value)})`);
  return n;
};

function normalizeWorker(entry, index, { isRenew = false } = {}) {
  const where = `Worker ${index + 1}`;
  const raw = typeof entry === 'string' ? { type: entry } : { ...entry };
  const type = String(raw.type || '').toLowerCase().replace('cross-posting', 'crossposting');
  if (!TYPES.includes(type)) throw new Error(`${where}: type must be one of ${TYPES.join(', ')} (got ${JSON.stringify(raw.type)})`);
  const job = String(raw.job || 'random').toLowerCase();
  if (!JOBS.includes(job)) throw new Error(`${where}: job must be one of ${JOBS.join(', ')} (got ${JSON.stringify(raw.job)})`);
  if (job === 'masco' && type === 'others') throw new Error(`${where}: an Others worker has no MASCO option; use job 'hor' or 'random'`);
  if (job === 'hor' && isRenew) throw new Error(`${where}: a renewal has no HOR report; use job 'masco' or 'random'`);
  return {
    type,
    job,
    qualifications: count(raw.qualifications, 1, 'qualifications', where, 1),
    experiences: count(raw.experiences, 1, 'experiences', where, 1),
    candidates: count(raw.candidates, 0, 'candidates', where, 0),
  };
}

// Every worker of the application, with defaults filled in. Throws on a scenario the form cannot do.
function normalizeWorkers(application) {
  if (!application || !Array.isArray(application.workers) || application.workers.length === 0) {
    throw new Error('The scenario needs at least one entry in application.workers');
  }
  if (application.candidates !== undefined) {
    throw new Error('application.candidates is no longer used: give each worker its own candidates count');
  }
  const isRenew = application.type === 'renew';
  return application.workers.map((entry, i) => normalizeWorker(entry, i, { isRenew }));
}

// Whether this worker uses a MASCO Code for the Job Position. `random` is a number in [0, 1) for 'random'.
function decideMasco(worker, { isRenew, horAvailable, random }) {
  if (isRenew) return true;
  if (worker.job === 'masco') return true;
  if (worker.job === 'hor') return false;
  if (worker.type === 'others') return false;
  if (!horAvailable) return true;
  return random < 0.5;
}

// How a worker reads in the report: "Specialist (HOR; 2 qualifications; 1 candidate)".
function describeWorker(w) {
  const extras = [];
  if (w.job !== 'random') extras.push(w.job === 'hor' ? 'HOR' : 'MASCO Code');
  if (w.qualifications > 1) extras.push(`${w.qualifications} qualifications`);
  if (w.experiences > 1) extras.push(`${w.experiences} work experiences`);
  if (w.candidates) extras.push(`${w.candidates} local candidate${w.candidates > 1 ? 's' : ''}`);
  return `${TYPE_LABELS[w.type]}${extras.length ? ` (${extras.join('; ')})` : ''}`;
}

// What the test must find filled in for each worker, compared with what it recorded. Returns the differences.
function workerMismatches(expected, recorded) {
  const problems = [];
  expected.forEach((w, i) => {
    const r = recorded[i] || {};
    const label = `Worker ${i + 1}`;
    if ((r.qualificationsFilled || 0) !== w.qualifications) problems.push(`${label}: ${r.qualificationsFilled || 0} of ${w.qualifications} qualification(s) filled`);
    if ((r.experiencesFilled || 0) !== w.experiences) problems.push(`${label}: ${r.experiencesFilled || 0} of ${w.experiences} work experience(s) filled`);
    if ((r.candidatesFilled || 0) !== w.candidates) problems.push(`${label}: ${r.candidatesFilled || 0} of ${w.candidates} local candidate(s) added`);
    if (w.job !== 'random' && r.jobSource !== w.job) problems.push(`${label}: Job Position from ${r.jobSource || 'nothing'} instead of ${w.job.toUpperCase()}`);
  });
  return problems;
}

// The title the worker form gives the n-th (1-based) qualification or work experience section, copied from
// AddExpatriateModal.js: First/Second/Third, then "Qualification <n-1>" but "Experience <n>".
function sectionTitle(kind, n) {
  const ordinal = ['First', 'Second', 'Third'][n - 1];
  if (kind === 'qualification') return ordinal ? `${ordinal} Qualification` : `Qualification ${n - 1}`;
  if (kind === 'experience') return ordinal ? `${ordinal} Experience` : `Experience ${n}`;
  throw new Error(`Unknown section kind: ${kind}`);
}

module.exports = { TYPES, normalizeWorker, normalizeWorkers, decideMasco, describeWorker, workerMismatches, sectionTitle };
