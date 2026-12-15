/**
 * The editor loads fence libraries from a CDN (src/quikdown_edit.js), while the
 * standalone editor bundles the devDependency versions. Dependabot updates the
 * devDependencies but cannot see the CDN URLs, so this test keeps the two in
 * step: when a Dependabot PR moves a library to a new version, it fails until
 * the CDN URL is updated too.
 *
 * Rules for each CDN URL:
 *   - it must name a version (no unpinned "latest" loads);
 *   - a major-only pin (vega@6) must match the installed major;
 *   - a full pin (leaflet@1.9.4) must match the installed version exactly;
 *   - anything else must be listed in EXCEPTIONS with the reason.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(ROOT, 'src/quikdown_edit.js'), 'utf8');
const PKG = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

/** CDN package name -> devDependency it must track, when the names differ. */
const SAME_AS = {
    '@highlightjs/cdn-assets': 'highlight.js', // CDN build of highlight.js, published with the same versions
    mathjax: 'mathjax-full'                     // same MathJax release, packaged for the browser
};

/** CDN pins that deliberately differ from the devDependency. */
const EXCEPTIONS = {
    // three r160+ no longer ships build/three.min.js (no UMD global), which the
    // CDN loader needs. The standalone bundle uses the current three via ESM.
    three: '0.147.0'
};

const CDN_URL = /https:\/\/(?:unpkg\.com|cdn\.jsdelivr\.net\/npm)\/((?:@[^/@'"`\s]+\/)?[^/@'"`\s]+)(?:@([^/'"`\s]+))?/g;

function cdnPins() {
    const pins = new Map(); // name -> Set of versions ('' when unpinned)
    for (const m of SRC.matchAll(CDN_URL)) {
        const [, name, version = ''] = m;
        if (!pins.has(name)) pins.set(name, new Set());
        pins.get(name).add(version);
    }
    return pins;
}

function installedVersion(name) {
    const file = path.join(ROOT, 'node_modules', name, 'package.json');
    return JSON.parse(fs.readFileSync(file, 'utf8')).version;
}

const pins = cdnPins();

describe('editor CDN library versions', () => {
    test('finds the CDN loaders', () => {
        expect([...pins.keys()].sort()).toEqual(expect.arrayContaining(
            ['mermaid', 'dompurify', 'vega', 'vega-lite', 'vega-embed', 'leaflet', 'three', 'abcjs', 'mathjax', '@highlightjs/cdn-assets'].sort()
        ));
    });

    for (const [name, versions] of pins) {
        describe(name, () => {
            test('uses one version everywhere in the editor', () => {
                expect([...versions]).toHaveLength(1);
            });

            const [cdn] = versions;

            test('names a version', () => {
                expect(cdn).not.toBe('');
            });

            if (EXCEPTIONS[name]) {
                test(`stays at the documented exception ${EXCEPTIONS[name]}`, () => {
                    expect(cdn).toBe(EXCEPTIONS[name]);
                });
                return;
            }

            const dep = SAME_AS[name] || name;

            test(`matches the ${dep} devDependency`, () => {
                expect(PKG.devDependencies).toHaveProperty([dep]);
                const installed = installedVersion(dep);
                if (/^\d+$/.test(cdn)) {
                    expect(`${name}@${cdn}`).toBe(`${name}@${installed.split('.')[0]}`);
                } else {
                    expect(`${name}@${cdn}`).toBe(`${name}@${installed}`);
                }
            });
        });
    }
});
