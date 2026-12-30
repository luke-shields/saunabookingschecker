// Keeps one GitHub issue listing the scanners that returned no sessions.
// The issue is only touched when that list changes, so a scanner that stays
// broken does not send an alert every hour.
import { execFileSync } from 'node:child_process';
import { parse } from 'csv-parse/sync';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PROJECT_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ISSUE_TITLE = 'Scanner alert: saunas returning no data';

// Saunas that are still scraped but never alerted on.
const NO_ALERT = new Set(['Sunnd Sauna']);

export function findBroken(saunaNames, docs) {
  return saunaNames
    .filter((name) => !NO_ALERT.has(name))
    .map((name) => {
      const doc = docs.find((d) => d.saunaName === name);
      if (!doc) return { name, reason: 'no output (the run stopped before it finished)' };
      const count = (doc.periods || []).reduce((n, p) => n + (p.sessions || []).length, 0);
      if (count > 0) return null;
      const error = doc.errors?.[0]?.message?.split('\n')[0];
      return { name, reason: error || 'no sessions found' };
    })
    .filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name));
}

// Hidden in the issue body so the next run can tell whether the list changed.
export function marker(broken) {
  return `<!-- broken: ${JSON.stringify(broken.map((b) => b.name))} -->`;
}

export function planAlert(broken, issue) {
  if (broken.length === 0) return issue ? 'close' : 'none';
  if (!issue) return 'open';
  return issue.body.includes(marker(broken)) ? 'none' : 'update';
}

function gh(args) {
  return execFileSync('gh', args, { encoding: 'utf8' });
}

function main() {
  const names = parse(fs.readFileSync(path.join(PROJECT_ROOT, 'csvs', 'sauna_info.csv'), 'utf8'), {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    relax_quotes: true,
  }).map((r) => r.SaunaName);

  const dir = path.join(PROJECT_ROOT, 'temp_websites');
  const docs = fs.existsSync(dir)
    ? fs
        .readdirSync(dir)
        .filter((f) => f.endsWith('.json'))
        .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')))
    : [];

  const broken = findBroken(names, docs);
  console.log(broken.length ? `Broken scanners: ${broken.map((b) => b.name).join(', ')}` : 'All scanners returned data.');

  // The REST list, not `gh issue list --author`, which missed the open alert
  // and led to a duplicate.
  const issue = JSON.parse(
    gh(['api', 'repos/{owner}/{repo}/issues?state=open&creator=github-actions%5Bbot%5D&per_page=100']),
  ).find((i) => i.title === ISSUE_TITLE);

  const action = planAlert(broken, issue);
  if (action === 'none') return;
  if (action === 'close') {
    gh(['issue', 'close', String(issue.number), '--comment', 'All scanners are returning data again.']);
    return;
  }

  const owner = process.env.GITHUB_REPOSITORY_OWNER;
  const runUrl = `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`;
  const list = broken.map((b) => `- **${b.name}**: ${b.reason}`).join('\n');
  const body = `@${owner} these scanners returned no sessions:\n\n${list}\n\n[Run log](${runUrl})\n\n${marker(broken)}`;

  if (action === 'open') {
    gh(['issue', 'create', '--title', ISSUE_TITLE, '--body', body]);
  } else {
    // Editing a body notifies nobody, so comment as well.
    gh(['issue', 'edit', String(issue.number), '--body', body]);
    gh(['issue', 'comment', String(issue.number), '--body', `@${owner} the list of broken scanners changed:\n\n${list}`]);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
