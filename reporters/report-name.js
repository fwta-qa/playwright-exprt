// report-name.js
// Names the combined report after the npm script that started the run, so each command has its own
// folder: `npm run test:haven:smoke` -> reports/test-haven-smoke/<date_time>.html.
// Pure: the caller passes the script name (npm sets it as npm_lifecycle_event).

// A run started without npm (for example `npx playwright test`) goes to this folder.
const DIRECT_RUN = 'playwright-test';

// Folder name for a script: Windows does not allow ":" in names, so anything other than letters,
// digits, "_" and "-" becomes "-" (dots too, so the name can never be ".." or point elsewhere).
// npx also sets npm_lifecycle_event, to "npx": that is not a script, so it counts as a direct run.
const scriptOf = scriptName => {
  const name = String(scriptName || '').trim();
  return name === 'npx' ? '' : name;
};

// A ":headed" script shares the folder of its base script (same tests, only the browser is visible).
function reportFolder(scriptName) {
  const name = scriptOf(scriptName).replace(/:headed$/, '');
  return name.replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '') || DIRECT_RUN;
}

// The command shown in the report heading.
function reportCommand(scriptName) {
  const name = scriptOf(scriptName);
  return name ? `npm run ${name}` : 'npx playwright test';
}

// The command that opens Playwright's interactive report: `npm run report:<module>`.
function showReportCommand(moduleName) {
  const name = String(moduleName || '').trim().toLowerCase();
  return /^[a-z0-9-]+$/.test(name) ? `npm run report:${name}` : 'npx playwright show-report';
}

module.exports = { DIRECT_RUN, reportFolder, reportCommand, showReportCommand };
