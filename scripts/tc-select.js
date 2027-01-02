// scripts/tc-select.js
// Picks test cases by ID for `npm run test:exprt:tc <ID> [<ID> ...]` (scripts/run-tc.js). Pure: unit tested
// (tc-select.unit.test.js), no files, network, clock or .env.

// A test case ID as the titles use it: TC-<AREA>-NNN, optionally with a letter (TC-AUTOFILL-007b).
const ID = /^TC-[A-Z0-9]+-\d{3}[a-z]?$/;

// The health check tests share one browser session that TC-CHECK-001 logs in with, so any other
// TC-CHECK test needs TC-CHECK-001 to run first.
const COMPANIONS = [{ when: /^TC-CHECK-/, add: 'TC-CHECK-001', why: 'the health check tests share the login of TC-CHECK-001' }];

// The IDs from the command line, upper-cased and without duplicates; anything else is reported as invalid.
function parseIds(args) {
  const ids = [];
  const invalid = [];
  for (const raw of args) {
    for (const part of String(raw).split(/[\s,]+/).filter(Boolean)) {
      const id = part.toUpperCase().replace(/^(TC-[A-Z0-9]+-\d{3})([A-Z])$/, (m, base, letter) => base + letter.toLowerCase());
      if (!ID.test(id)) invalid.push(part);
      else if (!ids.includes(id)) ids.push(id);
    }
  }
  return { ids, invalid };
}

// Adds the test cases another one cannot run without (see COMPANIONS). Returns the IDs and the notes.
function withCompanions(ids) {
  const all = [...ids];
  const notes = [];
  for (const rule of COMPANIONS) {
    if (ids.some(id => rule.when.test(id) && id !== rule.add) && !all.includes(rule.add)) {
      all.unshift(rule.add);
      notes.push(`Also running ${rule.add}: ${rule.why}.`);
    }
  }
  return { ids: all, notes };
}

// Every test case in a `playwright test --list --reporter=json` result: { id, title, project }.
function listTestCases(listJson) {
  const out = [];
  const walk = suite => {
    for (const child of suite.suites || []) walk(child);
    for (const spec of suite.specs || []) {
      const id = (String(spec.title).match(/^(TC-[A-Z0-9]+-\d{3}[a-z]?):/) || [])[1];
      if (!id) continue;
      for (const t of spec.tests || []) out.push({ id, title: spec.title, project: t.projectName });
    }
  };
  for (const suite of (listJson && listJson.suites) || []) walk(suite);
  return out;
}

// The projects the requested IDs live in (in the order the config lists them), and the IDs that don't exist.
function selectTestCases(testCases, ids) {
  const found = testCases.filter(tc => ids.includes(tc.id));
  const projects = [...new Set(testCases.map(tc => tc.project))].filter(p => found.some(tc => tc.project === p));
  const missing = ids.filter(id => !found.some(tc => tc.id === id));
  return { found, projects, missing };
}

const escapeRegex = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// The `playwright test` arguments: only those projects, without their dependencies, only those titles.
// The grep matches "<ID>:" at the start of a title (Playwright greps the whole title path, so after a space).
function playwrightArgs({ projects, ids, extra = [] }) {
  return [
    'test',
    ...projects.map(p => `--project=${p}`),
    '--no-deps',
    `--grep=(^|\\s)(${ids.map(escapeRegex).join('|')}):`,
    ...extra,
  ];
}

// The list printed when no ID is given: one line per test case, grouped by project.
function formatList(testCases) {
  const lines = [];
  let project = null;
  const seen = new Set();
  for (const tc of testCases) {
    if (seen.has(tc.id)) continue;
    seen.add(tc.id);
    if (tc.project !== project) { project = tc.project; lines.push('', `[${project}]`); }
    lines.push(`  ${tc.title}`);
  }
  return lines.join('\n').trim();
}

module.exports = { parseIds, withCompanions, listTestCases, selectTestCases, playwrightArgs, formatList };
