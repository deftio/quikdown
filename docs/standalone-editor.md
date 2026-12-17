# Standalone (Offline) Editor

The standalone editor bundles all fence-rendering libraries into a single file so that quikdown works fully offline — no CDN requests, no network dependencies.

## What's Bundled

| Library | Purpose | Size Contribution |
|---------|---------|-------------------|
| highlight.js | Syntax highlighting (12 languages) | ~500 KB |
| mermaid | Diagram rendering, including the ELK layout engine (~1.5 MB) | ~5.7 MB |
| DOMPurify | HTML fence sanitization | ~30 KB |
| Leaflet | GeoJSON map rendering + base64 marker icons | ~140 KB |
| Three.js | STL 3D model rendering | ~500 KB |
| ABCJS | ABC music notation rendering | ~300 KB |
| Vega + Vega-Lite + Vega-Embed | Data visualization charts | ~1.5 MB |
| MathJax (tex-svg + `ui/safe`) | Math fences, `$$` blocks and inline `$…$` math (with `inline_math` / `display_math`) | ~1.5 MB |
| Natural Earth (110m + admin-1) | Offline vector basemap for GeoJSON maps (2 sibling `.topojson` files) | ~1 MB |
| **quikdown editor** | Core editor + parser | ~141 KB |

**Total offline core (JS + basemap):** ≤ 12.5 MB uncompressed (~2.9 MB gzipped for JS alone)

The standalone bundle defaults `allowExternalFetch: false` — all rendering is local with no network requests. Pass `allowExternalFetch: true` to re-enable OSM tiles and CDN loads. GeoJSON maps then draw the offline basemap under the tiles, so a map opened without a network still shows coastlines and borders (v1.3.8+).

Math typesets offline with the bundled MathJax. TeX commands from MathJax extensions that are not bundled, such as `\href` and `\class` from the `html` extension, would be fetched on first use and so show as errors offline.

## Distribution Files

| File | Format | Use Case |
|------|--------|----------|
| `quikdown_edit_standalone.esm.min.js` | ES Module (minified) | Modern apps with `import` |
| `quikdown_edit_standalone.umd.min.js` | UMD (minified) | Script tag, any environment |
| `basemap_countries_110m.topojson` | TopoJSON | Country fills (keep next to JS) |
| `basemap_admin1_lines.topojson` | TopoJSON | State/province borders (keep next to JS) |
| `THIRD_PARTY_LICENSES.txt` | Text | License notices for the bundled libraries (ship it with the bundle) |

Only minified builds are published, without source maps. For a readable bundle, build from source: change `standalonePlugins(true)` to `standalonePlugins(false)` in `rollup.config.standalone.js` (and add `sourcemap: true` to the output if you want maps), then run `npm run build:standalone`. The air-gap zip is attached to each GitHub release; it is not in the npm package.

## Browser Requirements

Chrome and Edge 121+, Firefox 123+, Safari 17.4+ (including iOS and iPadOS 17.4+).

These come from mermaid 12, which requires ES2024. Because every library is in one file, an older browser may fail to load the standalone editor at all, not only mermaid diagrams. For older browsers, use the regular editor (`quikdown_edit`): it loads mermaid separately, so only mermaid diagrams are affected.

## Third-Party Licenses

The bundle contains about 100 npm packages besides quikdown (mermaid, MathJax, Vega, Three.js, Leaflet and their dependencies), each under its own license, mostly MIT, ISC, BSD and Apache-2.0. `THIRD_PARTY_LICENSES.txt` lists every bundled package and version with its license text. It is generated at build time from the list of modules in the bundle (`tools/buildThirdPartyLicenses.cjs`) and ships in the npm package `dist/`, the air-gap zip and the GitHub release. If you redistribute the standalone bundle, redistribute this file with it.

One bundled package is not permissively licensed: elkjs (mermaid's layout engine) is under `EPL-2.0 OR GPL-3.0-or-later`, and is distributed here under EPL-2.0. EPL-2.0 requires that recipients can obtain its source code; the license file says where.

## Usage

### ES Module

```html
<div id="editor"></div>
<script type="module">
  import QuikdownEditor from './quikdown_edit_standalone.esm.min.js';
  const editor = new QuikdownEditor('#editor', { mode: 'split' });
  editor.setMarkdown('# Hello offline world!');
</script>
```

### UMD (Script Tag)

```html
<div id="editor"></div>
<script src="quikdown_edit_standalone.umd.min.js"></script>
<script>
  const editor = new QuikdownEditor('#editor', { mode: 'split' });
  editor.setMarkdown('# Hello offline world!');
</script>
```

### API

The standalone editor has the same API as the regular editor (`quikdown_edit.js`). All options, methods, and events work the same way. The differences are that fence-rendering libraries are bundled instead of lazy-loaded from a CDN, and `allowExternalFetch` defaults to `false`.

See the [editor documentation](quikdown-editor.md) for the full editor API.

## Building

The standalone bundle is built separately from the main build:

```bash
npm run build:standalone
```

This runs a dedicated rollup config (`rollup.config.standalone.js`) that bundles all dependencies with `inlineDynamicImports: true`. Fence libraries (`highlight.js`, `mermaid`, `dompurify`, `leaflet`, `three`, `abcjs`, `vega`, `vega-lite`, `vega-embed`, `mathjax-full`) must be present in **devDependencies** — CI runs `npm ci` before building.

The main build (`npm run build`) does NOT include the standalone bundle. To build everything:

```bash
npm run build:all
```

`npm run release` always runs **`build:all`**, **`verify:release`**, and **`test:standalone:e2e`**, and the publish workflow runs **`build:all`**, so the offline bundle cannot be left out of a release.

## Release / CI

| Step | What happens |
|------|----------------|
| `npm run release` | `build:all` → `verify:release` → `test:standalone:e2e` → `build:airgap` → `npm test` → auto-commit `dist/` |
| PR / push CI (`ci.yml`) | `npm run build` + tests, then a release dry run (`build:all`, air-gap zip, asset check) — no Playwright |
| `publish.yml` | `build:all`, npm publish, GitHub Release assets |
| npm publish | Standalone in `dist/` (`files: ["dist"]`) |
| GitHub Release | `quikdown_edit_standalone.*.min.js`, `.gz`, and **`quikdown-airgap-vX.Y.Z.zip`** |

See [release-process.md](release-process.md) for the full workflow.

## When to Use

Use the standalone bundle when:

- **Air-gapped environments** — no internet access
- **Offline-first apps** — PWAs, Electron, mobile webviews
- **Self-hosted deployments** — no dependency on external CDNs
- **Embedded systems** — single-file deployment with no network

Use the regular editor when:

- **Bundle size matters** — the regular editor is about 137 KB; fence libraries are loaded on demand
- **Most fences aren't used** — if your users only write text and code blocks, loading mermaid/leaflet/three.js upfront is wasted download
- **CDN is available** — lazy loading keeps the initial load small

## Supported Languages (highlight.js)

The standalone bundle includes syntax highlighting for 12 common languages:

JavaScript, TypeScript, Python, Java, C, C++, CSS, HTML/XML, JSON, Bash, Shell, SQL

Additional languages can be registered at runtime if highlight.js is available on `window.hljs`:

```javascript
// After importing the standalone editor
import go from 'highlight.js/lib/languages/go';
window.hljs.registerLanguage('go', go);
```
