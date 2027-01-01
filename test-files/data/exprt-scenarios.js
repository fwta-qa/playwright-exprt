// test-files/data/exprt-scenarios.js
// What each EXPRT scenario does. One entry = one test. This replaces the scenario switches that used to be in
// .env (AL_APPLICATION_TYPE, AL_PASS_TYPE, AL_EXPAT_TYPE, EXPAT_COUNT, ADD_LOCAL_CANDIDATES, SUBMIT_APPLICATION,
// ADMIN_RECOMMENDATION, ADMIN_ACCEPT_REVIEW, DSS_REVIEW, STATE_SECRETARY_DECISION, ...): choose a scenario by
// running its script or tag, never by editing .env. .env only says where to test and with which accounts.
//
// Tags: @smoke marks the happy path of a feature (run by `npm run test:exprt:smoke`).

// ─── AL application (exprt-al-autofill.test.js) ──────────────────────────────
//   type        'new' | 'renew'
//   pass        'ep' (Employment Pass) | 'pvp' (Professional Visit Pass, "COMING SOON" on demo)
//   workers     one entry per expatriate worker: 'specialist' (Specialist / Shareholding) | 'crossposting' | 'others'
//               (a renewal has no worker-type menu; its entries only give the number of workers)
//   candidates  Local Understudy Candidates for the first worker (0 = none)
//   submit      click the final Submit on the Employer's Declaration
const APPLICATION_SCENARIOS = [
  {
    id: 'TC-AL-001',
    title: 'Verify able to submit a new EP application with 1 Specialist expatriate',
    tags: ['@autofill', '@smoke'],
    application: { type: 'new', pass: 'ep', workers: ['specialist'], candidates: 0, submit: true },
  },
];

// ─── Officer approval and payment (exprt-admin-approval.test.js) ────────────
//   recommendation   each JIMS-style stage, per worker: 'recommend' | 'not_recommend' | 'random'
//   siteInspection   JKLE stage: leave "Site Inspection Required" ticked (true) or untick it (false)
//   dss              ILMU Director stage: 'optional' | 'mandatory' (mandatory adds the DSS stage)
//   stateSecretary   last stage: 'approve' | 'reject' | 'random'
//   jkleAgency       "No Mandatory JKLE Agency Selected" pop-up: 'confirm' | 'cancel'
//   accept           click ACCEPT / SUBMIT / REVIEW at every stage (false = only fill in and save)
//   ewallet          use eWallet credits for the payment when there is a balance
const APPROVAL_SCENARIOS = [
  {
    id: 'TC-ADMIN-001',
    title: 'Verify able to approve an AL application through every officer stage and pay',
    tags: ['@admin', '@smoke'],
    approval: { recommendation: 'recommend', siteInspection: false, dss: 'optional', stateSecretary: 'approve', jkleAgency: 'confirm', accept: true },
    payment: { ewallet: false },
  },
];

// How a scenario's choices read in the report (Test Data column).
const describeApplication = a =>
  `${a.type === 'renew' ? 'Renew' : 'New'} ${a.pass.toUpperCase()}; ${a.workers.length} worker(s): ${a.workers.join(', ')}; ` +
  `${a.candidates} local candidate(s); ${a.submit ? 'submitted' : 'not submitted'}`;
const describeApproval = (a, p) =>
  `Officers: ${a.recommendation}; Site Inspection ${a.siteInspection ? 'required' : 'not required'}; DSS ${a.dss}; ` +
  `State Secretary: ${a.stateSecretary}; JKLE agency pop-up: ${a.jkleAgency}; ${a.accept ? 'accept every stage' : 'save only'}; ` +
  `eWallet ${p.ewallet ? 'used' : 'not used'}`;

module.exports = { APPLICATION_SCENARIOS, APPROVAL_SCENARIOS, describeApplication, describeApproval };
