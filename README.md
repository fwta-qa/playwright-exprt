# EXPRT — Automated Test Guide

Playwright tests for the **EXPRT** module (Expatriate AL / Approval Letter application) on the Aliance SSO / Genesis portal. The tests log in through SSO, choose the company and open EXPRT, and either look at every page (the health check, safe on any environment) or fill in and submit an AL application, walk it through every officer's approval and the payment, and submit the worker through eVDR (demo and test environments only).

---

## Test Levels

> **Every script name includes `exprt`** (`npm run test:exprt`, `npm run test:exprt:autofill`, `npm run report:exprt` and so on). EXPRT shares its frontend repository with SANSOLS and HAVEN, so a CI run or a report has to show which module it tested. There is no plain `npm test`.

Every script, the test files it runs, whether it is safe on the live site, and about how long it takes. Times have not been measured yet; they depend mostly on `EXPAT_COUNT` (each extra worker adds a full 5-page worker form) and on how many officer stages the application goes through. A `:headed` script runs the same tests with a visible browser.

**Safe on live** means the script only reads: it creates, submits, approves or pays for nothing. The only exception is TC-CHECK-007 and 008, which open New and Renew Application (EXPRT creates a draft as soon as Proceed is clicked) and then delete exactly that draft. Scripts marked **No** change real data. The admin and eVDR tests also need the QA Tools API, which only exists on demo.

### Main levels

| Script | Test files it runs | Safe on live? | Time |
|--------|--------------------|---------------|------|
| `npm run test:exprt` | `exprt-health-check`, `exprt-listing` (20 tests) | **Yes** | about 3.5 min |
| `npm run test:exprt:headed` | Same as `test:exprt` | **Yes** | about 3.5 min |
| `npm run test:exprt:end2end` | `exprt-health-check`, `exprt-listing`, then `exprt-login-and-access`, `exprt-al-autofill`, `exprt-admin-approval` and `exprt-evdr-submission` (24 tests, one report). If a health check fails, the login, application, approval and eVDR tests don't run. | **No**: creates 1 application (submits it if `SUBMIT_APPLICATION=true`), approves and pays for it, submits its worker through eVDR; demo only | not measured |
| `npm run test:exprt:end2end:headed` | Same as `test:exprt:end2end` | **No** | not measured |

### One feature at a time

The scripts below run one test file only (`--no-deps`), without the tests before it. `listing` never needed the health check.

| Script | Test files it runs | Safe on live? | Time |
|--------|--------------------|---------------|------|
| `npm run test:exprt:listing` (`:headed`) | `exprt-listing` (12 tests: status filters, every Filter item, combined filters, sort, pages, search, Licences) | **Yes** | about 2 min |
| `npm run test:exprt:login` (`:headed`) | `exprt-login-and-access` (1 test: login, company, open EXPRT) | **Yes** | about 45 s |
| `npm run test:exprt:login:smoke` | `exprt-login-and-access`, `@smoke` test (1 test) | **Yes** | about 45 s |
| `npm run test:exprt:autofill` (`:headed`) | `exprt-al-autofill` (1 test: the employer AL application) | **No**: creates 1 application; submits it only if `SUBMIT_APPLICATION=true` | not measured |
| `npm run test:exprt:admin` (`:headed`) | `exprt-admin-approval` (1 test: every officer stage, Promote Proforma, payment) | **No**: approves and pays for 1 application (only advances stages if `ADMIN_ACCEPT_REVIEW=true`); demo only | not measured |
| `npm run test:exprt:evdr` (`:headed`) | `exprt-evdr-submission` (1 test: employer and officer eVDR submission) | **No**: submits 1 worker through eVDR; demo only | not measured |

### Other scripts

| Script | What it does | Safe on live? | Time |
|--------|--------------|---------------|------|
| `npm run test:exprt:list` | Lists every test without running it | **Yes** | a few seconds |
| `npm run test:exprt:unit` | Unit tests for the report naming and clean-up rules (`reporters/*.unit.test.js`) and for reading the application cards (`helpers/exprt-cards.unit.test.js`). No browser, no site, no settings. | **Yes** | about 1 s |
| `npm run test:exprt:ui` | Opens Playwright's interactive UI runner | Depends on what you run | — |
| `npm run report:exprt` | Opens the interactive report of the last run | **Yes** | instant |

**What each feature script needs first:** `admin` needs a Submitted application (run `test:exprt:autofill` with `SUBMIT_APPLICATION=true`, or set `APPLICATION_ID` and `APPLICATION_REF_NO`), and `evdr` needs an application that is approved **and** paid (run `test:exprt:admin` with `ADMIN_ACCEPT_REVIEW=true`). `npm run test:exprt:end2end` runs them in that order. See [How the tests hand off](#how-the-tests-hand-off).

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

**3. Create your `.env`.** Copy `env.example` to `.env` and fill in the values (see [Configuration](#configuration)). Point `PDF_UPLOAD_PATH` at a folder that has every [upload file](#upload-files).

**4. Run the health check** (read-only: logs in, chooses the company and looks at every EXPRT page):

```
npm run test:exprt
```

To watch it in a real browser window, run `npm run test:exprt:headed`.

**5. Run the employer application:**

```
npm run test:exprt:autofill
```

To watch it in a real browser window, run `npm run test:exprt:autofill:headed`. With the default `SUBMIT_APPLICATION=false` it fills in the whole application but does not submit it.

---

## Configuration

The tests read these variables from `.env`. `env.example` has every one of them with a comment.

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
| `ADMIN_EMAIL` | Fallback officer email. The tests find the real officer through the QA Tools API, so this is rarely used. |

### Employer application (`exprt-al-autofill`)

| Variable | Purpose |
|---|---|
| `AL_APPLICATION_TYPE` | `new` (default) or `renew`. A renewal always uses Employment Pass and fills the Employment Pass History page. |
| `AL_PASS_TYPE` | `ep` (default, Employment Pass) or `pvp` (Professional Visit Pass). |
| `AL_EXPAT_TYPE` | Category of the **first** worker: `specialist` (default, Specialist / Shareholding), `crossposting` or `others`. |
| `AL_EXPAT_TYPE_ADDITIONAL` | Category for every worker after the first. Empty picks Cross-Posting or Others at random. |
| `EXPAT_COUNT` | How many expatriate workers to add (default `1`). Each one adds about 3 minutes to the time limit. |
| `PDF_UPLOAD_PATH` | Path of `radio-ad.pdf`. **Every other upload file is read from the same folder**, see [Upload files](#upload-files). |
| `ADD_LOCAL_CANDIDATES`, `CANDIDATE_COUNT` | Add Local Understudy Candidates for the first worker (default `false`, `1`). |
| `SUBMIT_APPLICATION` | `true` clicks the final Submit on the Employer's Declaration. The declaration is legally binding, so the default is `false`. |

### Officer approval and payment (`exprt-admin-approval`)

| Variable | Purpose |
|---|---|
| `QA_TOOLS_BASE_URL` | The QA Tools API (default `https://api-demo.e-vdr.com`). It names the officer REQUIRED at each stage and skips the proforma period. Demo only. |
| `QA_TOOLS_USERNAME`, `QA_TOOLS_PASSWORD` | QA Tools login. Ask the QA team. **Put the password in double quotes** (`QA_TOOLS_PASSWORD="#..."`): without quotes, a value starting with `#` is read as a comment and comes through empty. |
| `APPLICATION_ID`, `APPLICATION_REF_NO` | Run the admin or eVDR test against a specific application: the UUID from `?id=` in the address and the short "No. XXXXXX" reference. Set both or neither. Empty uses the last application from `.test-state/`. |
| `ADMIN_ACCEPT_REVIEW` | `true` clicks ACCEPT / SUBMIT / REVIEW at every stage, which moves the application to the next officer. `false` only fills in and saves each stage. The code treats anything other than `true` as `false`; `env.example` sets it to `true`. |
| `ADMIN_RECOMMENDATION` | Decision per worker at the JIMS-style stages: `recommend` (default), `not_recommend` or `random`. |
| `SITE_INSPECTION_REQUIRED` | JKLE stage: `false` (default) unticks Site Inspection Required, which shows the Recommend control. |
| `DSS_REVIEW` | ILMU Director stage: `optional` (default) or `mandatory`. `mandatory` adds the Deputy State Secretary stage. |
| `STATE_SECRETARY_DECISION` | Last stage: `approve` (default), `reject` or `random`. |
| `JKLE_AGENCY_CONFIRM` | Answer to "No Mandatory JKLE Agency Selected": `confirm` (default) or `cancel`. |
| `USE_EWALLET_CREDITS` | Use eWallet credits for the payment when the balance is above RM 0.00 (default `false`). |

### eVDR (`exprt-evdr-submission`)

| Variable | Purpose |
|---|---|
| `APPLICATION_ID_EVDR` | The numeric eVDR record id from the Visa Form address (for example `.../licence_expat/?id=1481`). Only used to find the eVDR officer through the QA Tools API. Empty uses the id the test captured, or `.test-state/last-evdr-application-id.json`. |

`.env` holds the test account and the QA Tools login, so never commit it. It is listed in `.gitignore`.

### Upload files

The autofill test uploads these files. It takes them from the folder that `PDF_UPLOAD_PATH` points into:

`radio-ad.pdf`, `face.jpeg`, `passport.jpg`, `certifcate.png` (spelled like this), `resume.pdf`, `site.jpg`, `transfer.png`, `letter.jpeg`, `IC.png`, `LHDN.png`, `chart.pdf`, and for renewals also `5U3G3R.pdf`, `payslip.jpg` and `incometax.jpg`.

---

## Project Structure

```
playwright-exprt/
├── test-files/
│   ├── data/
│   │   └── exprt-listing.js             ← fixed values for the list tests (division, MSIC code, no-match values)
│   ├── exprt-health-check.test.js       ← read-only health check, what `npm run test:exprt` runs (TC-CHECK-001 to 008)
│   ├── exprt-listing.test.js            ← read-only: filters, sort, pages and search on both lists (TC-LIST-001 to 012)
│   ├── exprt-login-and-access.test.js   ← read-only: SSO login, choose the company, open EXPRT (TC-EXPRT-001)
│   ├── exprt-al-autofill.test.js        ← employer: fills in (and optionally submits) an AL application
│   ├── exprt-admin-approval.test.js     ← officers: every approval stage, Promote Proforma, then the employer pays
│   └── exprt-evdr-submission.test.js    ← eVDR: employer submits the worker, then the JIMS HQ officer submits it
├── helpers/
│   ├── login-helpers.js                 ← SSO login and OTP, company and module selection, officer login
│   ├── qa-api-helpers.js                ← QA Tools API: REQUIRED officer lookup, Promote Proforma
│   ├── exprt-auth.js                    ← the employer's way into EXPRT as report steps: login, company, open EXPRT
│   ├── exprt-cards.js                   ← reads application cards and numbers (pure; exprt-cards.unit.test.js)
│   ├── exprt-cleanup.js                 ← finds an application card and deletes a draft the test created
│   ├── exprt-lists.js                   ← list controls: Filter items, chips, Sort by Date, statuses, rows per page, search
│   └── test-case.js                     ← testCase(), recordTestData() and attachScreenshot() for the report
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

The tests run as six Playwright projects in business order: `check` (health check) first, `listing` (lists, read-only; nothing waits for it, so a list problem doesn't stop the rest), then `login` (depends on `check`), `autofill` (depends on `login`), `admin` (depends on `autofill`) and `evdr` (depends on `admin`). `npm run test:exprt` runs `check` and `listing`. `npm run test:exprt:end2end` runs all six in one Playwright run, so they end up in one report; if one fails, the next is not run and shows as **NOT RUN**. The single-feature scripts use `--no-deps`, so `npm run test:exprt:admin` runs only the admin test.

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
| TC-CHECK-006 | Verify able to open a labour licence | `@check` | Clicking the first licence opens it. **Skipped** when the company has no licence (the demo company has none yet), so this check has not run on demo. |
| TC-CHECK-007 | Verify able to open a New Application draft and delete it | `@check` | "+" offers New and Renew Application. New Application > Employment Pass (SELECT) > Proceed on Important Notes opens "Add New Application" with the application number. The draft is deleted afterwards (Delete, "Confirm Deletion", DELETE) and is no longer listed. |
| TC-CHECK-008 | Verify able to open a Renew Application draft and delete it | `@check` | The same with Renew Application: the draft opens on "Add Renewal Application" and is deleted afterwards. |

EXPRT creates the draft as soon as Proceed is clicked. TC-CHECK-007 and 008 delete exactly the draft they created, found by the number on the form, even when a check fails. If the form never opened, the draft is the one application that was not in the list before the test. If the test cannot tell which draft it created, it deletes nothing and adds a "Finding" note to the report.

### `exprt-listing.test.js` (`npm run test:exprt`, `npm run test:exprt:listing`)

Read-only checks of every list control. Filtering, sorting, search and pages happen in the browser (no request is sent), and an applied filter shows as a chip with an X above the list. The expected results are worked out from the list itself, or from the list data the page loads, so the tests work with whatever applications the account has. Fixed values are in `test-files/data/exprt-listing.js`. The tests are independent: one failing doesn't stop the others.

| ID | Test | Tag | Expected result |
|----|------|-----|-----------------|
| TC-LIST-001 | Verify able to filter Applications by status | `@check` `@smoke` | Each status (Draft, Pending Action, In Progress, Approved, Rejected) shows only cards with that status, its count matches "N results", and the counts add up to All. |
| TC-LIST-002 | Verify able to filter Applications by Type | `@check` `@smoke` | Filter > Type > New or Renew shows only that type, with a chip; New + Renew = all; removing the chip shows every application. |
| TC-LIST-003 | Verify able to filter Applications by Division | `@check` `@smoke` | Filter > Division > KUCHING shows exactly the applications whose Place of Employment is in Kuching (drafts have none yet), with a chip. |
| TC-LIST-004 | Verify able to filter Applications by MSIC Code | `@check` `@smoke` | Filter > MSIC Code > 96099 shows exactly the applications with that code in the list data, with a chip. |
| TC-LIST-005 | Verify able to filter Applications by Date Applied | `@check` `@smoke` | From/To over the month of an application shows exactly the applications applied in that month (drafts have only a Date Saved), with a "dd/mm/yyyy - dd/mm/yyyy" chip. |
| TC-LIST-006 | Verify able to filter Applications by Expatriate Name | `@check` `@smoke` | A full name, then part of it in lower case, show exactly that expatriate's applications; a name nobody has shows "No applications found". Also checks Clear (see Findings). |
| TC-LIST-007 | Verify able to filter Applications by Passport No. and NRIC Number | `@check` `@smoke` | A passport and an NRIC from the list show exactly their applications; an NRIC nobody has (000000000000) shows none. Also checks an NRIC with letters (see Findings). |
| TC-LIST-008 | Verify able to combine filters and remove them one by one | `@check` `@smoke` | Type Renew plus Division KUCHING show both chips and only applications matching both; removing one chip leaves the other filter; removing both shows every application. |
| TC-LIST-009 | Verify able to sort Applications by date | `@check` `@smoke` | Sort by Date > Descending lists the newest date first, Ascending the oldest first. |
| TC-LIST-010 | Verify able to change pages and rows per page | `@check` `@smoke` | Every page shows different applications and each application is on exactly one page; "<" is disabled on page 1 and ">" on the last; Rows per page 100 shows every application on one page. |
| TC-LIST-011 | Verify able to search every application number | `@check` `@smoke` | Each application number on the list finds its card; lower case and the first 4 characters find it too; a number nobody has shows "No applications found"; clearing shows every application. |
| TC-LIST-012 | Verify able to use status, Filter, Sort and Search on Licences | `@check` `@smoke` | The status counts add up to All; Filter offers Division, MSIC Code, Date Applied, Expatriate Name, Passport No. and NRIC Number (no Type); Sort offers Ascending and Descending; search works. The demo company has no licence yet, so the Licence filters are checked for their options only (a "Not checked" note in the report). |

### `exprt-login-and-access.test.js` (`npm run test:exprt:login`)

The same as HAVEN's login test, with one extra step: an EXPRT employer account belongs to a company, so after login the employer chooses the company (`COMPANY_NAME`) before the EXPRT tile appears. Read-only.

| ID | Test | Tag | Expected result |
|----|------|-----|-----------------|
| TC-EXPRT-001 | Verify able to log in with OTP, choose the company and open EXPRT | `@login` `@smoke` | Logs in with the OTP and leaves the SSO login page. The company list shows `COMPANY_NAME`; after choosing it the dashboard shows the EXPRT tile; clicking it opens the EXPRT applications page (`/sansols/expat/applications/` on demo). |

The test stops straight away if `GMAIL_ADDRESS` or `COMPANY_NAME` is not set. Checks of the SSO login page itself (bad email, wrong OTP, throttle) belong to the SSO module's tests.

### `exprt-al-autofill.test.js` (`npm run test:exprt:autofill`)

| ID | Test | Tag | Expected result |
|----|------|-----|-----------------|
| TC-AL-001 | Verify able to fill in and submit an AL application | `@autofill` | The employer logs in, opens EXPRT, and fills in every step of the AL application. Each step saves, and the application is submitted when `SUBMIT_APPLICATION=true`. |

What it fills in:
- Login with the OTP, then company and module selection
- Corporate Details (pages 1 and 2)
- Expatriate Workers: `EXPAT_COUNT` of them. Worker 1 uses `AL_EXPAT_TYPE`, later workers use `AL_EXPAT_TYPE_ADDITIONAL` (empty picks Cross-Posting or Others at random)
  - The job position comes from HOR or MASCO at random (MASCO if there is no HOR listing)
  - Malaysian workers get State and NRIC; Date of Birth is filled from the NRIC
  - Names and home addresses match the nationality (Indonesia, India, Philippines and so on)
  - Employment history, 5 place-of-employment photos, and random qualification, marital status and gender
- Renewals (`AL_APPLICATION_TYPE=renew`): Employment Pass is forced, the worker-type menu is skipped, and the Employment Pass History page and the extra renewal documents are filled in
- Local Understudy Candidates: only for the **first** worker, when `ADD_LOCAL_CANDIDATES=true` (`CANDIDATE_COUNT` of them)
- Additional Attachments (including the Employee Transfer Letter for Cross-Posting workers)
- Employer's Declaration with a drawn e-signature
- Final Submit, only when `SUBMIT_APPLICATION=true`

The Application No. and ID are saved right after the application is created (so a failure later in the form still leaves usable data), and again at Submit.

### `exprt-admin-approval.test.js` (`npm run test:exprt:admin`)

| ID | Test | Tag | Expected result |
|----|------|-----|-----------------|
| TC-ADMIN-001 | Verify able to approve an AL application through every officer stage and pay | `@admin` | Every REQUIRED officer reviews and accepts their stage, Promote Proforma skips the waiting period, and the employer pays through the FWTA Payment Portal until "Payment Successful". |

Before each stage the QA Tools API (`/qa/approval/waiting/{id}`) is asked which officer is REQUIRED, and the test logs in as that officer in a fresh browser. The stages, in order:

1. **JIMS (`jims_officer_expat`)**: Recommend or Not Recommend and Remarks, then Accept
2. **JIMS HQ (`jims_hq_officer_expat`)**: the same, then Accept
3. **ILMU Expat (`ilmu_officer_expat`)**: Remarks only, then Submit
4. **JKLE (`ilmu_officer`)**: Site Inspection Required must be unticked before Recommend appears (`SITE_INSPECTION_REQUIRED`); Remarks and Application Remarks, then Submit. The "No Mandatory JKLE Agency Selected" pop-up is answered with `JKLE_AGENCY_CONFIRM`.
5. **ILMU Director (`ilmu_dir`)**: Recommend or Not Recommend, Remarks, and DSS Review (`DSS_REVIEW`), then Review
6. **DSS (`deputy_state_secretary_expat`)**: only when `DSS_REVIEW=mandatory`
7. **State Secretary (`state_secretary`)**: Approve or Reject (`STATE_SECRETARY_DECISION`) and Remarks, then Submit

After the State Secretary:
- The proforma waiting period (normally more than 1 hour) is skipped with the QA Tools API `/qa/approval/promote_proforma/expat/{id}`.
- The employer logs back in, searches for the application and clicks **Pay**. eWallet credits are used if `USE_EWALLET_CREDITS=true` and there is a balance.
- FWTA Payment Portal: Business is switched to Personal, Full Payment is ticked, bank **FPX Simulator**, Pay Now, the confirmation pop-up, then **Payment Successful** and **Return to Application Page**.

With `ADMIN_ACCEPT_REVIEW=false` each stage stops after Save, so the review forms are filled in but the application does not move on.

### `exprt-evdr-submission.test.js` (`npm run test:exprt:evdr`)

| ID | Test | Tag | Expected result |
|----|------|-----|-----------------|
| TC-EVDR-001 | Verify able to submit a worker through eVDR as the employer and the officer | `@evdr` | The employer adds the worker's Visa Form to the list and submits it with the declaration; the JIMS HQ officer then finds it on the EVDR tab and submits it. |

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

- **Search once missed a new draft.** Searching for the draft `IE68P4` right after it was created showed "0 results" although it was listed on page 2, while the draft `MB115Z` was found (31 Dec 2026, v1.10.0-beta.1). TC-LIST-011 now searches every application number and found all of them, so it has not happened again; it may only affect a draft created moments before.
- **Clear does not remove a filter.** In Expatriate Name (and the other text filters), Clear empties the box but the chip stays and the list stays filtered; only the X on the chip removes the filter (TC-LIST-006 adds a "Finding" note when this happens).
- **NRIC Number with letters lists applications.** NRIC Number `ZZZZZZ` shows the 4 applications that have expatriates instead of none; a 12-digit NRIC nobody has correctly shows none. The filter seems to drop letters and then match everything (TC-LIST-007 adds a "Finding" note).
- **System Users does not list the logged-in user.** Roles & Permissions for the demo company lists one user (`sansolstesting@outlook.com`, company_admin), not the account the tests log in with.

> **One run at a time:** the same account logging in elsewhere ends the older session. Don't run the tests in two places at once (for example the terminal and the editor's Testing panel, or a manual login in a browser).

---

## Useful Commands

> **Every script name includes `exprt`** (`npm run test:exprt`, `npm run report:exprt` and so on). There is no plain `npm test`.

| Command | What it does |
|---|---|
| `npm run test:exprt` | Default read-only checks: the health check (TC-CHECK-001 to 008) and the list checks (TC-LIST-001 to 012). Safe on every environment, including live. This is the command for CI. About 3.5 minutes. |
| `npm run test:exprt:listing` | Runs `exprt-listing.test.js` only: TC-LIST-001 to 012 (statuses, every Filter item, combined filters, sort, pages, search, Licences). Read-only. About 2 minutes. |
| `npm run test:exprt:listing:headed` | Same as above, with a visible browser |
| `npm run test:exprt:headed` | Same as `npm run test:exprt`, with a visible browser |
| `npm run test:exprt:end2end` | Everything in business order, in one run and one report: the health check, login, then the employer application, officer approval and payment, then eVDR. A test whose earlier test failed is not run. Demo only. |
| `npm run test:exprt:end2end:headed` | Same as `npm run test:exprt:end2end`, with a visible browser (the admin test opens one browser window per officer) |
| `npm run test:exprt:login` | Runs `exprt-login-and-access.test.js`: SSO login with the OTP, choose the company, open EXPRT. Read-only. About 45 seconds. |
| `npm run test:exprt:login:headed` | Same as above, with a visible browser |
| `npm run test:exprt:login:smoke` | Same as `npm run test:exprt:login`: the login happy path has one test (`@smoke`) |
| `npm run test:exprt:autofill` | Runs `exprt-al-autofill.test.js` only: the employer AL application. Submits only with `SUBMIT_APPLICATION=true`. |
| `npm run test:exprt:autofill:headed` | Same as above, with a visible browser |
| `npm run test:exprt:admin` | Runs `exprt-admin-approval.test.js` only: every officer stage, Promote Proforma and the payment. Uses the last application from `.test-state/` or `APPLICATION_ID`. |
| `npm run test:exprt:admin:headed` | Same as above, with a visible browser |
| `npm run test:exprt:evdr` | Runs `exprt-evdr-submission.test.js` only: the eVDR submission on the employer and officer side. Needs an approved and paid application. |
| `npm run test:exprt:evdr:headed` | Same as above, with a visible browser |
| `npm run test:exprt:list` | Lists every test in `test-files/` without running them |
| `npm run test:exprt:unit` | Runs the unit tests for the report naming and clean-up rules and for reading the application cards. Needs no browser, site or `.env`. About 1 second. |
| `npm run test:exprt:ui` | Opens Playwright's interactive UI runner |
| `npm run report:exprt` | Opens the HTML report from the last run in your browser |

Every `:headed` script is its base script plus `--headed`. The time limit is in `playwright.config.js` (10 minutes per test). The autofill test sets its own: 5 minutes plus 3 minutes per extra worker (`EXPAT_COUNT`), multiplied by `SLOW_NETWORK`.

---

## Test Reports

EXPRT uses the same report as HAVEN (the files in `reporters/` are identical).

### One report per run

Every command writes **one report** covering all the tests it ran. It is saved in a folder named after the npm script:

| Command | Report |
|---|---|
| `npm run test:exprt` | `reports/test-exprt/<date_time>.html` (health check and lists: 20 tests) |
| `npm run test:exprt:listing` | `reports/test-exprt-listing/<date_time>.html` |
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
Every upload file is read from the folder of `PDF_UPLOAD_PATH`. Check that the path is right and that the folder has every file in [Upload files](#upload-files).

**Admin test fails with "No officer with status REQUIRED found"**
The application hasn't been submitted, has already passed every stage, or `APPLICATION_ID` / `.test-state/` points at an old application. Run `npm run test:exprt:autofill` with `SUBMIT_APPLICATION=true` for a new one, or check `APPLICATION_ID` and `APPLICATION_REF_NO` in `.env`.

**Admin test throws "Same officer detected again after ACCEPT"**
On purpose: the officer's action did not move the application to the next stage (the QA Tools API still names the same officer and role). That stage has to be settled before the application can go on.

**The officer lands on `/sansols/admin/dashboard/` instead of `/sansols/admin/applications/`**
Handled: the test notices this address and goes to `/admin/applications/` itself.

**eVDR test fails with "No Applications Found"**
The application isn't approved and paid yet; eVDR only lists those. Run `npm run test:exprt:admin` with `ADMIN_ACCEPT_REVIEW=true` on it first, or set `APPLICATION_REF_NO` to one that is.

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
- `.test-state/` is git-ignored too: it is local run state.
- The switches that commit real actions (`SUBMIT_APPLICATION`, `ADMIN_ACCEPT_REVIEW`) are only on when set to `true`.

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
