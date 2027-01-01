// playwright.config.js
const { defineConfig, devices } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './test-files',

  // The tests share one SSO account (a second login ends the first session) and each one hands its
  // application to the next, so run one test at a time.
  workers: 1,
  fullyParallel: false,

  // Base time limit per test. exprt-al-autofill.test.js sets its own with test.setTimeout(), scaled to
  // EXPAT_COUNT (each extra worker adds a full 5-page worker form) and SLOW_NETWORK.
  timeout: 600000,

  reporter: [
    ['list'],
    // One report per run, covering every test the command ran: reports/<npm-script>/<date_time>.html
    [
      './reporters/file-report.js',
      {
        outputDir: 'reports',
        module: 'exprt',
        // Notes the tests record that are the actual test data: shown in the Test Data column as "Type: value".
        // (Values recorded with recordTestData() need no entry here.)
        dataNoteTypes: ['Draft created and deleted'],
      },
    ],
    // Interactive report for the whole run, with traces and videos for failures. `npm run report:exprt` opens it.
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
  ],

  use: {
    ...devices['Desktop Chrome'],
    // A click or fill that can't happen (for example a pop-up left open over the form) fails after 20 s instead of
    // waiting for the whole test time limit (same as HAVEN). Waits that give their own timeout keep it.
    actionTimeout: 20000,
    screenshot: 'on', // screenshot at the end of every test, as evidence
    trace: 'retain-on-failure', // step-by-step replay for failed tests
    video: 'retain-on-failure',
  },

  // `npm run test:exprt` runs only `check` (read-only). Business order for the full run
  // (`npm run test:exprt:end2end`): check -> login -> autofill -> admin -> evdr.
  // Each project depends on the one before, so a failure stops the rest, and all three end up in ONE report.
  // The single-feature scripts (`test:exprt:admin` and so on) use --no-deps, so they run only that file.
  projects: [
    {
      // Read-only health check of every EXPRT page (what `npm run test:exprt` runs). Safe for live: the only
      // drafts it creates (New and Renew Application) it deletes again. Runs first: if it fails, nothing else runs.
      name: 'check',
      testMatch: /exprt-health-check\.test\.js$/,
      timeout: 120000,
    },
    {
      // Read-only: status filters, Filter, Sort by Date, pages and search on both lists. Runs with `npm run test:exprt`
      // too. Nothing depends on it, so a list problem doesn't stop the other projects.
      name: 'listing',
      testMatch: /exprt-listing\.test\.js$/,
      timeout: 180000,
    },
    {
      // SSO login, company choice and EXPRT access. Read-only.
      name: 'login',
      testMatch: /exprt-login-and-access\.test\.js$/,
      dependencies: ['check'],
      timeout: 120000,
    },
    // The projects below change data. Each depends only on `check`, not on the one before it: a dependency
    // ignores --grep, so with several autofill scenarios `test:exprt:smoke` would otherwise run all of them.
    // With one worker the projects run in the order listed here, so admin approves the application autofill has
    // just submitted, and eVDR submits its worker (same arrangement as HAVEN).
    {
      // Employer: fills in and submits an AL application, one test per scenario (test-files/data/exprt-scenarios.js).
      name: 'autofill',
      testMatch: /exprt-al-autofill\.test\.js$/,
      dependencies: ['check'],
    },
    {
      // Officers approve the application stage by stage, then the employer pays. One test per approval scenario.
      name: 'admin',
      testMatch: /exprt-admin-approval\.test\.js$/,
      dependencies: ['check'],
      // Up to 15 minutes waiting for the first officer to be assigned, then seven officer stages, each with its
      // own login, plus the payment.
      timeout: 1800000,
      // Each stage opens a browser session per officer. Stitching their traces together breaks and makes very
      // large files (same as HAVEN), so this test keeps only the screenshots it attaches at every stage.
      use: { trace: 'off', video: 'off' },
    },
    {
      // eVDR: the employer submits the worker, then the JIMS HQ officer submits it.
      name: 'evdr',
      testMatch: /exprt-evdr-submission\.test\.js$/,
      dependencies: ['check'],
      use: { trace: 'off', video: 'off' },
    },
  ],
});
