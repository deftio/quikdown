/**
 * Rollup config for the standalone (offline) editor bundle.
 *
 * Bundles ALL fence-rendering libraries into a single file:
 *   highlight.js, mermaid, DOMPurify, Leaflet, Three.js
 *
 * Produces 4 files:
 *   dist/quikdown_edit_standalone.esm.js       (unminified ESM)
 *   dist/quikdown_edit_standalone.esm.min.js   (minified ESM)
 *   dist/quikdown_edit_standalone.umd.js       (unminified UMD)
 *   dist/quikdown_edit_standalone.umd.min.js   (minified UMD)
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
import { readFileSync } from 'fs';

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
    // ESM build
    {
        input: 'src/quikdown_edit_standalone.js',
        output: {
            file: 'dist/quikdown_edit_standalone.esm.js',
            format: 'es',
            banner,
            inlineDynamicImports: true
        },
        plugins: standalonePlugins(false),
        onwarn
    },

    // ESM minified
    {
        input: 'src/quikdown_edit_standalone.js',
        output: {
            file: 'dist/quikdown_edit_standalone.esm.min.js',
            format: 'es',
            banner,
            sourcemap: true,
            inlineDynamicImports: true
        },
        plugins: standalonePlugins(true),
        onwarn
    },

    // UMD build
    {
        input: 'src/quikdown_edit_standalone.js',
        output: {
            file: 'dist/quikdown_edit_standalone.umd.js',
            format: 'umd',
            name: 'QuikdownEditor',
            banner,
            inlineDynamicImports: true
        },
        plugins: standalonePlugins(false),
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
            sourcemap: true,
            inlineDynamicImports: true
        },
        plugins: standalonePlugins(true),
        onwarn
    }
];
