# EXPRT — Automated Test Guide

Playwright tests for the **EXPRT** module (Expatriate AL / Approval Letter application) on the Aliance SSO / Genesis portal. The tests log in through SSO, choose the company and open EXPRT, and either look at every page (the health check, safe on any environment) or fill in and submit an AL application, walk it through every officer's approval and the payment, and submit the worker through eVDR (demo and test environments only).

---

## Test Levels

> **Every script name includes `exprt`** (`npm run test:exprt`, `npm run test:exprt:autofill`, `npm run report:exprt` and so on). EXPRT shares its frontend repository with SANSOLS and HAVEN, so a CI run or a report has to show which module it tested. There is no plain `npm test`.

Every script, the test files it runs, whether it is safe on the live site, and about how long it takes. Times depend mostly on the number of workers in the scenario (each extra worker adds a full 5-page worker form) and on how long the QA Tools API takes to name the next officer. A `:headed` script runs the same tests with a visible browser.

**Safe on live** means the script only reads: it creates, submits, approves or pays for nothing. The only exception is TC-CHECK-007 and 008, which open New and Renew Application (EXPRT creates a draft as soon as Proceed is clicked) and then delete exactly that draft. Scripts marked **No** change real data. The admin and eVDR tests also need the QA Tools API, which only exists on demo.

### Main levels

| Script | Test files it runs | Safe on live? | Time |
|--------|--------------------|---------------|------|
| `npm run test:exprt` | `exprt-health-check`, `exprt-listing` (20 tests) | **Yes** | about 3 min |
| `npm run test:exprt:headed` | Same as `test:exprt` | **Yes** | about 3 min |
| `npm run test:exprt:smoke` | `exprt-health-check`, `exprt-listing`, then the `@smoke` test of `exprt-al-autofill` (TC-AL-001), `exprt-admin-approval` (TC-ADMIN-001) and `exprt-evdr-submission` (23 tests, one report). The login test is left out, as in HAVEN: TC-CHECK-001 logs in the same way | **No**: submits 1 new EP application with 1 Specialist worker, approves and pays for it, submits the worker through eVDR; demo only | about 8.5 min |
| `npm run test:exprt:smoke:headed` | Same as `test:exprt:smoke` | **No** | about 8.5 min |
| `npm run test:exprt:end2end` | Every test of every file, every scenario in `test-files/data/exprt-scenarios.js` (one report). If a health check fails, the login, application, approval and eVDR tests don't run. | **No**: creates, submits, approves and pays for one application per scenario, submits its worker through eVDR; demo only | about 35 min (12 application scenarios, the login test, then 1 approval and 1 eVDR) |
| `npm run test:exprt:end2end:headed` | Same as `test:exprt:end2end` | **No** | not measured |

### One feature at a time

The scripts below run one test file only (`--no-deps`), without the tests before it. `listing` never needed the health check.

| Script | Test files it runs | Safe on live? | Time |
|--------|--------------------|---------------|------|
| `npm run test:exprt:listing` (`:headed`) | `exprt-listing` (12 tests: status filters, every Filter item, combined filters, sort, pages, search, Licences) | **Yes** | about 2 min |
| `npm run test:exprt:login` (`:headed`) | `exprt-login-and-access` (1 test: login, company, open EXPRT) | **Yes** | about 15 s |
| `npm run test:exprt:login:smoke` | `exprt-login-and-access`, `@smoke` test (1 test) | **Yes** | about 15 s |
| `npm run test:exprt:autofill` (`:headed`) | `exprt-al-autofill` (all 12 application scenarios, TC-AL-001 to 012) | **No**: creates and submits 1 application per scenario (10 today; TC-AL-004 leaves a draft and TC-AL-009 submits one with a MASCO Code while the company has no HOR) | about 25 min |
| `npm run test:exprt:autofill:smoke` | `exprt-al-autofill`, `@smoke` scenario (TC-AL-001) | **No**: creates and submits 1 application | about 2 min |
| `npm run test:exprt:admin` (`:headed`) | `exprt-admin-approval` (every approval scenario; today only TC-ADMIN-001: every officer stage, Promote Proforma, payment) | **No**: approves and pays for 1 application; demo only | about 2.5 min, plus up to 15 min waiting for the first officer |
| `npm run test:exprt:admin:smoke` | `exprt-admin-approval`, `@smoke` scenario (TC-ADMIN-001) | **No**: approves and pays for 1 application; demo only | about 2.5 min |
| `npm run test:exprt:evdr` (`:headed`) | `exprt-evdr-submission` (1 test: employer and officer eVDR submission) | **No**: submits 1 worker through eVDR; demo only | about 1 min |

### Other scripts

| Script | What it does | Safe on live? | Time |
|--------|--------------|---------------|------|
| `npm run test:exprt:tc <ID> [<ID> ...]` (`:headed`) | Only the test cases you name, from any file, in one run and one report (see [Running one test case](#running-one-test-case)) | Depends on the IDs: TC-CHECK, TC-LIST and TC-EXPRT **Yes**; TC-AL, TC-ADMIN and TC-EVDR **No** | the time of those tests |
| `npm run test:exprt:tc` | Lists every test case ID and title, by project | **Yes** | a few seconds |
| `npm run test:exprt:list` | Lists every test without running it | **Yes** | a few seconds |
| `npm run test:exprt:unit` | Unit tests for the report naming and clean-up rules (`reporters/*.unit.test.js`) and for reading the application cards (`helpers/exprt-cards.unit.test.js`). No browser, no site, no settings. | **Yes** | about 1 s |
| `npm run test:exprt:ui` | Opens Playwright's interactive UI runner | Depends on what you run | — |
| `npm run report:exprt` | Opens the interactive report of the last run | **Yes** | instant |

**What each feature script needs first:** `admin` needs a Submitted application (run `test:exprt:autofill`, or set `APPLICATION_ID` and `APPLICATION_REF_NO`), and `evdr` needs an application that is approved **and** paid (run `test:exprt:admin`). `npm run test:exprt:smoke` and `test:exprt:end2end` run them in that order. See [How the tests hand off](#how-the-tests-hand-off).

The full list of commands, with what each one checks, is under [Useful Commands](#useful-commands).

---

## Quick Start

**1. Install Node.js (LTS).** Download it from https://nodejs.org, keep the default settings, and make sure "Add to PATH" is ticked. Then close and reopen your terminal and check:

```
node --version
npm --version
```

If `npm` is not recognized, run this in PowerShell and try again:

```
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

**2. Install the dependencies**, from the project root:

```
npm install
npx playwright install chromium
```

**3. Create your `.env`.** Copy `env.example` to `.env` and fill in the values (see [Configuration](#configuration)). The [upload files](#upload-files) are in `exprt-testfile/`; set `UPLOAD_DIR` only to use another folder.

**4. Run the health check** (read-only: logs in, chooses the company and looks at every EXPRT page):

```
npm run test:exprt
```

To watch it in a real browser window, run `npm run test:exprt:headed`.

**5. Run the employer application:**

```
npm run test:exprt:autofill
```

To watch it in a real browser window, run `npm run test:exprt:autofill:headed`. It fills in and **submits** an application for every scenario in `test-files/data/exprt-scenarios.js` (see [Scenarios](#scenarios)).

---

## Configuration

`.env` only says **where** to test and **with which accounts**. **What** to test (new or renew, pass type, workers, each officer's decision, ...) is in the [scenario file](#scenarios): you choose a scenario by running its script, not by editing `.env`. `env.example` has every variable with a comment.

### Login

| Variable | Purpose |
|---|---|
| `SSO_URL` | The SSO login page of the environment to test, for example `https://demo.sarawakforeignworkers.com/sso/login/`. If empty, the code falls back to `https://demo.aliance.club/sso/login/`. |
| `GMAIL_ADDRESS` | The registered employer account's email. The tests type it on the login page. Required. |
| `DECOY_OTP` | `true` types the fixed `DECOY_OTP_CODE` instead of reading the OTP from Gmail. Use `true` on demo and dev. `false` needs the [Gmail setup](#appendix--real-otp-from-gmail-optional). |
| `DECOY_OTP_CODE` | The fixed 6-digit OTP the environment accepts (default `122222`). |
| `USE_2FA` | `true` only if the login page needs a click on "Login Via 2FA Code" before the OTP boxes appear (default `false`). |
| `SLOW_NETWORK` | Multiplies every wait and the test time limit, for example `1.5` or `2` on a slow connection (default `1`). |
| `OPEN_REPORT` | `true` (default) opens the run's report in your browser when the run ends. `false` turns it off. Never opens in CI. |
| `REPORT_KEEP`, `REPORT_MAX_AGE_DAYS` | Local report clean-up: reports kept per command (default `10`) and the maximum age in days (default `30`). `0` turns a limit off. |
| `COMPANY_NAME` | The company to pick after login. |
| `MODULE_NAME` | The module tile the employer opens (default `EXPRT`). |
| `MODULE_NAME_ADMIN` | The tile officers open after login (`Genesis`, the gateway into the SANSOLS admin area). |
| `MODULE_NAME_EVDR` | The eVDR module tile on the employer dashboard (default `eVDR`). |
| `UPLOAD_DIR` | Folder with the [upload files](#upload-files). Empty uses `exprt-testfile/` in this project. |

### QA Tools and a specific application (`exprt-admin-approval`, `exprt-evdr-submission`)

| Variable | Purpose |
|---|---|
| `QA_TOOLS_BASE_URL` | The QA Tools API. It names the officer REQUIRED at each stage and skips the proforma period. **It must belong to the same environment as `SSO_URL`**: for demo use `https://api-demo.e-vdr.com`. The dev dashboard (`https://api-dev.e-vdr.com`) does not know demo applications and answers `[]`, so the admin test finds no officer. |
| `QA_TOOLS_USERNAME`, `QA_TOOLS_PASSWORD` | QA Tools login. Ask the QA team. **Put the password in double quotes** (`QA_TOOLS_PASSWORD="#..."`): without quotes, a value starting with `#` is read as a comment and comes through empty. |
| `APPLICATION_ID`, `APPLICATION_REF_NO` | Run the admin or eVDR test against a specific application: the UUID from `?id=` in the address and the short "No. XXXXXX" reference. Set both or neither. Empty uses the last application from `.test-state/`. |

| Variable | Purpose |
|---|---|
| `APPLICATION_ID_EVDR` | The numeric eVDR record id from the Visa Form address (for example `.../licence_expat/?id=1481`). Only used to find the eVDR officer through the QA Tools API. Empty uses the id the test captured, or `.test-state/last-evdr-application-id.json`. |

`.env` holds the test account and the QA Tools login, so never commit it. It is listed in `.gitignore`.

### Upload files

The autofill test uploads these files from `UPLOAD_DIR` (empty: `exprt-testfile/` in this project). Its first step checks that every file it needs is there:

`radio-ad.pdf`, `face.jpeg`, `passport.jpg`, `certifcate.png` (spelled like this), `resume.pdf`, `site.jpg`, `transfer.png`, `letter.jpeg`, `IC.png`, `LHDN.png`, `chart.pdf`, and for renewals also `5U3G3R.pdf`, `payslip.jpg` and `incometax.jpg`.

### Scenarios

What the application and approval tests do is in `test-files/data/exprt-scenarios.js`. **Each entry is one test**, with its own ID, title and tags, so every scenario shows as its own row in the report. To run a scenario, run its script or tag (for example `npm run test:exprt:autofill:smoke`, or `npx playwright test --project=autofill --no-deps --grep TC-AL-001`); you never edit `.env` for it. To add a scenario, add an entry to the list.

`APPLICATION_SCENARIOS` (`exprt-al-autofill`), field `application`:

| Field | Values |
|---|---|
| `type` | `'new'` or `'renew'`. A renewal always uses Employment Pass, has no worker-type menu and fills the Employment Pass History page. |
| `pass` | `'ep'` (Employment Pass) or `'pvp'` (Professional Visit Pass, "COMING SOON" on demo). |
| `workers` | One entry per expatriate worker. Either just its type, `'specialist'` (Specialist / Shareholding), `'crossposting'` or `'others'`, or an object with the fields below. For a renewal the entries only give the number of workers. |
| `workers[].type` | As above. |
| `workers[].job` | How the Job Position is chosen: `'random'` (default: HOR or MASCO Code when both exist), `'hor'` or `'masco'`. An Others worker only offers HOR; a renewal only offers MASCO. |
| `workers[].qualifications` | Academic Qualification sections to fill (default `1`; "Add More Qualification" adds the others). |
| `workers[].experiences` | Work experiences to fill (default `1`; "Add more experience" adds the others). |
| `workers[].candidates` | Local Understudy Candidates for this worker (default `0`). |
| `submit` | `true` clicks the final Submit on the Employer's Declaration. `false` fills in everything and stops before Submit. |

`APPROVAL_SCENARIOS` (`exprt-admin-approval`), fields `approval` and `payment`:

| Field | Values |
|---|---|
| `approval.recommendation` | Each JIMS-style stage, per worker: `'recommend'`, `'not_recommend'` or `'random'`. |
| `approval.siteInspection` | JKLE stage: `false` unticks Site Inspection Required (which shows the Recommend control), `true` leaves it ticked. |
| `approval.dss` | ILMU Director stage: `'optional'` or `'mandatory'` (adds the Deputy State Secretary stage). |
| `approval.stateSecretary` | Last stage: `'approve'`, `'reject'` or `'random'`. |
| `approval.jkleAgency` | Answer to "No Mandatory JKLE Agency Selected": `'confirm'` or `'cancel'`. |
| `approval.accept` | `true` clicks ACCEPT / SUBMIT / REVIEW at every stage. `false` only fills in and saves each stage, so the application does not move on. |
| `payment.ewallet` | Use eWallet credits for the payment when the balance is above RM 0.00. |

The scenarios today:

| ID | Tag | Scenario |
|----|-----|----------|
| TC-AL-001 | `@autofill` `@smoke` | 1 Specialist worker |
| TC-AL-002 | `@autofill` | 2 Specialist workers |
| TC-AL-003 | `@autofill` | 1 Cross-Posting worker |
| TC-AL-004 | `@autofill` | 1 Others worker (needs an HOR, see Findings) |
| TC-AL-005 | `@autofill` | 1 Specialist and 1 Cross-Posting worker |
| TC-AL-006 | `@autofill` | 1 Specialist worker with 1 local candidate |
| TC-AL-007 | `@autofill` | 3 workers (Specialist, Cross-Posting, Specialist); only worker 2 has a local candidate |
| TC-AL-008 | `@autofill` | 1 Specialist worker with 2 local candidates |
| TC-AL-009 | `@autofill` | 1 Specialist worker, Job Position from HOR (needs an HOR, see Findings) |
| TC-AL-010 | `@autofill` | 1 Specialist worker, Job Position as a MASCO Code |
| TC-AL-011 | `@autofill` | 1 Specialist worker with 2 academic qualifications |
| TC-AL-012 | `@autofill` | 1 Specialist worker with 2 work experiences |
| TC-ADMIN-001 | `@admin` `@smoke` | Every officer recommends, Site Inspection not required, DSS optional, State Secretary approves, JKLE agency pop-up confirmed, every stage accepted; paid without eWallet |

Every application scenario is a new EP application that is submitted. Planned next (not written yet): renewal for the application; DSS mandatory, State Secretary reject, Not Recommend and Site Inspection required for the approval.

---

## Project Structure

```
playwright-exprt/
├── test-files/
│   ├── data/
│   │   ├── exprt-listing.js             ← fixed values for the list tests (division, MSIC code, no-match values)
│   │   └── exprt-scenarios.js           ← what each application and approval test does (one entry = one test)
│   ├── exprt-health-check.test.js       ← read-only health check, what `npm run test:exprt` runs (TC-CHECK-001 to 008)
│   ├── exprt-listing.test.js            ← read-only: filters, sort, pages and search on both lists (TC-LIST-001 to 012)
│   ├── exprt-login-and-access.test.js   ← read-only: SSO login, choose the company, open EXPRT (TC-EXPRT-001)
│   ├── exprt-al-autofill.test.js        ← employer: fills in and submits an AL application per scenario
│   ├── exprt-admin-approval.test.js     ← officers: every approval stage, Promote Proforma, then the employer pays
│   └── exprt-evdr-submission.test.js    ← eVDR: employer submits the worker, then the JIMS HQ officer submits it
├── helpers/
│   ├── login-helpers.js                 ← SSO login and OTP (with retries), company and module selection, officer login
│   ├── exprt-session.js                 ← when a saved employer session may be reused (pure; exprt-session.unit.test.js)
│   ├── exprt-settle.js                  ← "wait until the API calls have finished", instead of fixed pauses (exprt-settle.unit.test.js)
│   ├── qa-api-helpers.js                ← QA Tools API: REQUIRED officer lookup, Promote Proforma
│   ├── exprt-auth.js                    ← the employer's way into EXPRT as report steps: login, company, open EXPRT
│   ├── exprt-cards.js                   ← reads application cards and numbers (pure; exprt-cards.unit.test.js)
│   ├── exprt-cleanup.js                 ← finds an application card and deletes a draft the test created
│   ├── exprt-lists.js                   ← list controls: Filter items, chips, Sort by Date, statuses, rows per page, search
│   └── test-case.js                     ← testCase(), recordTestData() and attachScreenshot() for the report
├── scripts/
│   ├── run-tc.js                        ← npm run test:exprt:tc <ID>: runs chosen test cases from any file
│   └── tc-select.js                     ← picks the projects and titles for the IDs (pure; tc-select.unit.test.js)
├── reporters/                           ← the same files as HAVEN's reporters/
│   ├── file-report.js                   ← writes one report per run (all the tests the command ran)
│   ├── report-name.js                   ← names the report folder after the npm script
│   ├── report-cleanup.js                ← keeps the newest 10 reports per command, none older than 30 days
│   └── *.unit.test.js                   ← unit tests for the naming and clean-up rules (npm run test:exprt:unit)
├── .test-state/                         ← application ids handed from one test to the next (not in git)
├── reports/                             ← one report per run, in a folder per command, newest 10 each (not in git)
├── playwright-report/                   ← interactive report for the last run (not in git)
├── test-results/                        ← traces and videos of failed tests (wiped every run, not in git)
├── playwright.config.js                 ← projects, run order, time limit, report and screenshot settings
├── gmail-auth.js, debug-gmail.js        ← optional Gmail OTP helpers (only for DECOY_OTP=false)
├── env.example
└── .env                                 ← your settings (not in git)
```

The tests run as six Playwright projects in business order: `check` (health check) first, `listing` (lists, read-only; nothing waits for it, so a list problem doesn't stop the rest), then `login`, `autofill`, `admin` and `evdr`. Those four each depend on `check` only (a dependency would ignore `--grep`, so chaining them would run every scenario in `:smoke`); they still run in business order because the config uses one worker, as in HAVEN. `npm run test:exprt` runs `check` and `listing`. `npm run test:exprt:smoke` and `test:exprt:end2end` run all six in one Playwright run, so they end up in one report; if the health check fails, the rest is not run and shows as **NOT RUN**. The single-feature scripts use `--no-deps`, so `npm run test:exprt:admin` runs only the admin test.

---

## Running in GitHub Actions

Use `npm run test:exprt` in CI (the health check and the list tests). It is read-only, so it is safe against any environment, including live. It creates one New and one Renew draft and deletes them again (see TC-CHECK-007 and 008). No workflow is in the repository yet; the HAVEN README has an example to copy, with `exprt` in place of `haven`.

The pipeline needs:

| Item | Detail |
|------|--------|
| Node.js | 22 |
| Install | `npm ci`, then `npx playwright install --with-deps chromium` |
| Secrets | `SSO_URL`, `GMAIL_ADDRESS`, `DECOY_OTP=true`, `DECOY_OTP_CODE`, `COMPANY_NAME`. Store them as repository secrets. The health check doesn't use the QA Tools API. |
| `CI` | GitHub Actions sets `CI=true`, which stops the report from opening in a browser. |
| `concurrency` | One group per test account: a second login on the same account ends the first session. |
| Artifacts | Upload the reports with `if: always()`, name `exprt-reports-${{ github.run_number }}`, `retention-days: 30` (storage is shared with SANSOLS and HAVEN on the same repository). |

---

## What the Test Checks

### `exprt-health-check.test.js` (`npm run test:exprt`)

A read-only check of every EXPRT page. It logs in once (choosing the company) and the eight tests run in order in the same browser session. If the login fails, the rest are skipped.

| ID | Test | Tag | Expected result |
|----|------|-----|-----------------|
| TC-CHECK-001 | Verify able to log in, choose the company and open EXPRT | `@check` | Logs in with the OTP, chooses `COMPANY_NAME`, clicks EXPRT, and the new tab opens on the Applications Listing. |
| TC-CHECK-002 | Verify able to view the Applications Listing | `@check` | **EP** in the menu opens Applications Listing with the status filters (All, Draft, Pending Action, In Progress, Approved, Rejected), Filter, Sort by Date, Search, the "+" button and its number of results. The site version from the footer is added to the report. |
| TC-CHECK-003 | Verify able to view the Licences listing | `@check` | **Labour Licence** opens Licences with its status filters (All, Pending Action, In Progress, Approved, Rejected), Filter, Sort by Date, Search and its number of results. |
| TC-CHECK-004 | Verify able to view Roles & Permissions | `@check` | **Settings** opens Roles & Permissions with Roles Management, Permissions Management, the company roles (Company Admin and so on) and the System Users table. Nothing is changed. |
| TC-CHECK-005 | Verify able to open an application | `@check` | Clicking the first application that is not a draft opens Application Details with its number, status and sections 01 to 04 (a draft opens its form). Nothing is changed. |
| TC-CHECK-006 | Verify able to open a labour licence | `@check` | Clicking the first licence card opens Labour Licence Details (`/license_applications/view/?id=`) with "Labour Licence (number)", for example `9UT6S5-JWO-01`. **Skipped** when the company has no licence. Licence cards are built differently from application cards (see `LICENCE_CARD` in `helpers/exprt-cleanup.js`). |
| TC-CHECK-007 | Verify able to open a New Application draft and delete it | `@check` | "+" offers New and Renew Application. New Application > Employment Pass (SELECT) > Proceed on Important Notes opens "Add New Application" with the application number. The draft is deleted afterwards (Delete, "Confirm Deletion", DELETE) and is no longer listed. |
| TC-CHECK-008 | Verify able to open a Renew Application draft and delete it | `@check` | The same with Renew Application: the draft opens on "Add Renewal Application" and is deleted afterwards. |

EXPRT creates the draft as soon as Proceed is clicked. TC-CHECK-007 and 008 delete exactly the draft they created, found by the number on the form, even when a check fails. If the form never opened, the draft is the one application that was not in the list before the test. If the test cannot tell which draft it created, it deletes nothing and adds a "Finding" note to the report.

### `exprt-listing.test.js` (`npm run test:exprt`, `npm run test:exprt:listing`)

Read-only checks of every list control. Filtering, sorting, search and pages happen in the browser (no request is sent), and an applied filter shows as a chip with an X above the list. The expected results are worked out from the list itself, or from the list data the page loads, so the tests work with whatever applications the account has. Fixed values are in `test-files/data/exprt-listing.js`. The tests are independent: one failing doesn't stop the others.

| ID | Test | Tag | Expected result |
|----|------|-----|-----------------|
| TC-LIST-001 | Verify able to filter Applications by status | `@check` `@smoke` | Each status (Draft, Pending Action, In Progress, Approved, Rejected) shows only cards with that status, its count matches "N results", and the counts add up to All. |
| TC-LIST-002 | Verify able to filter Applications by Type | `@check` `@smoke` | Filter > Type > New or Renew shows only that type, with a chip; New + Renew = all; removing the chip shows every application. |
| TC-LIST-003 | Verify able to filter Applications by Division | `@check` `@smoke` | Filter > Division > KUCHING shows exactly the applications whose division is KUCHING in the list data (drafts have none yet), with a chip. The list data is used because a card with several workers shows "Place of Employment -". |
| TC-LIST-004 | Verify able to filter Applications by MSIC Code | `@check` `@smoke` | Filter > MSIC Code > 96099 shows exactly the applications with that code in the list data, with a chip. |
| TC-LIST-005 | Verify able to filter Applications by Date Applied | `@check` `@smoke` | From/To over the month of an application shows exactly the applications applied in that month (drafts have only a Date Saved), with a "dd/mm/yyyy - dd/mm/yyyy" chip. |
| TC-LIST-006 | Verify able to filter Applications by Expatriate Name | `@check` `@smoke` | A full name, then part of it in lower case, show exactly that expatriate's applications; a name nobody has shows "No applications found". Also checks Clear (see Findings). |
| TC-LIST-007 | Verify able to filter Applications by Passport No. and NRIC Number | `@check` `@smoke` | A passport and an NRIC from the list show exactly their applications; an NRIC nobody has (000000000000) shows none. Also checks an NRIC with letters (see Findings). |
| TC-LIST-008 | Verify able to combine filters and remove them one by one | `@check` `@smoke` | Type Renew plus Division KUCHING show both chips and only applications matching both; removing one chip leaves the other filter; removing both shows every application. |
| TC-LIST-009 | Verify able to sort Applications by date | `@check` `@smoke` | Sort by Date > Descending lists the newest date first, Ascending the oldest first. |
| TC-LIST-010 | Verify able to change pages and rows per page | `@check` `@smoke` | Every page shows different applications and each application is on exactly one page; "<" is disabled on page 1 and ">" on the last; Rows per page 100 shows every application on one page. |
| TC-LIST-011 | Verify able to search every application number | `@check` `@smoke` | Each application number on the list finds its card; lower case and the first 4 characters find it too; a number nobody has shows "No applications found"; clearing shows every application. |
| TC-LIST-012 | Verify able to use status, Filter, Sort and Search on Licences | `@check` `@smoke` | Each status shows as many licence cards as its count, each with a status of that tab (a SUBMITTED licence is listed under In Progress), and the counts add up to All; Filter offers Division, MSIC Code, Date Applied, Expatriate Name, Passport No. and NRIC Number (no Type); Sort offers Ascending and Descending; search works. The Licence filters are checked for their options only, not their results. |

### `exprt-login-and-access.test.js` (`npm run test:exprt:login`)

The same as HAVEN's login test, with one extra step: an EXPRT employer account belongs to a company, so after login the employer chooses the company (`COMPANY_NAME`) before the EXPRT tile appears. Read-only.

| ID | Test | Tag | Expected result |
|----|------|-----|-----------------|
| TC-EXPRT-001 | Verify able to log in with OTP, choose the company and open EXPRT | `@login` `@smoke` | Logs in with the OTP and leaves the SSO login page. The company list shows `COMPANY_NAME`; after choosing it the dashboard shows the EXPRT tile; clicking it opens the EXPRT applications page (`/sansols/expat/applications/` on demo). |

The test stops straight away if `GMAIL_ADDRESS` or `COMPANY_NAME` is not set. Checks of the SSO login page itself (bad email, wrong OTP, throttle) belong to the SSO module's tests.

### `exprt-al-autofill.test.js` (`npm run test:exprt:autofill`)

| ID | Test | Tag | Expected result |
|----|------|-----|-----------------|
| TC-AL-001 | Verify able to submit a new EP application with 1 Specialist expatriate | `@autofill` `@smoke` | The employer logs in, opens EXPRT, and fills in every step of a new Employment Pass application with one Specialist worker. Every phase saves, and the application is submitted. |
| TC-AL-002 | Verify able to submit an application with 2 Specialist expatriates | `@autofill` | Both workers are filled in and the application is submitted. |
| TC-AL-003 | Verify able to submit an application with 1 Cross-Posting expatriate | `@autofill` | Submitted; the Cross-Posting worker also gets the Employee Transfer Letter. |
| TC-AL-004 | Verify able to submit an application with 1 Others expatriate | `@autofill` | Submitted. **Skipped** while the company has no Hiring Outcome Report: an Others worker only offers HOR, so the test stops at the Job Position and leaves the draft. |
| TC-AL-005 | Verify able to submit an application with a Specialist and a Cross-Posting expatriate | `@autofill` | Both workers are filled in, each with its own type, and the application is submitted. |
| TC-AL-006 | Verify able to submit an application with 1 local understudy candidate | `@autofill` | The candidate is added on Local Understudy Candidates and the application is submitted. |
| TC-AL-007 | Verify able to submit an application with 3 expatriates where only one has a local understudy candidate | `@autofill` | Worker 2 gets 1 candidate, workers 1 and 3 none; submitted. |
| TC-AL-008 | Verify able to submit an application with 2 local understudy candidates | `@autofill` | Both candidates are added ("Add More Candidate") and the application is submitted. |
| TC-AL-009 | Verify able to submit an application with the Job Position chosen from HOR | `@autofill` | A Hiring Outcome Report is picked for the Job Position (Job Position and Job Description come from it); submitted. **Skipped** while the company has no HOR (the application is then completed with a MASCO Code). |
| TC-AL-010 | Verify able to submit an application with the Job Position entered as a MASCO Code | `@autofill` | "Enter MASCO Code" is used for the Job Position; submitted. |
| TC-AL-011 | Verify able to submit an application with 2 academic qualifications for an expatriate | `@autofill` | "Add More Qualification" adds Second Qualification, which is filled in with its own proof; submitted. |
| TC-AL-012 | Verify able to submit an application with 2 work experiences for an expatriate | `@autofill` | "Add more experience" adds Second Experience (earlier years than the first), which is filled in; submitted. |

One test per entry in `APPLICATION_SCENARIOS` (see [Scenarios](#scenarios)). What it fills in:
- Login with the OTP, then company and module selection
- A check that every upload file is in `UPLOAD_DIR`
- Corporate Details (pages 1 and 2)
- Expatriate Workers: one per entry in the scenario's `workers`, each with its category
  - The Job Position comes from HOR or a MASCO Code, as the scenario says (`job`; `random` picks one, MASCO if there is no HOR listing)
  - As many Academic Qualification sections, work experiences and local candidates as the scenario gives the worker
  - Malaysian workers get State and NRIC; Date of Birth is filled from the NRIC
  - Names and home addresses match the nationality (Indonesia, India, Philippines and so on)
  - Employment history, 5 place-of-employment photos, and random qualification, marital status and gender
- Renewals (`type: 'renew'`): Employment Pass is forced, the worker-type menu is skipped, and the Employment Pass History page and the extra renewal documents are filled in
- Local Understudy Candidates: per worker, `candidates` of them
- Additional Attachments (including the Employee Transfer Letter for Cross-Posting workers)
- Employer's Declaration with a drawn e-signature
- Final Submit, when the scenario has `submit: true`

The test fails if any phase fails, if a worker did not get the qualifications, work experiences, candidates or Job Position source the scenario asks for ("Filled per worker" in the report lists what was filled), or if the scenario submits and the application does not reach Submitted. The Application No. and ID are saved right after the application is created (so a failure later in the form still leaves usable data), and again at Submit.

### `exprt-admin-approval.test.js` (`npm run test:exprt:admin`)

| ID | Test | Tag | Expected result |
|----|------|-----|-----------------|
| TC-ADMIN-001 | Verify able to approve an AL application through every officer stage and pay | `@admin` `@smoke` | Every REQUIRED officer recommends and accepts their stage, the State Secretary approves, Promote Proforma skips the waiting period, and the employer pays through the FWTA Payment Portal until "Payment Successful". |

One test per entry in `APPROVAL_SCENARIOS` (see [Scenarios](#scenarios)). It works on the application in `.test-state/last-application-id.json` (or `APPLICATION_ID` / `APPLICATION_REF_NO`). Before each stage the QA Tools API (`/qa/approval/waiting/{id}`) is asked which officer is REQUIRED, and the test logs in as that officer in a fresh browser. Right after Submit the API can take a while to name the first officer, so the test asks every 30 seconds for up to 15 minutes. After a stage is accepted the API can still name the previous officer for a moment, so the test asks again every 15 seconds for up to 3 minutes before it calls it "the same officer". The stages, in order:

1. **JIMS (`jims_officer_expat`)**: Recommend or Not Recommend and Remarks, then Accept
2. **JIMS HQ (`jims_hq_officer_expat`)**: the same, then Accept
3. **ILMU Expat (`ilmu_officer_expat`)**: Remarks only, then Submit
4. **JKLE (`ilmu_officer`)**: Site Inspection Required must be unticked before Recommend appears (`approval.siteInspection`); Remarks and Application Remarks, then Submit. The "No Mandatory JKLE Agency Selected" pop-up is answered with `approval.jkleAgency`.
5. **ILMU Director (`ilmu_dir`)**: Recommend or Not Recommend, Remarks, and DSS Review (`approval.dss`), then Review
6. **DSS (`deputy_state_secretary_expat`)**: only when `approval.dss` is `'mandatory'`
7. **State Secretary (`state_secretary`)**: Approve or Reject (`approval.stateSecretary`) and Remarks, then Submit

After the State Secretary:
- The proforma waiting period (normally more than 1 hour) is skipped with the QA Tools API `/qa/approval/promote_proforma/expat/{id}`.
- The employer logs back in, searches for the application and clicks **Pay**. eWallet credits are used if `payment.ewallet` is `true` and there is a balance.
- FWTA Payment Portal: Business is switched to Personal, Full Payment is ticked, bank **FPX Simulator**, Pay Now, the confirmation pop-up, then **Payment Successful** and **Return to Application Page**.

With `approval.accept: false` each stage stops after Save, so the review forms are filled in but the application does not move on. The test passes only when the application was promoted and paid.

### `exprt-evdr-submission.test.js` (`npm run test:exprt:evdr`)

| ID | Test | Tag | Expected result |
|----|------|-----|-----------------|
| TC-EVDR-001 | Verify able to submit a worker through eVDR as the employer and the officer | `@evdr` `@smoke` | The employer adds the worker's Visa Form to the list and submits it with the declaration; the JIMS HQ officer then finds it on the EVDR tab and submits it. |

Employer side:
1. Logs in, opens the **eVDR** tile, then goes to the EXPAT page (the tile opens the NRE menu)
2. Searches by `APPLICATION_REF_NO` and picks one worker at random from the cards with that reference
3. **Person-in-Charge Details**: if they are empty, opens Company Information (pencil icon), fills in Name, Identity Number, Job Position, Phone, Email, business start date and a random Visa Job Name, and saves
4. **Visa Form**: saves the eVDR record id from the address, then fills Entry Point (`LTA KUCHING`), Visa Branch (random; skipped for Malaysian workers), Date of Entry, the passport and proof-of-entry uploads, a random BPP Reference Number, the eVDR Approved Date and the approved-eVDR upload. Skipped if it was filled in on an earlier run.
5. **ADD TO LIST**, **SUBMIT**, and confirms the Employer's Declaration & Undertaking pop-up

Officer side:
6. Asks the QA Tools API for the eVDR record's officer with role `jims_hq_officer_expat`
7. Logs in as that officer, opens `/sansols/admin/applications/?module=expat`, clicks the **EVDR** tab (not EXPRT), searches by `APPLICATION_REF_NO`, picks a matching card and clicks **Submit**

### How the tests hand off

`exprt-al-autofill.test.js` writes the new application's reference number and UUID to `.test-state/last-application-id.json` as soon as the application is created. The file is outside `test-results/` on purpose, because Playwright empties `test-results/` at the start of every run.

`exprt-admin-approval.test.js` and `exprt-evdr-submission.test.js` read that file, unless `APPLICATION_ID` and `APPLICATION_REF_NO` are set in `.env`, which take priority. That lets you re-run a later test against the same application without creating a new one.

`exprt-evdr-submission.test.js` also saves the eVDR record's numeric id to `.test-state/last-evdr-application-id.json` (overridden by `APPLICATION_ID_EVDR`). eVDR only lists applications that are approved **and** paid, so pointing it at an application that hasn't been through `exprt-admin-approval.test.js` fails with "No Applications Found".

### Known bugs

None recorded yet. When a test finds one, mark it with `test.fail(true, 'Known bug: ...')` and list it here.

### Findings to confirm with the developers

- **The demo company has no Hiring Outcome Report (HOR).** The Job Position pop-up shows "No Hiring Outcome Reports available" (2 Jan 2027). An Others worker only offers HOR, so it cannot be completed (TC-AL-004 is skipped and leaves its draft), and TC-AL-009 (HOR) is skipped. Both run once the company `COMPANY_NAME` has an HOR.
- **Applications submitted before 2 Jan 2027 have no work experience.** Since the frontend change of 15 Oct 2026 the "Previous Employment in Malaysia" No / Yes choices are buttons; the test still looked for the old layout, never clicked "Add work experience", and the application was submitted anyway with no work experience. Fixed in the test; TC-AL-001 to 012 now check that each work experience is filled. Worth confirming whether an application without any work experience should be accepted.

- **Search once missed a new draft.** Searching for the draft `IE68P4` right after it was created showed "0 results" although it was listed on page 2, while the draft `MB115Z` was found (31 Dec 2026, v1.10.0-beta.1). TC-LIST-011 now searches every application number and found all of them, so it has not happened again; it may only affect a draft created moments before.
- **Clear does not remove a filter.** In Expatriate Name (and the other text filters), Clear empties the box but the chip stays and the list stays filtered; only the X on the chip removes the filter (TC-LIST-006 adds a "Finding" note when this happens).
- **NRIC Number with letters lists applications.** NRIC Number `ZZZZZZ` shows the 4 applications that have expatriates instead of none; a 12-digit NRIC nobody has correctly shows none. The filter seems to drop letters and then match everything (TC-LIST-007 adds a "Finding" note).
- **An In Progress application card shows no status.** The submitted application `0BRIWC`, waiting for its first officer, is listed under In Progress, but its card reads "NEW Application No. EP 0BRIWC Date Submitted 02/01/2027 …" with no status label; cards in every other status show one (2 Jan 2027). TC-LIST-001 accepts it and adds a "Finding" note.
- **System Users does not list the logged-in user.** Roles & Permissions for the demo company lists one user (`sansolstesting@outlook.com`, company_admin), not the account the tests log in with.

> **One run at a time:** the same account logging in elsewhere ends the older session. Don't run the tests in two places at once (for example the terminal and the editor's Testing panel, or a manual login in a browser).

---

## Useful Commands

> **Every script name includes `exprt`** (`npm run test:exprt`, `npm run report:exprt` and so on). There is no plain `npm test`.

| Command | What it does |
|---|---|
| `npm run test:exprt` | Default read-only checks: the health check (TC-CHECK-001 to 008) and the list checks (TC-LIST-001 to 012). Safe on every environment, including live. This is the command for CI. About 3 minutes. |
| `npm run test:exprt:listing` | Runs `exprt-listing.test.js` only: TC-LIST-001 to 012 (statuses, every Filter item, combined filters, sort, pages, search, Licences). Read-only. About 2 minutes. |
| `npm run test:exprt:listing:headed` | Same as above, with a visible browser |
| `npm run test:exprt:headed` | Same as `npm run test:exprt`, with a visible browser |
| `npm run test:exprt:smoke` | The read-only checks, then the happy path of each feature in business order (one report): TC-AL-001 (submit 1 new EP application, 1 Specialist worker), TC-ADMIN-001 (every officer stage, Promote Proforma, payment), then eVDR. Demo only. About 8.5 minutes. |
| `npm run test:exprt:smoke:headed` | Same as above, with a visible browser |
| `npm run test:exprt:end2end` | Every test and every scenario in business order, in one run and one report. If the health check fails, the rest is not run. Demo only. |
| `npm run test:exprt:end2end:headed` | Same as `npm run test:exprt:end2end`, with a visible browser (the admin test opens one browser window per officer) |
| `npm run test:exprt:login` | Runs `exprt-login-and-access.test.js`: SSO login with the OTP, choose the company, open EXPRT. Read-only. About 15 seconds. |
| `npm run test:exprt:login:headed` | Same as above, with a visible browser |
| `npm run test:exprt:login:smoke` | Same as `npm run test:exprt:login`: the login happy path has one test (`@smoke`) |
| `npm run test:exprt:autofill` | Runs `exprt-al-autofill.test.js` only: one employer AL application per scenario in `APPLICATION_SCENARIOS`. |
| `npm run test:exprt:autofill:headed` | Same as above, with a visible browser |
| `npm run test:exprt:autofill:smoke` | The `@smoke` application scenario only (TC-AL-001) |
| `npm run test:exprt:admin` | Runs `exprt-admin-approval.test.js` only: every officer stage, Promote Proforma and the payment, per scenario in `APPROVAL_SCENARIOS`. Uses the last application from `.test-state/` or `APPLICATION_ID`. |
| `npm run test:exprt:admin:headed` | Same as above, with a visible browser |
| `npm run test:exprt:admin:smoke` | The `@smoke` approval scenario only (TC-ADMIN-001) |
| `npm run test:exprt:evdr` | Runs `exprt-evdr-submission.test.js` only: the eVDR submission on the employer and officer side. Needs an approved and paid application. |
| `npm run test:exprt:evdr:headed` | Same as above, with a visible browser |
| `npm run test:exprt:tc TC-AL-009` | Runs only the test cases named, from any file: `npm run test:exprt:tc TC-AL-009 TC-LIST-003`. See [Running one test case](#running-one-test-case). |
| `npm run test:exprt:tc:headed TC-AL-012` | Same, with a visible browser |
| `npm run test:exprt:tc` | Lists every test case ID and title |
| `npm run test:exprt:list` | Lists every test in `test-files/` without running them |
| `npm run test:exprt:unit` | Runs the unit tests for the report naming and clean-up rules and for reading the application cards. Needs no browser, site or `.env`. About 1 second. |
| `npm run test:exprt:ui` | Opens Playwright's interactive UI runner |
| `npm run report:exprt` | Opens the HTML report from the last run in your browser |

Every `:headed` script is its base script plus `--headed`. The time limits are in `playwright.config.js` (10 minutes per test, 30 minutes for the admin test, 20 seconds per action). The autofill test sets its own: 5 minutes plus 3 minutes per extra worker in the scenario, multiplied by `SLOW_NETWORK`.

### Speed and reliability

How the tests wait, so they are fast on a normal day and still wait long enough on a slow one. Measured on demo on 2 Jan 2027, `test:exprt:smoke` went from 13.7 to 8.4 minutes with these changes.

| What | How | Where |
|---|---|---|
| Opening a module | EXPRT, eVDR and Genesis open in a **new tab**. `selectModule` waits for the new tab or a same-tab navigation, whichever comes, then for the module page to finish its SSO redirects. (It used to wait for the old tab to navigate and sat out 15 s on every login.) | `helpers/login-helpers.js` |
| SSO login | Waits for the real page instead of fixed pauses. Clicks Request OTP again when the OTP boxes don't appear (up to 3 times); logs in again when the SSO shows a fresh login page after Login (up to 2 times); on "Too many requests" waits 65 s and logs in once more. Each retry adds a note to the report. | `ssoLogin` in `helpers/login-helpers.js` |
| One employer login for the read-only checks | TC-CHECK-001 logs in and saves the employer session (the EXPRT tokens in localStorage) to `.test-state/employer-session.json`. The listing tests and the autofill test open EXPRT with it (2 s instead of about 9 s) and fall back to a full login if it no longer works. Only this account and company, at most 1 hour old. The report notes "Reused the employer session". | `openExprt` in `helpers/exprt-auth.js` |
| Waiting after a click, upload or save | `settle(page)` waits until no `/api/` request has been in flight for 150 ms (at least 400 ms, at most 15 s), instead of a fixed 1 to 4 s pause. The old pauses were covering requests that answer in 0.3 to 0.6 s (`POST /api/upload_file`, `POST /api/ap/<id>/expat-details`). | `helpers/exprt-settle.js` |
| Searching a list | Some lists filter in the browser about 1.5 s after Enter, with no API call, so the tests wait for the application number itself to be listed. | admin and eVDR tests |

When you add a step, wait for the thing the next action needs (an element, a response, `settle`), not a fixed `waitForTimeout`. The pauses still in the code are short (about 0.5 s) and sit before `click({ force: true })` on menus that are still animating: a forced click skips Playwright's "element has stopped moving" check.

### Running one test case

```
npm run test:exprt:tc TC-AL-009                  one test case
npm run test:exprt:tc TC-AL-009 TC-LIST-003      several, from different files: one run, one report
npm run test:exprt:tc:headed TC-AL-012           with a visible browser
npm run test:exprt:tc                            lists every test case ID and title
```

`scripts/run-tc.js` asks Playwright which project each ID belongs to, then runs only those projects (`--no-deps`) and only those titles. There is no table of IDs to keep up to date: a new test is found by its `TC-...` title. IDs are not case-sensitive and may be separated by spaces or commas. The report goes to `reports/test-exprt-tc/`.

- A health check test (TC-CHECK-002 to 008) also runs TC-CHECK-001, because they share its login. The command says so.
- Tests that need data from an earlier test still need it: TC-ADMIN-001 needs a submitted application (from a TC-AL test, or `APPLICATION_ID` and `APPLICATION_REF_NO`), and TC-EVDR-001 an approved and paid one.
- An unknown ID stops the command before anything runs and tells you to run `npm run test:exprt:tc` for the list.
- Why not `npm run test:exprt:autofill -- -g TC-AL-009`? Windows PowerShell drops the `--`, npm then reads `-g` as its own "global" flag, and Playwright finds no tests. `test:exprt:tc` needs no `--`, so it works the same in PowerShell, cmd and bash.

---

## Test Reports

EXPRT uses the same report as HAVEN (the files in `reporters/` are identical).

### One report per run

Every command writes **one report** covering all the tests it ran. It is saved in a folder named after the npm script:

| Command | Report |
|---|---|
| `npm run test:exprt` | `reports/test-exprt/<date_time>.html` (health check and lists: 20 tests) |
| `npm run test:exprt:smoke` | `reports/test-exprt-smoke/<date_time>.html` |
| `npm run test:exprt:listing` | `reports/test-exprt-listing/<date_time>.html` |
| `npm run test:exprt:tc …` | `reports/test-exprt-tc/<date_time>.html` |
| `npm run test:exprt:end2end` | `reports/test-exprt-end2end/<date_time>.html` (health check, lists, login, autofill, admin approval and eVDR: 24 tests) |
| `npm run test:exprt:login` | `reports/test-exprt-login/<date_time>.html` |
| `npm run test:exprt:autofill` | `reports/test-exprt-autofill/<date_time>.html` |
| `npm run test:exprt:admin` | `reports/test-exprt-admin/<date_time>.html` |
| `npm run test:exprt:evdr` | `reports/test-exprt-evdr/<date_time>.html` |
| `npx playwright test …` (no npm script) | `reports/playwright-test/<date_time>.html` |

A `:headed` script uses the same folder as its base script (`test:exprt:admin:headed` goes to `test-exprt-admin`). The report heading shows the exact command that was run.

- Tests are grouped by feature (the cyan rows), in business order: health check, lists, login, AL application, officer approval and payment, eVDR.
- If an earlier test fails, the later ones are listed as **NOT RUN** in the same report.
- While the run goes on, each test file's results are printed in the terminal as soon as that file finishes. The terminal ends with the totals for the whole run and the path to the report.
- The report is written and opened at the end of the run. It doesn't open in CI (when `CI=true`), and you can turn it off locally with `OPEN_REPORT=false` in `.env`.

Each report is a single HTML file with the screenshots built in. You can open it in any browser, attach it to a ticket, or archive it as test documentation. Reports from earlier runs are kept, so you have a history. The folder is not committed to git.

**Old reports are cleaned up automatically.** At the end of every run, `reporters/report-cleanup.js` keeps the **newest 10 reports per command** and deletes any report **older than 30 days**. The report the run has just written is never deleted. Change the limits in `.env`:

| Setting | Default | Meaning |
|---|---|---|
| `REPORT_KEEP` | `10` | Reports kept per command folder. `0` = no limit. |
| `REPORT_MAX_AGE_DAYS` | `30` | Reports older than this many days are deleted. `0` = no limit. |

Each report contains:
- The overall result, run date and time, and environment
- A **UAT summary** table in the UAT sheet format: **Test Case ID | Test Case | Test Data | User Actions | Expected Results | Status**. Click **Copy UAT table** and paste into Excel: each test is one row, with the numbered User Actions and the Test Data lines inside their cells.
- For each test: Test Data, User Actions, Expected Results, Details, the outcome notes the test recorded (for example each phase of the application, each officer stage, Promote Proforma), each step with ✓/✗ and its timing, the error if it failed, and screenshots (every page the test captured, plus one at the end)

Where the UAT columns come from:

| Column | Source |
|---|---|
| Test Case ID, Test Case | The test title, `TC-<AREA>-NNN: Verify able/unable to …` |
| Test Data | `testCase({ data })`, then the values actually used in the run through `recordTestData(label, value)`: the application reference and ID, the `.env` settings, each generated worker, each stage's officer, the eVDR worker, record id and officer |
| User Actions | `testCase({ actions: [...] })`, numbered |
| Expected Results | `testCase({ expected })` |

`testCase()`, `recordTestData()` and `attachScreenshot()` are in `helpers/test-case.js`.

### Full interactive report

Every run also writes Playwright's interactive report to `playwright-report/`. Open the last one with:

```
npm run report:exprt
```

It has the same tests and steps, plus a trace (step-by-step replay) and video for a failed autofill test. The admin and eVDR tests open a browser per officer, so they keep screenshots only (no trace or video), as in HAVEN. The autofill test also attaches `qa-summary.json`, and the admin test `approval-chain.json`, with the full run data. The report is replaced on every run and is not committed to git.

---

## Troubleshooting

**`npm` is not recognized**
Close and reopen your terminal after installing Node.js. If it still fails, run:
```
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

**An upload fails or a file is not found**
Every upload file is read from `UPLOAD_DIR` (empty: `exprt-testfile/`). The first step of the autofill test names the missing files; put them in that folder, see [Upload files](#upload-files).

**Admin test fails with "No officer with status REQUIRED found"**
First check that `QA_TOOLS_BASE_URL` belongs to the same environment as `SSO_URL` (demo: `https://api-demo.e-vdr.com`); another environment's dashboard answers `[]`. Otherwise the application hasn't been submitted, has already passed every stage, or `APPLICATION_ID` / `.test-state/` points at an old application. Run `npm run test:exprt:autofill:smoke` for a new one, or check `APPLICATION_ID` and `APPLICATION_REF_NO` in `.env`.

**Admin test throws "Same officer detected again after ACCEPT"**
On purpose: the officer's action did not move the application to the next stage (the QA Tools API still names the same officer and role). That stage has to be settled before the application can go on.

**The officer lands on `/sansols/admin/dashboard/` instead of `/sansols/admin/applications/`**
Handled: the test notices this address and goes to `/admin/applications/` itself.

**eVDR test fails with "No Applications Found"**
The application isn't approved and paid yet; eVDR only lists those. Run `npm run test:exprt:admin:smoke` on it first, or set `APPLICATION_REF_NO` to one that is.

**The page jumps back to the login in the middle of a test**
The same account logged in somewhere else, which ends the older session. Stop any other run or manual login, then run again.

**OTP email not found** (only with `DECOY_OTP=false`)
Run `node debug-gmail.js` to check Gmail is read correctly, with the account that receives the OTP. On demo and dev, set `DECOY_OTP=true` instead.

**`credentials.json not found`** (only with `DECOY_OTP=false`)
Make sure the file is in the project root and named exactly `credentials.json`.

**Error 403: access_denied during Gmail auth**
Google Cloud Console → APIs & Services → OAuth consent screen → Test users → add your Gmail address.

---

## Notes

- `.env`, `credentials.json` and `token.json` are git-ignored. Never commit them.
- `.test-state/` is git-ignored too: it is local run state. `employer-session.json` in it holds login tokens of the test account; delete it to force a fresh login.
- Whether a scenario submits or accepts is part of the scenario (`application.submit`, `approval.accept` in `test-files/data/exprt-scenarios.js`), not a `.env` switch. The old `.env` switches (`AL_*`, `EXPAT_COUNT`, `SUBMIT_APPLICATION`, `ADMIN_*`, `DSS_REVIEW`, `PDF_UPLOAD_PATH` and so on) are no longer read; remove them from your `.env`.

---

## Appendix — Real OTP from Gmail (optional)

With `DECOY_OTP=true` (demo and dev) the tests type the fixed `DECOY_OTP_CODE` and don't read Gmail. Only follow these steps if you need a real OTP (`DECOY_OTP=false`).

### A1 — Create a Google Cloud project

1. Go to https://console.cloud.google.com and sign in with the Gmail account used on the SSO portal
2. Close any "Start Free Trial" pop-up
3. Project dropdown → **New Project** → any name → **Create**

### A2 — Enable the Gmail API

**APIs & Services → Library** → search **Gmail API** → **Enable**

### A3 — Configure the OAuth consent screen

1. **APIs & Services → OAuth consent screen** → **External** → **Create**
2. Fill in the app name, support email and developer email → **Save and Continue** through every step
3. **Test users** → **Add Users** → add your Gmail address → **Save**

### A4 — Create OAuth credentials

1. **APIs & Services → Credentials** → **+ Create Credentials → OAuth 2.0 Client ID**
2. Application type: **Desktop app** → **Create** → **Download JSON**
3. Rename the file to exactly `credentials.json` and put it in the project root

### A5 — Authorize (one time)

```
node gmail-auth.js
```

Open the printed URL, sign in, accept the "unverified app" warning (it is your own app), click **Allow**, and paste the code back into the terminal. You should see `token.json saved!`.

Check it works:
```
node debug-gmail.js
```
