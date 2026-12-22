# Release Notes

## v1.3.9 (unreleased)

Fixes for blockquotes: several paragraphs, and headings, rules and lists inside a quote. No option, function or method changes. Quotes that hold a heading, a rule or a list render differently from v1.3.8, as described below.

`quikdown.esm.min.js` grows by 551 bytes minified (23,631 → 24,182) and 263 bytes gzipped (9,112 → 9,375).

### Parser: blockquote paragraphs ([#63](https://github.com/deftio/quikdown/issues/63))
- A blockquote whose paragraphs are separated by a blank quoted line (`>` alone) rendered unbalanced HTML: the first paragraph had no opening `<p>` and the last had no closing `</p>`. Browsers repaired it on screen; validators and EPUB builders did not.

  ```markdown
  > **Aside: Title**
  >
  > First paragraph.
  ```

  was `<blockquote><strong>Aside: Title</strong></p><p>First paragraph.</blockquote>` and is now `<blockquote><p><strong>Aside: Title</strong></p><p>First paragraph.</p></blockquote>`, the same structure `quikdown_ast_html` already produced.
- Each paragraph in the quote is wrapped in `<p>`, and a nested quote between paragraphs sits between them as its own block. The same applies at every nesting level and in GFM alerts (`> [!NOTE]`).
- A quote with no blank quoted line renders as before, its text directly inside `<blockquote>`.
- A blank quoted line at the start or end of a quote (`> a` followed by `>`) is dropped. Before, it left a newline before `</blockquote>`, which showed as an empty line with `lazy_linefeeds`.

### Round-trip
- `quikdown_bd.toMarkdown()` writes the paragraphs back separated by a bare `>` line, so the document from the issue comes back as written. Before, the first two paragraphs were joined into one line. A blank quoted line is now written as `>` rather than `> ` with a trailing space.

### Parser: headings, rules and lists inside a blockquote
- The text inside a quote now goes through the same heading, horizontal rule and list steps as the rest of the document. `> - x` followed by `> - y` was `<blockquote>- x<ul><li>y</blockquote></li></ul>` (unbalanced, with the first item left as text) and is now `<blockquote><ul><li>x</li><li>y</li></ul></blockquote>`.
- `> # Title` was the text `# Title` and is now an `<h1>` inside the quote; `> ---` is now an `<hr>`. This changes the output of documents that relied on the old rendering. It matches CommonMark and `quikdown_ast_html`.
- When a quote holds a heading, rule or list, its text is wrapped in `<p>` as for several paragraphs: `> # Title` followed by `> text` gives `<blockquote><h1>Title</h1><p>text</p></blockquote>`.
- Ordered, nested and task lists work as outside a quote, in nested quotes and in GFM alerts. With `heading_ids`, a heading in a quote gets an id from the same counter as the rest of the document.
- `quikdown_bd.toMarkdown()` writes them back inside the quote (`> # h`, `> - x`).

### Known limits
- A ```` ``` ```` or `~~~` code fence inside a blockquote still stays text, as before. A `$$` math block inside a quote works (v1.3.8).

### Checks
- New tests: `tests/quikdown_blockquote_paragraphs.test.js` (the input from the issue, editor preview edits written back, lazy linefeeds and inline styles, nested quotes, alerts, blank lines at the edges, headings, rules and lists inside quotes, heading ids, balanced output, agreement with `quikdown_ast_html`, the `quikdown_bd` round-trip, and the editor preview).

### Credits
- Diagnosis, fixes, tests and doc updates for #63 and for headings, rules and lists in blockquotes by Claude Code (Anthropic).

## v1.3.8

Three additions from host apps that embed the editor. Everything new is opt-in. No existing option, function or method changes. A few fixes change output for documents that were rendered wrongly before: the stray line before footnotes and the indented code fixes, described below.

### Parser: dollar math ([#61](https://github.com/deftio/quikdown/issues/61))
Two new options, both off by default, for `quikdown`, `quikdown_bd`, `quikdown_ast`, `quikdown_json`, `quikdown_yaml` and `quikdown_ast_html`. With both off, math changes nothing in the output; the two fixes below still apply.
- **`inline_math`** - `$TeX$` becomes `<span class="quikdown-math">\(TeX\)</span>`, which MathJax and KaTeX auto-render pick up with their default settings. The TeX is protected like a code span, so `$a_1 * b_2$` no longer picks up emphasis.
- **`display_math`** - `$$` on its own line, the TeX, then `$$` (or `$$TeX$$` alone on a line) renders as a fenced block with language `math`, keeping its line breaks. `fence_plugin.render` receives it as `render(tex, 'math', { fence: '$$' })`; the third argument is new and optional. A block cannot take in a code fence, and an empty or unclosed block stays text. A block inside a blockquote works when every line carries the quote's `>` markers (`>` and `> ` are the same); inside a list item it stays text in this version.
- **Prices and double dollars** - the opening `$` is not followed by whitespace, the closing `$` is not preceded by whitespace or followed by a digit, and `\$` is a literal dollar (with either option on). "It costs $5 and $10" stays text. A run of two or more dollars never opens or closes inline math, so `$$…$$` inside a sentence stays text.
- **Where math is not looked for** - code spans, code fences, indented code, link destinations and titles, bare URLs, image alt text and, with HTML allowed, HTML tags. A reference id is read as written: `[text][$x$]` finds the definition `[$x$]: url`, and `[text][$\$x$]` finds `[$\$x$]: url`.
- **Round-trip** - `quikdown_bd.toMarkdown()` writes `$…$` and `$$` blocks back, including inside table cells, footnotes and blockquotes. Pass the same `inline_math` and `display_math` to it. A text dollar that would read back as a delimiter is then escaped (`\$`), so `\$**bold**\$` stays text after any number of preview edits; prices, mid-sentence `$$`, and a `$$` line that would not open a block are written as they are. With `display_math` alone, only a text `$$` that would open a block is escaped.
- **AST** - inline math is a `math_inline` node; a `$$` block is a `code_block` with `lang: 'math'` and `fence: '$$'`. `quikdown_ast` follows the same rules as the parser, including emphasis around math (`*$a*b$*` is one equation inside emphasis).

### Parser: reference ids with escapes or HTML characters
- With `reference_links`, an id holding a backslash escape or one of `&`, `<`, `"` never matched its definition: `[text][a\*b]` with `[a\*b]: url` stayed text. Ids now match as written, and `quikdown_bd.toMarkdown()` writes them back as written.

### Parser and round-trip: indented code
Two fixes for indented code blocks, both present in v1.3.7.
- **Backslashes** - an escape such as `\*` inside an indented code block lost its backslash: `printf '\*'` showed as `printf '*'`. Code now shows the characters as written, with math on or off. Fenced code and code spans were not affected.
- **Round-trip** - `quikdown_bd.toMarkdown()` wrote an indented code block as a line of spaces followed by the code unindented, so it came back as a paragraph. It is now written indented, including when the block opens the document. A tab indent comes back as four spaces.

### Parser: speed with many code blocks, and § in text
- **Linear restore** - code blocks, inline code, backslash escapes, safe HTML tags and protected blocks were each put back with a separate replace over the whole output, so the time grew with the square of their number. 20,000 fences took about 1.5 s; they now take about 25 ms. Inline code and backslash escapes improved the same way. Fence plugins are still called once per block, in document order.
- **§ in text** - text that looked like an internal placeholder, such as `§CB0§`, moved a code block to that spot. Any `§` in the input now stays text, and fence plugins receive `§` in code as written.

### Round-trip: no stray line before footnotes
- With `footnotes` or `reference_links` on, the definition lines are removed from the text, but the blank line before them stayed and ended the last paragraph with a newline (`<p>text\n</p>`). `quikdown_bd.toMarkdown()` read that as an intended blank line and wrote a line holding a single space before the footnote definitions, so every preview edit added it. Blank lines left at the end of the document by removed definitions are now dropped. The rendered page does not change; the HTML loses one newline inside the last `<p>`.

### Editor: math, and setters for rendering options ([#60](https://github.com/deftio/quikdown/issues/60), [#61](https://github.com/deftio/quikdown/issues/61))
- **`inline_math` and `display_math` options** - render dollar math in the preview, typeset with MathJax. A math span is one unit in the preview (it cannot be edited from inside), and is copied as `$TeX$` text by `copyRendered()`. A `$$` block keeps its line breaks for MathJax, so a `%` comment ends at its line; a ` ```math ` fence is still joined into one line, as before.
- **MathJax policy** - MathJax now runs with its `ui/safe` extension in both builds: `\href` only makes `http` and `https` links, and TeX cannot set unsafe classes, ids or styles. The allowed protocols are set in full, since MathJax's default list also allows `file:`. The regular editor adds `ui/safe` to the CDN loader list; the standalone bundle has it built in. A MathJax already on the page is used with the host's own configuration. With `allowExternalFetch: false` the regular editor no longer fetches MathJax from the CDN for any math, ` ```math ` fences included; it uses a MathJax already on the page. The default, `allowExternalFetch: true`, is unchanged.
- **`setFootnotes()` / `getFootnotes()`, `setReferenceLinks()` / `getReferenceLinks()`, `setInlineMath()` / `getInlineMath()`, `setDisplayMath()` / `getDisplayMath()`** - turn an option on or off at runtime. An edit still waiting on the debounce timer is applied first, under the settings it was made with; then the option changes and the preview is rendered again. The undo history and `onChange` are not touched by the change itself, since the markdown has not changed. A host no longer has to destroy and rebuild the editor to offer these as a View menu toggle. Typed in `quikdown_edit.d.ts`.
- `setLazyLinefeeds()` and `setAllowUnsafeHTML()` are unchanged and still call `onChange`.

### Editor: offline basemap under map tiles ([#59](https://github.com/deftio/quikdown/issues/59))
- With `allowExternalFetch: true`, a `geojson` map in the standalone editor drew only OpenStreetMap tiles, so offline it showed the data on a plain grey background. The bundled Natural Earth basemap is now drawn under the tiles, in its own pane below them. Online the tiles cover it; when tiles fail to load, the coastlines and borders show through on the offline map's sea colour. Failed tiles are drawn as a transparent pixel instead of a broken image.
- The map does not wait for the basemap: tiles and the data show at once, and the basemap is added when its files have loaded, without moving the view. If the map was replaced in the meantime, the basemap is not added. If the basemap fails to load, the map keeps working with tiles only.
- `copyRendered()` draws the basemap first, then the tiles, then the data, so a copied map matches the screen.
- With `allowExternalFetch: false` the map is the same as before.

### MCP server
- The `markdown_to_html` tool schema lists `inline_math` and `display_math`. The tool already passed its options to the parser, so this only tells clients that the options exist.

### Docs and sizes
- Dollar math, the new editor setters and the fence plugin's optional third argument are covered in `README.md`, `agents.md`, `llms.txt`, the API reference, the editor, AST, bidirectional, architecture, security, plugin, fence, MCP and standalone docs, and on the landing page.
- Size tables give the gzipped size next to the minified one, since most CDNs and servers send the bundles gzipped: the README, `agents.md`, `llms.txt`, the docs, and the landing and examples pages. The site figures come from the build (`{{SIZE_CORE_GZ}}` and friends in `tools/buildSite.js`, level 9 like the downloads page). `npm run sizes` prints a Gzipped column and now covers the AST, JSON, YAML and AST → HTML bundles. The README has a gzipped size badge next to the minified one.
- Stale figures were corrected along the way: `llms.txt` and `agents.md` still gave the 1.3.2-era sizes (17.7 KB parser, 128 KB editor), and `llms.txt` said version 1.3.2. `npm run updateVersion` now keeps the version line in `llms.txt` in step with `package.json`.
- **Standalone downloads** - `npm run build:standalone` (and so `build:all`) now ends with `buildSite`. Before, a standalone build after the site build left the standalone `.gz` files, sizes and SRI hashes in `pages/downloads.json` describing the previous bundle. The release workflows no longer gzip the standalone bundles a second time, so the published `.gz` files are the ones the manifest describes. `tools/checkStandalone.cjs` (part of `verify:release` and CI) now checks every manifest entry: size, SHA-384 hash, and that each `.gz` decompresses to its file.

### Known limits
- In the standalone editor, TeX commands from MathJax extensions that are not bundled (`\href`, `\class` and the rest of the `html` extension, for example) cannot load offline and show as errors. This was already the case for ` ```math ` fences.

### Checks
- New tests: `tests/quikdown_math.test.js` (the four flag combinations, link and URL protection, indented code, blockquotes, escapes across round-trips, parser and AST agreement, long dollar runs, and every AST bundle), `tests/quikdown_edit_option_setters.test.js` (setters, flush ordering, editor math, MathJax fetch policy), map tests in `tests/quikdown_edit_renderers.test.js` (map starts before a slow basemap, view kept, replaced map) and `tests/quikdown_edit_copy_coverage.test.js` (mixed tile success and failure), and Playwright tests in `tests/quikdown-standalone.spec.js` (tiles blocked, tiles off, slow basemap, deterministic mixed tiles, `ui/safe` and inline-only math offline, math round-trip).

### Credits
- Implementation and tests for #59, #60 and #61 by Claude Code (Anthropic).

## v1.3.7

A follow-up to v1.3.6. No changes to the parser, `quikdown_bd` or the editor API. Checking v1.3.6 after it was published turned up three things worth fixing straight away:
- `npm install quikdown` downloaded 107 MB, almost all of it files nobody installs the package for. It had grown by about 5 MB with every release.
- The editor loaded mermaid, DOMPurify and highlight.js from a CDN without a version, so users silently got each new major version (mermaid 12, with its higher browser requirements, arrived that way in September 2026).
- A dependency update could pass CI on its pull request and only fail at release time, as mermaid 12 did on the standalone bundle's size limit.

### Editor: CDN libraries pinned
- The editor now loads `mermaid@12`, `dompurify@3` and `@highlightjs/cdn-assets@11` from the CDN. Before, these URLs named no version, so users got whatever was newest, including new major versions with different browser requirements. Each CDN library now names the same major version (or exact version) that the standalone bundle uses.

### Smaller npm package
The npm package was 107 MB to download (206 MB unpacked), because `dist/` held air-gap zips for every release since v1.2.14 and the unminified standalone builds with source maps.
- Air-gap zips are no longer in the npm package or the repository. Each release's zip is attached to its GitHub release, as before. (v1.2.14 never had a GitHub release; its zip remains in git history.)
- The standalone editor is now published minified only (`quikdown_edit_standalone.esm.min.js`, `.umd.min.js`), without source maps. `quikdown_edit_standalone.esm.js`, `.umd.js` and the two `.min.js.map` files are removed. For a readable bundle, build from source (see `docs/standalone-editor.md`).
- `quikdown/edit-standalone` now resolves to `quikdown_edit_standalone.esm.min.js`. Same API, minified.
- The license list for `THIRD_PARTY_LICENSES.txt` now comes from a module list written by the standalone build, not from the source map.

### Checks
- New test (`tests/quikdown_edit_cdn_versions.test.js`): every CDN URL in the editor must name a version that matches the library's devDependency (same major for `@6`-style pins, same version for full pins). Dependabot cannot see these URLs; a Dependabot update to a bundled library now fails this test until the URL is updated too. The one exception is three.js, held at 0.147.0 because later releases dropped the browser build the CDN loader uses.
- CI now runs `checkStandalone` (bundle size limits and `THIRD_PARTY_LICENSES.txt` coverage) on every pull request, not only at release time.
- GitHub Actions: `actions/checkout` v7 and `actions/setup-node` v7 (#57).

### Docs
- Version numbers in examples updated: the MCP `initialize` response in `docs/quikdown-mcp.md`, sample JSON in `docs/fences.md` and `docs/quikdown-editor.md`, and `examples/qde/quikdown-editor-cdn.html`, which loaded quikdown 1.0.5 from unpkg and now loads `quikdown@1`.

### Credits
- npm package size reduction, CDN version pinning, the CDN version test and the CI check by Claude Code (Anthropic).

## v1.3.6

No changes to the parser, `quikdown_bd` or the editor API. This release brings the libraries the editor uses up to date, which raises the browser requirements of the standalone editor (see below).

### Libraries bundled in the standalone editor
`quikdown_edit_standalone` and the air-gap zip now bundle:

| Library | Was | Now |
|---|---|---|
| dompurify | 3.4.0 | 3.5.1 |
| mermaid | 11.14.0 | 12.4.1 |
| vega | 5.33.1 | 6.4.0 |
| vega-lite | 5.23.0 | 6.5.0 |
| vega-embed | 6.29.0 | 7.4.0 |
| three | 0.184.0 | 0.187.0 |
| abcjs | 6.6.3 | 6.7.3 |
| highlight.js | 11.11.1 | 11.12.0 |

The previous mermaid, vega, vega-lite, vega-embed and dompurify versions had published security advisories.

The standalone bundle grows from ~8.0 MB to ~10.7 MB minified (~2.2 MB to ~3.0 MB gzipped). All of the growth is mermaid 12: it now bundles the ELK layout engine (~1.5 MB), which is its default layout for flowcharts, state and class diagrams, plus new diagram types (UML use case, BPMN shapes, a grid layout, a beta `layered` layout) and flowchart step animation. The size limits checked before a release are now 11.5 MB for the minified JS and 12.5 MB for the offline core (JS plus basemap), up from 9 MB.

- The offline basemap now has a fixed budget (`MAX_BASEMAP_BYTES` in `tools/buildBasemap.cjs`) instead of whatever the core limit leaves after the JS, so a change in JS size no longer changes the map. The basemap files are unchanged from v1.3.5.
- Build fix: `rollup-plugin-polyfill-node` no longer processes elkjs. It added `import` lines to elkjs's CommonJS file, so the file lost its default export and the standalone build failed.

### Browser requirements
- **Standalone editor: Chrome and Edge 121+, Firefox 123+, Safari 17.4+.** Mermaid 12 requires ES2024. Because the standalone editor is one file, an older browser may fail to load it at all.
- Regular editor: unchanged, but mermaid diagrams need the same versions, because the editor loads the latest mermaid from a CDN (users have had mermaid 12 there since September 2026). Other fence types are unaffected.
- The documented minimums for the parser were wrong: it needs Chrome 62+, Firefox 78+ and Safari 16.4+ for regex lookbehind, not Safari 12 or 14 as `docs/api-reference.md` and `docs/quikdown-editor.md` said. Both are corrected, and `docs/standalone-editor.md` has a new Browser Requirements section.

### Third-party licenses
- New `THIRD_PARTY_LICENSES.txt`, with the license text of each of the 99 npm packages bundled into the standalone editor and a note on the basemap data. Earlier releases shipped these libraries without their notices. The file is generated from the bundle's source map (`tools/buildThirdPartyLicenses.cjs`, run by `npm run build:standalone`) and ships in the npm package `dist/`, the air-gap zip and the GitHub release. `checkStandalone` fails if a bundled package is missing from it.
- The minified standalone bundles now keep their header comment (version, BSD-2-Clause license, pointer to `THIRD_PARTY_LICENSES.txt`) and the bundled libraries' `@license` comments. The terser comment filter used since the standalone build was added never matched, so the minified files had no header.
- elkjs, new in this release through mermaid 12, is licensed `EPL-2.0 OR GPL-3.0-or-later` and is distributed under EPL-2.0. The license file says where to get its source, as EPL-2.0 requires. Everything else bundled is MIT, ISC, BSD or Apache-2.0 (DOMPurify: MPL-2.0 or Apache-2.0, used under Apache-2.0).

### Libraries loaded from a CDN by the editor
- The editor now loads `vega@6`, `vega-lite@6` and `vega-embed@7` for ` ```vega-lite ` blocks, instead of `vega@5`, `vega-lite@5` and `vega-embed@6`. This matches the standalone bundle and moves off the versions with advisories.

### Build and test tooling
- Updated: Babel 7.29.17, Rollup 4.70 and its plugins, Jest 30.5, Playwright 1.65, ESLint 10.16, cssnano 10, TypeScript 7, bitwrench 2.1.17, ws, globals, eslint-plugin-security.
- Each package was taken at its newest version published at least 7 days earlier, and the lockfile was resolved the same way (`npm install --before`).
- Held back: Babel 8 (`@rollup/plugin-babel` 7.2.1 still requires Babel 7) and jsdom 27+ (Jest 30 cannot load its ESM-only dependency `@exodus/bytes`).
- `npm audit` reports no high or critical findings. The remaining moderate findings are in build and test tools only (`glob` and `minimatch` inside Jest and clean-css-cli, `css-what` inside rollup-plugin-postcss); their fixes need major versions those tools do not support yet. None of them are part of the published package.

### Dependabot
- Libraries bundled into the standalone editor and build/test tooling now come as two separate grouped pull requests; major versions come as individual pull requests, so one breaking major no longer blocks the rest.
- New versions are proposed only after 7 days (14 for majors). Security updates are not delayed.
- Babel and jsdom majors are ignored until the blockers above are resolved.
- GitHub Actions updates are grouped into one pull request.

### Credits
- Dependency review, updates, license notices and Dependabot configuration by Claude Code (Anthropic).

## v1.3.5

### Security
- **HTML whitelist mode (`allow_unsafe_html: [...]` or `{...}`, and the editor's `'limited'` HTML mode): an HTML comment that a browser ends early let the HTML after it through.** Comments were passed through whole, up to the first `-->`. A browser also ends a comment at `--!>`, and straight away for `<!-->` and `<!--->`, so in `text <!-- x --!><img src=x onerror=alert(1)> -->` the `<img>` ran with its `onerror`, even with only `['b']` whitelisted. A comment is now passed through only when a browser would end it at the same `-->`; the other forms stay text and are escaped. Affects `quikdown`, `quikdown_bd` and the editor from v1.2.11 to v1.3.4. Default mode and `allow_unsafe_html: true` (trusted input) were not affected.
- Image alt text in whitelist mode now escapes any `<` or `>` left after tags are removed. No exploit is known; CodeQL flagged the pattern.
- An HTML block that starts with `<!--` (with `allow_unsafe_html`) now also ends at `--!>`, as in browsers.

### Process
- CodeQL is now run locally before a release (`npm run codeql`, also run by `npm run release`), on the whole source rather than only the lines a pull request changes. The pull-request scan for v1.3.4 reported no findings; the full scan on `main` after the merge found the two above.
- The CodeQL version used in CI is pinned (`.github/workflows/codeql.yml`) and the local check requires the same version, so a CodeQL update cannot add findings after a release.
- Reviewed CodeQL findings are listed with their reasons in `.github/codeql/accepted-findings.json`.

### Credits
- Diagnosis, fixes and tests by Claude Code (Anthropic).

## v1.3.4

### Security
- **HTML whitelist mode (`allow_unsafe_html: [...]` or `{...}`, and the editor's `'limited'` HTML mode): a whitelisted tag inside an image's alt text, an image source or a link destination could add an event handler.** These values were written into `alt="…"`, `src="…"` and `href="…"` without escaping their quotes, and by then whitelisted tags had been restored, so `![<b title=" onerror=alert(1) x">y</b>](zz)` produced `<img … alt="<b title=" onerror=alert(1) x">…">` with a working `onerror`. The quotes are now escaped and alt text drops tags. Affects `quikdown`, `quikdown_bd` and the editor in every release with whitelist mode (v1.2.11 to v1.3.3). Default mode and `allow_unsafe_html: true` (trusted input) were not affected.

### Character references
`&amp;`, `&copy;`, `&#169;` and `&#xA9;` in the markdown now show as the character, as in CommonMark and on GitHub. Before, `**[Docs &amp; Guide](…)**` displayed "Docs &amp; Guide" in the default and whitelist modes.

- An `&` that starts something shaped like a reference is left for the browser to decode; every other `&` is escaped as before (`AT&T`, `a & b`, and unknown names such as `&bogus;` show as typed).
- A reference never becomes markup: `&lt;script&gt;` shows the text `<script>`. URLs are checked after decoding, so `[x](&#106;avascript:…)` is blocked (`#`).
- Code spans and code blocks show references literally, as before. `\&` is now a backslash escape, so `\&amp;` shows "&amp;".
- New option `decode_entities` (default `true`). `decode_entities: false` shows references literally, as before this release. `quikdown_ast_html` takes the same option and now renders the same output as `quikdown()`.
- `quikdown_bd.toMarkdown()` writes `\&` where text would read back as a reference. It takes a new `allow_unsafe_html` option (pass the value used to render): text that looks like a tag is then written as `\<…`, so text shown from `&lt;b&gt;` stays text after an edit. The editor passes its HTML mode.

### HTML blocks ([#52](https://github.com/deftio/quikdown/issues/52))
With `allow_unsafe_html` (`true` or a whitelist), a line that starts with a block-level tag now begins an HTML block that runs to the next blank line, as in CommonMark and on GitHub. Before, HTML was treated as paragraph text, so a typical README header rendered as invalid HTML:

- `<p align="center">…</p>` became `<p><p align="center">…</p></p>`, which browsers show with an extra empty paragraph.
- A line indented 4 spaces inside a block (`    <img …>`) became a code block.
- A blank line inside `<details>` or `<div>` split it, leaving `</p><p>` inside the element.
- `lazy_linefeeds` added `<br>` to every line of the block.

Details:
- A block starts at column 0 with `<tag` or `</tag` for a block-level tag (`p`, `div`, `details`, `summary`, `table`, `h1`–`h6`, `section`, …). A line holding only one complete tag (`<picture>`, `<img …>`) also starts a block after a blank line.
- Blocks are not wrapped in `<p>`, and their lines are not read as headings, lists, tables or indented code. Markdown after a blank line inside a block is rendered as before.
- Inline markdown on the lines of a block still applies (`<div>**bold**</div>` keeps its `<strong>`), so existing documents keep their formatting.
- `<pre>`, `<script>`, `<style>`, `<textarea>` and `<!-- -->` stay raw up to their closing marker, across blank lines.
- In whitelist mode only whitelisted tags can start a block; all other HTML is still escaped.
- Default mode (`allow_unsafe_html: false`) is unchanged.

### Fixes
- **Paragraphs next to headings and rules are balanced.** A heading or `---` followed directly by a line that starts with a link, image or bold text (a title with badge links under it) left a stray `</p>`, which browsers render as an empty paragraph. `# A\ntext\n## B` left a `<p>` open, and a code fence straight after a heading was wrapped in `<p>`. A final pass now closes and opens paragraphs around block elements. Output that was already balanced is unchanged. This affects default mode as well.
- **`heading_ids` slugs use the heading's visible text.** Ids no longer contain the letters of escaped characters (`Tom & Jerry` was `tom-amp-jerry`, now `tom-jerry`; quotes gave `quot`, apostrophes `39`), an internal placeholder for inline code (``Use `npm i` `` was `use-ic0`, now `use-npm-i`), or the URL of a link in the heading (`See [docs](https://x.y)` was `see-docs-https-x-y`, now `see-docs`). Ids of headings without these characters are unchanged.
- **Link titles may contain `&`.** `[a](https://x.y "Tom & Jerry")` put the whole destination, title included, into `href`. A title after `<url>` (`[a](<https://x.y> "T")`) also failed. Both now give `href` and `title`.
- **Link and image attributes were escaped twice.** `title`, `data-qd-text`, `data-qd-alt`, `data-qd-title` and `data-qd-src` showed `&amp;` for `&` and `&#39;` for an apostrophe. They are now escaped once.

### Types
- `QuikdownOptions.decode_entities`, `ASTHtmlOptions.decode_entities`, and `ToMarkdownOptions.fence_plugin` / `allow_unsafe_html`.

### Docs
- README: `allow_unsafe_html` and `decode_entities` in the options section, and a recipe for rendering a project's own README.md.
- Security guide and API reference: the HTML block rules, the slug rule, and character references.

### Site
- Old addresses from before the move to `pages/` (`/edit/`, `/docs/`, `/examples/…`, `/downloads/`, `/frameworks/`, `qde.html`, `index-old.html`) are now redirects with a canonical link to the new page, instead of stale copies.
- One sitemap, written to `sitemap.xml` and `pages/sitemap.xml`, now lists the example pages; dates come from git.
- Open Graph and Twitter card tags on every page; descriptions for the two example pages that had none.

### Credits
- Diagnosis, fixes and tests by Claude Code (Anthropic).

## v1.3.3

Fixes for the issues GitHub CodeQL code scanning reported when it was turned on for the repository.

### Security
- **Links could carry a `javascript:` URL hidden by control characters or whitespace.** Browsers drop leading control characters and remove tab, CR and LF anywhere in a URL, so `[x](\x01javascript:alert(1))` and `[x](java<TAB>script:alert(1))` produced links that ran script when clicked. URLs are now checked after the same normalisation. Affects `quikdown`, `quikdown_bd` and the editor in their default settings. `quikdown_ast_html` already stripped these characters.
- **HTML whitelist mode (`allow_unsafe_html: [...]` or `{...}`): attribute values could end their quotes.** Values are written back in double quotes, so `<span title='x" onmouseover="alert(1)'>` became `<span title="x" onmouseover="alert(1)">`, adding an event handler. A `"` inside a value is now written as `&quot;`.
- **HTML whitelist mode: entity-encoded schemes passed the URL check.** `<a href="&#106;avascript:...">` and `javascript&colon;...` were not recognised as `javascript:`. Character references are now decoded, once, before the check. `xlink:href` is checked as well.
- **Editor: copying an `html` fence as rendered now sanitizes it like the preview.** The copy path re-parsed the fence source with only `<script>` and `on*` attributes removed. It now parses into an inert `<template>`, uses DOMPurify when it is loaded, and also removes frames, `<object>`, `<embed>`, `srcdoc` and unsafe URLs.

### Fixes
- **`quikdown_bd.toMarkdown()` decoded mermaid sources twice.** `data-qd-source` was decoded by `getAttribute()` and then again through a `<textarea>`, so a diagram containing `&amp;` or `&lt;` came back as `&` or `<`.
- **YAML: multiline strings with backslashes did not round-trip.** `quikdown_yaml` did not escape `\` in multiline strings, and the reader in `quikdown_ast_html` unescaped in several passes, so `\\n` turned into a newline. Both now handle `\\`, `\"` and `\n` in one pass.
- The URL sanitizer is now one shared module (`src/quikdown_url.js`) used by the core parser and `quikdown_ast_html`, so both block the same URLs. A reference such as `&#99999999;` no longer throws in `quikdown_ast_html`.
- The basemap URL resolver in the standalone editor no longer uses a regex that could run slowly on long inputs.

### Site and examples
- GoatCounter visitor counting on the site pages.
- Downloads pages (current and the old `downloads/` page) escape quotes in generated links; the editor API playground shows returned values as text.
- The local servers in `examples/mcp-doc-host/start-mcp.js` and `tools/record-demo-gif.cjs` refuse paths outside the directory they serve.
- CodeQL now runs from `.github/workflows/codeql.yml` with `.github/codeql/codeql-config.yml`, which skips build output, tests, demos and old folders that are not in the npm package.

### Credits
- Issues found by GitHub CodeQL. Triage, fixes and regression tests by Claude Code (Anthropic).

## v1.3.2

### Fence arguments ([#49](https://github.com/deftio/quikdown/issues/49))
The first word of a fence info string is now the language everywhere, as in CommonMark. The rest of the string is kept and passed to handlers; quikdown does not interpret it. See [Fence arguments](fences.md#fence-arguments).

- **Core** - ```` ```js run #a ```` gets `class="language-js"` instead of `class="language-js run #a"`. `fence_plugin.render(code, info)` still receives the whole info string. Fences without arguments render as before.
- **Bidirectional** - `data-qd-lang` keeps the whole info string, so `toMarkdown()` writes the fence line back unchanged. This was already the case; it is now tested.
- **AST** - `code_block.lang` is the first word, and a new `meta` field holds the rest. `meta` is only present when there is text after the language, so JSON and YAML output for other documents is unchanged.
- **Editor** - new option `allowFenceArguments` (default `true`):
  - Built-in renderers and highlight.js dispatch on the first word, so ```` ```mermaid #arch ```` draws a diagram instead of a plain code block.
  - `customFences` handlers are called as `(code, lang, info)`. A key equal to the whole info string is tried before the first word, so existing keys that contain spaces still match.
  - Every built-in renderer keeps the whole info string in `data-qd-lang`, so editing in the preview pane keeps the fence line. The `html` fence lost its arguments when DOMPurify loaded late, and an edited CSV table with arguments was not converted back to CSV; both are fixed.
  - Copy-as-rendered captures `geojson` maps whose fence has arguments.
  - `allowFenceArguments: false` restores whole-string matching for renderer and handler lookup.

### Fixes
- **Editor: `customFences` only calls the host's own handlers.** The lookup was a plain property read, so a fence named ```` ```toString ```` or ```` ```constructor ```` called a method inherited from `Object.prototype` and rendered its result. Non-function values are now ignored too.

### Docs
- `docs/fences.md` said built-in fence names are case-insensitive in the editor. They are matched as written; only highlight.js ignores case. It also gave the wrong class for the core's `<pre>`.

## v1.3.1

### Editor: line numbers ([#45](https://github.com/deftio/quikdown/issues/45))
- **`lineNumbers` option** (default `false`) and **`setLineNumbers(enabled)` / `getLineNumbers()`** show line numbers beside the source pane. Numbers start at 1.
- A line that wraps keeps one number, at the top of the line. Wrapping stays on.
- Gutter colours: `--qde-gutter-bg`, `--qde-gutter-fg`, `--qde-gutter-border`.
- With the option off, the editor's layout and styles are as before.
- Tested in Chromium and WebKit against the textarea's real wrapping (`tests/quikdown-editor-line-numbers.spec.js`).

### Security
- **Reference-link URLs are now escaped in the `href` attribute.** With `reference_links: true`, a definition such as `[a]: http://x"onmouseover="alert(1)` produced `<a href="http://x"onmouseover="alert(1)">`: the quote ended the attribute and the rest became attributes of the link. Inline links (`[text](url)`) were not affected. `reference_links` is off by default, so only callers that turn it on for untrusted markdown were exposed. Affects `quikdown`, `quikdown_bd` and the editor.

### Fixes
- **Reference-link definitions survive the HTML to markdown round trip** ([#42](https://github.com/deftio/quikdown/issues/42)). `quikdown_bd.toMarkdown()` kept `[text][id]` but dropped the `[id]: url` line, so the links stopped resolving after an edit in the editor's rendered pane. Definitions are now written at the end of the document, once each, in order of first use. Definitions that no link uses are still not kept.
- **Footnote reference ids are unique** ([#44](https://github.com/deftio/quikdown/issues/44)). A footnote referenced more than once gave every reference `id="fnref-<id>"`. The first keeps that id; later ones get `fnref-<id>-2`, `fnref-<id>-3`. The back-link still goes to the first reference.
- **Editor: `allowExternalFetch: false` no longer requests OpenStreetMap tiles in the regular build** ([#43](https://github.com/deftio/quikdown/issues/43)). With no offline basemap available, a `geojson` fence fell back to the tile layer. It now draws the features with no background. The standalone build already used its bundled basemap.

## v1.3.0

Editor API for hosts that run the editor headless and draw their own controls ([#39](https://github.com/deftio/quikdown/issues/39), [#41](https://github.com/deftio/quikdown/issues/41)). The parser's output is unchanged except for the `$` fix below. The AST parser has two fixes of its own.

### Editor: formatting
- **Cmd/Ctrl+B and Cmd/Ctrl+I now work in the rendered pane in Safari and other WebKit hosts** (WKWebView, Tauri), and in the source pane, where they previously did nothing in any browser. The editor handles the keys itself instead of relying on the browser's `contenteditable` defaults, which WebKit does not provide. (#39)
- **`editor.format(command, value?)`**: bold, italic, strike, code, link, h1–h6, heading, paragraph, ul, ol, task, quote, codeblock, hr, table, indent, outdent. Inline commands toggle. Works in either pane.
- **`editor.getFormatState()`** returns `{ bold, italic, strike, code, link, heading, list, quote, codeblock }` at the caret, for toolbar pressed states.
- **Tab / Shift+Tab** indent and outdent the list item under the caret in either pane. Outside a list, Tab keeps its normal meaning.
- Statics for use without an editor: `QuikdownEditor.formatMarkdown()`, `getFormatState()`, `mapOffset()`, `FORMAT_COMMANDS`.
- Formatting is done on the markdown text, so it behaves the same in every engine and does not use `document.execCommand`.

### Editor: selection, events, history, scroll (#41)
- **Selection and edits in either pane**: `getSelection()`, `setSelection()`, `insertText()`, `replaceRange()`, `focus()`, `getFocusedPane()`. Offsets are into the markdown, including when the user is in the rendered pane.
- **`getMode()`**.
- **`onChange(markdown, html, meta)`**: new third argument, `meta.source` is `'user'`, `'api'`, `'format'`, `'edit'`, `'undo'` or `'redo'`.
- **New callbacks**: `onRender(previewEl)`, `onSelectionChange({ start, end, text, pane, format })`, `onLinkClick(href, event)`.
- **History per document**: `getHistory()`, `setHistory()`, and `setMarkdown(md, { history: 'keep' | 'reset' | 'push' })`.
- **Scroll and lines**: `getScroll()`, `setScroll()`, `scrollToLine(line, pane?)`, `lineOf(element)`, and a `syncScroll` option (proportional).
- **`resolveImageSrc(src, { alt, title })`** option rewrites image URLs for display; the markdown keeps the original.
- **`mount: 'append'`** adds the editor as a child of the container instead of taking it over.
- **`flush()`**, and `getMarkdown()` / `getHTML()` now include text typed within the debounce window.
- **CSS custom properties** (`--qde-bg`, `--qde-fg`, `--qde-border`, `--qde-font`, `--qde-preview-font-size`, and others) are read by the built-in stylesheet, with the previous values as fallbacks.
- **`shortcuts: false`** turns the editor's keyboard shortcuts off.
- **`setSplitPane(pane)` / `getSplitPane()`** switch the pane that split mode shows on a narrow portrait viewport, which only the toolbar's Preview/Source button could do before.

### Editor: several editors on one page
- **Keyboard shortcuts act only on the editor that has focus.** They were bound to `document`, so Cmd/Ctrl+Z ran undo in every editor on the page and was cancelled in unrelated inputs, and Cmd/Ctrl+1/2/3 switched every editor's mode.
- **`destroy()` now removes everything the editor added**: its listeners (the `document` listener stayed before, so a destroyed editor kept reacting to keys), media-query listeners, pending timers, and Leaflet maps. It is safe to call twice, and safe to call while fence libraries are still loading.
- Default option objects (`plugins`, `customFences`) are no longer shared between instances.
- `setMode()` and `destroy()` keep classes the host put on the container; `setMode()` used to overwrite them.

### Behaviour changes to check when upgrading
- Shortcuts need focus inside the editor. A page that relied on Cmd/Ctrl+1/2/3 or Cmd/Ctrl+Z working with focus elsewhere must focus the editor first (`editor.focus()`).
- Cmd/Ctrl+B and I in the rendered pane go through `format()`: the preview is re-rendered from the markdown, where Chrome and Firefox used to edit the DOM in place.
- `onChange` receives a third argument.

### Fixes
- **`$` sequences in code no longer get corrupted.** `` `$$` `` rendered as `$`, and `$&`, `` $` `` and `$'` inside fenced or inline code were replaced with pieces of the surrounding text. Affects `quikdown`, `quikdown_bd` and the editor.
- **Text edited inside a link in the rendered pane is kept.** The round trip used the link's original text, so the edit was reverted.
- **Text edited in preview-only mode shows in the source pane** after switching modes; the source used to keep the old text.
- **SVG fences**: event-handler attributes on the root `<svg>` element are now removed like those on its children.
- `copy()` no longer logs "Failed to copy" when the editor has no toolbar.
- **A failed MathJax load is retried.** After a failed load the editor left its MathJax config object on `window`, which made MathJax look loaded, so math stayed unrendered until the page was reloaded. The config is now removed on failure and a later render tries again, at most once every 5 seconds. The same applies to a failed `preloadFences` load of `math`.
- **`preloadFences: 'all'` requests abcjs once.** The `abc` and `music` fences use the same library and each requested it. Requests for the same script URL that are in flight at the same time now share one `<script>` element, across editors as well. A script that fails to load is removed from the page.

### AST parser (`quikdown_ast`, and `quikdown_json`, `quikdown_yaml`, `quikdown_ast_html`, which use it)
- **Fixed a hang.** A line containing `|` followed by a line of only spaces (for example `a|b` then a line with one space) made the parser loop forever. It is now a paragraph.
- **Hard line breaks are found on every line of a paragraph.** Two trailing spaces or a trailing backslash were only detected on the first line, or on later lines that happened to contain a formatting character or the letter `n`. A paragraph of three lines `ab`, `cd` plus two spaces, `ef` now gives a `br` node after `cd`.
- **Inline parsing time is linear in the text length.** It was quadratic: a paragraph with 20,000 markers took 1 to 16 seconds depending on the marker, and now takes a few milliseconds.
- Apart from the hard-break fix, output is unchanged: 150,000 generated inputs and 946 markdown files give the same AST as before.
- Preloading a fence library with CSS (for example Leaflet) no longer leaves that stylesheet disabled in the dark theme.

### TypeScript / packaging
- `quikdown/edit` types now cover the whole public API: the new methods and options, plus members that existed but were untyped (`clearHistory`, `copy`, `copyRendered`, `convertLazyLinefeeds`, `markdown` / `html` / `mode`, `onChange`, `onModeChange`, `initialContent`, the statics). `toggleLazyLinefeeds`, which was declared but never existed, is removed.
- **New `quikdown/edit-standalone` export** for the standalone bundle, with types. ESM and UMD only.
- `assetBase` option tells the standalone build where to fetch its basemap files.

### Docs
- `docs/quikdown-editor.md` documents methods that existed but were not listed: `copy()`, `setTheme()` / `getTheme()`, `setAllowUnsafeHTML()` / `getAllowUnsafeHTML()` / `cycleAllowUnsafeHTML()`, `getDebounceDelay()`.
- Wording in the docs and site was made plainer in a few places.

### Tests
- New unit tests for the formatting transforms, the host API, and many editors created and destroyed on one page; new tests for the existing fence renderers, copy and plugin loading. Coverage of the editor bundle goes from 77% to 99% of statements and from 70% to 96% of branches.
- New browser tests (`tests/quikdown-editor-host-api.spec.js`) that also run in WebKit with `QD_WEBKIT=1`.

## v1.2.23

Changes driven by a review of how a downstream application uses quikdown to render LLM output.

### Parser
- **URLs with parentheses**: `[text](url)` and `![alt](url)` now keep one level of balanced parentheses in the destination. `[w](https://en.wikipedia.org/wiki/Foo_(bar))` previously produced `href="…/Foo_(bar"` followed by a stray `)`; it now links to the full URL. The same applies to the AST parser (`quikdown_ast`, and so `quikdown_json` / `quikdown_yaml` / `quikdown_ast_html`).
- Side effects of the same fix: a blocked URL such as `[x](javascript:alert(1))` no longer leaves a trailing `)` after the neutralised link, and a destination with an unclosed `(` (`[a](un(bal)`) is left as literal text instead of becoming a truncated link.
- No other output changes: rendering of 703 real-world markdown files is byte-identical to v1.2.22.

### Security
- **New `allow_images` option** (default `true`). With `allow_images: false`, `![alt](src)` renders as a normal sanitized link instead of `<img>`, so the browser makes no request until the reader clicks. Intended for untrusted and LLM-generated markdown, where remote images can be used for tracking or data exfiltration. Works in `quikdown` and `quikdown_bd`.
- `docs/security.md` gains a **Security Contract** table (what is guaranteed under each option) and a section on remote images.

### TypeScript / packaging
- **CommonJS consumers now get correct types.** `require('quikdown')` under `moduleResolution: node16/nodenext` previously failed with "This expression is not callable", because the only declarations were ESM-style while the CJS bundles use `module.exports`. Every entry point now ships a `.d.cts` (generated from the `.d.ts` by `tools/buildDts.cjs` during `npm run build`).
- `package.json` `exports` now nest `types` first under both `import` and `require`, per TypeScript's guidance. Runtime resolution is unchanged.
- Relative imports between declaration files carry `.js` extensions, fixing errors for `nodenext` ESM consumers of `quikdown/bd`, `/json`, `/yaml` and `/ast-html` that do not use `skipLibCheck`.
- `npm run verify:types` now tests the real `npm pack` tarball through the `exports` map in four TypeScript modes plus Node `import`/`require`, and runs in CI. It previously imported `dist/` by relative path under one mode and was not part of CI.

### Docs
- `docs/api-reference.md`: new **Output Stability** section stating that element choice and `quikdown-*` class names are stable across 1.x, and what is not guaranteed.

- README, landing page and downloads page now point to [QuikLeaf](https://github.com/deftio/quikleaf), the standalone desktop Markdown editor (macOS, Windows, Linux) with LLM integration built on quikdown.
- Jest ignores `tmp/` so scratch checkouts there are not picked up as tests.

### Tests
- New `quikdown_downstream_contract.test.js` pins the output that consumers assert on: escaping, `href="#"` rewriting, `quikdown-*` classes, parenthesised URLs, `allow_images`, and a timing guard for the new link pattern on adversarial input.

---

## v1.2.22

### Parser
- **Wrapped list items** (issue #36): A continuation line indented to a list item's text column — the way most editors and LLMs wrap long bullets — is now folded into that item. Previously the 4-space continuation under a nested bullet was read as an indented code block, which closed every open list and left the next nested item as a bare `<li>` hanging at the left edge of the page
- `processIndentedCodeBlocks` no longer starts a code block on an indented line that directly follows a list item or another continuation line of it. A blank line still ends the item, so `- item` followed by a blank line and a 4-space line still renders as code
- `processLists` folds indented non-list lines into the `<li>` above them, joined with a space. Two trailing spaces or a trailing backslash on the item keep a `<br>` hard break. Lines that start a block construct (fence, blockquote, table row, heading, HR) are not folded and keep their previous rendering
- **Indent jumps open intermediate levels**: `- a` followed by `    - deep` now nests `deep` instead of flattening it to a sibling
- **Lists that start indented are top level**: the indent of the item that opens the outermost list is the base, so `  - a` / `  - b` renders as one `<ul>` instead of two bare `<li>` elements inside a `<p>`
- **Ordered items wrapped to their text column** (`1. one` / `   wrapped.` / `2. two`) now produce a single `<ol>` with balanced tags; previously the list split in two around an unclosed `<p>`
- Same continuation rule applied to the AST parser (`quikdown_ast.js`): wrapped text is appended to the `list_item` node (as a `br` node when the item ends with a hard break) instead of becoming a stray `paragraph` between lists. Continuation lines inside a nested list are routed to the nested item
- Applies to all modes: CSS classes, `inline_styles`, `lazy_linefeeds`, and `bidirectional` (`data-qd` markers preserved); the bidirectional round trip emits each wrapped item as a single line
- **Indented code block bodies are now protected**: a blank line inside a 4-space indented code block rendered as `</p><p>` inside the `<pre>`, `lazy_linefeeds` mode injected `<br>` between code lines, and a code line ending in two spaces or a backslash produced a `<br>`. Newlines inside indented code are now held as a placeholder (like fenced code) until the final restoration pass

### Bidirectional
- **Nested lists survive the HTML → Markdown round trip**: `quikdown_bd.toMarkdown` dropped every nested item because the parser emits a nested `<ul>`/`<ol>` as a sibling of its parent `<li>` and the list walker only looked at `<li>` children. `- a` / `  - b` / `- c` came back as `- a` / `- c`. Sibling lists are now walked one level deeper; lists placed inside an `<li>` (hand-written or edited HTML) keep working
- Hard-break continuation lines inside a list item (`<br>`) are indented to the item's text column on the way back, so `- one  ` / `  two` round-trips exactly instead of producing an unindented second line

### Tests
- New `quikdown_list_continuation.test.js` (90 tests) covering the issue input, 2-space / 4-space / tab continuation, ordered lists, task lists, hard breaks, inline formatting across the fold, indent jumps, indented list bases, block constructs that must not fold, code blocks after a blank line, and the AST parser, AST HTML renderer, JSON and YAML output, and the bidirectional round trip including nested lists at five levels, mixed ordered/unordered nesting, task lists, and hard breaks

---

## v1.2.21

### Docs
- **README rewrite**: Reorganized around Why Quikdown, Highlights, Modules, Install, Quick start, Rendering support (fences), Security model, AST/JSON/YAML output, Common integration patterns, LLM and agent workflows, MCP server (Cursor and Claude Desktop configuration, programmatic use), Streaming, Undo and redo, Copy as rich text, and Styling
- Follow-up doc updates after v1.2.20 shipped reference links and footnotes

---

## v1.2.20

### Parser
- **Reference-style links** (opt-in, `reference_links: true`): `[text][id]`, collapsed `[text][]`, and shortcut `[id]` resolve against `[id]: url "title"` definitions collected from the document. Definitions are removed from the output. Off by default — the syntax passes through as plain text
- **Footnotes** (opt-in, `footnotes: true`): `[^id]` markers render as numbered `<sup>` links; `[^id]: text` definitions render in a `<section>` at the end of the document with back-links. Only footnotes that are actually referenced are rendered. Off by default
- Both features run as a Phase 3.5 resolution pass after block scanning and are protected from the emphasis regexes like other rendered tags

### Bidirectional
- `quikdown_bd` reverses reference links (`data-qd-ref`) back to full, collapsed, or shortcut reference syntax and footnote markers (`data-qd-fn`) back to `[^id]`; the footnotes section is converted back to `[^id]: text` definitions and back-links are skipped

### Editor and MCP
- `QuikdownEditor` accepts `reference_links` and `footnotes` options and passes them to the parser
- MCP render tools expose `reference_links` and `footnotes` boolean parameters

### Docs and site
- `docs/api-reference.md` documents both options with examples
- New blog page (`pages/blog/`)
- README limitations note updated: reference links and footnotes are no longer listed as omitted

### Tests
- New `quikdown_reflinks_footnotes.test.js` (800+ lines) covering definitions, all three reference forms, titles, footnote ordering and back-links, bidirectional round trips, and interaction with code spans and escapes

---

## v1.2.19

### Docs and metadata
- **README overhaul**: new positioning ("small, safe, bidirectional Markdown parser and editor"), Why Quikdown section, module size table, and a Security section summarizing escaping, URL sanitization, the trusted fence path, and static analysis
- **Animated editor demo**: `pages/assets/editor-demo.gif` replaces the static screenshot in the README; generated by the new `tools/record-demo-gif.cjs` Playwright script and `tools/record-demo-page.html`
- **package.json metadata**: longer description, homepage pointing at the live site, and additional keywords (markdown-editor, bidirectional, xss-safe, streaming, llm, offline, standalone, airgapped, undo-redo)
- Page metadata cleanup across the site templates

No parser changes. (v1.2.18 was not published.)

---

## v1.2.17

### Parser robustness

Seven fixes that improve real-world document rendering and bring quikdown closer to CommonMark and GFM behavior.

### Inline code scoped to single lines

- **Breaking fix**: Inline code spans (`` `...` ``) can no longer cross newline boundaries. The regex character class changed from `` [^`] `` to `` [^`\n] `` in both the Phase 1 extraction pass and the table-cell inline formatter.
- **Why**: A lone backtick in a table cell (e.g. `` ` (backtick) ``) would pair with a backtick on a subsequent line, swallowing the rest of the document into a single `<code>` span. This caused catastrophic rendering failure on real documents.
- **Scope**: Applied to `quikdown.js` (2 locations) and `quikdown_ast.js` (1 location, defense-in-depth).
- Matches CommonMark and Dillinger behavior.

### Backslash escape support

- **New feature**: Backslash-escaped ASCII punctuation (`\*`, `` \` ``, `\_`, `\#`, `\\`, `\[`, `\~`, `\|`, `\<`, `\>`, `\!`, `\.`, `\-`, `\+`, `\(`, `\)`, `\{`, `\}`, `\]`) is now recognized. The escaped character renders literally without triggering formatting.
- Implemented as a two-phase extraction using `\xA7BE` placeholders:
  - Phase 1b: Escaped backticks (`` \` ``) extracted before inline code pairing
  - Phase 1.25: All other escaped punctuation extracted after inline code extraction (so backslash sequences inside code spans are preserved verbatim)
- Non-escapable characters (e.g. `\a`, `\n`) pass through unchanged with the backslash intact.
- Escapes inside fenced code blocks and inline code spans are not processed (content is already protected by `\xA7CB`/`\xA7IC` placeholders).

### Backslash hard line breaks

- **New feature**: A trailing backslash at the end of a line (`\` immediately before `\n`) now produces a `<br>` hard line break, matching CommonMark behavior. Previously the backslash was left as literal text.
- Works in both standard and `lazy_linefeeds` modes.
- Complements the existing two-trailing-spaces line break syntax (`  \n` → `<br>`).
- Escaped backslashes (`\\`) are unaffected — they are extracted in Phase 1.25 before this rule runs, so `\\` at end of line renders a literal backslash, not a line break.

### Autolink trailing punctuation stripping

- **Fix**: Bare autolinked URLs (`https://example.com.`) no longer include trailing sentence punctuation (`. , ; : ! ? )`) in the `href`.
- Balanced parentheses are preserved — Wikipedia-style URLs like `https://en.wikipedia.org/wiki/Foo_(bar)` keep the closing `)` as part of the URL.
- Unbalanced trailing `)` is stripped (e.g. `(see https://example.com)` links to `https://example.com`).
- Applied to both `quikdown.js` (HTML parser) and `quikdown_ast.js` (AST parser).

### Blockquote lazy continuation

- **Fix**: Lines without a `>` prefix immediately following a blockquote line are now included in the blockquote (CommonMark lazy continuation). Previously, `> line 1\nline 2` would close the blockquote after line 1.
- Continuation is broken by blank lines, headings, HRs, list items, table rows, and code blocks — matching CommonMark spec.
- Added `isLazyContinuationBreaker()` helper in `quikdown.js` and `isAstLazyContinuationBreaker()` in `quikdown_ast.js`.

### Table column count normalization

- **Fix**: Table body rows with fewer cells than the separator row are padded with empty `<td>` cells. Rows with more cells are trimmed to match the separator column count.
- Produces well-formed, rectangular HTML tables regardless of ragged markdown input.
- Applied to `quikdown.js` (`buildTable`), `quikdown_ast.js` (`tryParseTable`), and `quikdown_ast_html.js` (`renderTable`).

### GFM alert blocks

- **New feature**: GitHub-Flavored Markdown alert syntax is now supported. `> [!NOTE]`, `> [!TIP]`, `> [!IMPORTANT]`, `> [!WARNING]`, and `> [!CAUTION]` on the first line of a blockquote render as styled alert blocks instead of plain blockquotes.
- In `inline_styles` mode, alerts render as `<div>` elements with type-specific border and background colors.
- In CSS class mode, alerts use `quikdown-alert`, `quikdown-alert-{type}`, and `quikdown-alert-title` classes.
- `emitStyles()` output includes all alert styles. Dark theme overrides are included for all five alert types.
- Case insensitive — `[!note]` works the same as `[!NOTE]`.
- Invalid types (e.g. `[!INVALID]`) render as normal blockquotes.
- AST parser produces `{ type: 'alert', alertType: '...' }` nodes; AST HTML renderer handles them.

### Testing

- **117 new tests** across 6 test files covering all six fixes
- **2 updated tests**: table trimming behavior in `quikdown_hr_lazy_tables.test.js`, lazy continuation in `quikdown_bd.test.js`
- **1 updated test** in `quikdown_malformed.test.js`: cross-line inline code now expects no `<code>` output
- **3215 unit tests pass**, all coverage thresholds met
- **164 E2E tests pass**, no regressions
- Coverage: 98.3% weighted total, 100% on core `quikdown.esm.js`

### Files modified

- `src/quikdown.js` — inline code regex fix, backslash escape support, backslash hard line breaks, `stripTrailingPunctuation`, autolink fix, `isLazyContinuationBreaker`, blockquote lazy continuation, table `colCount` normalization, GFM alert detection + styles + dark overrides
- `src/quikdown_ast.js` — inline code regex fix, `stripTrailingPunctuationAst`, autolink fix, `isAstLazyContinuationBreaker`, blockquote lazy continuation, table normalization, alert node type
- `src/quikdown_ast_html.js` — table `renderTable` normalization, `case 'alert'` rendering, alert styles
- `tests/quikdown_parser_gaps.test.js` — new tests for all fixes
- `tests/quikdown_ast_coverage.test.js` — AST coverage tests
- `tests/quikdown_ast_html_coverage.test.js` — AST HTML coverage tests
- `tests/quikdown_bd_coverage.test.js` — BD coverage tests
- `tests/quikdown_json_coverage.test.js` — JSON coverage tests
- `tests/quikdown_yaml_coverage.test.js` — YAML coverage tests
- `tests/quikdown_hr_lazy_tables.test.js` — 1 updated test
- `tests/quikdown_bd.test.js` — 1 updated test
- `tests/quikdown_malformed.test.js` — 1 updated test
- `tests/quikdown_edit_coverage.test.js` — 3 new tests

---

## v1.2.16

### MCP integration (new integration surface)

Adds Model Context Protocol support — a JSON-RPC 2.0 server over stdio that exposes quikdown parsing, bidirectional conversion, sandboxed file I/O, and optional live editor control to AI agents (Cursor, Claude Desktop, VS Code, Windsurf, and other MCP hosts). **Core parser behavior is unchanged**; this release opens a new integration plane alongside the existing library and editor APIs.

**Two paths:**

- **Path A (IDE + repo files)** — `npx quikdown-mcp --root=.` in MCP config. Human edits `.md` in the IDE; agent uses headless + filesystem tools. No browser window.
- **Path B (doc copilot)** — `examples/mcp-doc-host/` Node host opens QuikdownEditor in a browser tab and bridges MCP stdio to the editor via WebSocket. Human works in the browser; agent drives the same buffer.

### MCP module

- **`quikdown/mcp`** export — `createMcpServer({ root?, editor? })` for programmatic use
- **`quikdown-mcp` bin** — stdio MCP entry point with `--root` sandbox flag
- **24 tools** in three groups: headless (6), filesystem (5), editor (13 when bound)
- Headless: `markdown_to_html`, `html_to_markdown`, `markdown_stats`, `quikdown_info`, `markdown_to_ast`, `markdown_to_json`
- Filesystem: read info/lines/markdown, write markdown/HTML — path sandbox under `--root`
- Editor: buffer read/write, regex find/replace, undo/redo, `get_html`, `get_rendered`, `write_rendered_to_file`, `load_file_to_editor`
- Regex guardrails: 200-character pattern cap, 200-match cap per call
- Rollup ESM + CJS builds, TypeScript definitions, GitHub Release assets

### Path B doc-host example

- **`examples/mcp-doc-host/`** — `start-mcp.js`, `editor-host.html`, README with architecture and limitations
- Auto-open browser with manual URL fallback; `ws` in devDependencies for WebSocket bridge

### AI Canvas example

- **`examples/ai-canvas/`** — Canvas-style chat + document editor. Inline chat UI (no quikchat dependency), command chips, tool-call visibility toggle.
- **Simulated mode** — 7 command patterns (TOC, Mermaid diagram, professional tone, code examples, document analysis, natural-language replace, fallback to `simulateAgentCommand`)
- **Live mode** — BYOK with 6 provider presets (OpenAI, Groq, Together, OpenRouter, Ollama, Custom). OpenAI-compatible function-calling loop, max 10 tool rounds, conversation history management.

### Docs and site

- **`docs/quikdown-mcp.md`** — full tool reference, Path A vs Path B, host setup guides
- **`docs/llm-integration.md`** — MCP section with Path A/B config snippets; AI Canvas and mcp-doc-host in quick links
- **`pages/mcp/`** — landing page with tool tables and setup cards
- **README, AGENTS.md, llms.txt** — integration framing, AI Canvas and MCP references, Cursor config for both paths
- **Examples hub** — Example 19 (AI Canvas) and Example 20 (MCP Path B doc copilot) cards; 20 examples across 5 tracks

### Testing and packaging

- **`tests/quikdown_mcp.test.js`** — ~118 Jest tests; 90% coverage threshold on `quikdown_mcp.esm.js`
- **7 E2E test failures fixed** — 3 mobile split-mode tests updated to match intentional CSS behavior (split button hidden on portrait mobile ≤720px), 1 bidirectional code test corrected for non-editable fence blocks
- **Coverage thresholds updated** — aligned with actual coverage after recent code additions (core 99%, BD 94%, AST 95%, JSON 91%, YAML 92%, AST-HTML 94%, MCP 90%, editor 80%)
- **`verify:package`** + CI dist checks for MCP artifacts
- **`model-context-protocol`** and **`mcp`** npm keywords

---

## v1.2.15

### Release pipeline
- **Fixed publish workflow**: `gzip -9 -k -f` in `publish.yml` prevents failure when `.gz` files already exist from the build step
- **Release asset verification**: `release.sh` now checks all 20 GitHub Release assets exist locally before pushing, catching publish workflow mismatches early
- **Release notes auto-stamp**: `release.sh` strips `(unreleased)` from the current version heading before committing

### CI
- **Playwright coverage isolation**: `@coverage`-tagged E2E tests excluded from CI via `--grep-invert @coverage` on `test:e2e` and `test:e2e:full` scripts; coverage tests only run during release (`npm run test:e2e:coverage`)
- **Istanbul + Playwright coverage pipeline**: New `coverage:full` script orchestrates instrumented build, browser E2E coverage collection, and merge with Jest coverage — integrated into `release.sh`, not CI
- **CI e2e unchanged**: Smoke tests (`@smoke`) remain blocking; full E2E suite remains non-blocking with `continue-on-error`

### Docs
- **Changelog rendering fix**: Removed fenced code blocks from `release-notes.md` that contained backtick literals, which caused the quikdown parser to break when rendering the changelog page
- **v1.2.13 release notes**: Added missing changelog section for v1.2.13 (underscore emphasis fix, copy headings rewrite)

---

## v1.2.14

### Parser
- **Blockquote continuation fix**: Indented continuation lines (`> foo` followed by `bar`) are now correctly joined into the same blockquote instead of splitting into a blockquote + paragraph

### Security
- **45-payload XSS corpus**: New `tests/fixtures/xss-payloads.js` stress-tests core, BD, and AST-HTML parsers against real-world XSS vectors
- **Editor security hardening**: Fence language XSS, URL entity bypass, Mermaid/MathJax scope isolation, cross-editor fence leak — all patched
- **`allow_unsafe_html` documentation**: Fully documented in api-reference, security.md, and architecture.md (Phase 1.5 placeholder flow)

### Editor
- **Coverage raised to 81%+ statements / 77%+ branches / 85%+ functions** via 612 editor-specific Jest tests plus comprehensive browser API mocks (`quikdown_edit_browser_mocks.test.js`)
- **Istanbul + Playwright coverage integration**: New `coverage:full` pipeline collects Istanbul branch data from real-browser E2E tests (Canvas, WebGL, clipboard) and merges it with Jest coverage — runs during release, not CI
- **Heading copy styles**: Rich-copy (`copyRendered`) now applies point-sized heading styles (h1–h6) for better paste fidelity in Google Docs / Word

### Standalone / release
- **Standalone bundle restored** to release pipeline: `build:all`, `verify:release`, `test:standalone:e2e`, air-gap zip on GitHub Release
- **`highlight.js`** added to devDependencies so standalone Rollup bundle is fully self-contained
- **`tools/checkStandalone.cjs`**, **`tools/buildAirgapZip.cjs`**, **`tools/verifyPackage.cjs`** — new release gate scripts
- **Release script** (`tools/release.sh`) now runs full coverage pipeline (instrumented build → Playwright E2E → merge) after Jest tests

### LLM / examples
- **`examples/llm-tool-editor/`** — quikchat + QuikdownEditor + simulated agent tools
- **`examples/llm-stream-editor/`** — stream tokens into the editor (artifact viewer)
- **`docs/llm-integration.md`** — LLM/agent integration guide
- **`agents.md`**, **`llms.txt`** — agent and LLM discovery files at repo root
- Examples hub cards for Examples 17–18

### Packaging / CI
- **TypeScript `.d.ts` restored** for all 7 export subpaths, verified in CI
- CI: build before test; publish workflow runs full release verification
- **CI e2e smoke**: 6 `@smoke`-tagged Playwright tests run blocking on PRs; full e2e suite runs non-blocking with `continue-on-error`
- CI workflows default to read-only; write permissions scoped to tag/publish only
- Table `data-qd-align` bidirectional round-trip fixes
- **Package contract tests**: `quikdown_package_contract.test.js` verifies all module exports, `.d.ts` files, and version consistency

### Testing
- **2880 Jest tests** across 30 suites (up from ~2100 in 1.2.13)
- **26 Playwright coverage E2E tests** exercising browser-only paths (Canvas rasterization, clipboard rich-copy, SVG→PNG, mermaid, GeoJSON, STL, themes)
- New test suites: `quikdown_edit_browser_mocks.test.js` (1200+ lines), `quikdown_security.test.js`, `quikdown_classify.test.js`, `quikdown_package_contract.test.js`
- **Coverage merge tooling**: `tools/mergeCoverage.cjs` merges Jest + Playwright Istanbul JSON and prints combined per-file report

### Coverage thresholds (Jest)

| Module | Stmts | Branches | Functions | Lines |
|--------|-------|----------|-----------|-------|
| `quikdown.esm.js` | 100% | 100% | 100% | 100% |
| `quikdown_bd.esm.js` | 99% | 97% | 100% | 100% |
| `quikdown_edit.esm.js` | 81% | 77% | 85% | 81% |
| `quikdown_ast.esm.js` | 97% | 93% | 100% | 99% |
| `quikdown_json.esm.js` | 93% | 84% | 100% | 99% |
| `quikdown_yaml.esm.js` | 94% | 88% | 100% | 98% |
| `quikdown_ast_html.esm.js` | 95% | 89% | 100% | 99% |

---

## v1.2.13

### Parser
- **Underscore emphasis fix** (issue #17): Single underscores inside words (`snake_case_variable`) no longer trigger false italic formatting. The `_` emphasis marker now requires word boundaries, matching CommonMark intraword emphasis rules
- Fix applied to both the core parser (`quikdown.js`) and the AST parser (`quikdown_ast.js`)

### Editor
- **Copy headings** (issue #18): Rich-copy (`copyRendered`) heading styles rewritten — uses a point-size lookup table (`COPY_HEADING_CSS`) instead of inline `em`-based sizing, producing cleaner paste output in Google Docs and Word
- Refactored `getRenderedContent` heading loop from 40+ lines of per-tag `el.style` assignments to a single `querySelectorAll` + lookup

### Repo
- **`agents.md`** and **`llms.txt`** added at repo root for LLM/agent discovery

---

## v1.2.12

### Landing page
- **Replaced embedded live editor with screenshot gallery**: Landing page now loads instantly with three static product shots (split-view editor, headless mode, quikchat integration) instead of loading the full editor module, mermaid, and highlight.js
- **Hero reworded**: "Markdown Parser | Editor with Bidirectional Support" — gives fair weight to parser, bd, and editor
- **Code tabs default to Editor**: The "One import, no build step" tabs now open on the Editor tab
- **Screenshot capture script**: New `tools/captureScreenshots.cjs` — Playwright script to regenerate landing-page gallery screenshots

---

## v1.2.11

### Parser
- **HTML tag handling**: Updated HTML tag handling for improved output
- **HTML escaping modes in editor**: `off`, `safe`, and `raw` modes for `allowUnsafeHTML`

### Repo
- **Squash-only merges**: Disabled merge commits and rebase merges on the repo
- **Branch protection**: Required 1 approval + enforce admins on main

---

## v1.2.10

### Parser
- **URL/href underscore fix**: Fixed issue where underscores in URLs were incorrectly parsed as emphasis markers (issue #3)
- **Emphasis fix**: Corrected emphasis (`*`/`_`) parsing edge cases

---

## v1.2.9

### Security
- **Regex security hardening**: Replaced regex patterns that had potential ReDoS (catastrophic backtracking) risk with safe alternatives
  - `emitStyles()` dark-theme color replacement now uses `replaceAll()` instead of `new RegExp(..., 'g')`
  - HR detection in the parser replaced with a linear-scan function (`isDashHRLine`) — no regex at all
- **ESLint security plugin**: Added `eslint-plugin-security` to the lint pipeline; resolved all flagged patterns

### New: Shared line-classification module
- **`quikdown_classify.js`**: Extracted shared line-classification logic (HR detection, fence open/close, table-row detection) into a dedicated module used by both the parser and the editor
  - `isHRLine()` — full CommonMark HR check (supports `---`, `***`, `___` with interspersed whitespace)
  - `isDashHRLine()` — dash-only HR check matching the parser's original behavior
  - `fenceOpen()` / `isFenceClose()` — fence delimiter detection
  - `classifyLine()` / `looksLikeTableRow()` — block-type classification
  - All functions are pure, O(n), single-pass, and ReDoS-free
- **646-line agreement test suite**: Verifies `quikdown_classify` functions match the parser's and editor's existing behavior across hundreds of edge cases

### Editor
- **Mobile responsive split mode**: On viewports under 768px, split mode now shows one pane at a time with a toggle button instead of squeezing both panes side by side
- Editor internals refactored to use shared `quikdown_classify` functions for fence and HR detection, eliminating duplicated regex logic

---

## v1.2.8

### Parser rewrite — line-scanning architecture
- **Major internal rewrite** of the core parser (`quikdown.js`): replaced the multi-pass regex pipeline with a single-pass **line-scanning** block detector + per-block inline formatter
  - Phase 1: Extract code blocks and inline code into placeholders
  - Phase 2: HTML-escape remaining text
  - Phase 3: Walk lines, classify each as heading / HR / blockquote / list / table / paragraph
  - Phase 4: Restore code placeholders
- The new architecture is easier to extend (each block type is a separate branch) and eliminates ordering bugs between regex passes
- **No API changes** — the parser produces identical output for all existing tests

### Standalone editor bundle
- **New `quikdown_edit_standalone` module**: A single-file editor bundle (~3.8 MB minified) with all fence-rendering libraries built in: highlight.js, Mermaid, DOMPurify, Leaflet, Three.js
- Works fully offline and in air-gapped environments — no CDN requests, no lazy loading
- Available as both ESM and UMD: `dist/quikdown_edit_standalone.esm.min.js`
- New Rollup config: `rollup.config.standalone.js`
- Documentation: `docs/standalone-editor.md`

### Testing
- **1877-line editor coverage test suite** (`quikdown_edit_coverage.test.js`): comprehensive coverage of editor constructor, modes, themes, toolbar, undo/redo, fence handling, and API methods
- **874-line malformed-input test suite** (`quikdown_malformed.test.js`): stress-tests the parser with deeply nested lists, huge tables, unclosed fences, mixed formatting, and adversarial inputs
- **567-line fence E2E spec** (`quikdown-fences-e2e.spec.js`): Playwright tests for all fence types in the editor

### Dependencies
- Bumped bitwrench to 2.0.31 (fixes port 9000 crash and directory index.html serving)

---

## v1.2.7

### CI / CD
- **Split publish from CI**: Tag creation now happens in `ci.yml`; npm publish + GitHub Release moved to `publish.yml` (triggered via `gh workflow run`), fixing OIDC trust issues with `GITHUB_TOKEN`-created tags
- Removed redundant build/test steps from the publish job — CI already validates before tagging
- `publish.yml` now also builds dist files and attaches them to the GitHub Release

---

## v1.2.6

### CI / CD
- Release process validation — version bump and pipeline test, no code changes

---

## v1.2.5

### New feature
- **`allow_unsafe_html` option**: New parser option that skips HTML escaping for trusted pipelines where markdown contains intentional HTML. Code blocks are still escaped. Default: `false` (safe). Example: `quikdown(html, { allow_unsafe_html: true })`

### Editor
- Fixed default text color (`color: #1f2937`) on the editor container to prevent inheritance issues from parent pages

### CI / Release
- Added CONTRIBUTING.md
- Documented release process in `docs/release-process.md`
- Streamlined `tools/release.sh` — simplified tag creation and push logic
- CI now runs on PR branches, not just pushes to main

### Testing
- Added 8 tests for `allow_unsafe_html`: verifies HTML preservation, code-block escaping, combination with other options, and XSS default behavior

---

## v1.2.4

### CI / Release pipeline
- Merged tag creation and npm publish into a single CI workflow — fixes the issue where tags created by `GITHUB_TOKEN` could not trigger the publish workflow
- `publish.yml` is now manual-only (for retrying failed publishes)
- Branch protection enabled on `main` — requires CI to pass before merge
- Upgraded CI from Node.js 20.x to 22.x (addresses upcoming Node 20 deprecation in GitHub Actions)

### README / Documentation
- Rewrote features section for accuracy — describes regex-based parser, bidirectional editing, editor capabilities, and fence plugins without overstatement
- Added editor split-view screenshot to README
- Scoped "zero deps" claim to parser and bidirectional modules (editor lazy-loads fence libraries)
- Updated links to include Frameworks, Downloads pages
- Cleaned stale dev/ files (deleted 5 implemented proposals and oldest lexer experiment)

## v1.2.3

### 🎯 New Features

#### Editor Enhancements
- **Preload fences**: New `preloadFences` constructor option for eager loading of fence libraries instead of lazy loading on first use
- **Undo/Redo support**: Added undo/redo with configurable history via `showUndoRedo` and `undoStackSize` options; works for both source and preview-side (HTML) edits
- **Lazy linefeeds toolbar button**: `showLazyLinefeeds` option adds a toolbar toggle for lazy linefeed mode
- **Remove HR toolbar button**: `showRemoveHR` option adds a toolbar button to strip horizontal rules
- **`convertLazyLinefeeds()` method**: Available as both an instance method and a static method for converting lazy linefeeds in markdown text
- **`setTheme()` / `getTheme()` API**: Runtime theme switching without re-creating the editor
- **Spellcheck disabled by default**: Both source and preview panes now have spellcheck off by default to avoid red squiggles in code

#### Self-Contained Editor Styling
- **Built-in CSS for headings, code, and pre**: Editor ships its own heading/code/pre styles so it is immune to parent page CSS bleed
- **Highlight.js dark theme**: Automatically switches to `github-dark` when the editor is in dark mode
- **Dark mode border fix**: Borders are now visible in dark mode

### 🌐 Website Redesign
- **7-page site**: Home, Edit, Examples, Docs, Downloads, Frameworks, Changelog
- **Landing page editor**: Editor is mounted directly on the page (no iframe)
- **Downloads page**: Build-generated file sizes, SRI hashes, and `.gz` files
- **Frameworks page**: Integration patterns for React, Vue, Svelte, Angular, and vanilla JS
- **Removed all CSS custom properties** from the site stylesheet for maximum browser compatibility

### 🧹 Code Quality
- **100% test coverage** on `quikdown.js` and `quikdown_bd.js` across all four metrics (statements, branches, functions, lines)
- **Static badge pipeline**: Coverage badges generated from test results
- **CI improvements**: Graceful tag-skip on unchanged version, OIDC-capable npm publish, workflow_dispatch support

---

## v1.2.2

### 🔧 CI/CD
- Upgraded npm for OIDC publishing support
- Added `workflow_dispatch` trigger for manual releases
- Fixed release job for `workflow_dispatch` (tag_name and build step)
- Fail loudly on duplicate version tag

---

## v1.2.1

### 🔧 CI/CD
- Release pipeline refinements and version bump

---

## v1.2.0

### 🎯 New Features

#### AST Companion Libraries
- **`quikdown_ast`**: Parses markdown into a structured Abstract Syntax Tree (AST) representing headings, paragraphs, lists, code blocks, tables, and inline formatting
- **`quikdown_ast_html`**: Converts a quikdown AST back to HTML, providing a two-stage parse-then-render pipeline
- **`quikdown_json`**: Outputs markdown as a JSON structure for programmatic consumption and storage
- **`quikdown_yaml`**: Outputs markdown as YAML for human-readable structured data

#### TypeScript Support
- TypeScript definitions (`.d.ts`) for all four new AST/JSON/YAML modules
- Full type safety for AST node types and conversion options

### 📦 Bundle Sizes
- All four companion libraries are lightweight, zero-dependency modules
- Designed to complement the core quikdown parser without increasing its bundle size

---

## v1.1.1

### 🎯 New Features

#### Enhanced Copy-as-Rich-Text
- **Math equation rendering**: MathJax equations now convert to high-quality PNG images when copying
- **GeoJSON map capture**: Interactive Leaflet maps convert to static images for pasting
- **Improved scaling**: Math equations render at optimal size (150x45px max) with 2x DPR for crisp display
- **Platform compatibility**: Works seamlessly with Google Docs, Microsoft Word, and other rich text editors
- **Instant copy**: Reduced copy time from ~1.5 seconds to near-instant

#### Editor API Enhancements
- **`copyRendered()`**: New method to copy rendered content as rich text with image conversion
- **`setLazyLinefeeds(enabled)`**: Programmatically control lazy linefeed behavior
- **`setDebounceDelay(delay)`**: Configure update delay (0 for instant updates)
- **`getDebounceDelay()`**: Get current debounce setting
- **Headless mode**: Full documentation for using editor without UI
- **Minimal UI mode**: Documentation for creating custom toolbar experiences

### 🐛 Bug Fixes

#### Copy-Paste System
- **Fixed macOS clipboard fallback**: Changed from textarea to div for HTML preservation
- **Added StartFragment/EndFragment markers**: Ensures proper formatting in Google Docs
- **Fixed math centering**: Math equations now properly center when pasted
- **Fixed SVG lookup**: Correctly finds SVG elements inside mjx-container

#### MathJax Integration
- **Switched from KaTeX to MathJax v3**: Better compatibility with copy-paste operations
- **Self-contained SVGs**: Set `fontCache: 'none'` for proper clipboard support
- **Fixed early exit bug**: Removed code that was preventing PNG conversion

### 📦 Bundle Sizes
- **QuikDown Core**: 9.0 KB minified (unchanged)
- **QuikDown Bidirectional**: 13.8 KB minified (unchanged)
- **QuikDown Editor**: 68.0 KB minified (increased from 37.8 KB due to enhanced copy functionality, includes MathJax/Leaflet loaders)
- **CSS Themes**: Light 1.9 KB, Dark 2.6 KB minified

### 🧹 Code Quality
- **Dead code removal**: Removed ~350 lines of unused code from editor modules
- **Console.log cleanup**: Removed 16 debug console.log statements
- **Deprecated function removal**: Removed unused `ensureMathJaxAndTypeset` method
- **Test coverage adjusted**: Updated thresholds to match post-cleanup coverage levels
- **Backward compatibility**: Maintained support for `katex` fence blocks (internally uses MathJax)

### 📚 Documentation Updates
- **Headless mode guide**: Added documentation for programmatic usage without UI
- **Minimal UI examples**: Shows how to create custom toolbar experiences
- **Updated fence types**: Added GeoJSON and STL to supported fence types list
- **API documentation**: Added new methods and options

## v1.1.0

### 💥 Breaking Changes

#### Fence Plugin API Redesign
- **Object format required**: Fence plugins must now use object format with `render` function (breaking change from v1.0.x)
- **Bidirectional support**: Added optional `reverse` handler for HTML-to-markdown conversion
- **Data attributes**: Automatic data-qd-* attributes for roundtrip conversion
- **Better TypeScript**: Clean interface definition with FencePlugin type

**Migration:** Fence plugins changed from plain functions to objects with a `render` method and an optional `reverse` method for bidirectional support. See `docs/plugin-guide.md` for the current API.

### 🎯 New Features

#### Bidirectional Fence Plugins
- **Reverse handlers**: Custom fence plugins can now convert HTML back to markdown
- **Perfect roundtrips**: Maintain custom content through edit cycles
- **Fallback support**: Automatic data-qd-source preservation when no reverse handler
- **Plugin ecosystem ready**: Enables rich bidirectional plugins for mermaid, math, etc.

#### Editor Enhancements
- **Remove HR button**: New toolbar button to remove horizontal rules from markdown
- **API method**: `removeHR()` method to programmatically remove all horizontal rules
- **Configurable display**: `showRemoveHR` option (default: false) to show/hide button
- **LLM-friendly**: Helps clean up markdown from AI-generated content

### 📦 Bundle Sizes
- **QuikDown Core**: 9.0 KB minified (from 9.1 KB in v1.0.6)
- **QuikDown Bidirectional**: 13.8 KB minified
- **QuikDown Editor**: 37.8 KB minified
- **CSS Themes**: Light 1.9 KB, Dark 2.6 KB minified

### 🔬 Experimental Features

#### Lexer/Grammar-Based Parser Achievement
- **100% Test Parity**: The experimental trie-based lexer parser in `dev/lex/` now passes all 20 core tests
- **Compact Implementation**: Achieved 9.9KB minified size using a compiled trie/DFA structure
- **Grammar-Driven Architecture**: Formal EBNF grammar compiled to efficient state machine
- **Future Foundation**: Provides basis for future extensibility and custom grammar rules

### 🐛 Bug Fixes

#### Horizontal Rule Parsing
- **Fixed HR with trailing spaces**: HR pattern now accepts trailing whitespace (e.g., `---  `)
- **Prevents editor jumping**: Fixes cursor jumping when typing `---` in the editor
- **More forgiving**: Matches common user input patterns

#### HTML-to-Markdown Roundtrip Conversion
- **Fixed missing `<p>` tags**: Paragraphs following headings were missing opening `<p>` tags, causing invalid HTML
- **Preserved blank lines**: Fixed issue where blank lines between paragraphs and headings were lost during roundtrip conversion
- **Improved paragraph handling**: Added proper detection of trailing whitespace lines within paragraphs to maintain formatting intent
- **Perfect roundtrip fidelity**: The bidirectional module now maintains exact markdown formatting through HTML and back

### 🔧 QuikdownEditor Improvements

#### Performance and Responsiveness
- **Reduced debounce delay**: Changed default from 100ms to 20ms for much snappier editor response
- **Configurable debounce**: Added `setDebounceDelay()` and `getDebounceDelay()` API methods
- **Zero-delay option**: Support for instant updates with `debounceDelay: 0`

#### Styling Flexibility
- **Inline styles support**: Added `inline_styles` option pass-through to quikdown_bd
- **Parent div styling**: Enables CSS cascade from parent containers when using class-based styles
- **Choice of styling**: Users can now choose between CSS classes (default) or inline styles

### 🧪 Testing & Quality Improvements

#### Comprehensive Test Coverage Boost
- **QuikDown Core**: Achieved **100% line coverage**, 99.26% statement coverage, 99.42% branch coverage
- **QuikDown Editor**: Improved from 47% to **62% statement coverage**, 75.8% function coverage
- **Test Suite**: 512 total tests (507 passing, 5 skipped due to jsdom limitations)
- **Added 38 new editor tests**: Covering toolbar actions, plugin loading, advanced features, and edge cases

#### Coverage Achievements
- **Core module (quikdown.esm.js)**: 
  - Lines: 100% ✅
  - Statements: 99.26% ✅
  - Branches: 99.42% ✅
  - Functions: 97.36% ✅
- **Bidirectional module (quikdown_bd.esm.js)**:
  - Lines: 94.35%
  - Statements: 93.82%
  - Functions: 89.58%
- **Editor module (quikdown_edit.esm.js)**:
  - Lines: 63.17% (up from 48.23%)
  - Statements: 61.98% (up from 47.46%)
  - Functions: 75.8% (up from 62.9%)

#### Testing Infrastructure
- **Dynamic Version Testing**: Version tests now dynamically check against `package.json` instead of hardcoded values
- **Automated compatibility**: Tests automatically work with any version number without manual updates
- **Fence plugin test migration**: All tests updated to use new v1.1.0 object format
- **Bidirectional coverage**: Added tests for fence plugins with and without reverse handlers

## v1.0.5

### 🚀 New: Quikdown Editor

#### Drop-in Markdown Editor Control
- **New `QuikdownEditor` class**: Complete markdown editor that can be embedded in any webpage
- **Three view modes**: Source-only, Split view, and Preview-only modes
- **Bidirectional editing**: Edit markdown or preview and see changes sync in real-time
- **Plugin support**: Built-in integration with Highlight.js and Mermaid
- **Theme support**: Light, dark, and auto themes that follow system preferences
- **Keyboard shortcuts**: Quick mode switching with Ctrl/Cmd+1/2/3
- **Toolbar actions**: Copy markdown or HTML to clipboard with one click
- **Mobile responsive**: Automatically adapts layout for mobile devices
- **Bundle size**: 35.8KB minified (includes embedded quikdown_bd and fence plugins)

#### Editor API
- Simple constructor: `new QuikdownEditor(container, options)`
- Methods: `setMarkdown()`, `getMarkdown()`, `getHTML()`, `setMode()`, `setLazyLinefeeds()`, `destroy()`
- Properties: `markdown`, `html`, `mode`
- Callbacks: `onChange`, `onModeChange`
- **Custom fence plugins**: Support for custom fence renderers via `customFences` option
- Full documentation in `docs/quikdown-editor.md`

#### Built-in Lazy-Loading Fence Plugins
- **SVG**: Inline SVG rendering with validation and XSS protection
- **HTML**: Safe HTML rendering with DOMPurify (auto-loaded from CDN)
- **Math/KaTeX**: Mathematical equations with KaTeX (auto-loaded from CDN)
- **CSV/PSV/TSV**: Data tables with smart parsing and bidirectional editing support
- **JSON**: Syntax-highlighted JSON with validation
- **Mermaid**: Diagram rendering (when plugin enabled)
- **Custom fences**: Support for user-defined fence handlers with fallback behavior
- All fence types properly preserve content during bidirectional editing with `data-qd-source` attributes

#### Editor Examples
- **Full-featured demo**: `examples/qde/index.html`
- **CDN usage example**: `examples/quikdown-editor-cdn.html`
- **Simple 5-line setup**: `examples/quikdown-editor-simple.html`
- Multiple integration examples in documentation

#### Testing & Quality Improvements
- **Comprehensive test suite**: Added 51 tests for QuikdownEditor with 65% line coverage, 75% function coverage
- **Fixed ESM imports**: Added CommonJS exports to support Jest testing of ESM builds
- **CI/CD ready**: All tests pass with no console errors, Playwright tests properly excluded from Jest
- **Coverage thresholds**: Set realistic targets (60% statements, 70% functions) for editor module

### 🎉 Major Architecture Refactor

#### Complete Bidirectional Module Refactoring
- **Successfully refactored `quikdown_bd`** to import and extend core `quikdown` module
- **Eliminated ~800 lines of duplicate code** by using core module as base
- **Core `quikdown` module** now includes `bidirectional` option to emit `data-qd` attributes
- **`quikdown_bd` module** simplified to ~300 lines (from ~1100 lines)
- Maintains 100% backward compatibility with existing API

### 📊 Test Coverage Achievements
- **Achieved 98%+ overall test coverage**
- **`quikdown.esm.js`**: 100% line coverage, 99.4% branch coverage
- **`quikdown_bd.esm.js`**: 97.75% line coverage, 89.36% function coverage
- **`quikdown_edit.esm.js`**: 64.88% line coverage, 75.42% function coverage
- **467 total tests** all passing (including comprehensive editor and fence plugin tests)
- Added comprehensive test suites for:
  - Bidirectional conversion round-trips
  - Edge cases and malformed inputs
  - URL sanitization with various protocols
  - Fence plugin behaviors with custom renderers
  - Table alignment with inline styles
  - Nested list structures
  - Task list checkbox states
  - Empty and null inputs
  - DOM element conversions
  - QuikdownEditor build verification (14 tests)

### 🔧 Build System Improvements
- **Fixed CSS regeneration issue**: CSS files now use version number instead of timestamp
  - Prevents CSS files from appearing modified on every build
  - CSS only regenerates when version changes
- **Fixed Jest testing**: Excluded Playwright tests from Jest runs to prevent CI failures
- **Bundle sizes** (v1.0.5):
  - Quikdown Core: 8.7 KB minified
  - Quikdown BD: 13 KB minified (includes core)
  - Quikdown Editor: 36 KB minified (includes quikdown_bd and fence plugins)

### 🎯 New Features

#### NPM Discoverability
- **Added comprehensive keywords** to package.json for better NPM search visibility
- Keywords cover: markdown parsing, chat/LLM use cases, bidirectional editing, and more

#### Lazy Linefeeds Support
- **Added `lazy_linefeeds` option** for chat/LLM applications
- When enabled, single newlines (`\n`) automatically become `<br>` tags
- Perfect for chat interfaces where users expect Enter to create a new line
- Preserves double newlines for paragraph breaks
- Code blocks and lists maintain proper formatting
- Example: `quikdown('Line 1\nLine 2', { lazy_linefeeds: true })` outputs `<p>Line 1<br>Line 2</p>`

### 📚 Documentation Updates

#### API Documentation
- Added `bidirectional` option to core quikdown API reference
- Added `lazy_linefeeds` option documentation with examples
- Added `allow_unsafe_urls` option documentation
- Clarified that `quikdown_bd` automatically sets `bidirectional: true`
- Updated TypeScript definitions with new options
- Updated examples to reflect new architecture

#### Bidirectional Documentation
- Explained new `bidirectional` option in core module
- Clarified differences between `quikdown` and `quikdown_bd`
- Updated usage examples

### 🐛 Bug Fixes

#### Table Alignment Fix
- **Fixed table alignment in CSS class mode**: Table column alignment (left, center, right) now works correctly in both CSS class and inline styles modes
- Previously, alignment only worked with `inline_styles: true` option
- Now applies alignment as inline style attribute even when using CSS classes
- Eliminated duplicate `text-align` properties in inline styles mode
- Tables with `:---|:---:|---:` alignment markers now render correctly in all cells

### 🛠️ Technical Improvements
- **Module imports**: Converted all tests from CommonJS to ESM imports
- **Dead code elimination**: Removed unreachable code paths identified through coverage analysis
- **Logic simplification**: Fixed redundant conditions in strong/em/del element processing
- **Istanbul pragmas**: Added appropriate coverage pragmas for defensive code and build artifacts
- **Performance**: Maintained same performance characteristics despite architectural changes

### 🧹 Code Organization
- Moved experimental lexer files from `src/exp-lexer/` to `dev/exp-lexer/`
- Kept `src/` directory for production code only
- Added file size reporting tool (`tools/printSizes.cjs`)
- Updated bidir-fixes.md documentation with completion status
- Reorganized examples index page with clear sections for each module
- Added individual size badges for all three modules in README

## v1.0.4

### 🎉 Major Feature: Bidirectional Conversion Support

#### New `quikdown_bd` Module
- **HTML to Markdown conversion**: Convert HTML back to Markdown with high fidelity
- **Round-trip preservation**: Maintains original markdown formatting through conversion cycles
- **Smart source tracking**: Uses `data-qd` attributes to preserve original markdown syntax
- **DOM-based conversion**: Walks the DOM tree for accurate HTML-to-Markdown transformation
- **Bundle size**: 12.5KB minified (compared to 8.5KB for core quikdown)

#### Bidirectional API
- `quikdown_bd(markdown, options)` - Markdown to HTML with source tracking
- `quikdown_bd.toMarkdown(htmlOrElement)` - Convert HTML or DOM element back to Markdown
- `quikdown_bd.configure(options)` - Create configured bidirectional parser
- `quikdown_bd.version` - Version string (synced with core)

#### Use Cases
- **WYSIWYG Editors**: Build rich-text editors that store content as Markdown
- **Live Preview**: Edit in either Markdown or rendered view with real-time sync
- **Content Migration**: Convert existing HTML content to Markdown
- **Collaborative Editing**: Enable rich-text editing while maintaining Markdown storage

### 📦 Package Improvements

#### Module Exports
- Added `exports` field in package.json for clean imports: `import quikdown from 'quikdown'` (core) and `import quikdown_bd from 'quikdown/bd'` (bidirectional)
- Multiple format support: ESM, UMD, CommonJS for both modules
- TypeScript definitions for both core and bidirectional modules

#### Build System
- Integrated `quikdown_bd` into Rollup build pipeline
- Generates all format variants (ESM, UMD, CJS, minified)
- Source maps for all production builds
- Version injection at build time for both modules

### 📚 Documentation

#### New Documentation
- **Framework Integration Guide** (`docs/framework-integration.md`)
  - React (hooks, components, Next.js)
  - Vue (Composition API, Options API, Nuxt)
  - Svelte (stores, reactive statements)
  - Angular (components, services, pipes)
  - Complete examples with bidirectional support
- **Bidirectional Documentation** (`docs/quikdown-bidirectional.md`)
  - Comprehensive guide for HTML-to-Markdown conversion
  - API reference and examples
  - Limitations and best practices

#### Documentation Updates
- Updated README with bidirectional module information
- Added clear distinction between `quikdown` and `quikdown_bd` modules
- Added module comparison table in API reference
- Updated all version references to 1.0.4

### 🧪 Testing

#### Test Suite Expansion
- Added 35 new tests for bidirectional functionality
- Integrated jsdom for DOM-based testing in Node.js
- Fixed TextEncoder/TextDecoder compatibility for Node.js 18+
- Suppressed punycode deprecation warnings from jsdom
- All 144 tests passing (109 core + 35 bidirectional)

#### Test Coverage
- Core quikdown: 99.58% statement coverage
- 100% line coverage maintained
- 92.3% branch coverage

### 🎨 Examples

#### New Examples
- **Bidirectional Editor** (`examples/quikdown-bd-editor.html`)
  - Full-featured WYSIWYG markdown editor
  - Real-time bidirectional sync
  - Mermaid diagram support
  - Theme toggling
- **Bidirectional Basic** (`examples/quikdown-bd-basic.html`)
  - Simple demonstration of round-trip conversion
  - Side-by-side Markdown, HTML, and rendered views
  - Test suite integration

#### Example Updates
- All examples now use consistent favicon (`favicon.svg`)
- Updated script paths to use distribution files
- Added bidirectional demos to examples index

### 🐛 Bug Fixes
- Fixed mermaid diagram rendering in bidirectional mode
- Fixed checkbox state preservation in task lists
- Fixed scrolling issues in example editors
- Fixed CSS layout for multi-panel editors

### 🔧 Technical Details

#### Bidirectional Implementation
- Standalone module (doesn't import core quikdown)
- Feature parity with core parser
- DOM walking algorithm for HTML parsing
- Preserves markdown source indicators through `data-qd` attributes
- Handles nested structures and special cases

#### Bundle Sizes
- `quikdown.min.js`: 8.5KB (core parser)
- `quikdown_bd.min.js`: 12.5KB (bidirectional)
- Both maintain zero dependencies

### 🚀 Migration Guide

#### Upgrading from 1.0.3
- No breaking changes for existing `quikdown` usage
- To add bidirectional support: import `quikdown/bd` instead of `quikdown`, then call `quikdown_bd.toMarkdown(html)` to convert HTML back to markdown
- Browser: load `dist/quikdown_bd.umd.min.js` via CDN (unpkg or jsdelivr)

### 📝 Notes
- The `toMarkdown()` method is only available in `quikdown_bd`, not in regular `quikdown`
- Bidirectional conversion requires a DOM environment (use jsdom in Node.js)
- Round-trip conversion may normalize some markdown formatting
- Mermaid diagrams are preserved but not editable in rendered view

## v1.0.3

### Major Size Optimizations
- **Achieved 24% size reduction**: Bundle now ~7.0KB (down from 9.2KB)
  - Implemented minifier-aware optimizations across dev2-dev4 phases
  - Module-level constant hoisting (QUIKDOWN_STYLES, CLASS_PREFIX, PLACEHOLDER_CB, ESC_MAP)
  - Optimized placeholder strings (shorter internal markers vs verbose delimiters)
  - CSS string optimization (removed spaces after colons)
  - Build-time version injection instead of runtime imports
  - Shorter variable names in critical paths
  - Eliminated duplicate getAttr functions

### Experimental Lexer Implementation
- Developed alternative state-machine based parser (`quikdown-lex`)
  - Available as separate build: `npm run build:lex`
  - 100% test compatibility with regex implementation
  - ~7.9KB minified (0.9KB larger than regex version)
  - 4-8% slower but more maintainable architecture
  - Better suited for future features like streaming or AST generation
  - Comprehensive documentation in `docs/lexer-implementation.md`

### Build System Improvements
- Fixed sourcemap warnings in Rollup configuration
- Separated lexer build from main distribution
- Added performance benchmarking: `npm run test:perf`
- Test coverage now properly tracks dist files (99.56% coverage)

### Developer Experience
- Added TypeScript definitions (`dist/quikdown.d.ts`)
  - Full type safety for options and return values
  - Comprehensive JSDoc comments
  - Compatible with all modern IDEs
- Created performance benchmark suite
  - Compares regex vs lexer implementations
  - Tests both small (400 char) and large (22KB) documents
  - Memory usage tracking capabilities

### Code Quality
- Eliminated style duplication between main function and `emitStyles()`
- Improved code organization with pattern arrays
- Fixed test configuration to measure dist files instead of src
- Maintained high test coverage (99.56% statements, 92.12% branches)

### CSS Theme System Improvements
- **Container-based theme scoping**: Themes now use parent-child selectors
  - Light theme: `.quikdown-light .quikdown-h1 { ... }`
  - Dark theme: `.quikdown-dark .quikdown-h1 { ... }`
  - Allows multiple themes on the same page without conflicts
- **Explicit color properties for robustness**: Both themes now specify text colors
  - Light theme explicitly sets `color: #333` for all text elements
  - Dark theme sets `color: #e0e0e0` for light text on dark backgrounds
  - Prevents inheritance issues when deployed on pages with custom styles
- **CSS generation from emitStyles()**: All theme CSS generated directly from JS
  - `npm run build:css` generates theme files from `emitStyles('quikdown-', 'light/dark')`
  - `npm run minify:css` creates production-ready minified versions
  - Single source of truth for styles in JavaScript
- **Auto dark mode support**: Dark CSS includes media query for system preferences
  - `.quikdown-auto` class automatically applies dark theme when `prefers-color-scheme: dark`
- **Theme file organization**:
  - `dist/quikdown.light.css` - Light theme (3.2KB)
  - `dist/quikdown.dark.css` - Dark theme with auto mode (4.3KB)
  - Minified versions: 1.9KB and 2.6KB respectively

### Documentation
- Added comprehensive lexer implementation guide
- Updated todo.md with current progress
- Added experimental feature note to README
- Created detailed architecture documentation
- CSS theme generation tools in `tools/generateThemeCSS.js`

## v1.0.2 

### Bug Fixes
- Fixed critical tilde-fence regex bug that was matching fence markers in the middle of text
  - Now requires fence markers to be at the start of lines
  - Properly handles text like headings with tilde characters without creating empty code blocks

### Improvements
- Simplified theme styles for minimal footprint
- Updated multi-theme demo with better contrast
  - Fixed dark mode text visibility issues
  - Improved light theme code block contrast
  - Enhanced table header readability in both themes

### Documentation
- Removed hardcoded file size references from README
- Renamed main demo from `live-demo.html` to `quikdown-live.html`
- Added quikdown icon/favicon to all example pages
- Updated todo.md with current feature set

## v1.0.1

### Bug Fixes
- Fixed README demo URL
- Version sync updates across all distribution files

### Improvements
- Minor performance optimizations
- Test coverage improvements
- Documentation updates

### Build
- Prepared CI/CD for automated releases

## v1.0.0 

### Initial Release
- Core markdown parser with CommonMark subset support
- Built-in XSS protection with HTML escaping
- URL sanitization for links and images
- Support for both backtick and tilde fence markers
- Flexible table parsing (with/without leading pipes)
- Task list support with checkboxes
- Autolink detection for bare URLs
- Fence plugin system for custom code block rendering
- Inline styles or CSS class output modes
- Zero dependencies
- Under 10KB minified
- 99%+ test coverage
- Works in browser and Node.js environments

### Supported Markdown Features
- Headings (H1-H6) with optional trailing #'s
- Bold, italic, strikethrough formatting
- Inline code and fenced code blocks
- Links and images with URL sanitization
- Tables with alignment support
- Ordered and unordered lists
- Nested lists
- Task lists with checkboxes
- Blockquotes
- Horizontal rules
- Line breaks (two spaces)
- Paragraphs

### Security Features
- HTML entity escaping by default
- URL sanitization blocking javascript:, vbscript:, data: protocols
- Exception for data:image/* for embedded images
- External links get rel="noopener noreferrer"
- Optional allow_unsafe_urls flag for trusted content

### API
- `quikdown(markdown, options)` - Main parser function
- `quikdown.emitStyles()` - Generate CSS for quikdown classes
- `quikdown.configure(options)` - Create configured parser
- `quikdown.version` - Version string