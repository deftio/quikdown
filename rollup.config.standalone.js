/**
 * Rollup config for the standalone (offline) editor bundle.
 *
 * Bundles ALL fence-rendering libraries into a single file:
 *   highlight.js, mermaid, DOMPurify, Leaflet, Three.js
 *
 * Produces 2 files (minified only; no source maps, to keep the npm package
 * small — build from source for a readable bundle):
 *   dist/quikdown_edit_standalone.esm.min.js   (minified ESM)
 *   dist/quikdown_edit_standalone.umd.min.js   (minified UMD)
 *
 * Also writes tmp/standalone-modules.json, the list of bundled modules, which
 * tools/buildThirdPartyLicenses.cjs and tools/checkStandalone.cjs read.
 *
 * Run:  npx rollup -c rollup.config.standalone.js
 * Or:   npm run build:standalone
 */

import { nodeResolve } from '@rollup/plugin-node-resolve';
import commonjs from '@rollup/plugin-commonjs';
import terser from '@rollup/plugin-terser';
import polyfillNode from 'rollup-plugin-polyfill-node';
import postcss from 'rollup-plugin-postcss';
import json from '@rollup/plugin-json';
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { relative } from 'path';

const pkg = JSON.parse(readFileSync('./package.json', 'utf-8'));

const banner = `/**
 * quikdown_edit_standalone — Offline editor with all fence renderers
 * @version ${pkg.version}
 * @license BSD-2-Clause
 * @copyright DeftIO 2025
 *
 * Bundled libraries: highlight.js, mermaid, DOMPurify, Leaflet, Three.js,
 *   ABCJS, Vega, Vega-Lite, Vega-Embed, MathJax (tex-svg)
 * Third-party licenses: THIRD_PARTY_LICENSES.txt (shipped with this file in
 *   the npm package dist/, the air-gap zip and the GitHub release)
 * Offline basemap: dist/basemap_countries_110m.topojson + basemap_admin1_lines.topojson (loaded at runtime, not inlined)
 */`;

const replaceVersion = () => ({
    name: 'replace-version',
    transform(code) {
        return {
            code: code.replace(/'__QUIKDOWN_VERSION__'/g, `'${pkg.version}'`),
            map: null
        };
    }
});

// Record which modules ended up in the bundle (with code), for the license file.
const moduleList = () => ({
    name: 'module-list',
    generateBundle(_options, bundle) {
        const ids = new Set();
        for (const chunk of Object.values(bundle)) {
            if (chunk.type !== 'chunk') continue;
            for (const [id, info] of Object.entries(chunk.modules)) {
                if (info.renderedLength > 0 && !id.startsWith('\0')) {
                    ids.add(relative(process.cwd(), id).split('\\').join('/'));
                }
            }
        }
        mkdirSync('tmp', { recursive: true });
        writeFileSync('tmp/standalone-modules.json', JSON.stringify([...ids].sort(), null, 1) + '\n');
    }
});

// Suppress circular dependency warnings (MathJax, Vega have internal cycles)
const onwarn = (warning, warn) => {
    if (warning.code === 'CIRCULAR_DEPENDENCY') return;
    warn(warning);
};

// Shared plugins for standalone builds
const standalonePlugins = (minify = false) => [
    replaceVersion(),
    json(),             // TopoJSON and Vega spec imports
    // elkjs (bundled by mermaid 12) is a CommonJS file. The polyfill would add
    // `import` lines to it, which makes the commonjs plugin skip it and leaves
    // no default export. elkjs only reads `global`/`process` behind typeof checks.
    polyfillNode({ exclude: [/node_modules[\\/]elkjs[\\/]/] }),
    nodeResolve({
        browser: true,
        preferBuiltins: false,
        extensions: ['.js', '.mjs', '.json']
    }),
    commonjs({
        include: /node_modules/
    }),
    postcss({
        inject: true,       // Inject CSS into JS (no external CSS file needed)
        minimize: minify
    }),
    // Default terser comment handling keeps @license / @preserve comments:
    // our banner and the bundled libraries' license headers.
    ...(minify ? [terser()] : [])
];

export default [
    // ESM minified
    {
        input: 'src/quikdown_edit_standalone.js',
        output: {
            file: 'dist/quikdown_edit_standalone.esm.min.js',
            format: 'es',
            banner,
            inlineDynamicImports: true
        },
        plugins: [...standalonePlugins(true), moduleList()],
        onwarn
    },

    // UMD minified
    {
        input: 'src/quikdown_edit_standalone.js',
        output: {
            file: 'dist/quikdown_edit_standalone.umd.min.js',
            format: 'umd',
            name: 'QuikdownEditor',
            banner,
            inlineDynamicImports: true
        },
        plugins: standalonePlugins(true),
        onwarn
    }
];
