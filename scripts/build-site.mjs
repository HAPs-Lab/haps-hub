// Assembles the GitHub Pages site in ./site from release tags.
//
// For the Hub and every app in apps/*, it finds the package's release tags
// (e.g. hub@0.2.0, sample-bank@1.4.0), newest first, checks each out into a
// separate worktree and builds it. The first tag that builds is published; if the
// newest fails, the previous release is used, so one broken app never blocks the
// others. Packages with no release yet are skipped. Unreleased work on main is
// never published.
//
// Run by .github/workflows/deploy.yml. Needs the full git history (fetch-depth 0)
// and VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY in the environment.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = process.cwd();
const SITE = resolve(ROOT, 'site');
const WORK = resolve(ROOT, '.deploy');
const MAX_TAGS_TRIED = 5;
const isWindows = process.platform === 'win32';

function run(cmd, args, cwd = ROOT) {
  return execFileSync(cmd, args, { cwd, stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8', shell: isWindows });
}

function readPackage(dir) {
  return JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
}

// Packages to deploy: the Hub plus every app folder with a package.json.
const dirs = ['hub'];
if (existsSync('apps')) {
  for (const d of readdirSync('apps', { withFileTypes: true })) {
    if (d.isDirectory() && existsSync(join('apps', d.name, 'package.json'))) dirs.push(`apps/${d.name}`);
  }
}

rmSync(SITE, { recursive: true, force: true });
rmSync(WORK, { recursive: true, force: true });
mkdirSync(SITE, { recursive: true });
mkdirSync(WORK, { recursive: true });

/** One worktree with installed dependencies per commit, shared by packages tagged on it. */
const prepared = new Map();
function worktreeFor(tag) {
  const sha = run('git', ['rev-list', '-n', '1', tag]).trim();
  if (prepared.has(sha)) return prepared.get(sha);
  const dir = join(WORK, sha.slice(0, 12));
  let result;
  try {
    run('git', ['worktree', 'add', '--detach', dir, sha]);
    run('npm', ['ci', '--no-audit', '--no-fund'], dir);
    result = { dir };
  } catch (e) {
    result = { error: `install failed at ${sha.slice(0, 12)}: ${e.message}` };
  }
  prepared.set(sha, result);
  return result;
}

const report = [];
for (const dir of dirs) {
  const pkg = readPackage(dir);
  const name = pkg.name;
  const path = pkg.haps?.path ?? name;
  const tags = run('git', ['tag', '--list', `${name}@*`, '--sort=-v:refname'])
    .split('\n')
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, MAX_TAGS_TRIED);

  if (tags.length === 0) {
    report.push({ name, status: 'skipped (no release yet)' });
    continue;
  }

  let done = false;
  for (const tag of tags) {
    const wt = worktreeFor(tag);
    if (wt.error) {
      console.warn(`::warning::${tag}: ${wt.error}`);
      continue;
    }
    try {
      run('npm', ['run', 'build', '-w', dir], wt.dir);
      const dist = join(wt.dir, dir, 'dist');
      if (!existsSync(join(dist, 'index.html'))) throw new Error('no dist/index.html');
      const target = path ? join(SITE, path) : SITE;
      mkdirSync(target, { recursive: true });
      cpSync(dist, target, { recursive: true });
      report.push({ name, tag, status: tag === tags[0] ? 'published' : `published OLDER release (${tags[0]} failed)` });
      if (tag !== tags[0]) console.warn(`::warning::${tags[0]} did not build; published ${tag} instead.`);
      done = true;
      break;
    } catch (e) {
      console.warn(`::warning::${tag} did not build: ${e.message}`);
    }
  }
  if (!done) report.push({ name, status: `FAILED (tried ${tags.join(', ')})` });
}

for (const wt of prepared.values()) {
  if (wt.dir) {
    try {
      run('git', ['worktree', 'remove', '--force', wt.dir]);
    } catch {
      /* cleaned up with the runner */
    }
  }
}

writeFileSync(join(SITE, '.nojekyll'), '');
writeFileSync(
  join(SITE, 'versions.json'),
  JSON.stringify(Object.fromEntries(report.filter((r) => r.tag).map((r) => [r.name, r.tag.split('@').pop()])), null, 2),
);

console.log('\nDeploy report');
for (const r of report) console.log(`  ${r.name}: ${r.status}${r.tag ? ` [${r.tag}]` : ''}`);

if (!existsSync(join(SITE, 'index.html'))) {
  console.error('::error::The Hub could not be built from any release; nothing to publish.');
  process.exit(1);
}
