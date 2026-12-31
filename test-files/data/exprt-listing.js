// test-files/data/exprt-listing.js
// Fixed values for the list tests (exprt-listing.test.js). Values that depend on the account's data
// (application numbers, expatriate names, passports, NRICs) are taken from the list itself during the run.
module.exports = {
  // Filter > Division: a division the demo company's places of employment are in.
  DIVISION: 'KUCHING',
  // Filter > MSIC Code: the code the demo company's applications use.
  MSIC_CODE: '96099',
  // A value no application, expatriate, passport or NRIC has.
  NO_MATCH: 'ZZZZZZ',
  NRIC_NO_MATCH: '000000000000',
  // Rows per page used to see the whole list at once (the box allows 1 to 100).
  ALL_ROWS: 100,
  // The status filters and Filter menu items of each list, as shown on demo.
  APPLICATION_STATUSES: ['Draft', 'Pending Action', 'In Progress', 'Approved', 'Rejected'],
  LICENCE_STATUSES: ['Pending Action', 'In Progress', 'Approved', 'Rejected'],
  APPLICATION_FILTERS: ['Division', 'MSIC Code', 'Date Applied', 'Type', 'Expatriate Name', 'Passport No.', 'NRIC Number'],
  LICENCE_FILTERS: ['Division', 'MSIC Code', 'Date Applied', 'Expatriate Name', 'Passport No.', 'NRIC Number'],
};
