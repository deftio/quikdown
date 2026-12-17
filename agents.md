# agents.md - AI Agent Guide for quikdown

This file helps AI coding agents (Claude, Copilot, Cursor, etc.) work effectively with the quikdown codebase.

## What is quikdown?

quikdown is a lightweight, zero-dependency markdown-to-HTML parser with built-in XSS protection and an extensible fence plugin system. It runs in both browser and Node.js environments. The project also includes a bidirectional converter (HTML back to markdown), a full-featured drop-in editor component (with headless mode), and structured output modules (AST, JSON, YAML).

- **Repository:** https://github.com/deftio/quikdown
- **License:** BSD-2-Clause
- **Version:** 1.2.22
- **Language:** JavaScript (ES modules, UMD, CommonJS)
- **TypeScript:** Definitions included in `dist/*.d.ts`
- **Test framework:** Jest (unit) + Playwright (e2e)
- **Build tool:** Rollup
- **Zero runtime dependencies** for all core modules

## Project Structure

```
quikdown/
├── src/                              # Source files
│   ├── quikdown.js                  # Core parser (~1600 lines)
│   ├── quikdown_bd.js               # Bidirectional conversion (MD ↔ HTML)
│   ├── quikdown_edit.js             # Editor component (~3800 lines)
│   ├── quikdown_edit_format.js      # Formatting transforms on markdown text (pure functions)
│   ├── quikdown_edit_standalone.js  # Standalone editor (bundles all fence libs)
│   ├── quikdown_edit_copy.js        # Rich clipboard / copyRendered() (~1600 lines)
│   ├── quikdown_ast.js              # AST parser
│   ├── quikdown_json.js             # AST to JSON
│   ├── quikdown_yaml.js             # AST to YAML
│   ├── quikdown_ast_html.js         # AST to HTML renderer
│   ├── quikdown_mcp.js              # MCP server (Model Context Protocol)
│   ├── quikdown_classify.js         # Line classification utilities
│   ├── quikdown_version.js          # Version constant
│   ├── basemap_loader.js            # GeoJSON basemap loader for Leaflet
│   ├── leaflet_marker_icons.js      # Leaflet marker icon data URIs
│   ├── mathjax_bundle.js            # MathJax standalone bundle
│   └── mathjax_config.js            # MathJax configuration
├── dist/                             # Build output (ESM, UMD, CJS, d.ts, CSS)
├── tests/                            # 50 test files (41 Jest + 9 Playwright)
├── examples/                         # 20+ working HTML examples + sample .md files
├── docs/                             # Detailed documentation (16 markdown files)
├── pages/                            # Static site templates and generated pages
├── tools/                            # Build scripts (version, CSS, badges, site)
├── bin/                              # CLI entry points
│   └── quikdown-mcp                 # MCP server CLI (stdio JSON-RPC)
├── rollup.config.js                 # Rollup build configuration
├── playwright.config.cjs            # Playwright e2e test config
├── package.json                     # Package metadata and scripts
└── README.md                        # Project readme
```

## Key Commands

```bash
# Build
npm run build              # Full build pipeline (version, CSS, Rollup, site, badges)
npm run build:standalone   # Build standalone editor bundle
npm run build:all          # Build everything including standalone

# Test
npm test                   # All tests with coverage (no standalone build)
npm run test:e2e           # Playwright e2e (general)
npm run test:standalone:e2e  # Standalone bundle smoke (release gate)

# Release / verify
npm run verify:package     # Core dist + exports (+ npm pack in --release mode)
npm run verify:release     # Release gate: verify:package --release + standalone checks
npm run build:airgap       # quikdown-airgap-vX.Y.Z.zip (after build:all)

# Other
npm run serve              # Dev server on port 6811
npm run docs:api           # Generate JSDoc API docs
npm run buildSite          # Build site pages from templates
npm run minifyCSS          # Minify CSS theme files
npm run lint               # Run ESLint (includes security plugin)
```

## Architecture Overview

### Parser: Four-Phase Pipeline

The core parser (`src/quikdown.js`) processes markdown in four phases:

1. **Phase 1 - Extract & Protect:** Scan for fenced code blocks (``` / ~~~) and inline code spans. Replace with placeholders (`§CB§`, `§IC§`) to prevent markdown processing inside code. With `display_math`, `$$` blocks become `§CB§` blocks with lang `math`; with `inline_math`, `\$` becomes a `§BE§` escape and `$…$` spans `§MA§` placeholders, restored as math spans at the end (or as source text inside indented code and attributes).

2. **Phase 2 - HTML Escaping:** Escape `&`, `<`, `>`, `"`, `'` to prevent XSS. Skipped when `allow_unsafe_html` is true. An optional sub-phase handles safe HTML whitelisting.

3. **Phase 3 - Block Scanning + Inline Formatting:**
   - Tables (pipe-based line walker)
   - Headings, HR, blockquotes (per-line scanner)
   - Lists (ordered, unordered, task lists)
   - Inline formatting: images, links, autolinks, bold, italic, strikethrough
   - Line breaks and paragraph wrapping
   - Cleanup (remove accidental `<p>` around block elements)

4. **Phase 4 - Code Restoration:** Replace placeholders with rendered HTML. Apply `fence_plugin.render()` if provided. Fall back to `<pre><code>` for default rendering.

### Modules

| Module | Source | Import Path | Purpose |
|--------|--------|-------------|---------|
| Core parser | `src/quikdown.js` | `quikdown` | Markdown to HTML |
| Bidirectional | `src/quikdown_bd.js` | `quikdown/bd` | HTML ↔ Markdown roundtrip |
| Editor | `src/quikdown_edit.js` | `quikdown/edit` | Drop-in editor component |
| Editor standalone | `src/quikdown_edit_standalone.js` | `quikdown/edit-standalone` (ESM and UMD only) | Editor + all fence libs bundled |
| Editor formatting | `src/quikdown_edit_format.js` | (internal; exposed as `QuikdownEditor` statics) | Bold, italic, headings, lists etc. as transforms on markdown text |
| Editor copy | `src/quikdown_edit_copy.js` | (internal) | Rich clipboard for copyRendered() |
| AST | `src/quikdown_ast.js` | `quikdown/ast` | Markdown to AST |
| JSON | `src/quikdown_json.js` | `quikdown/json` | Markdown to JSON |
| YAML | `src/quikdown_yaml.js` | `quikdown/yaml` | Markdown to YAML |
| AST to HTML | `src/quikdown_ast_html.js` | `quikdown/ast-html` | Render AST to HTML |
| MCP server | `src/quikdown_mcp.js` | `quikdown/mcp` | Model Context Protocol server (JSON-RPC 2.0) |

### Build Outputs

Each module is built as ESM (`.esm.js`, `.esm.min.js`), UMD (`.umd.js`, `.umd.min.js`), CommonJS (`.cjs`), and TypeScript definitions (`.d.ts`). Source maps are included for minified files.

The standalone editor build uses a separate Rollup config (`rollup.config.standalone.js`) with `inlineDynamicImports: true` to bundle all fence libraries into a single file.

## Core Parser API

### quikdown(markdown, options?)

```javascript
import quikdown from 'quikdown';
const html = quikdown('# Hello **world**');
```

**Options:**
- `fence_plugin` (FencePlugin) - Custom code block renderer
- `inline_styles` (boolean, default: false) - Embed CSS directly in elements
- `lazy_linefeeds` (boolean, default: false) - Single `\n` becomes `<br>`
- `bidirectional` (boolean, default: false) - Add `data-qd` attributes for roundtrip
- `allow_unsafe_html` (boolean | Record | string[], default: false) - HTML passthrough control
- `allow_unsafe_urls` (boolean, default: false) - Allow javascript:, vbscript:, data: URIs
- `heading_ids` (boolean, default: false) - Add `id` attributes to headings based on their text content
- `reference_links` (boolean, default: false) - Enable reference-style links `[text][id]` with definitions `[id]: url`
- `footnotes` (boolean, default: false) - Enable footnotes `[^id]` with definitions `[^id]: text`
- `inline_math` (boolean, default: false) - `$TeX$` becomes `<span class="quikdown-math">\(TeX\)</span>`. Prices ("$5 and $10") and mid-sentence `$$…$$` stay text; `\$` is a literal dollar. Not looked for in code, link destinations, URLs or HTML tags
- `display_math` (boolean, default: false) - a `$$` block (own lines, or `$$TeX$$` alone on a line) becomes a fenced block with lang `math`; `fence_plugin.render` gets `(tex, 'math', { fence: '$$' })`; with either math option `\$` is a literal dollar
- `decode_entities` (boolean, default: true) - Show character references such as `&copy;` as the character

**Static methods:**
- `quikdown.emitStyles(prefix?, theme?)` - Generate CSS string ('light' or 'dark' theme)
- `quikdown.configure(options)` - Return pre-configured parser function
- `quikdown.version` - Version string

## Fence Plugin System

### Core Parser Plugins

```javascript
const html = quikdown(md, {
  fence_plugin: {
    render: (code, language) => {
      if (language === 'mermaid') return `<div class="mermaid">${code}</div>`;
      // Return undefined for default <pre><code> rendering
    },
    reverse: (element) => {
      // Optional: for bidirectional roundtrip
      if (element.classList.contains('mermaid'))
        return { fence: '```', lang: 'mermaid', content: element.textContent };
      return null;
    }
  }
});
```

### Editor Fence Handling

The editor has three mechanisms for fence rendering:

**1. preloadFences** - Load fence libraries at construction time:
```javascript
new QuikdownEditor('#e', { preloadFences: 'all' });                    // All libraries
new QuikdownEditor('#e', { preloadFences: ['mermaid', 'highlightjs'] }); // Specific
new QuikdownEditor('#e', { preloadFences: null });                     // Lazy (default)
```

Recognized names: `'highlightjs'`, `'mermaid'`, `'math'`, `'geojson'`, `'stl'`, `'abc'` / `'music'`, `'vega'`.

**2. customFences** - User-defined renderers (checked before built-ins):
```javascript
new QuikdownEditor('#e', {
  customFences: {
    'plantuml': (code, lang) => `<img src="http://plantuml.com/svg/${encode(code)}">`,
    'chart': (code, lang) => renderChart(JSON.parse(code))
  }
});
```
Handlers are called as `(code, lang, info)`. `lang` is the first word of the fence info string and `info` the whole string (```` ```chart #q1 ```` → `"chart"`, `"chart #q1"`). Built-ins also use the first word; the arguments are ignored and kept verbatim in `data-qd-lang`. `allowFenceArguments: false` uses the whole string instead.

**3. enableComplexFences** - Master toggle for all built-in fence rendering (default: true).

**Built-in fence types:**

| Fence | Library | Auto-Loaded |
|-------|---------|-------------|
| Programming languages | Highlight.js | Yes (from CDN) |
| `mermaid` | Mermaid | Yes |
| `math`, `katex`, `tex`, `latex` | MathJax v3 | Yes |
| `geojson` | Leaflet | Yes |
| `stl` | Three.js | Yes |
| `abc`, `music` | ABCJS | Yes |
| `vega`, `vega-lite`, `vegalite` | Vega + Vega-Lite + Vega-Embed | Yes |

**Authoring:** See `docs/fences.md` for verbose per-fence examples (ABC notation, Vega-Lite specs, GeoJSON, etc.).
| `csv`, `psv`, `tsv` | Built-in | N/A |
| `svg` | Built-in | N/A |
| `html` | DOMPurify | Yes |
| `json`, `json5` | Built-in / Highlight.js | Optional |

## Editor Component

### Build Variants

| Variant | Minified | Gzipped | Use Case |
|---------|----------|---------|----------|
| Regular (`quikdown_edit.*`) | ~141 KB | ~40 KB | Standard use. Fence libs lazy-loaded from CDN. |
| Standalone (`quikdown_edit_standalone.*`) | ~10.2 MB | ~2.9 MB | Offline / Tauri / PWA. All fence libs pre-bundled. |

The core parser is ~22 KB minified (~9 KB gzipped) and `quikdown_bd` ~30 KB (~11 KB gzipped). `npm run sizes` prints every bundle.

The standalone bundles Highlight.js (12 languages), Mermaid, DOMPurify, Leaflet, Three.js, ABCJS, Vega, Vega-Lite, Vega-Embed, and MathJax. Both variants have the identical API.

### Editor Setup

```javascript
import QuikdownEditor from 'quikdown/edit';

// With toolbar and options
const editor = new QuikdownEditor('#container', {
  mode: 'split',
  theme: 'auto',
  showToolbar: true,
  showUndoRedo: true,
  plugins: { highlightjs: true, mermaid: true },
  onChange: (md, html) => save(md)
});

// Headless (no built-in UI)
const editor = new QuikdownEditor('#container', {
  showToolbar: false,
  onChange: (md, html, meta) => myCustomPreview.innerHTML = html
});
// Control programmatically: editor.setMode(), editor.undo(), editor.format('bold'), etc.
// Every toolbar button and shortcut has a public method; see docs/quikdown-editor.md

// Standalone (offline), from npm or from the file
import QuikdownEditor from 'quikdown/edit-standalone';
const editor = new QuikdownEditor('#container', { mode: 'split' });
// Fence libraries are in the bundle, so no network calls are made
```

### Editor Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `mode` | string | `'split'` | `'source'`, `'split'`, `'preview'` |
| `theme` | string | `'auto'` | `'light'`, `'dark'`, `'auto'` |
| `showToolbar` | boolean | `true` | Show/hide toolbar (false = headless) |
| `showRemoveHR` | boolean | `false` | Show "Remove HR" button |
| `showLazyLinefeeds` | boolean | `false` | Show "Fix Linefeeds" button |
| `showUndoRedo` | boolean | `false` | Show undo/redo buttons |
| `showAllowUnsafeHTML` | boolean | `false` | Show HTML mode toggle |
| `initialContent` | string | `''` | Initial markdown |
| `placeholder` | string | `'Start typing markdown...'` | Textarea placeholder |
| `lazy_linefeeds` | boolean | `false` | Single `\n` becomes `<br>` |
| `inline_styles` | boolean | `false` | Inline CSS vs class names |
| `allowUnsafeHTML` | boolean\|'limited' | `false` | HTML passthrough |
| `reference_links` | boolean | `false` | Enable reference-style links `[text][id]` |
| `footnotes` | boolean | `false` | Enable footnotes `[^id]` |
| `inline_math` | boolean | `false` | Inline `$…$` math, typeset with MathJax |
| `display_math` | boolean | `false` | `$$` display math blocks, typeset with MathJax; line breaks kept |
| `debounceDelay` | number | `20` | Preview update delay (ms) |
| `undoStackSize` | number | `100` | Max undo states |
| `enableComplexFences` | boolean | `true` | Built-in fence rendering |
| `preloadFences` | various | `null` | Preload fence libraries |
| `customFences` | object | `{}` | Custom fence handlers `(code, lang, info)` |
| `allowFenceArguments` | boolean | `true` | First word of the info string picks the renderer |
| `plugins` | object | `{}` | Legacy: `{ highlightjs, mermaid }` |
| `lineNumbers` | boolean | `false` | Line numbers beside the source pane |
| `shortcuts` | boolean | `true` | Keyboard shortcuts; they act only on the editor that has focus |
| `mount` | string | `'replace'` | `'replace'` takes over the container, `'append'` adds the editor as a child |
| `syncScroll` | boolean | `false` | Keep both panes at the same relative scroll position in split mode |
| `allowExternalFetch` | boolean | `true` (`false` in standalone) | Allow fence renderers to fetch external resources |
| `resolveImageSrc` | function | `null` | `(src, { alt, title }) => string`; rewrites image URLs for display only |
| `assetBase` | string | `null` | Standalone build: directory URL for its basemap files |
| `onChange` | function | `null` | `(markdown, html, meta) => void`; `meta.source` is `'user'`, `'api'`, `'format'`, `'edit'`, `'undo'` or `'redo'` |
| `onModeChange` | function | `null` | `(mode) => void` |
| `onRender` | function | `null` | `(previewElement) => void`, after every preview render |
| `onSelectionChange` | function | `null` | `({ start, end, text, pane, format }) => void` |
| `onLinkClick` | function | `null` | `(href, event) => void \| true`; return `true` to let the browser follow the link |

### Editor Methods

**Content:** `getMarkdown()`, `setMarkdown(md, { history?: 'keep'|'reset'|'push', source? })`, `getHTML()`, `flush()`, `.markdown` (getter/setter), `.html` (getter)

**View:** `setMode(mode)`, `getMode()`, `.mode` (getter), `setSplitPane(pane)`, `getSplitPane()`, `setLineNumbers(bool)`, `getLineNumbers()`, `setTheme(theme)`, `getTheme()`, `setLazyLinefeeds(bool)`, `getLazyLinefeeds()`, `setFootnotes(bool)`, `getFootnotes()`, `setReferenceLinks(bool)`, `getReferenceLinks()`, `setInlineMath(bool)`, `getInlineMath()`, `setDisplayMath(bool)`, `getDisplayMath()`, `setDebounceDelay(ms)`, `getDebounceDelay()`, `setAllowUnsafeHTML(mode)`, `getAllowUnsafeHTML()`, `cycleAllowUnsafeHTML()`

The rendering-option setters (`setFootnotes`, `setReferenceLinks`, `setInlineMath`, `setDisplayMath`) apply a pending edit first under the old settings, then re-render. The change is not an edit: no undo entry, no `onChange`. `setLazyLinefeeds` and `setAllowUnsafeHTML` predate them and still call `onChange`.

**Undo/Redo:** `undo()`, `redo()`, `canUndo()`, `canRedo()`, `clearHistory()`, `getHistory()`, `setHistory(state)`

**Selection and edits (either pane, offsets into the markdown):** `getSelection()`, `setSelection(start, end?, pane?)`, `insertText(text)`, `replaceRange(start, end, text, select?)`, `focus(pane?)`, `getFocusedPane()`

**Formatting (either pane):** `format(command, value?)` with `bold`, `italic`, `strike`, `code`, `link`, `h1`–`h6`, `heading`, `paragraph`, `ul`, `ol`, `task`, `quote`, `codeblock`, `hr`, `table`, `indent`, `outdent`; `getFormatState()`

**Scroll and lines (zero-based lines):** `getScroll()`, `setScroll(scroll)`, `scrollToLine(line, pane?)`, `lineOf(element)`

**Transforms:** `removeHR()`, `convertLazyLinefeeds()`

**Clipboard:** `copy('markdown'|'html')`, `copyRendered()` (rich text with rasterized SVGs/diagrams/maps)

**Resources:** `loadScript(src)`, `loadCSS(href)`

**Lifecycle:** `destroy()` removes the editor's listeners, timers and DOM; safe to call twice. Each editor keeps its own state, so many can be created and destroyed on one page.

**Static:** `QuikdownEditor.removeHRFromMarkdown(md)`, `QuikdownEditor.convertLazyLinefeeds(md)`, `QuikdownEditor.formatMarkdown(md, start, end, command, value?)`, `QuikdownEditor.getFormatState(md, start, end)`, `QuikdownEditor.mapOffset(from, to, offset)`, `QuikdownEditor.FORMAT_COMMANDS`, `QuikdownEditor.SAFE_HTML_TAGS`

### Editor Keyboard Shortcuts

Ctrl/Cmd + 1/2/3 for source/split/preview. Ctrl/Cmd + Z for undo. Ctrl/Cmd + Shift + Z or Ctrl/Cmd + Y for redo. Ctrl/Cmd + B and Ctrl/Cmd + I for bold and italic in either pane. Tab and Shift + Tab indent and outdent the list item under the caret.

Shortcuts are bound to the editor's own element and act only on the editor that has focus. `shortcuts: false` turns them off.

### Editor UI CSS Classes

The editor DOM follows this structure:
```
.qde-container > .qde-toolbar + .qde-editor > (.qde-source > textarea.qde-textarea) + .qde-preview
```

Dark mode adds `.qde-dark` to the container. Mode classes: `.qde-mode-source`, `.qde-mode-split`, `.qde-mode-preview`. Override preview styles via `.qde-preview h1`, `.qde-preview pre`, etc. - no `!important` needed. Colours, fonts and spacing can also be set with CSS custom properties (`--qde-bg`, `--qde-fg`, `--qde-border`, `--qde-font`, `--qde-preview-font-size` and others, listed in `docs/quikdown-editor.md`).

## Bidirectional Conversion

```javascript
import quikdown_bd from 'quikdown/bd';
const html = quikdown_bd('# Hello **world**');
const md = quikdown_bd.toMarkdown(html);
```

Uses `data-qd` attributes embedded during forward conversion. Supports roundtrip for: headings, bold, italic, strikethrough, links, images, code blocks, tables, blockquotes, lists, horizontal rules, reference links, footnotes, and `$…$` / `$$` math. Pass `toMarkdown` the same `inline_math` / `display_math` used to render, so text dollars that would read back as math are written escaped.

## AST / JSON / YAML

```javascript
import quikdown_ast from 'quikdown/ast';
import quikdown_json from 'quikdown/json';
import quikdown_yaml from 'quikdown/yaml';

const ast = quikdown_ast('# Heading\n\nParagraph');
const json = quikdown_json('# Heading');
const yaml = quikdown_yaml('# Heading');
```

`code_block` has `lang` (first word of the info string) and `meta` (the rest, only when present).

Node types: `document`, `heading`, `paragraph`, `code_block`, `blockquote`, `list`, `list_item`, `table`, `hr`, `text`, `strong`, `em`, `del`, `code`, `link`, `image`, `br`, and with `inline_math` `math_inline` (TeX in `value`). With `display_math` a `$$` block is a `code_block` with `lang: 'math'` and `fence: '$$'`.

## Styling

### CSS Classes (default)

Elements get classes like `quikdown-h1`, `quikdown-pre`, `quikdown-code`, `quikdown-table`, `quikdown-strong`, etc. Generate CSS with `quikdown.emitStyles('quikdown-', 'light')` or use `dist/quikdown.light.css` / `dist/quikdown.dark.css`.

### Inline Styles

Set `inline_styles: true` to embed styles directly in HTML elements. Useful for emails or contexts without external CSS.

## Security Model

- **HTML escaping by default:** All `<`, `>`, `&`, `"`, `'` are entity-encoded
- **URL sanitization:** Blocks `javascript:`, `vbscript:`, non-image `data:` URIs
- **No dynamic RegExp:** All patterns are static; verified free of ReDoS
- **ESLint security plugin:** Enforced at error level with zero findings
- **Zero dependencies:** No supply chain risk
- **Math:** TeX is HTML-escaped like code. The editor runs MathJax with `ui/safe`; with `allowExternalFetch: false` it never fetches MathJax from a CDN
- **Controlled HTML passthrough:** `allow_unsafe_html` accepts `false` (default), `true`, a tag whitelist array, or a tag whitelist object. `QuikdownEditor.SAFE_HTML_TAGS` provides a curated whitelist.

## Testing

Tests are in `tests/` using Jest (jsdom environment) and Playwright:

- `quikdown.test.js` - Core parser (100% coverage target)
- `quikdown_bd.test.js` - Bidirectional conversion
- `quikdown_edit*.test.js` - Editor (multiple test files, including formatting, host API and many editors on one page)
- `quikdown_ast.test.js` - AST parser
- `quikdown_json.test.js` - JSON converter
- `quikdown_yaml.test.js` - YAML converter
- `quikdown_malformed.test.js` - Error handling / edge cases
- `quikdown_stress.test.js` - Performance
- `*.spec.js` - Playwright e2e tests

Coverage thresholds are set per bundle in `package.json`: 99% of lines for the core parser, 94-99% for the variants (BD, AST, JSON, YAML, AST-HTML), and 98% of lines / 95% of branches for the editor. Coverage is measured on the `dist/` bundles, so rebuild (`npx rollup -c`) after changing `src/` and before running tests.

## Documentation Reference

Detailed docs in `docs/`:

| File | Content |
|------|---------|
| `docs/api-reference.md` | Complete API with all parameters, return types, examples |
| `docs/architecture.md` | Four-phase parser pipeline, design rationale |
| `docs/plugin-guide.md` | Plugin development with 6+ examples (basic to production) |
| `docs/framework-integration.md` | React, Vue, Svelte, Angular, Next.js, Nuxt |
| `docs/security.md` | Threat model, XSS prevention, CSP, deployment checklist |
| `docs/quikdown-bidirectional.md` | HTML ↔ markdown roundtrip |
| `docs/quikdown-editor.md` | Full editor docs: setup, API, headless, plugins, styling |
| `docs/fences.md` | **Fence authoring guide** — ABC, Vega-Lite, Mermaid, math, GeoJSON, etc. |
| `docs/standalone-editor.md` | Standalone/offline editor: bundled libs, build, usage |
| `docs/llm-integration.md` | LLM/agent patterns: stream, tool editor, quikchat |
| `docs/quikdown-ast.md` | AST, JSON, YAML structured output |
| `docs/release-notes.md` | Complete version history |
| `docs/release-process.md` | Release workflow (standalone, verify:release, air-gap zip) |
| `docs/quikdown-mcp.md` | MCP server setup, tool reference, AI host configuration |
| `docs/lexer-implementation.md` | Lexer internals and implementation details |
| `docs/README.md` | Documentation index |

## Examples Reference

Working HTML examples in `examples/` and `pages/examples/`:

**LLM / agent:** `examples/ai-canvas/` (AI Canvas — chat + doc editor, simulated + live LLM), `examples/mcp-doc-host/` (MCP Path B doc copilot), `examples/llm-tool-editor/`, `examples/llm-stream-editor/`, `pages/examples/integration-llm-stream.html`, `pages/examples/integration-quikchat.html`

**Parser basics:** `pages/examples/parser-hello.html`, `parser-options.html`, `parser-themes.html`, `parser-fence-plugin.html`

**Bidirectional:** `pages/examples/bd-roundtrip.html`, `bd-fence-reverse.html`, `bd-tables-and-fences.html`

**Editor:** `pages/examples/editor-embed-minimal.html`, `editor-api-playground.html`, `editor-fence-custom.html`, `demo-headless.html`, `pages/examples/test-standalone.html`

**Integrations:** `pages/examples/integration-react.html`, `integration-vue.html`

**Sample markdown:** `examples/sample-*.md`

## Common Agent Tasks

### Adding a new fence type to the editor

1. If it needs an external library, add an entry to `FENCE_LIBRARIES` in `src/quikdown_edit.js` with `check()`, `script`, optional `css`, `cssDark`, `beforeLoad`, `afterLoad`.
2. Add rendering logic in the editor's fence handling section.
3. For the standalone build, import the library in `src/quikdown_edit_standalone.js`.
4. Add tests in `tests/`.

### Adding a core parser feature

1. Edit `src/quikdown.js`. The parser processes in phases - identify which phase your feature belongs in.
2. Run `npm run test:quikdown` to verify. Add tests for the new feature.
3. If the feature affects bidirectional conversion, update `src/quikdown_bd.js` and add `data-qd` attributes.
4. Update TypeScript definitions in the corresponding `dist/*.d.ts` file.
5. Run `npm run build` to generate all output formats.

### Adding framework integration examples

1. See `docs/framework-integration.md` for existing patterns (React, Vue, Svelte, Angular, Next.js, Nuxt).
2. Add a new HTML example in `examples/integration-{framework}.html`.
3. Update the examples hub in `pages/templates/examples-hub.html`.

### Modifying the editor UI

1. Editor CSS is defined inline in `src/quikdown_edit.js` (injected as `<style id="qde-styles">`).
2. Toolbar buttons are created in the constructor. CSS classes follow the `qde-` prefix convention.
3. The editor UI structure: `.qde-container > .qde-toolbar + .qde-editor > .qde-source + .qde-preview`.
4. Test with `npm run test:unit` and `npm run test:e2e`.

### Working with the build system

- `rollup.config.js` defines build targets for all modules.
- `rollup.config.standalone.js` bundles the standalone editor with all dependencies.
- `tools/updateVersion.js` syncs version across files.
- `tools/minifyThemeCSS.js` minifies theme CSS.
- `tools/buildSite.js` generates pages from templates.
- Output goes to `dist/`.

## MCP Server (Model Context Protocol)

quikdown ships an MCP server that exposes parsing, bidirectional conversion, file I/O, and (with a doc host) editor control as tools for AI agents. It communicates over JSON-RPC 2.0 on stdio.

### Path A vs Path B

| Path | Human UI | MCP entry |
|------|----------|-----------|
| **A — IDE** | Cursor/VS Code; **no browser** | `npx quikdown-mcp --root=.` |
| **B — Doc copilot** | **Browser** QuikdownEditor; Node host bridges stdio ↔ editor | `node examples/mcp-doc-host/start-mcp.js` |

Path B = Node launcher/bridge + browser tab you interact with. Not pure Node; not IDE-only. Example: [examples/mcp-doc-host/](examples/mcp-doc-host/). Full detail: [docs/quikdown-mcp.md](docs/quikdown-mcp.md#path-a-vs-path-b).

### Running the MCP server (Path A)

```bash
npx quikdown-mcp                       # headless + filesystem (cwd as root)
npx quikdown-mcp --root=/path/to/docs  # custom sandbox root
```

### Configuring in AI tools

**Cursor** (`.cursor/mcp.json`):
```json
{ "mcpServers": { "quikdown": { "command": "npx", "args": ["quikdown-mcp", "--root=."] } } }
```

**Claude Desktop** (`claude_desktop_config.json`):
```json
{ "mcpServers": { "quikdown": { "command": "npx", "args": ["quikdown-mcp", "--root=."] } } }
```

### Path B doc-host (Cursor)

From repo root after `npm run build`:

```json
{ "mcpServers": { "quikdown-doc": { "command": "node", "args": ["examples/mcp-doc-host/start-mcp.js"] } } }
```

Human uses the **browser tab**; agent uses MCP via Node. See `examples/mcp-doc-host/README.md`.

### Tool groups

| Group | Tools | When available |
|-------|-------|----------------|
| Headless | `markdown_to_html`, `html_to_markdown`, `markdown_stats`, `quikdown_info`, `markdown_to_ast`, `markdown_to_json` | Always |
| Filesystem | `read_file_info`, `read_file_lines`, `read_file_markdown`, `write_markdown_to_file`, `write_html_to_file` | `--root` set |
| Editor | `read_editor`, `write_editor`, `find_regex`, `replace_regex`, `replace_text`, `extract_text`, `get_stats`, `get_html`, `undo`, `redo`, `load_file_to_editor`, `get_rendered`, `write_rendered_to_file` | Editor binding passed |

### When to use MCP tools vs raw string edits

Use **MCP tools** when an AI agent needs structured access to quikdown's parser, bidirectional converter, or editor buffer — particularly for multi-step workflows, format conversion, file I/O in a sandboxed directory, or regex-powered search and replace with line-number context.

Use **raw string edits** (direct file read/write) when the agent only needs to modify markdown source in a known file without quikdown-specific parsing, or when MCP is not available in the host environment.

### Programmatic usage

```javascript
import { createMcpServer } from 'quikdown/mcp';

const mcp = createMcpServer({ root: process.cwd() });

// Call a tool directly
const result = mcp.callTool('markdown_to_html', { markdown: '# Hello' });
console.log(result.content[0].text);

// Or listen on stdio for JSON-RPC
mcp.listenStdio();
```

Full documentation: [docs/quikdown-mcp.md](docs/quikdown-mcp.md)

## Important Conventions

- **No runtime dependencies** in production modules.
- **Security first:** All regex patterns must be static (no dynamic construction). HTML escaping is always on by default. URL sanitization blocks dangerous schemes.
- **CSS prefix:** `quikdown-` for parser output classes, `qde-` for editor UI classes.
- **Test coverage:** Maintain minimum 80% overall, 100% target for core parser.
- **Module formats:** Every module must be available as ESM, UMD, and CommonJS.
- **Bidirectional:** When adding block-level features, consider whether `data-qd` attributes are needed for roundtrip conversion.
