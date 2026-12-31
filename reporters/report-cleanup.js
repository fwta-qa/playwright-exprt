// report-cleanup.js
// Keeps the local reports/ folder from growing forever. For each test file's folder
// (reports/<test-file>/), it keeps the newest `keep` reports and deletes any report older than
// `maxAgeDays`. The report a run has just written is never deleted.
//
// Only affects the machine it runs on. In GitHub Actions every job starts with an empty reports/
// folder, so there it has nothing to delete; artifact retention is set in the workflow instead.
const fs = require('fs');
const path = require('path');

const DEFAULTS = { keep: 10, maxAgeDays: 30 };
const DAY_MS = 24 * 60 * 60 * 1000;

// Reads a whole number from a setting such as REPORT_KEEP. Empty or invalid -> the default; 0 -> off.
function parseLimit(value, fallback) {
  if (value === undefined || value === null || String(value).trim() === '') return fallback;
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 ? n : fallback;
}

// Decides which reports to delete. Pure: no files, no clock, no settings.
//   reports    [{ file, time }]  time = when the report was written (ms)
//   keep       newest reports to keep (0 = no count limit)
//   maxAgeDays delete reports older than this (0 = no age limit)
//   now        current time (ms)
//   protect    files never to delete (the reports this run wrote)
function reportsToDelete(reports, { keep, maxAgeDays, now, protect = [] }) {
  const newestFirst = [...reports].sort((a, b) => b.time - a.time);
  return newestFirst
    .filter((report, index) => {
      if (protect.includes(report.file)) return false;
      const beyondCount = keep > 0 && index >= keep;
      const tooOld = maxAgeDays > 0 && now - report.time > maxAgeDays * DAY_MS;
      return beyondCount || tooOld;
    })
    .map(report => report.file);
}

// Applies the rule to every folder under `outputDir`, deletes the chosen .html files, and removes
// folders left empty (for example those of renamed test files). Returns the deleted paths.
function cleanReports(outputDir, { keep, maxAgeDays, now = Date.now(), protect = [] }) {
  if (!fs.existsSync(outputDir)) return [];
  const deleted = [];
  for (const entry of fs.readdirSync(outputDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const dir = path.join(outputDir, entry.name);
    const reports = fs
      .readdirSync(dir)
      .filter(name => name.endsWith('.html'))
      .map(name => {
        const file = path.join(dir, name);
        return { file, time: fs.statSync(file).mtimeMs };
      });
    for (const file of reportsToDelete(reports, { keep, maxAgeDays, now, protect })) {
      try {
        fs.unlinkSync(file);
        deleted.push(file);
      } catch {
        // Locked or already gone: try again next run.
      }
    }
    try {
      if (fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
    } catch {
      // Not empty or in use: leave it.
    }
  }
  return deleted;
}

module.exports = { DEFAULTS, parseLimit, reportsToDelete, cleanReports };
