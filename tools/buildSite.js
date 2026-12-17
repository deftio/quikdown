#!/usr/bin/env node
/**
 * buildSite.js
 *
 * Static site builder for the quikdown website. Reads HTML templates from
 * pages/templates/, substitutes placeholders, and writes plain .html files
 * into the pages/ directory.
 *
 * No template engine. No framework. Just file copy + string replace.
 *
 * Placeholders:
 *   {{NAV_HTML}}        — contents of pages/components/nav.html
 *   {{FOOTER_HTML}}     — contents of pages/components/footer.html
 *   {{VERSION}}         — package.json version
 *   {{COVERAGE}}        — coverage percentage from coverage-summary.json
 *   {{SIZE_CORE}}       — minified bundle size in KB for quikdown
 *   {{SIZE_BD}}         — minified bundle size for quikdown_bd
 *   {{SIZE_EDIT}}       — minified bundle size for quikdown_edit
 *   {{SIZE_CORE_GZ}}, {{SIZE_BD_GZ}}, {{SIZE_EDIT_GZ}}
 *                       — the same bundles minified and gzipped (level 9)
 *   {{YEAR}}            — current year
 *   {{ROOT}}            — relative path to repo root (computed per page)
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import zlib from 'zlib';
import { execFileSync } from 'child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, '..');

// ----- Page mapping -----
// Each entry: { template: source HTML, output: destination path }
const PAGES = [
    { template: 'landing.html',      output: 'pages/index.html' },
    { template: 'edit.html',         output: 'pages/edit/index.html' },
    { template: 'examples-hub.html', output: 'pages/examples/index.html' },
    { template: 'docs.html',         output: 'pages/docs/index.html' },
    { template: 'changelog.html',    output: 'pages/changelog/index.html' },
    { template: 'downloads.html',   output: 'pages/downloads/index.html' },
    { template: 'frameworks.html',  output: 'pages/frameworks/index.html' },
    { template: 'mcp.html',         output: 'pages/mcp/index.html' },
    { template: 'blog.html',        output: 'pages/blog/index.html' },
];

// ----- Read shared partials -----
function readPartial(name) {
    const p = path.join(root, 'pages', 'components', name);
    if (!fs.existsSync(p)) {
        console.warn(`buildSite: partial not found: ${name}`);
        return '';
    }
    return fs.readFileSync(p, 'utf-8');
}

// ----- Read placeholder values -----
function getPlaceholders() {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf-8'));

    // Bundle sizes
    const sizes = {};
    const sizeFiles = {
        SIZE_CORE: 'dist/quikdown.umd.min.js',
        SIZE_BD:   'dist/quikdown_bd.umd.min.js',
        SIZE_EDIT: 'dist/quikdown_edit.umd.min.js',
    };
    for (const [key, file] of Object.entries(sizeFiles)) {
        const fp = path.join(root, file);
        if (fs.existsSync(fp)) {
            const content = fs.readFileSync(fp);
            sizes[key] = (content.length / 1024).toFixed(1);
            sizes[key + '_GZ'] = (zlib.gzipSync(content, { level: 9 }).length / 1024).toFixed(1);
        } else {
            sizes[key] = '?';
            sizes[key + '_GZ'] = '?';
        }
    }

    // Coverage (weighted average of flagship parser files)
    let coverage = '?';
    const summaryPath = path.join(root, 'coverage', 'coverage-summary.json');
    if (fs.existsSync(summaryPath)) {
        const summary = JSON.parse(fs.readFileSync(summaryPath, 'utf-8'));
        const flagshipFiles = [
            'dist/quikdown.esm.js',
            'dist/quikdown_bd.esm.js',
            'dist/quikdown_ast.esm.js',
            'dist/quikdown_json.esm.js',
            'dist/quikdown_yaml.esm.js',
            'dist/quikdown_ast_html.esm.js',
        ];
        let totalCovered = 0;
        let totalLines = 0;
        for (const f of flagshipFiles) {
            const abs = path.resolve(root, f);
            const entry = summary[abs];
            if (entry) {
                totalCovered += entry.lines.covered;
                totalLines += entry.lines.total;
            }
        }
        if (totalLines > 0) {
            coverage = ((totalCovered / totalLines) * 100).toFixed(1);
        }
    }

    return {
        NAV_HTML:    readPartial('nav.html'),
        FOOTER_HTML: readPartial('footer.html'),
        VERSION:     pkg.version,
        COVERAGE:    coverage,
        SIZE_CORE:   sizes.SIZE_CORE,
        SIZE_BD:     sizes.SIZE_BD,
        SIZE_EDIT:   sizes.SIZE_EDIT,
        SIZE_CORE_GZ: sizes.SIZE_CORE_GZ,
        SIZE_BD_GZ:   sizes.SIZE_BD_GZ,
        SIZE_EDIT_GZ: sizes.SIZE_EDIT_GZ,
        YEAR:        String(new Date().getFullYear()),
    };
}

// ----- Substitute placeholders -----
function substitute(template, placeholders, warnOnUnknown = false) {
    return template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
        if (key in placeholders) return placeholders[key];
        if (warnOnUnknown) console.warn(`buildSite: unknown placeholder {{${key}}}`);
        return match;
    });
}

// ----- Build a single page -----
function buildPage(entry, placeholders) {
    const tmplPath = path.join(root, 'pages', 'templates', entry.template);
    if (!fs.existsSync(tmplPath)) {
        console.warn(`buildSite: template missing: ${entry.template} (skipping)`);
        return false;
    }
    const template = fs.readFileSync(tmplPath, 'utf-8');
    // Compute ROOT relative path based on output depth.
    // pages/index.html (depth 1) → ROOT = ".."
    // pages/edit/index.html (depth 2) → ROOT = "../.."
    const depth = entry.output.split('/').length - 1;
    const ROOT = Array(depth).fill('..').join('/');
    const pagePlaceholders = { ...placeholders, ROOT };
    // Substitute twice so placeholders inside injected partials (e.g.
    // {{VERSION}} inside nav.html) get resolved on the second pass.
    let html = substitute(template, pagePlaceholders, false);
    html = substitute(html, pagePlaceholders, true);
    const outPath = path.join(root, entry.output);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, html);
    console.log(`  ✓ ${entry.template.padEnd(28)} → ${entry.output}`);
    return true;
}

// ----- Sitemap generation -----
const SITE_URL = 'https://deftio.github.io/quikdown';

// Date of the last commit touching a file, falling back to today
function lastModified(relPath) {
    try {
        const d = execFileSync('git', ['log', '-1', '--format=%cs', '--', relPath],
            { cwd: root, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
        if (d) return d;
    } catch { /* not a git checkout */ }
    return new Date().toISOString().split('T')[0];
}

// Built pages (dated by their template) plus the hand-written example pages.
// Pages marked noindex are left out.
function sitemapEntries(builtPages) {
    const entries = builtPages.map(p => ({
        loc: '/' + p.output.replace(/index\.html$/, ''),
        source: path.join('pages', 'templates', p.template),
    }));
    const exDir = path.join(root, 'pages', 'examples');
    for (const f of fs.readdirSync(exDir).sort()) {
        if (!f.endsWith('.html') || f === 'index.html') continue;
        const html = fs.readFileSync(path.join(exDir, f), 'utf-8');
        if (/<meta name="robots" content="[^"]*noindex/.test(html)) continue;
        entries.push({ loc: `/pages/examples/${f}`, source: `pages/examples/${f}` });
    }
    return entries;
}

// Written to pages/ and to the repo root. GitHub Pages serves the repo
// root, so /quikdown/sitemap.xml is the address crawlers try first.
function buildSitemap(builtPages) {
    const urls = sitemapEntries(builtPages).map(e => `  <url>
    <loc>${SITE_URL}${e.loc}</loc>
    <lastmod>${lastModified(e.source)}</lastmod>
  </url>`).join('\n');
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
    for (const dir of ['pages', '.']) {
        fs.writeFileSync(path.join(root, dir, 'sitemap.xml'), xml);
    }
    console.log(`  ✓ sitemap.xml + pages/sitemap.xml (${urls.split('<url>').length - 1} urls)`);
}

// ----- Robots.txt -----
// Crawlers only read robots.txt at the domain root (deftio.github.io), so
// these copies are informational; submit the sitemap in Search Console.
function buildRobots() {
    const txt = `User-agent: *
Allow: /

Sitemap: ${SITE_URL}/sitemap.xml
`;
    for (const dir of ['pages', '.']) {
        fs.writeFileSync(path.join(root, dir, 'robots.txt'), txt);
    }
    console.log('  ✓ robots.txt + pages/robots.txt');
}

// ----- Redirects from pre-pages/ URLs -----
// The site moved under pages/. The old addresses stay live (GitHub Pages
// serves the repo root), so each becomes a small page that points search
// engines at the new URL (canonical + meta refresh, which Google treats as
// a permanent redirect) and forwards visitors, keeping ?query and #hash.
const REDIRECTS = {
    'index.html':                  '/pages/',
    'qde.html':                    '/pages/edit/',
    'index-old.html':              '/pages/docs/',
    'edit/index.html':             '/pages/edit/',
    'docs/index.html':             '/pages/docs/',
    'examples/index.html':         '/pages/examples/',
    'downloads/index.html':        '/pages/downloads/',
    'frameworks/index.html':       '/pages/frameworks/',
};
// Old copies of the example pages under examples/ (the rest of examples/
// is dev and Playwright pages, which stay as they are)
for (const f of fs.readdirSync(path.join(root, 'pages', 'examples'))) {
    if (f.endsWith('.html') && f !== 'index.html' && fs.existsSync(path.join(root, 'examples', f))) {
        REDIRECTS[`examples/${f}`] = `/pages/examples/${f}`;
    }
}

function buildRedirects() {
    for (const [from, to] of Object.entries(REDIRECTS)) {
        const url = SITE_URL + to;
        // Visitors are sent to a relative path, so a local server stays local;
        // the canonical is absolute for search engines.
        let rel = path.posix.relative(path.posix.dirname(from), to.slice(1)) || '.';
        if (to.endsWith('/')) rel += '/';
        const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Moved — quikdown</title>
  <link rel="canonical" href="${url}">
  <meta http-equiv="refresh" content="0; url=${rel}">
  <script>location.replace(${JSON.stringify(rel)} + location.search + location.hash);</script>
</head>
<body>
  <p>This page has moved to <a href="${rel}">${url}</a>.</p>
</body>
</html>
`;
        fs.mkdirSync(path.dirname(path.join(root, from)), { recursive: true });
        fs.writeFileSync(path.join(root, from), html);
    }
    console.log(`  ✓ ${Object.keys(REDIRECTS).length} redirects from old URLs`);
}

// ----- version.json artifact -----
// Pages that can't go through buildSite substitution (the bare example pages
// that fetch nav/footer at runtime) read this file to get the current version.
// Eliminates hardcoded version strings that go stale.
function buildVersionJson(placeholders) {
    const out = {
        version:   placeholders.VERSION,
        coverage:  placeholders.COVERAGE,
        sizeCore:  placeholders.SIZE_CORE,
        sizeBd:    placeholders.SIZE_BD,
        sizeEdit:  placeholders.SIZE_EDIT,
        sizeCoreGz: placeholders.SIZE_CORE_GZ,
        sizeBdGz:   placeholders.SIZE_BD_GZ,
        sizeEditGz: placeholders.SIZE_EDIT_GZ,
        generated: new Date().toISOString(),
    };
    fs.mkdirSync(path.join(root, 'pages'), { recursive: true });
    fs.writeFileSync(
        path.join(root, 'pages', 'version.json'),
        JSON.stringify(out, null, 2) + '\n'
    );
    console.log('  ✓ pages/version.json');
}

// ----- downloads.json artifact -----
// Emits a JSON file with sizes, gzip sizes, and SRI hashes for every dist file.
// The downloads page fetches this at runtime — no handwritten sizes or SRIs.
function buildDownloadsJson() {
    const distDir = path.join(root, 'dist');
    if (!fs.existsSync(distDir)) return;
    const allFiles = fs.readdirSync(distDir)
        .filter(f => f.endsWith('.js') || f.endsWith('.d.ts'))
        .sort();
    const entries = [];
    let gzCount = 0;
    for (const file of allFiles) {
        const fp = path.join(distDir, file);
        const content = fs.readFileSync(fp);
        const entry = { file, size: content.length };
        if (file.endsWith('.d.ts')) {
            entry.type = 'types';
        } else {
            entry.format = file.includes('.esm.') ? 'ESM' : 'UMD';
            entry.minified = file.includes('.min.');
            if (entry.minified) {
                // SRI for CDN <script integrity="...">
                const hash = crypto.createHash('sha384').update(content).digest('base64');
                entry.sri = `sha384-${hash}`;
                // Build .gz file and record its size
                const gz = zlib.gzipSync(content, { level: 9 });
                const gzPath = fp + '.gz';
                fs.writeFileSync(gzPath, gz);
                entry.gzFile = file + '.gz';
                entry.gzSize = gz.length;
                gzCount++;
            }
        }
        entries.push(entry);
    }
    fs.writeFileSync(
        path.join(root, 'pages', 'downloads.json'),
        JSON.stringify(entries, null, 2) + '\n'
    );
    console.log(`  ✓ pages/downloads.json (${gzCount} .gz files built)`);
}

// ----- Main -----
function main() {
    console.log('\n=== buildSite ===');
    const placeholders = getPlaceholders();
    console.log(`  version=${placeholders.VERSION}, coverage=${placeholders.COVERAGE}%, sizes=core:${placeholders.SIZE_CORE}KB (${placeholders.SIZE_CORE_GZ}KB gz) bd:${placeholders.SIZE_BD}KB (${placeholders.SIZE_BD_GZ}KB gz) edit:${placeholders.SIZE_EDIT}KB (${placeholders.SIZE_EDIT_GZ}KB gz)`);
    console.log('');

    const built = [];
    for (const entry of PAGES) {
        if (buildPage(entry, placeholders)) {
            built.push(entry);
        }
    }

    if (built.length > 0) {
        buildSitemap(built);
        buildRobots();
        buildRedirects();
        buildVersionJson(placeholders);
        buildDownloadsJson();
    }

    console.log(`\n  Done. Built ${built.length} pages.`);
}

main();
