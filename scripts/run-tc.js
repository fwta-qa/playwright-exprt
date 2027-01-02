// scripts/run-tc.js
// Runs chosen test cases by ID, from any test file:
//
//   npm run test:exprt:tc TC-AL-009                 one test case
//   npm run test:exprt:tc TC-AL-009 TC-LIST-003     several, from different files (one run, one report)
//   npm run test:exprt:tc:headed TC-AL-012          with a visible browser
//   npm run test:exprt:tc                           lists every test case ID
//
// It asks Playwright which project each ID belongs to (`playwright test --list`), so there is no table of IDs to
// keep up to date, then runs only those projects (--no-deps) and only those titles. No `--` is needed, so it
// works the same in PowerShell, cmd and bash. The report goes to reports/test-exprt-tc/.
// Tests that need data from an earlier test still need it: TC-ADMIN-001 needs a submitted application and
// TC-EVDR-001 an approved and paid one, exactly as with test:exprt:admin and test:exprt:evdr.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { parseIds, withCompanions, listTestCases, selectTestCases, playwrightArgs, formatList } = require('./tc-select');

const root = path.resolve(__dirname, '..');
const cli = path.join(path.dirname(require.resolve('@playwright/test/package.json', { paths: [root] })), 'cli.js');
const run = (args, env = process.env, stdio = 'inherit') => spawnSync(process.execPath, [cli, ...args], { cwd: root, env, stdio });

// Options for playwright itself (set by the :headed script); everything else is a test case ID.
const args = process.argv.slice(2);
const extra = args.filter(a => a.startsWith('--'));
const { ids: requested, invalid } = parseIds(args.filter(a => !a.startsWith('--')));

// Every test case, from Playwright's own list (written to a temp file: .env loading prints to stdout).
const listFile = path.join(os.tmpdir(), `exprt-tc-list-${process.pid}.json`);
const listed = run(['test', '--list', '--reporter=json'], { ...process.env, PLAYWRIGHT_JSON_OUTPUT_FILE: listFile }, 'ignore');
if (listed.status !== 0 || !fs.existsSync(listFile)) {
  console.error('Could not list the tests. Run `npm run test:exprt:list` to see the error.');
  process.exit(1);
}
const testCases = listTestCases(JSON.parse(fs.readFileSync(listFile, 'utf8')));
fs.rmSync(listFile, { force: true });

if (invalid.length) {
  console.error(`Not a test case ID: ${invalid.join(', ')}. IDs look like TC-AL-009 or TC-LIST-003.`);
  process.exit(1);
}
if (!requested.length) {
  console.log('Run chosen test cases:  npm run test:exprt:tc <ID> [<ID> ...]   (visible browser: test:exprt:tc:headed)\n');
  console.log(formatList(testCases));
  process.exit(0);
}

const { ids, notes } = withCompanions(requested);
const { found, projects, missing } = selectTestCases(testCases, ids);
if (missing.length) {
  console.error(`No test case with ID ${missing.join(', ')}. Run \`npm run test:exprt:tc\` to list them all.`);
  process.exit(1);
}
notes.forEach(n => console.log(`ℹ️  ${n}`));
console.log(`▶ Running ${found.length} test case(s): ${found.map(tc => tc.id).join(', ')}  (project: ${projects.join(', ')})\n`);
const result = run(playwrightArgs({ projects, ids, extra }));
process.exit(result.status === null ? 1 : result.status);
