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

    test('#61: inline and display dollar math typeset with the bundled MathJax and round-trip', async ({ page }) => {
        const md = 'The area is $A = \\pi r^2$ and it costs $5 and $10.\n\n$$\n\\sum_{n=1}^{\\infty} \\frac{1}{n^2} = \\frac{\\pi^2}{6}\n$$';
        await makeEditor(page, { math: true }, md);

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
