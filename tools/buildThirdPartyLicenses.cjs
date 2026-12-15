#!/usr/bin/env node
/**
 * buildThirdPartyLicenses.cjs — license notices for the standalone editor.
 *
 * The standalone bundle (and the air-gap zip) includes code from many npm
 * packages. Their licenses require the notices to travel with the code, so
 * this writes dist/THIRD_PARTY_LICENSES.txt from what was actually bundled:
 * every package with code in the bundle (tmp/standalone-modules.json, written
 * by the module-list plugin in rollup.config.standalone.js), with the license
 * and NOTICE files from that package. Packages with identical license text
 * share one copy.
 *
 * Run after the standalone build (npm run build:standalone runs it).
 * Exits non-zero if a bundled package has no license file.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const MODULES = path.join(ROOT, 'tmp', 'standalone-modules.json');
const OUT = path.join(ROOT, 'dist', 'THIRD_PARTY_LICENSES.txt');
const pkg = require(path.join(ROOT, 'package.json'));

/** Packages whose license needs more than the text itself. */
const EXTRA_NOTES = {
  elkjs: (p) => [
    'elkjs is distributed here under the Eclipse Public License 2.0 (one of its',
    'two license options). It is included unmodified, as built by its authors,',
    'inside mermaid. Its source code is available at:',
    `  https://github.com/kieler/elkjs/tree/${p.version}`,
    `  https://registry.npmjs.org/elkjs/-/elkjs-${p.version}.tgz`,
  ],
  dompurify: () => [
    'DOMPurify is dual licensed; it is used here under the Apache License 2.0.',
  ],
};

/** Data files shipped next to the bundle (not in the module list). */
const DATA_NOTICES = [
  [
    'Basemap data (basemap_countries_110m.topojson, basemap_admin1_lines.topojson)',
    'Derived from Natural Earth (https://www.naturalearthdata.com/), which is in',
    'the public domain, via the world-atlas package (ISC License,',
    'https://github.com/topojson/world-atlas) and the natural-earth-vector',
    'repository (https://github.com/nvkelso/natural-earth-vector).',
  ],
];

/** Package directories (relative to ROOT) bundled into the standalone editor. */
function bundledPackageDirs() {
  const modules = JSON.parse(fs.readFileSync(MODULES, 'utf8'));
  const dirs = new Set();
  for (const src of modules) {
    const i = src.lastIndexOf('node_modules/');
    if (i < 0) continue;
    const parts = src.slice(i + 'node_modules/'.length).split('/');
    const name = parts[0].startsWith('@') ? `${parts[0]}/${parts[1]}` : parts[0];
    const prefix = src.slice(0, i).replace(/^(\.\.\/)+/, '');
    dirs.add(`${prefix}node_modules/${name}`);
  }
  return [...dirs].sort();
}

function licenseFiles(dir) {
  return fs.readdirSync(dir)
    .filter((f) => /^(licen[cs]e|copying|notice)(\.(md|txt))?$/i.test(f))
    .sort((a, b) => (/^notice/i.test(a) ? 1 : 0) - (/^notice/i.test(b) ? 1 : 0) || a.localeCompare(b));
}

function main() {
  if (!fs.existsSync(MODULES)) {
    console.error('buildThirdPartyLicenses: run the standalone build first (tmp/standalone-modules.json missing)');
    process.exit(1);
  }

  const groups = new Map(); // license text -> [{ name, version, license }]
  const notes = [];
  const missing = [];
  const seen = new Set();

  for (const rel of bundledPackageDirs()) {
    const dir = path.join(ROOT, rel);
    const p = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
    const key = `${p.name}@${p.version}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const files = licenseFiles(dir);
    if (files.length === 0) {
      missing.push(key);
      continue;
    }
    const text = files
      .map((f) => fs.readFileSync(path.join(dir, f), 'utf8').replace(/\r\n/g, '\n').trim())
      .join('\n\n');
    if (!groups.has(text)) groups.set(text, []);
    groups.get(text).push({ name: p.name, version: p.version, license: p.license || 'no license field; see text below' });
    if (EXTRA_NOTES[p.name]) notes.push([`${key}`, ...EXTRA_NOTES[p.name](p)]);
  }

  if (missing.length) {
    console.error(`buildThirdPartyLicenses: no license file found in: ${missing.join(', ')}`);
    process.exit(1);
  }

  const rule = '='.repeat(78);
  const out = [
    `Third-party software in quikdown_edit_standalone v${pkg.version}`,
    '',
    'quikdown itself is licensed under the BSD 2-Clause License (see LICENSE.txt',
    'in the quikdown repository). The standalone editor bundle also contains the',
    `${seen.size} packages listed below, each under its own license.`,
    '',
    'Package list:',
    ...[...groups.values()].flat()
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((e) => `  ${e.name} ${e.version} (${e.license})`),
    '',
  ];

  for (const n of notes) out.push(rule, `Note on ${n[0]}`, '', ...n.slice(1), '');
  for (const d of DATA_NOTICES) out.push(rule, d[0], '', ...d.slice(1), '');

  const sorted = [...groups.entries()].sort((a, b) => a[1][0].name.localeCompare(b[1][0].name));
  for (const [text, users] of sorted) {
    out.push(rule, users.map((u) => `${u.name} ${u.version}`).join(', '), '', text, '');
  }

  fs.writeFileSync(OUT, out.join('\n'));
  console.log(`buildThirdPartyLicenses OK: dist/THIRD_PARTY_LICENSES.txt (${seen.size} packages, ${groups.size} license texts)`);
}

if (require.main === module) main();

module.exports = { bundledPackageDirs };
