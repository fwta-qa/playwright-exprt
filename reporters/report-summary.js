// report-summary.js
// The results of a run as Markdown, for the GitHub Actions job summary (the run's page on GitHub).
// file-report.js appends it to the file GitHub names in GITHUB_STEP_SUMMARY. Pure: data in, text out.

// Keeps a table cell on one line and stops "|" from ending the cell.
const cell = value => String(value ?? '').replace(/\r?\n+/g, ' ').replace(/\|/g, '\\|').trim();

const ICON = { PASS: '✅', FAIL: '❌', 'KNOWN BUG': '🟠', 'FIXED?': '❓', SKIPPED: '⏭️', 'NOT RUN': '⏭️' };

// run:    { command, environment, reportFile }
// totals: { passed, failed, known, skipped, duration (ms) }
// tests:  [{ id, testCase, title, status: { label }, duration (ms), errors: [string] }]
function summaryMarkdown(run, totals, tests) {
  const overall = totals.failed > 0 ? '❌ FAILED' : totals.passed > 0 ? '✅ PASSED' : '⏭️ NOT RUN';
  const minutes = (totals.duration / 60000).toFixed(1);
  const lines = [
    `## ${overall}: \`${cell(run.command)}\``,
    '',
    `${totals.passed} passed, ${totals.failed} failed, ${totals.known} known bug, ${totals.skipped} skipped/not run · ${minutes} min` +
      (run.environment ? ` · ${cell(run.environment)}` : ''),
    '',
    '| Status | Test Case ID | Test Case | Time |',
    '|---|---|---|---|',
    ...tests.map(t =>
      `| ${ICON[t.status.label] || ''} ${cell(t.status.label)} | ${cell(t.id)} | ${cell(t.testCase || t.title)} | ${(t.duration / 1000).toFixed(1)}s |`
    ),
  ];
  const failed = tests.filter(t => t.status.label === 'FAIL' && t.errors && t.errors.length);
  if (failed.length) {
    lines.push('', '### Why it failed', '');
    for (const t of failed) lines.push(`- **${cell(t.id || t.title)}**: ${cell(t.errors[0].split('\n')[0]).slice(0, 300)}`);
  }
  if (run.reportFile) lines.push('', `The full report (UAT table, steps, screenshots) is the artifact **${cell(run.reportFile)}** below: click it to open it in the browser.`);
  return `${lines.join('\n')}\n`;
}

module.exports = { summaryMarkdown };
