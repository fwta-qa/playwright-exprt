// reporters/file-report.js
// Writes ONE HTML report per run, covering every test the command selected, grouped by feature
// (the test.describe title) in the order the tests ran. While the run goes on, a summary of each
// test file is printed to the terminal as soon as that file's tests finish.
//
// Output: reports/<npm-script>/<date_time>.html, e.g. reports/test-haven-smoke/2026-12-31_15-42-55.html
// (reports/playwright-test/ when the run was not started by an npm script).
// The report is a single file with screenshots built in, so it can be shared or archived as test
// documentation. It opens in the default browser at the end of the run, except in CI (CI=true)
// or when OPEN_REPORT=false is set in .env.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { DEFAULTS: CLEANUP_DEFAULTS, parseLimit, cleanReports } = require('./report-cleanup');
const { reportFolder, reportCommand, showReportCommand } = require('./report-name');
const { summaryMarkdown } = require('./report-summary');

// The host of the site under test, e.g. "demo.sarawakforeignworkers.com".
function environmentHost() {
  const url = process.env.SSO_URL || '';
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env'), quiet: true });

function shouldOpenReports() {
  if (process.env.CI) return false;
  const value = (process.env.OPEN_REPORT || '').trim().toLowerCase();
  return !['0', 'false', 'no', 'off'].includes(value);
}

// Opens a file in the default app without waiting for it.
function openInBrowser(file) {
  try {
    const child =
      process.platform === 'win32'
        ? spawn('cmd', ['/c', 'start', '""', `"${file}"`], {
            detached: true,
            stdio: 'ignore',
            windowsHide: true,
            windowsVerbatimArguments: true,
          })
        : spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [file], { detached: true, stdio: 'ignore' });
    child.on('error', () => {});
    child.unref();
    return true;
  } catch {
    return false;
  }
}

const ANSI = /\u001b\[[0-9;]*m/g;

// Annotation types the testCase() helper writes; they fill the UAT row, so they are not shown as notes.
const UAT_TYPES = ['Scenario', 'Expected result', 'User actions', 'Test data'];
const dataText = a => (a.type === 'Test data' ? a.description : `${a.type}: ${a.description}`);

const uniqueNotes = notes =>
  notes.filter(a => a.description).filter((a, i, all) => all.findIndex(b => b.type === a.type && b.description === a.description) === i);

// "TC-HAVEN-001: Verify able to log in" -> { id: 'TC-HAVEN-001', testCase: 'Verify able to log in' }
function splitTitle(title) {
  const match = title.match(/^(TC-[A-Z]+-[\w-]+):\s*(.*)$/);
  return match ? { id: match[1], testCase: match[2] } : { id: '', testCase: title };
}

const escapeHtml = value =>
  String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const seconds = ms => `${(ms / 1000).toFixed(1)}s`;

function timestamp(date) {
  const p = n => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}_${p(date.getHours())}-${p(date.getMinutes())}-${p(date.getSeconds())}`;
}

function totalsOf(tests) {
  const count = css => tests.filter(t => t.status.css === css).length;
  return {
    passed: count('pass'),
    failed: count('fail'),
    known: count('known'),
    skipped: count('skip'),
    duration: tests.reduce((sum, t) => sum + t.duration, 0),
  };
}

// Only the steps written with test.step(), including those inside hooks like beforeEach.
function userSteps(steps) {
  const out = [];
  for (const step of steps) {
    if (step.category === 'test.step') out.push(step);
    else out.push(...userSteps(step.steps));
  }
  return out;
}

const STATUS = {
  passed: { label: 'PASS', css: 'pass' },
  failed: { label: 'FAIL', css: 'fail' },
  timedOut: { label: 'FAIL', css: 'fail' },
  interrupted: { label: 'FAIL', css: 'fail' },
  skipped: { label: 'SKIPPED', css: 'skip' },
  notRun: { label: 'NOT RUN', css: 'skip' },
  // Tests marked with test.fail() for a known bug.
  knownBug: { label: 'KNOWN BUG', css: 'known' },
  bugFixed: { label: 'FIXED?', css: 'fail' }, // marked as failing, but passed: remove the marker
};

class FileReport {
  // Options (set in playwright.config.js, so this file is the same in every module):
  //   outputDir      where the reports go (default "reports")
  //   module         module name, e.g. "haven": the report points to `npm run report:<module>`
  //   dataNoteTypes  note types the tests record that are really test data (e.g. "Application"):
  //                  shown in the Test Data column as "Type: value" instead of as notes
  constructor(options = {}) {
    this.outputDir = path.resolve(options.outputDir || 'reports');
    this.module = String(options.module || '').trim().toLowerCase();
    this.showReport = showReportCommand(options.module);
    this.dataNoteTypes = options.dataNoteTypes || [];
    this.uatFields = [...UAT_TYPES, ...this.dataNoteTypes];
    this.files = new Map(); // file path -> { tests, done, printed }
    this.tests = []; // every selected test, in run order (projects in config order)
    this.writtenReports = []; // reports written by this run, never cleaned up
    // npm sets npm_lifecycle_event to the script name, e.g. "test:haven:smoke".
    this.script = process.env.npm_lifecycle_event;
  }

  onBegin(config, suite) {
    this.startedAt = new Date();
    this.tests = suite.allTests();
    for (const test of this.tests) {
      const file = test.location.file;
      if (!this.files.has(file)) this.files.set(file, { tests: [], done: new Set(), printed: false });
      this.files.get(file).tests.push(test);
    }
  }

  onTestBegin() {
    this.ranAnyTest = true;
  }

  onTestEnd(test, result) {
    // Wait for the last retry before counting a failed test as done.
    const final = result.status === 'passed' || result.status === 'skipped' || result.retry >= test.retries;
    if (!final) return;

    const entry = this.files.get(test.location.file);
    if (!entry) return;
    entry.done.add(test);
    if (entry.done.size === entry.tests.length) this.printFile(test.location.file, entry);
  }

  // Writes the one report of the run. Tests that never ran (e.g. autofill when the check failed)
  // are listed as NOT RUN. Writes nothing if no test ran at all (e.g. `--list`, or test discovery in the editor).
  onEnd() {
    if (!this.ranAnyTest) return;
    for (const [file, entry] of this.files) {
      if (!entry.printed) this.printFile(file, entry);
    }
    this.writeReport();
    this.cleanOldReports();
  }

  // Keeps the newest REPORT_KEEP reports per command folder (default 10) and deletes reports older than
  // REPORT_MAX_AGE_DAYS (default 30). 0 turns a limit off. This run's report is never deleted.
  cleanOldReports() {
    const keep = parseLimit(process.env.REPORT_KEEP, CLEANUP_DEFAULTS.keep);
    const maxAgeDays = parseLimit(process.env.REPORT_MAX_AGE_DAYS, CLEANUP_DEFAULTS.maxAgeDays);
    const deleted = cleanReports(this.outputDir, { keep, maxAgeDays, protect: this.writtenReports });
    if (deleted.length) {
      console.log(` Removed ${deleted.length} old report(s) from ${path.relative(process.cwd(), this.outputDir)} (keeping the newest ${keep || 'all'} per command, none older than ${maxAgeDays || 'any'} days).\n`);
    }
  }

  summarize(test) {
    const result = test.results[test.results.length - 1];
    let status = result ? STATUS[result.status] || STATUS.failed : STATUS.notRun;
    if (result && test.expectedStatus === 'failed') {
      status = result.status === 'passed' ? STATUS.bugFixed : STATUS.knownBug;
    }
    const note = type => test.annotations.find(a => a.type === type)?.description || '';

    return {
      title: test.title,
      group: test.parent?.title || '',
      file: path.basename(test.location.file),
      tags: test.tags || [],
      ...splitTitle(test.title),
      scenario: note('Scenario'),
      expected: note('Expected result'),
      actions: note('User actions').split('\n').filter(Boolean),
      // Fixed test data from the test definition, then the actual values the run recorded.
      data: uniqueNotes([...test.annotations, ...(result?.annotations || [])].filter(a => a.type === 'Test data' || this.dataNoteTypes.includes(a.type))).map(dataText),
      // Other notes the test added while it ran, e.g. a log or a finding.
      notes: uniqueNotes([...(result?.annotations || []), ...test.annotations].filter(a => !this.uatFields.includes(a.type))),
      status,
      duration: result?.duration || 0,
      steps: result ? userSteps(result.steps) : [],
      errors: (result?.errors || []).map(e => (e.message || e.value || '').replace(ANSI, '')),
      screenshots: (result?.attachments || [])
        .filter(a => a.contentType === 'image/png')
        .map(a => {
          try {
            const data = a.body || (a.path && fs.readFileSync(a.path));
            return data ? { name: a.name, src: `data:image/png;base64,${Buffer.from(data).toString('base64')}` } : null;
          } catch {
            return null;
          }
        })
        .filter(Boolean),
    };
  }

  // Terminal summary of one test file, printed as soon as its tests finish.
  printFile(file, entry) {
    entry.printed = true;
    const tests = entry.tests.map(t => this.summarize(t));
    this.printSummary(`Results: ${path.basename(file)}`, tests, totalsOf(tests));
  }

  writeReport() {
    const tests = this.tests.map(t => this.summarize(t));
    const totals = totalsOf(tests);
    const command = reportCommand(this.script);

    const dir = path.join(this.outputDir, reportFolder(this.script));
    fs.mkdirSync(dir, { recursive: true });
    const reportPath = path.join(dir, `${timestamp(this.startedAt)}.html`);
    fs.writeFileSync(reportPath, this.renderHtml(command, tests, totals));
    this.writtenReports.push(reportPath);

    const files = new Set(tests.map(t => t.file)).size;
    this.printSummary(`Whole run: ${command} (${tests.length} tests in ${files} files)`, [], totals, reportPath);
    this.writeStepSummary(command, tests, totals);

    if (shouldOpenReports() && openInBrowser(reportPath)) {
      console.log(` Opened the report in your browser (set OPEN_REPORT=false in .env to turn this off).\n`);
    }
  }

  // In GitHub Actions only: the results table on the run's page (GitHub sets GITHUB_STEP_SUMMARY).
  // The workflow uploads the report as "<module>-report-<run number>.html", so the summary names that file.
  writeStepSummary(command, tests, totals) {
    const summaryFile = process.env.GITHUB_STEP_SUMMARY;
    if (!summaryFile) return;
    const runNumber = process.env.GITHUB_RUN_NUMBER;
    const reportFile = this.module && runNumber ? `${this.module}-report-${runNumber}.html` : '';
    try {
      fs.appendFileSync(summaryFile, summaryMarkdown({ command, environment: environmentHost(), reportFile }, totals, tests));
    } catch (error) {
      console.log(` Could not write the GitHub job summary: ${error.message}`);
    }
  }

  printSummary(heading, tests, totals, reportPath) {
    const line = '─'.repeat(70);
    console.log(`\n${line}\n ${heading}\n${line}`);
    for (const t of tests) {
      console.log(` ${t.status.label.padEnd(8)} ${t.title}  (${seconds(t.duration)})`);
    }
    if (tests.length) console.log(line);
    console.log(
      ` ${totals.passed} passed, ${totals.failed} failed, ${totals.known} known bug, ${totals.skipped} skipped/not run  (${seconds(totals.duration)})`
    );
    if (reportPath) console.log(` Report: ${path.relative(process.cwd(), reportPath)}`);
    console.log(`${line}\n`);
  }

  renderHtml(command, tests, totals) {
    const environment = environmentHost();
    const runAt = this.startedAt.toLocaleString();
    const overall = totals.failed > 0 ? 'fail' : totals.passed > 0 ? 'pass' : 'skip';

    // UAT table: one group row per feature (the test.describe title), then one row per test.
    const lines = list => list.map(escapeHtml).join('<br>');
    const numbered = list => list.map((s, n) => `${n + 1}. ${escapeHtml(s)}`).join('<br>');
    // A new group starts when the feature (describe title) or the test file changes.
    const groupKey = t => `${t.file}\n${t.group}`;
    let lastGroup = null;
    const summaryRows = tests
      .map((t, i) => {
        const groupRow = groupKey(t) !== lastGroup ? `
      <tr class="group"><td colspan="6">${escapeHtml(t.group || t.file)} <span class="file">${escapeHtml(t.file)}</span></td></tr>` : '';
        lastGroup = groupKey(t);
        return `${groupRow}
      <tr>
        <td><a href="#test-${i}">${escapeHtml(t.id)}</a></td>
        <td>${escapeHtml(t.testCase)}</td>
        <td>${lines(t.data)}</td>
        <td>${numbered(t.actions)}</td>
        <td>${escapeHtml(t.expected)}</td>
        <td><span class="badge ${t.status.css}">${t.status.label}</span></td>
      </tr>`;
      })
      .join('');
    // The same rows as tab-separated text for the Copy button; Excel puts quoted multi-line values in one cell.
    const cell = value => `"${String(value).replace(/"/g, '""')}"`;
    let tsvGroup = null;
    const tsv = [['Test Case ID', 'Test Case', 'Test Data', 'User Actions', 'Expected Results', 'Status'].join('\t')];
    for (const t of tests) {
      if (groupKey(t) !== tsvGroup) tsv.push(cell(t.group || t.file));
      tsvGroup = groupKey(t);
      tsv.push([t.id, t.testCase, t.data.join('\n'), t.actions.map((s, n) => `${n + 1}. ${s}`).join('\n'), t.expected, t.status.label].map(cell).join('\t'));
    }
    const tsvText = JSON.stringify(tsv.join('\r\n')).replace(/</g, '\\u003c');

    const details = tests
      .map((t, i) => {
        const steps = t.steps.length
          ? `<ol class="steps">${t.steps
              .map(
                s => `<li class="${s.error ? 'fail' : 'pass'}">${s.error ? '✗' : '✓'} ${escapeHtml(s.title)} <span class="muted">(${seconds(s.duration)})</span></li>`
              )
              .join('')}</ol>`
          : '<p class="muted">No steps recorded.</p>';
        const errors = t.errors.length
          ? `<h4>Error</h4><pre class="error">${escapeHtml(t.errors.join('\n\n'))}</pre>
             <p class="muted">For a step-by-step replay and video, run <code>${escapeHtml(this.showReport)}</code>.</p>`
          : '';
        const shots = t.screenshots.length
          ? `<h4>Screenshots</h4><div class="shots">${t.screenshots
              .map(s => `<figure><img src="${s.src}" alt="${escapeHtml(s.name)}"><figcaption>${escapeHtml(s.name)}</figcaption></figure>`)
              .join('')}</div>`
          : '';

        return `
    <section class="test" id="test-${i}">
      <h3><span class="badge ${t.status.css}">${t.status.label}</span> ${escapeHtml(t.title)}</h3>
      <p class="muted">${escapeHtml(t.group)} · ${escapeHtml(t.file)} · ${t.tags.map(escapeHtml).join(' ')} · ${seconds(t.duration)}</p>
      <table class="meta">
        <tr><th>Test Data</th><td>${t.data.length ? lines(t.data) : '<span class="muted">None</span>'}</td></tr>
        <tr><th>User Actions</th><td>${t.actions.length ? numbered(t.actions) : '<span class="muted">Not described</span>'}</td></tr>
        <tr><th>Expected Results</th><td>${escapeHtml(t.expected) || '<span class="muted">Not described</span>'}</td></tr>${t.scenario ? `
        <tr><th>Details</th><td>${escapeHtml(t.scenario)}</td></tr>` : ''}${t.notes
          .map(n => `
        <tr><th>${escapeHtml(n.type)}</th><td>${escapeHtml(n.description)}</td></tr>`)
          .join('')}
      </table>
      <h4>Steps</h4>
      ${steps}
      ${errors}
      ${shots}
    </section>`;
      })
      .join('');

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Test report: ${escapeHtml(command)}</title>
<style>
  :root { color-scheme: dark; }
  body { font-family: Segoe UI, Arial, sans-serif; margin: 2rem auto; max-width: 1300px; color: #e6e6e6; background: #000; padding: 0 1rem; }
  h1 { margin-bottom: .25rem; }
  .muted { color: #9a9a9a; font-size: .9em; }
  table { border-collapse: collapse; width: 100%; margin: .75rem 0; }
  th, td { border: 1px solid #333; padding: .5rem .6rem; text-align: left; vertical-align: top; }
  th { background: #161616; }
  table.meta th { width: 160px; }
  .badge { display: inline-block; padding: .1rem .5rem; border-radius: 4px; font-size: .8em; font-weight: 600; color: #fff; }
  .badge.pass { background: #2e7d32; } .badge.fail { background: #c62828; } .badge.skip { background: #616161; }
  .badge.known { background: #ef6c00; }
  .totals span { margin-right: 1.25rem; }
  .test { border: 1px solid #333; border-radius: 6px; padding: 1rem 1.25rem; margin: 1.5rem 0; background: #0b0b0b; }
  .test h3 { margin-top: 0; }
  .steps li { margin: .2rem 0; } .steps li.fail { color: #ff6b6b; font-weight: 600; }
  pre.error { background: #2a1010; border: 1px solid #6b2a2a; color: #ffb4b4; padding: .75rem; white-space: pre-wrap; font-size: .85em; }
  .shots { display: flex; flex-wrap: wrap; gap: 1rem; }
  figure { margin: 0; max-width: 460px; } figure img { width: 100%; border: 1px solid #444; }
  figcaption { font-size: .85em; color: #9a9a9a; }
  table.uat td { font-size: .9em; }
  table.uat tr.group td { background: #0b3b4a; color: #7fe3ff; font-weight: 600; }
  table.uat tr.group .file { color: #8fb8c4; font-weight: 400; font-size: .85em; margin-left: .5rem; }
  #copy-uat { margin-left: .75rem; padding: .25rem .75rem; font-size: .55em; vertical-align: middle; background: #1e3a8a; color: #fff; border: 1px solid #3b5bdb; border-radius: 4px; cursor: pointer; }
</style>
</head>
<body>
  <h1>Test report: ${escapeHtml(command)}</h1>
  <p class="muted">Run: ${escapeHtml(runAt)} · Environment: ${escapeHtml(environment)} · ${tests.length} tests in ${new Set(tests.map(t => t.file)).size} files</p>
  <p class="totals">
    <span class="badge ${overall}">${overall === 'fail' ? 'FAILED' : overall === 'pass' ? 'PASSED' : 'NOT RUN'}</span>
    <span>${totals.passed} passed</span><span>${totals.failed} failed</span><span>${totals.known} known bug</span><span>${totals.skipped} skipped/not run</span>
    <span>Total time: ${seconds(totals.duration)}</span>
  </p>
  <h2>UAT summary <button id="copy-uat" type="button">Copy UAT table</button> <span id="copy-done" class="muted"></span></h2>
  <p class="muted">Copy UAT table copies these rows as plain text: paste into Excel and each value lands in its own cell, with no colours.</p>
  <table class="uat">
    <tr><th>Test Case ID</th><th>Test Case</th><th>Test Data</th><th>User Actions</th><th>Expected Results</th><th>Status</th></tr>${summaryRows}
  </table>
  <h2>Test cases</h2>${details}
<script>
  const UAT = ${tsvText};
  document.getElementById('copy-uat').addEventListener('click', async () => {
    const done = document.getElementById('copy-done');
    try {
      await navigator.clipboard.writeText(UAT);
    } catch {
      const box = document.createElement('textarea');
      box.value = UAT;
      document.body.appendChild(box);
      box.select();
      document.execCommand('copy');
      box.remove();
    }
    done.textContent = 'Copied. Paste into Excel.';
  });
</script>
</body>
</html>
`;
  }

  printsToStdio() {
    return false;
  }
}

module.exports = FileReport;
