#!/usr/bin/env node
/**
 * codeqlLocal.cjs — run CodeQL on the whole tree, the way CI does, before
 * anything is pushed.
 *
 *   npm run codeql
 *
 * Uses the same config (.github/codeql/codeql-config.yml) and query suites
 * as .github/workflows/codeql.yml (javascript-typescript and actions,
 * code-scanning suites). The pull-request scan on GitHub only reports
 * findings on the lines a PR changes; this scans everything.
 *
 * Findings listed in .github/codeql/accepted-findings.json (reviewed and
 * dismissed on GitHub) are reported but allowed. Any other finding fails
 * with exit code 1.
 *
 * Needs the CodeQL CLI: `codeql` on PATH, or set CODEQL=/path/to/codeql.
 * Output (databases, SARIF) goes to tmp/codeql/, which is git-ignored.
 */
'use strict';

const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'tmp', 'codeql');
const CONFIG = path.join(ROOT, '.github', 'codeql', 'codeql-config.yml');
const ACCEPTED = path.join(ROOT, '.github', 'codeql', 'accepted-findings.json');
const CODEQL = process.env.CODEQL || 'codeql';

const LANGUAGES = [
    { lang: 'javascript-typescript', suite: 'codeql/javascript-queries:codeql-suites/javascript-code-scanning.qls' },
    { lang: 'actions', suite: 'codeql/actions-queries:codeql-suites/actions-code-scanning.qls' },
];

function run(args, logFile) {
    try {
        const out = execFileSync(CODEQL, args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
        fs.writeFileSync(logFile, out);
    } catch (err) {
        fs.writeFileSync(logFile, `${err.stdout || ''}\n${err.stderr || ''}`);
        if (err.code === 'ENOENT') {
            console.error(`CodeQL CLI not found (${CODEQL}). Install it, or set CODEQL=/path/to/codeql.`);
        } else {
            console.error(`codeql ${args[0]} ${args[1]} failed; see ${path.relative(ROOT, logFile)}`);
        }
        process.exit(2);
    }
}

let version;
try {
    version = execFileSync(CODEQL, ['version', '--format=terse'], { encoding: 'utf8' }).trim();
} catch {
    console.error(`CodeQL CLI not found (${CODEQL}). Install it, or set CODEQL=/path/to/codeql.`);
    process.exit(2);
}

// CI pins its CodeQL bundle in the workflow; the local CLI must match it,
// or the two can run different queries.
const workflow = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'codeql.yml'), 'utf8');
const pinned = (workflow.match(/codeql-bundle-v(\d+\.\d+\.\d+)\//) || [])[1];
if (!pinned) {
    console.error('Could not find the pinned CodeQL bundle version in .github/workflows/codeql.yml.');
    process.exit(2);
}
if (version !== pinned) {
    console.error(`Local CodeQL is ${version}, but CI is pinned to ${pinned}. Install CodeQL ${pinned} (or update the pin in codeql.yml).`);
    process.exit(2);
}
try {
    const latest = execFileSync('gh', ['api', 'repos/github/codeql-action/releases/latest', '--jq', '.tag_name'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().replace('codeql-bundle-v', '');
    if (latest && latest !== pinned) console.log(`Note: CodeQL ${latest} is available; CI and this check stay on ${pinned} until you update the pin.`);
} catch { /* offline or gh missing: the pin still holds */ }

fs.mkdirSync(OUT, { recursive: true });
const accepted = JSON.parse(fs.readFileSync(ACCEPTED, 'utf8')).accepted;
const lineCache = {};
const sourceLine = (file, line) => {
    if (!(file in lineCache)) {
        const p = path.join(ROOT, file);
        lineCache[file] = fs.existsSync(p) ? fs.readFileSync(p, 'utf8').split('\n') : [];
    }
    return (lineCache[file][line - 1] || '').trim();
};

console.log(`CodeQL ${version}: scanning the whole tree with ${path.relative(ROOT, CONFIG)}`);
const problems = [];
const allowed = [];
for (const { lang, suite } of LANGUAGES) {
    const db = path.join(OUT, `db-${lang}`);
    const sarif = path.join(OUT, `${lang}.sarif`);
    process.stdout.write(`  ${lang}: creating database… `);
    run(['database', 'create', db, `--language=${lang}`, '--build-mode=none', `--source-root=${ROOT}`, `--codescanning-config=${CONFIG}`, '--overwrite'], path.join(OUT, `${lang}-create.log`));
    process.stdout.write('analyzing… ');
    run(['database', 'analyze', db, suite, '--format=sarif-latest', `--output=${sarif}`], path.join(OUT, `${lang}-analyze.log`));
    const results = JSON.parse(fs.readFileSync(sarif, 'utf8')).runs.flatMap(r => r.results || []);
    console.log(`${results.length} finding(s)`);
    for (const r of results) {
        const loc = r.locations[0].physicalLocation;
        const file = loc.artifactLocation.uri;
        const line = loc.region.startLine;
        const code = sourceLine(file, line);
        const finding = { rule: r.ruleId, file, line, message: r.message.text.split('\n')[0] };
        const match = accepted.find(a => a.rule === r.ruleId && a.path === file && a.code === code);
        (match ? allowed : problems).push(match ? { ...finding, alert: match.alert } : finding);
    }
}

for (const f of allowed) console.log(`  accepted  ${f.rule}  ${f.file}:${f.line}  (alert #${f.alert})`);
if (problems.length) {
    console.error(`\n${problems.length} new CodeQL finding(s):`);
    for (const f of problems) console.error(`  ${f.rule}  ${f.file}:${f.line}\n      ${f.message}`);
    console.error('\nFix them, or, after review, add them to .github/codeql/accepted-findings.json (and dismiss the alert on GitHub with the same reason).');
    process.exit(1);
}
console.log('\nCodeQL: no new findings.');
