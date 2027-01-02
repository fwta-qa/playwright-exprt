// test-files/data/exprt-scenarios.js
// What each EXPRT scenario does. One entry = one test. This replaces the scenario switches that used to be in
// .env (AL_APPLICATION_TYPE, AL_PASS_TYPE, AL_EXPAT_TYPE, EXPAT_COUNT, ADD_LOCAL_CANDIDATES, SUBMIT_APPLICATION,
// ADMIN_RECOMMENDATION, ADMIN_ACCEPT_REVIEW, DSS_REVIEW, STATE_SECRETARY_DECISION, ...): choose a scenario by
// running its script or tag, never by editing .env. .env only says where to test and with which accounts.
//
// Tags: @smoke marks the happy path of a feature (run by `npm run test:exprt:smoke`).
const { normalizeWorkers, describeWorker } = require('../../helpers/exprt-workers');

// ─── AL application (exprt-al-autofill.test.js) ──────────────────────────────
//   type        'new' | 'renew'
//   pass        'ep' (Employment Pass) | 'pvp' (Professional Visit Pass, "COMING SOON" on demo)
//   workers     one entry per expatriate worker, either its type or an object (see helpers/exprt-workers.js):
//                 'specialist' (Specialist / Shareholding) | 'crossposting' (Cross-Posting) | 'others'
//                 { type, job: 'random' | 'hor' | 'masco', qualifications: 1.., experiences: 1.., candidates: 0.. }
//               (a renewal has no worker-type menu; its entries only give the number of workers)
//   submit      click the final Submit on the Employer's Declaration
// Only TC-AL-001 is @smoke. The others run with `npm run test:exprt:autofill` (all of them).
const APPLICATION_SCENARIOS = [
  {
    id: 'TC-AL-001',
    title: 'Verify able to submit a new EP application with 1 Specialist expatriate',
    tags: ['@autofill', '@smoke'],
    application: { type: 'new', pass: 'ep', workers: ['specialist'], submit: true },
  },
  {
    id: 'TC-AL-002',
    title: 'Verify able to submit an application with 2 Specialist expatriates',
    tags: ['@autofill'],
    application: { type: 'new', pass: 'ep', workers: ['specialist', 'specialist'], submit: true },
  },
  {
    id: 'TC-AL-003',
    title: 'Verify able to submit an application with 1 Cross-Posting expatriate',
    tags: ['@autofill'],
    application: { type: 'new', pass: 'ep', workers: ['crossposting'], submit: true },
  },
  {
    id: 'TC-AL-004',
    title: 'Verify able to submit an application with 1 Others expatriate',
    tags: ['@autofill'],
    application: { type: 'new', pass: 'ep', workers: ['others'], submit: true },
  },
  {
    id: 'TC-AL-005',
    title: 'Verify able to submit an application with a Specialist and a Cross-Posting expatriate',
    tags: ['@autofill'],
    application: { type: 'new', pass: 'ep', workers: ['specialist', 'crossposting'], submit: true },
  },
  {
    id: 'TC-AL-006',
    title: 'Verify able to submit an application with 1 local understudy candidate',
    tags: ['@autofill'],
    application: { type: 'new', pass: 'ep', workers: [{ type: 'specialist', candidates: 1 }], submit: true },
  },
  {
    id: 'TC-AL-007',
    title: 'Verify able to submit an application with 3 expatriates where only one has a local understudy candidate',
    tags: ['@autofill'],
    // The candidate is on worker 2 on purpose: it checks candidates are per worker, not only for the first.
    // No Others worker: it needs a Hiring Outcome Report, which the demo company doesn't have (TC-AL-004).
    application: { type: 'new', pass: 'ep', workers: ['specialist', { type: 'crossposting', candidates: 1 }, 'specialist'], submit: true },
  },
  {
    id: 'TC-AL-008',
    title: 'Verify able to submit an application with 2 local understudy candidates',
    tags: ['@autofill'],
    application: { type: 'new', pass: 'ep', workers: [{ type: 'specialist', candidates: 2 }], submit: true },
  },
  {
    id: 'TC-AL-009',
    title: 'Verify able to submit an application with the Job Position chosen from HOR',
    tags: ['@autofill'],
    application: { type: 'new', pass: 'ep', workers: [{ type: 'specialist', job: 'hor' }], submit: true },
  },
  {
    id: 'TC-AL-010',
    title: 'Verify able to submit an application with the Job Position entered as a MASCO Code',
    tags: ['@autofill'],
    application: { type: 'new', pass: 'ep', workers: [{ type: 'specialist', job: 'masco' }], submit: true },
  },
  {
    id: 'TC-AL-011',
    title: 'Verify able to submit an application with 2 academic qualifications for an expatriate',
    tags: ['@autofill'],
    application: { type: 'new', pass: 'ep', workers: [{ type: 'specialist', qualifications: 2 }], submit: true },
  },
  {
    id: 'TC-AL-012',
    title: 'Verify able to submit an application with 2 work experiences for an expatriate',
    tags: ['@autofill'],
    application: { type: 'new', pass: 'ep', workers: [{ type: 'specialist', experiences: 2 }], submit: true },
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
const describeApplication = a => {
  const workers = normalizeWorkers(a);
  return `${a.type === 'renew' ? 'Renew' : 'New'} ${a.pass.toUpperCase()}; ${workers.length} worker(s): ` +
    `${workers.map(describeWorker).join(', ')}; ${a.submit ? 'submitted' : 'not submitted'}`;
};
const describeApproval = (a, p) =>
  `Officers: ${a.recommendation}; Site Inspection ${a.siteInspection ? 'required' : 'not required'}; DSS ${a.dss}; ` +
  `State Secretary: ${a.stateSecretary}; JKLE agency pop-up: ${a.jkleAgency}; ${a.accept ? 'accept every stage' : 'save only'}; ` +
  `eWallet ${p.ewallet ? 'used' : 'not used'}`;

module.exports = { APPLICATION_SCENARIOS, APPROVAL_SCENARIOS, describeApplication, describeApproval };
