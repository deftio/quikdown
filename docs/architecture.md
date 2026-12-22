# quikdown Architecture

## Design Philosophy

quikdown is designed with these core principles:

1. **Small & Fast** - Optimized for size (~22 KB minified, ~9 KB gzipped) and performance
2. **Secure by Default** - All HTML is escaped unless explicitly trusted
3. **Zero Dependencies** - No external libraries required
4. **Extensible** - Plugin system for custom rendering
5. **Practical** - Focused on the markdown subset actually used in chat/LLM outputs

## Parser Architecture

### Overview

As of v1.2.8, quikdown uses a **line-scanning** approach for block detection
combined with per-block inline formatting. The overall pipeline is:

```
Input Markdown
    ↓
Phase 1: Extract & Protect (Code blocks, inline code → §CB§ / §IC§ placeholders;
         $$ display math → §CB§ (display_math); backslash escapes → §BE§;
         $…$ inline math → §MA§ (inline_math);
         reference/footnote definitions collected)
    ↓
Phase 1.5: Safe HTML Extraction (whitelist mode only — §HT§ placeholders)
    ↓
Phase 2: Escape HTML (XSS protection)
    ↓
Phase 2.5: Restore §HT§ placeholders (whitelist mode only)
    ↓
Phase 3: Block Scanning + Inline Formatting + Paragraph Wrapping
    ├── HTML blocks set aside (allow_unsafe_html true or whitelist only — §HB§)
    ├── Indented code blocks (line walker)
    ├── 3a: Table detection (line walker — multi-line lookahead)
    ├── 3b: Line scanner (headings, HR, blockquotes — single pass;
    │        quote contents go back through 3b and 3c)
    ├── 3c: List detection (line walker — indent tracking)
    ├── 3d: Inline formatting (bold, italic, links, autolinks, images)
    └── 3e: Paragraph wrapping + lazy linefeeds
    ↓
Phase 4: Restore Protected Content (§CB§ → <pre>, §IC§ → <code>, §BE§ → character)
    ↓
Output HTML
```

Prior to v1.2.8 the parser applied 10+ sequential regex passes over the full
document. The v1.2.8 rewrite replaced that with structured line-walkers: each
line is classified once, and inline formatting is applied per-block rather than
globally. This makes the parser easier to debug, extend, and reason about.

### Phase 1: Extract & Protect

Before any processing, we extract code blocks and inline code, replacing them with placeholders:

- **Fenced code blocks** → `§CB0§`, `§CB1§`, etc.
- **Display math blocks** (`display_math`) → `§CB§` too, as a block with lang `math` and fence `$$`, so `fence_plugin` handles them like a ` ```math ` fence. Blocks are found by a line scanner shared with `quikdown_bd` (`scanDisplayMath` in `quikdown_classify.js`). A block inside a blockquote keeps its `>` prefix on the placeholder line; a block cannot take in a fence placeholder.
- **Inline code** → `§IC0§`, `§IC1§`, etc.
- **Inline math** (`inline_math`) → `§MA0§`, `§MA1§`, etc. This runs after inline code, so a span that would take in a code span is not math. Ranges that are link destinations, bare URLs (as the autolink rule finds them) or, with HTML allowed, HTML tags are skipped, so a `$` in a URL is never math. `\$` becomes a `§BE§` escape first, so it cannot open or close a span.

This prevents code and math content from being processed as markdown and ensures special characters remain intact.

### Phase 1.5: Safe HTML Extraction (Whitelist Mode)

When `allow_unsafe_html` is an array or object (whitelist mode), Phase 1.5 runs between extraction and escaping. It selectively preserves trusted HTML tags while letting Phase 2 escape everything else.

**How it works:**

1. **Normalize the whitelist** — `allow_unsafe_html: ['b', 'i', 'div']` becomes an O(1) lookup object.
2. **Extract whitelisted tags** — A regex scans for HTML tags. Tags whose name is in the whitelist are replaced with `§HT0§`, `§HT1§`, etc. Non-whitelisted tags are left in the text.
3. **Sanitize attributes** — Before storing each tag, `sanitizeHtmlTagAttrs()` strips:
   - All `on*` event handler attributes (`onclick`, `onerror`, etc.)
   - Dangerous URL protocols (`javascript:`, `vbscript:`, non-image `data:`) in `href`, `src`, `action`, `formaction`
4. **Phase 2 escapes the rest** — Non-whitelisted tags get escaped as usual.
5. **Restore `§HT§` placeholders** — After escaping, whitelisted tags are put back with their sanitized attributes.

**Example flow:**

```
Input:  <b>bold</b> <script>alert(1)</script>
Config: allow_unsafe_html: ['b']

Phase 1.5: §HT0§bold§HT1§ <script>alert(1)</script>
           safeTags = ['<b>', '</b>']

Phase 2:   §HT0§bold§HT1§ &lt;script&gt;alert(1)&lt;/script&gt;

Restore:   <b>bold</b> &lt;script&gt;alert(1)&lt;/script&gt;
```

**Three modes of `allow_unsafe_html`:**

| Value | Behavior |
|-------|----------|
| `false` (default) | All HTML escaped — Phase 1.5 skipped |
| `true` | Phase 2 escaping skipped entirely — all HTML passes through, and block-level tags start HTML blocks (trusted pipelines only) |
| `string[]` or `object` | Phase 1.5 extracts + sanitizes whitelisted tags; Phase 2 escapes the rest; whitelisted block-level tags start HTML blocks |

**Note:** `style` attributes pass through on whitelisted tags. See [Security Guide](security.md) for mitigation guidance.

### Phase 2: HTML Escaping

All remaining content is HTML-escaped to prevent XSS attacks:
- `<` → `&lt;`
- `>` → `&gt;`
- `&` → `&amp;` (except an `&` that starts a character reference such as `&amp;`, `&copy;` or `&#169;`, which is left for the browser to decode; see below)
- `"` → `&quot;`
- `'` → `&#39;`

This is done BEFORE markdown processing, ensuring no user input can inject HTML tags.

With `decode_entities: true` (the default), character references show as the character, as in CommonMark. A reference only ever decodes to text, never to markup (`&lt;script&gt;` shows the text `<script>`), and URLs are checked after decoding. With `decode_entities: false`, every `&` is escaped and references show literally. Code spans and code blocks always show references literally.

### Phase 3: Block Scanning + Inline + Paragraphs

This is the core of the lexer rewrite. When `allow_unsafe_html` is `true` or a
whitelist, **HTML blocks** are set aside first (`extractHtmlBlocks`): a line that
starts at column 0 with a block-level tag (`<p`, `<div`, `<details`, `</div`, …),
or a line holding only one complete tag after a blank line, begins a block that
runs to the next blank line. `<pre>`, `<script>`, `<style>`, `<textarea>` and
`<!-- -->` run to their closing marker instead and are left raw. Blocks are not
wrapped in `<p>` and are not read as headings, lists, tables or indented code;
inline markdown still applies on the lines of a non-raw block. In whitelist mode
only whitelisted tags can start a block. The default mode has no HTML blocks.

Four line-walkers then process the text:

0. **Indented code walker** (`processIndentedCodeBlocks`) — turns runs of
   4-space / tab indented lines into `<pre><code>`. An indented line directly
   under a list item (or under another continuation line of that item) is
   wrapped item text, not code, and is passed through for the list walker.
   A blank line ends the item, so code after a blank line is still code.
1. **Table walker** — scans for runs of pipe-containing lines, validates the
   separator row, and renders `<table>` HTML. Invalid runs are left as text.
2. **Line scanner** (`scanLineBlocks`) — a single pass that identifies
   headings (`#`), horizontal rules (`---`), and blockquotes (`&gt;`).
   Each matched line is replaced with its HTML inline. A blockquote's lines
   are built into a tree of quote levels (`renderNestedBlockquotes`). Each
   run of text in a level goes back through the line scanner and the list
   walker, so headings, rules and lists work inside a quote. A level that
   holds a blank `>` line or a block element wraps its text runs in `<p>`
   itself, so no blank line is left inside the quote for paragraph wrapping
   to split; a level of plain text with no blank line is left bare.
3. **List walker** (`processLists`) — tracks indentation levels to build
   nested `<ul>`/`<ol>` structures, including task-list checkboxes. The
   indent of the item that opens the outermost list is the base, indent
   jumps open the intermediate levels, and an indented non-list line directly
   under an item is folded into that item's text (a trailing two spaces or
   backslash on the item keeps a `<br>`). Lines that start a fence,
   blockquote, table row, heading, or HR are never folded.

After block scanning, **inline formatting** is applied globally:
images, links, autolinks, bold/italic/strikethrough.

Finally, **paragraph wrapping** converts double newlines to `</p><p>` breaks,
wraps the result in `<p>…</p>`, and removes spurious `<p>` tags around block
elements. A final pass (`balanceParagraphs`) closes and opens paragraphs around
block elements so no `<p>` is left unbalanced, and HTML blocks are put back
after it. Lazy linefeeds mode converts single `\n` to `<br>` while preserving
block boundaries.

### Phase 4: Restore Protected Content

Replace placeholders with rendered HTML: `§CB0§` → `<pre><code>…</code></pre>`
(or fence-plugin output), `§IC0§` → `<code>…</code>`, `§BE0§` → the escaped
character, and `§MA0§` → `<span class="quikdown-math">\(…\)</span>` with the TeX
HTML-escaped. A `§MA§` that ended up inside an indented code block or a tag
attribute (image alt text) is restored as its source text instead, so code stays
code and no span lands inside an attribute.

Each kind of placeholder is put back with one pass over the HTML, so restoring
is linear in the number of placeholders. Fence plugins are still called once per
block, in document order, before that pass.

A `§` in the input is held as a private-use character the input does not
contain until the end of the parse, then put back. Text such as `§CB0§` written
by the user therefore stays text, and fence plugins see the code as written.

## Key Design Decisions

### Why Line Scanning Instead of Full AST?

1. **Size** — No separate tokenizer/AST/renderer layers (~22 KB minified, ~9 KB gzipped)
2. **Speed** — Each line is classified once; inline formatting per-block
3. **Simplicity** — Easy to add a new block type (add a branch in the scanner)
4. **Good enough** — Handles 95%+ of real-world markdown used in chat/LLM output

### Why Extract-Escape-Process-Restore?

This pattern ensures:
1. Code blocks are never modified
2. HTML is always escaped (security)
3. Markdown syntax inside code is preserved
4. Processing order is predictable

### Why No HTML Passthrough by Default?

By default, all HTML is escaped for security. For trusted input, `allow_unsafe_html: true` passes HTML through, and a whitelist (`allow_unsafe_html: ['b', 'div']`) lets only the named tags through with their attributes sanitized (see Phase 1.5). Trusted HTML can also be rendered per block using the fence plugin system:

```javascript
// Controlled HTML rendering via fence blocks
const plugin = {
  render: (content, lang) => {
    if (lang === 'html-render') {
      return content; // Trust this specific block
    }
    return undefined; // Use default escaping
  }
};
```

This makes trust explicit and granular.

## Performance Considerations

### Optimizations

1. **Line-scanning** — each line classified once, not re-scanned by multiple regex passes
2. **Pre-compiled patterns** (via JavaScript's regex literals for inline formatting)
3. **Minimal string concatenation**
4. **Early returns** for empty/invalid input

### Trade-offs

- **No streaming** — entire document processed at once
- **No incremental updates** — full re-parse on change
- **Placeholder-based code extraction** — adds two array lookups per code block

These trade-offs are acceptable for the target use case (chat messages, LLM outputs) where documents are typically small.

## Memory Usage

- **Linear with input size** - No exponential growth
- **Temporary arrays** for code blocks and placeholders
- **No AST** - No intermediate tree structure

## Browser Compatibility

- **ES6 features used**: Template literals, arrow functions, const/let
- **No polyfills needed** for modern browsers (2017+)
- **Regex compatibility**: Inline emphasis and reference-link patterns use lookbehind (`(?<!…)`), which needs Safari 16.4+

## Extensibility Points

### 1. Fence Plugin System

Custom renderers for fenced code blocks:

```javascript
const myPlugin = {
  render: (content, language) => {
    // content: Raw, unescaped content
    // language: The language identifier (if any)
    // Return: HTML string or undefined (fall back to default)
  }
};
```

### 2. Style Options

- **Inline styles**: Embed CSS directly in elements
- **CSS classes**: Use external stylesheets
- **Custom prefix**: Avoid class name collisions

### 3. Configuration

The `configure()` method creates reusable configured instances:

```javascript
const myParser = quikdown.configure({
  inline_styles: true,
  fence_plugin: myPlugin
});
```

## Security Model

### Default Protections

1. **HTML Escaping** - All user input is escaped
2. **No Script Execution** - No `eval()` or dynamic code
3. **No HTML Parsing** - No innerHTML on untrusted content
4. **Protected Code Blocks** - Code content is preserved exactly

### Trust Boundaries

- **Input**: Untrusted markdown text
- **Output**: Safe HTML (escaped)
- **Plugins**: Trusted code (developer-provided)
- **Plugin Content**: Potentially unsafe (plugin's responsibility)

### Recommended Practices

1. Only use fence plugins from trusted sources
2. Validate plugin output if accepting third-party plugins
3. Use Content Security Policy (CSP) headers
4. Sanitize URLs in production applications

### Static Analysis

The build pipeline enforces security scanning via ESLint with `eslint-plugin-security` at **error** level. Key guarantees:

- **No ReDoS-vulnerable regex** — `security/detect-unsafe-regex` is enforced as an error. All line-classification logic (HR detection, fence tracking, block categorization) uses linear-scan functions in `src/quikdown_classify.js` instead of regex with nested quantifiers.
- **No dynamic RegExp** — `security/detect-non-literal-regexp` is enforced as an error. String replacements use `replaceAll()` instead of `new RegExp()`.
- **CI-gated** — the lint step runs first in `npm run build`, and CI runs the same pipeline on every push and PR.

See [Security Guide](security.md) for the full static analysis status table.

## Limitations by Design

### Not Supported

- Full CommonMark specification
- HTML blocks in the default mode (security); they are supported when `allow_unsafe_html` is `true` or a whitelist
- Reference-style links, footnotes and dollar math are off by default (`reference_links`, `footnotes`, `inline_math`, `display_math` turn them on). `$$` blocks inside list items stay text
- Definition lists (uncommon)
- Nested blockquotes with different markers

### Edge Cases

- Mixed emphasis markers can mis-parse
- Deeply nested lists beyond 10 levels
- Tables without proper separator rows
- Unclosed fenced code blocks

These limitations keep the parser small, fast, and secure.