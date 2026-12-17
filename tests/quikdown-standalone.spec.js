/**
 * Playwright smoke tests for the offline standalone editor bundle.
 *
 * NOT part of the normal `npm test` / pre-commit cycle.
 * Run during release preflight and publish CI:
 *   npm run test:standalone:e2e
 *
 * Requires standalone artifacts in dist/ (npm run build:standalone).
 * Page: /pages/examples/test-standalone.html
 */

import { test, expect } from '@playwright/test';
import zlib from 'zlib';

test.describe.configure({ timeout: 60000 });

test.describe('Standalone offline editor', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto('/pages/examples/test-standalone.html');
        await page.waitForSelector('.qde-container', { timeout: 20000 });
        await page.waitForFunction(() => window.editor && typeof window.editor.getHTML === 'function');
        await page.waitForTimeout(800);
    });

    test('loads the bundled editor without CDN dependencies', async ({ page }) => {
        const hasEditor = await page.evaluate(() => typeof window.editor?.getMarkdown === 'function');
        expect(hasEditor).toBe(true);

        const md = await page.evaluate(() => window.editor.getMarkdown());
        expect(md).toContain('Quikdown Standalone Editor');
    });

    test('renders syntax-highlighted code from the bundled highlight.js', async ({ page }) => {
        const preview = page.locator('.qde-preview');
        await expect(preview.locator('pre code.hljs').first()).toBeVisible({ timeout: 15000 });
        await expect(preview.locator('.hljs-keyword, .hljs-function, .hljs-string').first()).toBeVisible();
    });

    test('renders a Mermaid diagram from the bundled mermaid', async ({ page }) => {
        const preview = page.locator('.qde-preview');
        await expect(preview.locator('.mermaid svg, svg[aria-roledescription]').first()).toBeVisible({ timeout: 20000 });
    });

    test('renders sanitized HTML fence content from bundled DOMPurify', async ({ page }) => {
        const preview = page.locator('.qde-preview');
        await expect(preview.getByText('HTML fence', { exact: true })).toBeVisible();
        expect(await preview.locator('script').count()).toBe(0);
    });
});

// A 256x256 PNG, served for tiles that load
const PNG_256 = (() => {
    const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
    const crc = buf => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
    const chunk = (type, data) => {
        const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
        const td = Buffer.concat([Buffer.from(type), data]);
        const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
        return Buffer.concat([len, td, c]);
    };
    const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(256, 0); ihdr.writeUInt32BE(256, 4); ihdr[8] = 8; ihdr[9] = 2;
    const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(256 * 3, 0xc8)]);
    const raw = Buffer.concat(Array(256).fill(row));
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
})();

// A second editor on the same page, made from the same bundle, with its own options.
async function makeEditor(page, options, markdown) {
    await page.evaluate(async ({ options, markdown }) => {
        const { default: QuikdownEditor } = await import('/dist/quikdown_edit_standalone.esm.min.js');
        const host = document.createElement('div');
        host.id = 'second-editor';
        host.style.height = '500px';
        document.body.appendChild(host);
        window.secondEditor = new QuikdownEditor(host, { mode: 'preview', showToolbar: false, ...options });
        await window.secondEditor.initPromise;
        await window.secondEditor.setMarkdown(markdown);
    }, { options, markdown });
}

test.describe('Standalone editor, issues #59 and #61', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto('/pages/examples/test-standalone.html');
        await page.waitForFunction(() => window.editor && typeof window.editor.getHTML === 'function');
    });

    test('#59: with allowExternalFetch and the tiles blocked, the offline basemap is drawn under the tile layer', async ({ page }) => {
        const tileRequests = [];
        await page.route(/tile\.openstreetmap\.org/, route => {
            tileRequests.push(route.request().url());
            return route.abort();
        });
        await makeEditor(page, { allowExternalFetch: true },
            '```geojson\n{"type":"LineString","coordinates":[[-74,40.7],[-0.1,51.5],[37.6,55.7]]}\n```');

        const map = page.locator('#second-editor .geojson-container');
        await expect(map.locator('.leaflet-qde-basemap-pane svg path').first()).toBeAttached({ timeout: 20000 });
        await expect.poll(() => tileRequests.length, { timeout: 10000 }).toBeGreaterThan(0);

        const panes = await map.evaluate(el => {
            const z = sel => Number(getComputedStyle(el.querySelector(sel)).zIndex);
            return {
                basemap: z('.leaflet-qde-basemap-pane'),
                tiles: z('.leaflet-tile-pane'),
                overlay: z('.leaflet-overlay-pane'),
                tilePaneShown: getComputedStyle(el.querySelector('.leaflet-tile-pane')).display !== 'none',
                countries: el.querySelectorAll('.leaflet-qde-basemap-pane path').length,
                data: el.querySelectorAll('.leaflet-overlay-pane path').length,
            };
        });
        expect(panes.basemap).toBeLessThan(panes.tiles);
        expect(panes.tiles).toBeLessThan(panes.overlay);
        expect(panes.tilePaneShown).toBe(true);
        expect(panes.countries).toBeGreaterThan(50);
        expect(panes.data).toBe(1);
        // Where the tiles failed, the sea has the offline map's colour
        expect(await map.locator('.leaflet-container').evaluate(el => getComputedStyle(el).backgroundColor)).toBe('rgb(184, 212, 240)');
    });

    test('#59: with allowExternalFetch off the map is unchanged: basemap only, no tile requests', async ({ page }) => {
        const tileRequests = [];
        await page.route(/tile\.openstreetmap\.org/, route => {
            tileRequests.push(route.request().url());
            return route.abort();
        });
        await makeEditor(page, { allowExternalFetch: false },
            '```geojson\n{"type":"Point","coordinates":[2.35,48.85]}\n```');

        const map = page.locator('#second-editor .geojson-container');
        await expect(map.locator('.qde-offline-map')).toBeAttached({ timeout: 20000 });
        await expect(map.locator('.leaflet-overlay-pane path').first()).toBeAttached();
        expect(await map.locator('.leaflet-qde-basemap-pane').count()).toBe(0);
        await page.waitForTimeout(500);
        expect(tileRequests).toEqual([]);
    });

    test('#59: online, the map shows tiles and data before a slow basemap, which joins without moving the view', async ({ page }) => {
        // A page of its own: the test page's editor has already loaded the basemap
        await page.goto('/no-such-page-blank');
        expect(await page.evaluate(() => !!window._qde_worldGeoJSON)).toBe(false);
        let release;
        const held = new Promise(resolve => { release = resolve; });
        await page.route(/\.topojson$/, async route => { await held; await route.continue(); });
        await page.route(/tile\.openstreetmap\.org/, route => route.fulfill({ status: 200, contentType: 'image/png', body: PNG_256 }));
        await makeEditor(page, { allowExternalFetch: true },
            '```geojson\n{"type":"LineString","coordinates":[[-74,40.7],[-0.1,51.5]]}\n```');

        const map = page.locator('#second-editor .geojson-container');
        await expect(map.locator('.leaflet-overlay-pane path')).toHaveCount(1, { timeout: 20000 });
        await expect(map.locator('img.leaflet-tile-loaded').first()).toBeAttached({ timeout: 10000 });
        expect(await map.locator('.leaflet-qde-basemap-pane').count()).toBe(0);
        const viewBefore = await page.evaluate(() => {
            const m = document.querySelector('#second-editor .geojson-container')._map;
            return [m.getCenter().lat, m.getCenter().lng, m.getZoom()];
        });

        release();
        await expect(map.locator('.leaflet-qde-basemap-pane svg path').first()).toBeAttached({ timeout: 20000 });
        const viewAfter = await page.evaluate(() => {
            const m = document.querySelector('#second-editor .geojson-container')._map;
            return [m.getCenter().lat, m.getCenter().lng, m.getZoom()];
        });
        expect(viewAfter).toEqual(viewBefore);
        expect(await map.locator('.leaflet-overlay-pane path').count()).toBe(1);
    });

    test('#59: online with some tiles failing, good tiles show and failed ones are transparent over the basemap', async ({ page }) => {
        // Deterministic tiles: even x loads a PNG, odd x fails
        await page.route(/tile\.openstreetmap\.org\/(\d+)\/(\d+)\/(\d+)\.png/, route => {
            const x = Number(route.request().url().match(/\/(\d+)\/(\d+)\/(\d+)\.png/)[2]);
            return x % 2 === 0
                ? route.fulfill({ status: 200, contentType: 'image/png', body: PNG_256 })
                : route.abort();
        });
        await makeEditor(page, { allowExternalFetch: true },
            '```geojson\n{"type":"LineString","coordinates":[[-74,40.7],[-0.1,51.5],[37.6,55.7]]}\n```');

        const map = page.locator('#second-editor .geojson-container');
        await expect(map.locator('.leaflet-qde-basemap-pane svg path').first()).toBeAttached({ timeout: 20000 });
        await expect.poll(() => map.evaluate(el => {
            const tiles = [...el.querySelectorAll('img.leaflet-tile')];
            return tiles.length > 0 && tiles.every(t => t.complete);
        }), { timeout: 15000 }).toBe(true);

        const tiles = await map.evaluate(el => [...el.querySelectorAll('img.leaflet-tile')].map(t => ({
            x: Number(t.src.match(/\/(\d+)\/(\d+)\/(\d+)\.png/)?.[2] ?? -1),
            src: t.src.slice(0, 22),
            width: t.naturalWidth,
        })));
        const good = tiles.filter(t => t.width === 256);
        const failed = tiles.filter(t => t.src.startsWith('data:image/gif'));
        expect(good.length).toBeGreaterThan(0);
        expect(failed.length).toBeGreaterThan(0);
        expect(good.every(t => t.x % 2 === 0)).toBe(true);
        expect(failed.every(t => t.width === 1)).toBe(true);

    });

    test('#61: the bundled MathJax runs with ui/safe, typesets inline-only math and makes no network requests', async ({ page }) => {
        const cdn = [];
        await page.route(/cdn\.jsdelivr|unpkg/i, route => { cdn.push(route.request().url()); return route.abort(); });
        await makeEditor(page, { inline_math: true, display_math: true, allowExternalFetch: false }, 'Only inline: $z$ and $x^2$.');
        const preview = page.locator('#second-editor .qde-preview');
        await expect(preview.locator('span.quikdown-math mjx-container svg')).toHaveCount(2, { timeout: 20000 });

        // ui/safe is attached to the document with its default policy and
        // quikdown's protocol list: http(s) only
        const safe = await page.evaluate(() => {
            const doc = window.MathJax.startup.document;
            const filterURL = (url) => doc.safe.filterMethods.filterURL(doc.safe, url);
            return {
                attached: typeof doc.safe === 'object',
                allow: doc.options.safeOptions.allow,
                protocols: doc.options.safeOptions.safeProtocols,
                urls: ['https://e.x', 'http://e.x', 'file:///etc/hosts', 'mailto:a@e.x', 'javascript:alert(1)', 'data:text/html,x'].map(filterURL),
            };
        });
        expect(safe).toEqual({
            attached: true,
            allow: { URLs: 'safe', classes: 'safe', cssIDs: 'safe', styles: 'safe' },
            protocols: { http: true, https: true, file: false, javascript: false, data: false },
            urls: ['https://e.x', 'http://e.x', null, null, null, null],
        });

        // A $$ block keeps its line breaks: the % comment ends at its line, so "d" is typeset
        await page.evaluate(() => window.secondEditor.setMarkdown('$$\na = b % note\n+ d\n$$'));
        await expect(preview.locator('.math-display mjx-container svg')).toBeAttached({ timeout: 20000 });
        await expect(preview.locator('.math-display mjx-container [data-c="1D451"]')).toBeAttached();
        expect(cdn).toEqual([]);
    });

    test('#61: inline and display dollar math typeset with the bundled MathJax and round-trip', async ({ page }) => {
        const md = 'The area is $A = \\pi r^2$ and it costs $5 and $10.\n\n$$\n\\sum_{n=1}^{\\infty} \\frac{1}{n^2} = \\frac{\\pi^2}{6}\n$$';
        await makeEditor(page, { inline_math: true, display_math: true }, md);

        const preview = page.locator('#second-editor .qde-preview');
        await expect(preview.locator('span.quikdown-math mjx-container svg')).toBeAttached({ timeout: 20000 });
        await expect(preview.locator('.math-display mjx-container svg')).toBeAttached({ timeout: 20000 });
        await expect(preview).toContainText('it costs $5 and $10.');
        expect(await preview.locator('span.quikdown-math').getAttribute('contenteditable')).toBe('false');

        const back = await page.evaluate(() => {
            window.secondEditor.updateFromHTML();
            return window.secondEditor.getMarkdown();
        });
        expect(back).toBe(md);
    });
});
