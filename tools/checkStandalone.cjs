#!/usr/bin/env node
/**
 * checkStandalone.cjs — gate for offline editor deliverables.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

/** Minified JS bundle band (MathJax + Vega + Mermaid, no basemap inlined). */
const MIN_MINIFIED_BYTES = 6_000_000;
const MAX_MINIFIED_BYTES = 11_500_000;

/** JS min + both basemap TopoJSON files (uncompressed) — airgap "app core". */
const MAX_OFFLINE_CORE_BYTES = 12_500_000;

const ARTIFACTS = [
  'dist/quikdown_edit_standalone.esm.min.js',
  'dist/quikdown_edit_standalone.umd.min.js',
  'dist/basemap_countries_110m.topojson',
  'dist/basemap_admin1_lines.topojson',
];

const errors = [];

function fail(msg) {
  errors.push(msg);
}

function checkArtifacts() {
  for (const rel of ARTIFACTS) {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) {
      fail(`missing ${rel}`);
      continue;
    }
    if (rel.includes('.min.')) {
      const size = fs.statSync(abs).size;
      if (size < MIN_MINIFIED_BYTES) {
        fail(`${rel} too small (${size} bytes; expected ${MIN_MINIFIED_BYTES}–${MAX_MINIFIED_BYTES})`);
      }
      if (size > MAX_MINIFIED_BYTES) {
        fail(`${rel} too large (${size} bytes; expected ${MIN_MINIFIED_BYTES}–${MAX_MINIFIED_BYTES})`);
      }
    }
  }
}

function checkOfflineCoreSize() {
  const js = path.join(ROOT, 'dist/quikdown_edit_standalone.esm.min.js');
  const c1 = path.join(ROOT, 'dist/basemap_countries_110m.topojson');
  const c2 = path.join(ROOT, 'dist/basemap_admin1_lines.topojson');
  if (!fs.existsSync(js) || !fs.existsSync(c1) || !fs.existsSync(c2)) return;

  const total = fs.statSync(js).size + fs.statSync(c1).size + fs.statSync(c2).size;
  if (total > MAX_OFFLINE_CORE_BYTES) {
    fail(
      `offline core too large (${total} bytes; JS + basemap must stay ≤ ${MAX_OFFLINE_CORE_BYTES} — tighten buildBasemap simplification or shrink JS bundle)`
    );
  }
}

function checkNoBareImports() {
  const esmMin = path.join(ROOT, 'dist/quikdown_edit_standalone.esm.min.js');
  if (!fs.existsSync(esmMin)) return;

  const head = fs.readFileSync(esmMin, 'utf8').slice(0, 4096);
  if (/^import\s+.+\s+from\s+["'](?!\.|\/)/m.test(head)) {
    fail(
      'standalone ESM has unresolved bare npm imports at file head ' +
      '(ensure highlight.js and other fence deps are in devDependencies, then rebuild)'
    );
  }
}

function checkUmdGlobal() {
  const umdMin = path.join(ROOT, 'dist/quikdown_edit_standalone.umd.min.js');
  if (!fs.existsSync(umdMin)) return;

  const content = fs.readFileSync(umdMin, 'utf8');
  if (!content.includes('QuikdownEditor')) {
    fail('standalone UMD missing QuikdownEditor global name');
  }
}

function checkThirdPartyLicenses() {
  const out = path.join(ROOT, 'dist/THIRD_PARTY_LICENSES.txt');
  if (!fs.existsSync(out)) {
    fail('missing dist/THIRD_PARTY_LICENSES.txt (run node tools/buildThirdPartyLicenses.cjs)');
    return;
  }
  const text = fs.readFileSync(out, 'utf8');
  const { bundledPackageDirs } = require('./buildThirdPartyLicenses.cjs');
  for (const rel of bundledPackageDirs()) {
    const p = JSON.parse(fs.readFileSync(path.join(ROOT, rel, 'package.json'), 'utf8'));
    if (!text.includes(`  ${p.name} ${p.version} (`)) {
      fail(`THIRD_PARTY_LICENSES.txt does not list bundled package ${p.name}@${p.version}`);
    }
  }
}

// pages/downloads.json and the dist/*.gz files are written by buildSite.
// They must describe the current bundles: a standalone build after the
// last buildSite leaves stale gzips, sizes and SRI hashes behind.
function checkDownloadManifest() {
  const crypto = require('crypto');
  const zlib = require('zlib');
  const manifestPath = path.join(ROOT, 'pages', 'downloads.json');
  if (!fs.existsSync(manifestPath)) {
    fail('pages/downloads.json is missing');
    return;
  }
  const entries = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const listed = new Set(entries.map(e => e.file));
  for (const name of fs.readdirSync(path.join(ROOT, 'dist'))) {
    if ((name.endsWith('.js') || name.endsWith('.d.ts')) && !listed.has(name)) {
      fail(`pages/downloads.json does not list dist/${name}`);
    }
  }
  for (const entry of entries) {
    const fp = path.join(ROOT, 'dist', entry.file);
    if (!fs.existsSync(fp)) {
      fail(`pages/downloads.json lists missing dist/${entry.file}`);
      continue;
    }
    const content = fs.readFileSync(fp);
    if (entry.size !== content.length) {
      fail(`pages/downloads.json size for ${entry.file} is ${entry.size}, file is ${content.length}`);
    }
    if (entry.sri) {
      const sri = 'sha384-' + crypto.createHash('sha384').update(content).digest('base64');
      if (entry.sri !== sri) fail(`pages/downloads.json SRI for ${entry.file} does not match the file`);
    }
    if (entry.gzFile) {
      const gzPath = path.join(ROOT, 'dist', entry.gzFile);
      if (!fs.existsSync(gzPath)) {
        fail(`dist/${entry.gzFile} is missing`);
        continue;
      }
      const gz = fs.readFileSync(gzPath);
      if (entry.gzSize !== gz.length) {
        fail(`pages/downloads.json gzSize for ${entry.gzFile} is ${entry.gzSize}, file is ${gz.length}`);
      }
      if (!zlib.gunzipSync(gz).equals(content)) {
        fail(`dist/${entry.gzFile} does not decompress to dist/${entry.file}`);
      }
    }
  }
}

function main() {
  checkArtifacts();
  checkDownloadManifest();
  checkThirdPartyLicenses();
  checkOfflineCoreSize();
  checkNoBareImports();
  checkUmdGlobal();

  if (errors.length) {
    console.error('checkStandalone FAILED:');
    for (const e of errors) console.error(`  ✗ ${e}`);
    console.error('\nRun: npm run build:standalone  (or npm run build:all); it ends with buildSite\n');
    process.exit(1);
  }

  console.log('checkStandalone OK');
}

main();
