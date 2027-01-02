// Unit tests for exprt-workers.js. No files, network, clock or .env.
// Run: npm run test:exprt:unit
const test = require('node:test');
const assert = require('node:assert');
const { normalizeWorkers, decideMasco, describeWorker, workerMismatches } = require('./exprt-workers');

test('a worker given as a type gets the defaults', () => {
  assert.deepStrictEqual(normalizeWorkers({ type: 'new', workers: ['specialist', 'Cross-Posting'] }), [
    { type: 'specialist', job: 'random', qualifications: 1, experiences: 1, candidates: 0 },
    { type: 'crossposting', job: 'random', qualifications: 1, experiences: 1, candidates: 0 },
  ]);
});

test('a worker object keeps its own choices', () => {
  const [w] = normalizeWorkers({ type: 'new', workers: [{ type: 'others', job: 'hor', qualifications: 2, experiences: 3, candidates: 2 }] });
  assert.deepStrictEqual(w, { type: 'others', job: 'hor', qualifications: 2, experiences: 3, candidates: 2 });
});

test('refuses scenarios the form cannot do', () => {
  assert.throws(() => normalizeWorkers({ type: 'new', workers: [] }), /at least one/);
  assert.throws(() => normalizeWorkers({ type: 'new', workers: ['manager'] }), /type must be one of/);
  assert.throws(() => normalizeWorkers({ type: 'new', workers: [{ type: 'others', job: 'masco' }] }), /no MASCO option/);
  assert.throws(() => normalizeWorkers({ type: 'renew', workers: [{ type: 'specialist', job: 'hor' }] }), /no HOR report/);
  assert.throws(() => normalizeWorkers({ type: 'new', workers: [{ type: 'specialist', qualifications: 0 }] }), /qualifications must be/);
  assert.throws(() => normalizeWorkers({ type: 'new', workers: [{ type: 'specialist', candidates: -1 }] }), /candidates must be/);
  assert.throws(() => normalizeWorkers({ type: 'new', workers: [{ type: 'specialist', experiences: 1.5 }] }), /experiences must be/);
  assert.throws(() => normalizeWorkers({ type: 'new', candidates: 1, workers: ['specialist'] }), /no longer used/);
});

test('decides HOR or MASCO for the Job Position', () => {
  const w = job => ({ type: 'specialist', job });
  assert.strictEqual(decideMasco(w('masco'), { isRenew: false, horAvailable: true, random: 0.9 }), true);
  assert.strictEqual(decideMasco(w('hor'), { isRenew: false, horAvailable: false, random: 0.1 }), false, 'a HOR scenario never falls back to MASCO');
  assert.strictEqual(decideMasco(w('random'), { isRenew: false, horAvailable: true, random: 0.1 }), true);
  assert.strictEqual(decideMasco(w('random'), { isRenew: false, horAvailable: true, random: 0.7 }), false);
  assert.strictEqual(decideMasco(w('random'), { isRenew: false, horAvailable: false, random: 0.7 }), true, 'no HOR listing: MASCO');
  assert.strictEqual(decideMasco({ type: 'others', job: 'random' }, { isRenew: false, horAvailable: true, random: 0.1 }), false, 'Others has no MASCO');
  assert.strictEqual(decideMasco(w('random'), { isRenew: true, horAvailable: true, random: 0.7 }), true, 'a renewal always uses MASCO');
});

test('describes a worker for the report', () => {
  assert.strictEqual(describeWorker({ type: 'specialist', job: 'random', qualifications: 1, experiences: 1, candidates: 0 }), 'Specialist');
  assert.strictEqual(describeWorker({ type: 'crossposting', job: 'masco', qualifications: 2, experiences: 2, candidates: 1 }),
    'Cross-Posting (MASCO Code; 2 qualifications; 2 work experiences; 1 local candidate)');
});

test('finds what was not filled in as the scenario asked', () => {
  const expected = [{ type: 'specialist', job: 'hor', qualifications: 2, experiences: 1, candidates: 2 }];
  assert.deepStrictEqual(workerMismatches(expected, [{ qualificationsFilled: 2, experiencesFilled: 1, candidatesFilled: 2, jobSource: 'hor' }]), []);
  assert.deepStrictEqual(workerMismatches(expected, [{ qualificationsFilled: 1, experiencesFilled: 1, candidatesFilled: 0, jobSource: 'masco' }]), [
    'Worker 1: 1 of 2 qualification(s) filled',
    'Worker 1: 0 of 2 local candidate(s) added',
    'Worker 1: Job Position from masco instead of HOR',
  ]);
  assert.deepStrictEqual(workerMismatches(expected, []).length, 4, 'a worker that was never recorded fails every check');
});

test('names the extra sections the way the worker form does', () => {
  const { sectionTitle } = require('./exprt-workers');
  assert.deepStrictEqual([1, 2, 3, 4].map(n => sectionTitle('qualification', n)), ['First Qualification', 'Second Qualification', 'Third Qualification', 'Qualification 3']);
  assert.deepStrictEqual([1, 2, 3, 4].map(n => sectionTitle('experience', n)), ['First Experience', 'Second Experience', 'Third Experience', 'Experience 4']);
  assert.throws(() => sectionTitle('candidate', 1), /Unknown section kind/);
});
