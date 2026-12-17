# API Reference

## Core Function

### `quikdown(markdown, options?)`

Converts markdown text to HTML.

#### Parameters

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `markdown` | `string` | Yes | The markdown text to convert |
| `options` | `object` | No | Configuration options |

#### Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `inline_styles` | `boolean` | `false` | Use inline styles instead of CSS classes |
| `fence_plugin` | `object` | `undefined` | Custom handler for fenced code blocks (object with `.render` method) |
| `bidirectional` | `boolean` | `false` | Add data-qd attributes for source tracking (v1.0.5+) |
| `lazy_linefeeds` | `boolean` | `false` | Single newlines become `<br>` tags (v1.0.5+) |
| `allow_unsafe_urls` | `boolean` | `false` | Allow javascript: and other potentially unsafe URLs |
| `allow_images` | `boolean` | `true` | Render `![alt](src)` as `<img>`. Set to `false` to render images as plain links instead, so nothing is fetched until the reader clicks (v1.2.23+). See [`allow_images`](#allow_images-option). |
| `heading_ids` | `boolean` | `false` | Add `id` slug attributes to headings for anchor links. The slug is the heading's visible text (link text, not the URL; the text of inline code) in lowercase, with each run of characters other than ASCII letters and digits turned into `-`. Duplicates get `-1`, `-2`, … |
| `allow_unsafe_html` | `boolean \| string[] \| object` | `false` | HTML passthrough control (v1.2.11+). `false` = escape all HTML (safe default). `true` = no escaping (trusted pipelines only). Array of tag names or object with tag keys = whitelist mode — listed tags pass through with sanitized attributes, all others are escaped. Event handler attributes (`on*`) are always stripped in whitelist mode. Lines that start with a block-level tag form HTML blocks that are not wrapped in `<p>` (v1.3.4+). See [Security Guide](security.md#html-whitelist-mode-allow_unsafe_html) for details. |
| `reference_links` | `boolean` | `false` | Enable reference-style links: `[text][id]`, `[text][]`, `[id]` with definitions `[id]: url "title"` (v1.2.20+) |
| `footnotes` | `boolean` | `false` | Enable footnotes: `[^id]` markers with `[^id]: text` definitions. Renders a footnotes section with back-links (v1.2.20+) |
| `inline_math` | `boolean` | `false` | Inline dollar math, `$…$`. Prices such as "$5 and $10" stay text. See [`inline_math` and `display_math`](#inline_math-and-display_math-options) (v1.3.8+) |
| `display_math` | `boolean` | `false` | Display math blocks, `$$` lines. See [`inline_math` and `display_math`](#inline_math-and-display_math-options) (v1.3.8+) |
| `decode_entities` | `boolean` | `true` | Character references in the markdown (`&amp;`, `&copy;`, `&#169;`, `&#xA9;`) show as the character, as in CommonMark. `false` shows them literally, so `&amp;` displays as "&amp;". Either way a reference never becomes markup (`&lt;b&gt;` displays the text `<b>`), code spans and code blocks show references literally, and `\&` shows a literal `&` before a reference (v1.3.4+). See [Character references](security.md#character-references). |

#### Returns

`string` - The converted HTML

#### Example

```javascript
import quikdown from 'quikdown';

const markdown = '# Hello World\n\nThis is **bold** text.';
const html = quikdown(markdown);
console.log(html);
// <h1 class="quikdown-h1">Hello World</h1><p>This is <strong class="quikdown-strong">bold</strong> text.</p>
```

## Configuration Methods

### `quikdown.configure(options)`

Creates a pre-configured parser function with default options.

#### Parameters

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `options` | `object` | Yes | Default configuration options |

#### Returns

`function` - A configured parser function

#### Example

```javascript
const myParser = quikdown.configure({
  inline_styles: true,
  fence_plugin: myPlugin
});

// Use the configured parser
const html = myParser('# Heading');
// No need to pass options each time
```

## Style Methods

### `quikdown.emitStyles(prefix?, theme?)`

Returns CSS styles for quikdown HTML output when not using inline styles.

#### Parameters

- `prefix` (string, optional) - CSS class prefix. Default: `'quikdown-'`
- `theme` (string, optional) - Theme name: `'light'` (default) or `'dark'`

#### Returns

`string` - CSS stylesheet content with theme-appropriate colors

#### Example

```javascript
// Generate light theme CSS
const lightStyles = quikdown.emitStyles('quikdown-', 'light');

// Generate dark theme CSS  
const darkStyles = quikdown.emitStyles('quikdown-', 'dark');

// Add to your page
const styleElement = document.createElement('style');
styleElement.textContent = lightStyles;
document.head.appendChild(styleElement);

// Or use pre-generated theme files
// dist/quikdown.light.css - Light theme with explicit colors
// dist/quikdown.dark.css - Dark theme with auto dark mode support
```

#### Theme Features

- **Container-based scoping**: Use `.quikdown-light` or `.quikdown-dark` containers
- **Explicit colors**: Both themes specify text colors for robustness
- **Auto dark mode**: Dark CSS includes `.quikdown-auto` for system preferences
- **No conflicts**: Multiple themes can coexist on the same page

#### Generated CSS Classes

```css
.quikdown-h1 { margin-top: 0.5em; margin-bottom: 0.3em }
.quikdown-h2 { margin-top: 0.5em; margin-bottom: 0.3em }
.quikdown-h3 { margin-top: 0.5em; margin-bottom: 0.3em }
.quikdown-h4 { margin-top: 0.5em; margin-bottom: 0.3em }
.quikdown-h5 { margin-top: 0.5em; margin-bottom: 0.3em }
.quikdown-h6 { margin-top: 0.5em; margin-bottom: 0.3em }
.quikdown-pre { background: #f4f4f4; padding: 10px; border-radius: 4px; overflow-x: auto }
.quikdown-code { background: #f0f0f0; padding: 2px 4px; border-radius: 3px }
.quikdown-blockquote { border-left: 4px solid #ddd; margin-left: 0; padding-left: 1em; color: #666 }
.quikdown-table { border-collapse: collapse; width: 100%; margin: 1em 0 }
.quikdown-th { border: 1px solid #ddd; padding: 8px; background-color: #f2f2f2; font-weight: bold }
.quikdown-td { border: 1px solid #ddd; padding: 8px; text-align: left }
.quikdown-hr { border: none; border-top: 1px solid #ddd; margin: 1em 0 }
.quikdown-img { max-width: 100%; height: auto }
.quikdown-a { color: #0066cc; text-decoration: underline }
.quikdown-strong { font-weight: bold }
.quikdown-em { font-style: italic }
.quikdown-del { text-decoration: line-through }
.quikdown-ul { margin: 0.5em 0; padding-left: 2em }
.quikdown-ol { margin: 0.5em 0; padding-left: 2em }
.quikdown-li { margin: 0.25em 0 }
```

## Properties

### `quikdown.version`

The version of quikdown.

#### Type

`string`

#### Example

```javascript
console.log(quikdown.version); // "1.3.5"
```

## Fence Plugin API

### Plugin Object Structure

```typescript
interface FencePlugin {
  render: (content: string, language: string, meta?: { fence: '$$' }) => string | undefined;
  reverse?: (element: HTMLElement) => { fence: string; lang: string; content: string } | null;
}
```

#### `render` Parameters

| Parameter | Type | Description |
|-----------|------|-------------|
| `content` | `string` | Raw, unescaped content of the code block |
| `language` | `string` | Language identifier (empty string if none) |
| `meta` | `{ fence: '$$' }` or absent | Only for a `$$` display math block (`display_math`, v1.3.8+), which arrives with language `math`. Absent for every fence |

#### `render` Returns

- `string` - HTML to render
- `undefined` - Use default code block rendering

#### `reverse` (optional)

Used by `quikdown_bd` to convert plugin-rendered HTML back to fenced code blocks.

#### Example

```javascript
const syntaxHighlightPlugin = {
  render: (content, language) => {
    if (language && hljs.getLanguage(language)) {
      const highlighted = hljs.highlight(content, { language }).value;
      return `<pre class="hljs"><code class="language-${language}">${highlighted}</code></pre>`;
    }
    // Return undefined to use default rendering
    return undefined;
  }
};

const html = quikdown(markdown, {
  fence_plugin: syntaxHighlightPlugin
});
```

### Plugin Examples

#### Mermaid Diagrams

```javascript
const mermaidPlugin = {
  render: (content, language) => {
    if (language === 'mermaid') {
      const id = 'mermaid-' + Math.random().toString(36).substr(2, 9);
      // Render asynchronously after DOM insertion
      setTimeout(() => {
        mermaid.render(id + '-svg', content).then(result => {
          document.getElementById(id).innerHTML = result.svg;
        });
      }, 0);
      return `<div id="${id}" class="mermaid-diagram">Loading...</div>`;
    }
  }
};
```

#### Math Rendering

```javascript
const mathPlugin = {
  render: (content, language) => {
    if (language === 'math' || language === 'latex') {
      return katex.renderToString(content, {
        throwOnError: false,
        displayMode: true
      });
    }
  }
};
```

#### Custom Components

```javascript
const componentPlugin = {
  render: (content, language) => {
    if (language === 'component') {
      try {
        const config = JSON.parse(content);
        return renderComponent(config);
      } catch (e) {
        return `<div class="error">Invalid component: ${e.message}</div>`;
      }
    }
  }
};
```

#### Trusted HTML

```javascript
const trustedHtmlPlugin = {
  render: (content, language) => {
    // Only allow from trusted sources!
    if (language === 'html-render' && isTrustedSource()) {
      return content; // Raw HTML - be careful!
    }
  }
};
```

## Options Deep Dive

### `bidirectional` Option

Enables preservation of original markdown syntax for HTML→Markdown conversion.

#### `bidirectional: false` (Default)

Standard HTML output without preservation attributes:

```javascript
quikdown('**bold**', { bidirectional: false });
// Output: <strong class="quikdown-strong">bold</strong>
```

#### `bidirectional: true`

Adds `data-qd` attributes to preserve original markdown:

```javascript
quikdown('**bold**', { bidirectional: true });
// Output: <strong class="quikdown-strong" data-qd="**">bold</strong>
```

**Use when:**
- Building a markdown editor
- Need HTML→Markdown conversion
- Want to preserve exact markdown syntax
- Using with `quikdown_bd` module

### `lazy_linefeeds` Option
Enables lazy line break handling where single newlines become `<br>` tags.
#### `lazy_linefeeds: false` (Default)
Standard markdown behavior - only two trailing spaces before a newline create a break:
```javascript
quikdown('Line 1\nLine 2');
// Output: <p>Line 1\nLine 2</p>

quikdown('Line 1  \nLine 2');  // Two spaces before \n
// Output: <p>Line 1<br class="quikdown-br">Line 2</p>
```
#### `lazy_linefeeds: true`
Single newlines automatically become line breaks:
```javascript
quikdown('Line 1\nLine 2', { lazy_linefeeds: true });
// Output: <p>Line 1<br class="quikdown-br">Line 2</p>
```
**Useful for:**
- Chat applications
- LLM/AI output formatting
- User-generated content where users expect Enter to create a new line
- Converting informal text to HTML

**Behavior:**
- Single `\n` → `<br>` tag
- Double `\n\n` → Paragraph break (unchanged)
- Code blocks preserve newlines (no `<br>` conversion)
- Lists maintain proper structure

### `reference_links` Option

Enables reference-style links where link definitions are separated from link usage.

#### `reference_links: false` (Default)

Reference syntax passes through as plain text:

```javascript
quikdown('[click here][example]\n\n[example]: https://example.com');
// Output: <p>[click here][example]</p><p>[example]: <a href="https://example.com">https://example.com</a></p>
// (the bare URL is still auto-linked)
```

#### `reference_links: true`

Resolves reference patterns to `<a>` tags:

```javascript
quikdown('[click here][example]\n\n[example]: https://example.com "Example Site"', {
  reference_links: true
});
// Output: <p><a href="https://example.com" title="Example Site">click here</a></p>
```

**Supported syntax:**
- Full reference: `[text][id]`
- Collapsed reference: `[text][]` (uses text as id)
- Shortcut reference: `[id]` (uses id as both text and lookup)
- Titles: `"title"`, `'title'`, or `(title)` after URL
- Angle-bracket URLs: `[id]: <url>`
- Case-insensitive IDs
- First definition wins (duplicates ignored)

**Definition syntax:**
```markdown
[id]: url
[id]: url "title"
[id]: <url> 'title'
```

### `footnotes` Option

Enables footnote markers and definitions with an auto-generated footnotes section.

#### `footnotes: false` (Default)

Footnote syntax passes through as plain text:

```javascript
quikdown('Text[^1]\n\n[^1]: A footnote');
// Output: <p>Text[^1]</p><p>[^1]: A footnote</p>
```

#### `footnotes: true`

Renders footnote markers as superscript links and appends a footnotes section:

```javascript
quikdown('Text[^1]\n\n[^1]: A footnote', { footnotes: true });
// Output: <p>Text<sup><a href="#fn-1" id="fnref-1">1</a></sup></p>
//         <section><hr><ol><li id="fn-1">A footnote <a href="#fnref-1">↩</a></li></ol></section>
```

**Behavior:**
- Markers are numbered sequentially by first appearance
- Same footnote referenced twice shows the same number
- Unreferenced definitions are not rendered
- Unresolved markers stay as plain text
- Definitions support inline formatting (**bold**, *italic*, `code`, ~~strikethrough~~)
- Multi-line definitions use indented continuation lines

### `inline_math` and `display_math` Options

Render TeX written between dollar signs (v1.3.8+). Two independent switches, both off by default. quikdown does not typeset the math itself: it marks it up for MathJax or KaTeX, and leaves the TeX untouched by other markdown (no emphasis inside `$a_1 * b_2$`).

With both off, dollar signs are plain text and the output is the same as in earlier versions.

```javascript
quikdown('Area: $A = \\pi r^2$', { inline_math: true });
// Output: <p>Area: <span class="quikdown-math">\(A = \pi r^2\)</span></p>

quikdown('$$\n\\sum_{n=1}^{\\infty} \\frac{1}{n^2}\n$$', { display_math: true });
// Output: <pre class="quikdown-pre"><code class="language-math">\sum_{n=1}^{\infty} \frac{1}{n^2}</code></pre>
```

`inline_math` follows these rules:

- **Spans** - `$TeX$` becomes a `span` holding `\(TeX\)`, the default inline delimiters of MathJax and KaTeX auto-render.
- **Prices** - the opening `$` must not be followed by whitespace, and the closing `$` must not be preceded by whitespace or followed by a digit. "It costs $5 and $10" stays text.
- **Double dollars** - a run of two or more dollars never opens or closes inline math, so `$$…$$` inside a sentence stays text.
- **Escapes** - with either option on, `\$` is a literal dollar. Inside math it is left as `\$` for TeX. With both off, `\$` shows its backslash, as in v1.3.7.
- **Where it is not looked for** - code spans, code fences, indented code, link destinations and titles, bare URLs, image alt text and, with HTML allowed, HTML tags. Inline math does not cross a line break, and a `$…$` that would contain a code span is not math.
- **HTML** - the TeX is HTML-escaped like code. With `bidirectional`, the span also carries `data-qd="$"` and `data-qd-source`, so `quikdown_bd.toMarkdown()` writes the dollars back.

`display_math` follows these rules:

- **Blocks** - `$$` on its own line, the TeX, then `$$` on its own line (or `$$TeX$$` alone on a line) is a fenced block with language `math`. The TeX keeps its line breaks.
- **Plugins** - a `fence_plugin` receives the block as `render(tex, 'math', { fence: '$$' })`, so one plugin handles both `$$` blocks and ` ```math ` fences. The third argument is new and optional; a ` ```math ` fence is called with two arguments, as before.
- **Blockquotes** - a block inside a blockquote works when every line, including both `$$` lines, carries the quote's `>` markers; spacing after a `>` does not matter.
- **Boundaries** - a block cannot take in a code fence, and an empty or unclosed block stays text. When an opening `$$` finds no closing line, a later `$$` line can still open a block. Display blocks inside list items stay text in this version.

The same options are accepted by `quikdown_ast` (and the JSON, YAML and AST → HTML modules): inline math is a `math_inline` node with the TeX in `value`, and a `$$` block is a `code_block` with `lang: 'math'` and `fence: '$$'`.

### `inline_styles` Option

Controls how styling is applied to generated HTML.

#### `inline_styles: false` (Default)

Generates HTML with CSS classes:

```javascript
quikdown('**bold**', { inline_styles: false });
// Output: <strong class="quikdown-strong">bold</strong>
```

**Use when:**
- You have a stylesheet
- You want consistent styling
- You need to override styles
- Page has multiple quikdown instances

#### `inline_styles: true`

Generates HTML with inline styles:

```javascript
quikdown('**bold**', { inline_styles: true });
// Output: <strong style="font-weight:bold">bold</strong>
```

**Use when:**
- Rendering in emails
- No stylesheet access
- Isolated components
- Quick prototypes

### `allow_images` Option

An `<img>` makes the browser fetch its `src` as soon as the HTML is inserted — no click needed. For markdown you did not write (user comments, LLM or agent output) that fetch can be used to track readers or to leak data placed in the URL's query string. `allow_images: false` removes that channel:

```javascript
quikdown('![chart](https://example.com/c.png)');
// <p><img class="quikdown-img" src="https://example.com/c.png" alt="chart"></p>

quikdown('![chart](https://example.com/c.png)', { allow_images: false });
// <p><a class="quikdown-a" href="https://example.com/c.png" rel="noopener noreferrer">chart</a></p>
```

- The image becomes an ordinary link (same URL sanitization and `rel` handling as any other link). An empty alt text is labelled `image`.
- Applies to `quikdown` and `quikdown_bd`. In bidirectional mode the element round-trips as a link, not an image.
- It does not affect `<img>` tags you explicitly allow through `allow_unsafe_html`, or HTML returned by fence plugins.

## Output Stability

Applications style quikdown's HTML and assert on it in their own tests, so the shape of the output is part of the public API.

**Stable across 1.x releases:**

- The element emitted for each construct (`<strong>` for `**bold**`, `<h1>`–`<h6>`, `<ul>`/`<ol>`/`<li>`, `<table>`, `<pre><code>`, …).
- Class names in class mode: every styled element carries `class="quikdown-<name>"`, where `<name>` is the tag (`quikdown-strong`, `quikdown-h1`, `quikdown-a`, `quikdown-pre`, …) or one of the documented extras (`quikdown-task-item`, `quikdown-task-checkbox`, `quikdown-alert`, `quikdown-alert-title`, `quikdown-alert-<type>`). Paragraphs (`<p>`) carry no class.
- The security behaviour described in the [Security Guide](security.md#security-contract): escaped HTML, unsafe URLs rewritten to `#`.
- `quikdown()` returns a plain `string` for any string input (`''` for empty input) and does not throw on malformed markdown.

**Not guaranteed — avoid depending on it:**

- Whitespace and newlines between tags, and attribute order.
- The exact inline CSS values produced by `inline_styles: true` or `emitStyles()`.
- Output for malformed or ambiguous markdown; bug fixes may change it. Such changes are listed in the [release notes](release-notes.md).

For tests, prefer asserting on fragments (`toContain('<strong class="quikdown-strong">Total</strong>')`) or on the parsed DOM rather than on a whole document string. These guarantees are enforced by `tests/quikdown_downstream_contract.test.js`.

## Supported Markdown

### Block Elements

| Element | Syntax | Example |
|---------|--------|---------|
| Heading 1-6 | `#` to `######` | `# Heading` |
| Paragraph | Double newline | `Text\n\nText` |
| Blockquote | `>` prefix | `> Quote` |
| Code Block | Triple backticks | ` ```js\ncode\n``` ` |
| Horizontal Rule | Three+ hyphens | `---` |
| Unordered List | `-`, `*`, or `+` | `- Item` |
| Ordered List | `1.`, `2.`, etc. | `1. Item` |
| Table | Pipes and hyphens | `\|A\|B\|` |
| Display math | `$$` lines | `$$\nx^2\n$$` (requires `display_math: true`) |

### Inline Elements

| Element | Syntax | Example |
|---------|--------|---------|
| Bold | `**` or `__` | `**bold**` |
| Italic | `*` or `_` | `*italic*` |
| Strikethrough | `~~` | `~~strike~~` |
| Code | Single backtick | `` `code` `` |
| Link | `[text](url)` | `[Google](https://google.com)` |
| Image | `![alt](url)` | `![Logo](logo.png)` |
| Line Break | Two spaces + newline | `Line  \nBreak` |
| Reference Link | `[text][id]` | `[Google][goog]` (requires `reference_links: true`) |
| Footnote | `[^id]` | `See[^1]` (requires `footnotes: true`) |
| Inline math | `$…$` | `$E = mc^2$` (requires `inline_math: true`) |

## Error Handling

quikdown is designed to be forgiving and never throw errors:

| Input | Result |
|-------|--------|
| `null` | `""` (empty string) |
| `undefined` | `""` (empty string) |
| Non-string | `""` (empty string) |
| Malformed markdown | Best-effort HTML |
| Unclosed fence | Treated as regular text |
| Invalid table | Rendered as plain text |

## Performance Tips

### 1. Reuse Configured Parsers

```javascript
// ❌ Inefficient - options object created each time
for (const msg of messages) {
  html += quikdown(msg, { inline_styles: true });
}

// ✅ Efficient - reuse configured parser
const parser = quikdown.configure({ inline_styles: true });
for (const msg of messages) {
  html += parser(msg);
}
```

### 2. Cache Styles

```javascript
// ❌ Generates styles repeatedly
function render() {
  return quikdown.emitStyles() + content;
}

// ✅ Generate once
const styles = quikdown.emitStyles();
function render() {
  return styles + content;
}
```

### 3. Batch Small Documents

```javascript
// ❌ Many small parses
messages.forEach(msg => {
  container.innerHTML += quikdown(msg);
});

// ✅ Single parse
const combined = messages.join('\n\n---\n\n');
container.innerHTML = quikdown(combined);
```

## Browser Compatibility

| Browser | Version | Notes |
|---------|---------|-------|
| Chrome | 62+ | Full support |
| Firefox | 78+ | Full support |
| Safari | 16.4+ | Full support |
| Edge | 79+ | Full support |
| IE | ❌ | Not supported |

The minimums come from regex lookbehind (`(?<!…)`), which the parser uses for inline emphasis and reference links. For the editor and the libraries it loads for fence blocks, see [Browser Support](quikdown-editor.md#browser-support).

## Node.js Compatibility

| Version | Support |
|---------|---------|
| 14.x | ✅ Full |
| 16.x | ✅ Full |
| 18.x | ✅ Full |
| 20.x | ✅ Full |

## Module Comparison

| Feature | `quikdown` | `quikdown_bd` |
|---------|------------|---------------|
| Markdown to HTML | ✅ Yes | ✅ Yes |
| HTML to Markdown | ❌ No | ✅ Yes |
| Size (minified) | ~22 KB | ~30 KB |
| Size (gzipped) | ~9 KB | ~11 KB |
| `toMarkdown()` method | ❌ No | ✅ Yes |
| data-qd attributes | Opt-in (`bidirectional: true`) | ✅ Always |
| Use case | Standard parsing | WYSIWYG editors |

## Bidirectional API

**⚠️ Important:** These methods are only available in the `quikdown_bd` module, NOT in regular `quikdown`.

### `quikdown_bd(markdown, options?)`

Converts markdown to HTML with source tracking for bidirectional conversion. Only available when using `quikdown_bd`.

#### Parameters

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `markdown` | `string` | Yes | The markdown text to convert |
| `options` | `object` | No | Configuration options |

#### Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `inline_styles` | `boolean` | `false` | Use inline styles instead of CSS classes |
| `fence_plugin` | `object` | `undefined` | Custom handler for fenced code blocks (object with `.render` method) |
| `bidirectional` | `boolean` | `true` | Add data-qd attributes for source tracking |
| `lazy_linefeeds` | `boolean` | `false` | Single newlines become `<br>` tags (v1.0.5+) |
| `reference_links` | `boolean` | `false` | Enable reference-style links (v1.2.20+) |
| `footnotes` | `boolean` | `false` | Enable footnotes (v1.2.20+) |
| `inline_math`, `display_math` | `boolean` | `false` | Dollar math, as the `quikdown()` options (v1.3.8+) |
| `decode_entities` | `boolean` | `true` | Show character references as the character; `false` shows them literally (v1.3.4+). See `toMarkdown()` below for how text is escaped on the way back. |

#### Returns

`string` - HTML with data-qd attributes for source tracking

#### Example

```javascript
import quikdown_bd from 'quikdown/bd';

const markdown = '**Hello** world';
const html = quikdown_bd(markdown, { bidirectional: true });
console.log(html);
// <p><strong class="quikdown-strong" data-qd="**">Hello</strong> world</p>
```

### `quikdown_bd.toMarkdown(htmlOrElement, options?)`

Converts HTML back to Markdown using DOM walking and data-qd attributes.

#### Parameters

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `htmlOrElement` | `string \| HTMLElement` | Yes | HTML string or DOM element to convert |
| `options.fence_plugin` | `object` | No | Fence plugin with a `reverse` handler for custom fences |
| `options.inline_math`, `options.display_math` | `boolean` | No | Pass the values used to render (v1.3.8+). A text dollar that would read back as a math delimiter (`$x$`, shown because the source had `\$x\$`) is then written escaped, so it stays text; other dollars, such as prices or a `$$` run mid-sentence, are written as they are. Math spans and `$$` blocks are written back with their dollars either way. |
| `options.allow_unsafe_html` | same as `quikdown_bd()` | No | Pass the value used to render. Text that looks like a tag (`<b>`, shown because the source had `&lt;b&gt;`) is then written as `\<b>`, so it stays text when it is rendered again with HTML allowed. Without it a raw `<` is written as is, which is what you want when HTML is off. |

An `&` in text that would read back as a character reference is always written as `\&` (v1.3.4+): the text "&amp;" comes back as `\&amp;`, not as `&amp;`. Code is written back unchanged.

#### Returns

`string` - The reconstructed Markdown

#### Example

```javascript
// From HTML string
const markdown = quikdown_bd.toMarkdown('<strong>bold</strong>');
console.log(markdown); // **bold**

// From DOM element
const element = document.getElementById('content');
const markdown = quikdown_bd.toMarkdown(element);
```

#### Browser Requirement

`toMarkdown` requires a DOM environment. In Node.js, use a library like jsdom:

```javascript
const { JSDOM } = require('jsdom');
const dom = new JSDOM();
global.document = dom.window.document;
global.window = dom.window;
global.Node = dom.window.Node;
```

### `quikdown_bd.configure(options)`

Creates a pre-configured bidirectional parser with default options.

#### Example

```javascript
const myParser = quikdown_bd.configure({
  inline_styles: true,
  bidirectional: true
});

const html = myParser(markdown);
```

### `quikdown_bd.emitStyles(prefix?, theme?)`

Same as `quikdown.emitStyles()`: returns the CSS for quikdown's class-based output.

### `quikdown_bd.version`

Returns the version string of the quikdown_bd module.

## Module Formats

quikdown is distributed in multiple formats:

### Core Module

| Format | File | Usage |
|--------|------|-------|
| UMD | `dist/quikdown.umd.js` | Browser script tag |
| UMD minified | `dist/quikdown.umd.min.js` | Production browser |
| ESM | `dist/quikdown.esm.js` | ES6 imports |
| ESM minified | `dist/quikdown.esm.min.js` | Production ES6 |
| CommonJS | `dist/quikdown.cjs` | Node.js require() |

### Bidirectional Module

| Format | File | Usage |
|--------|------|-------|
| UMD | `dist/quikdown_bd.umd.js` | Browser script tag |
| UMD minified | `dist/quikdown_bd.umd.min.js` | Production browser |
| ESM | `dist/quikdown_bd.esm.js` | ES6 imports |
| ESM minified | `dist/quikdown_bd.esm.min.js` | Production ES6 |
| CommonJS | `dist/quikdown_bd.cjs` | Node.js require() |

## AST Libraries

For structured data output, quikdown provides AST (Abstract Syntax Tree) libraries:

### `quikdown_ast(markdown, options?)`

Parses markdown into an AST object.

```javascript
import quikdown_ast from 'quikdown/ast';

const ast = quikdown_ast('# Hello **world**');
// { type: 'document', children: [{ type: 'heading', level: 1, ... }] }
```

### `quikdown_json(markdown, options?)`

Converts markdown to a JSON string.

```javascript
import quikdown_json from 'quikdown/json';

const json = quikdown_json('# Hello', { indent: 2 });
```

### `quikdown_yaml(markdown, options?)`

Converts markdown to a YAML string.

```javascript
import quikdown_yaml from 'quikdown/yaml';

const yaml = quikdown_yaml('# Hello');
```

### `quikdown_ast_html(input, options?)`

Renders AST, JSON, YAML, or markdown to HTML.

```javascript
import quikdown_ast_html from 'quikdown/ast-html';

const html = quikdown_ast_html(ast);  // or json/yaml string
```

See [AST Documentation](quikdown-ast.md) for complete node type reference.

### AST Module Formats

| Format | File | Usage |
|--------|------|-------|
| ESM | `dist/quikdown_ast.esm.js` | ES6 imports |
| UMD | `dist/quikdown_ast.umd.min.js` | Browser |
| CommonJS | `dist/quikdown_ast.cjs` | Node.js |

Similar formats available for `quikdown_json`, `quikdown_yaml`, and `quikdown_ast_html`.

## Editor API

`QuikdownEditor` (`quikdown/edit`, and `quikdown/edit-standalone` for the offline bundle) is documented in the [Editor Guide](quikdown-editor.md):

- [Configuration options](quikdown-editor.md#configuration-options)
- [Methods](quikdown-editor.md#methods), static methods and properties
- [Toolbar buttons and their API calls](quikdown-editor.md#toolbar-buttons-and-their-api-calls)
- [Host API](quikdown-editor.md#host-api): selection, formatting, events, history, scroll and line mapping
- [Keyboard shortcuts](quikdown-editor.md#keyboard-shortcuts)

The TypeScript declarations in `dist/quikdown_edit.d.ts` list every public member.

## TypeScript

TypeScript definitions are included for all modules, for both module systems: `import quikdown from 'quikdown'` resolves to ESM declarations (`.d.ts`) and `require('quikdown')` to CommonJS declarations (`.d.cts`). Both work without `@ts-ignore` under `moduleResolution` `bundler`, `node16` and `nodenext`; CI type-checks the packed npm tarball in each mode (`npm run verify:types`).

```typescript
// ESM / bundlers
import quikdown, { type QuikdownOptions } from 'quikdown';

// CommonJS (TypeScript with module: nodenext)
import quikdown = require('quikdown');
const opts: quikdown.QuikdownOptions = { inline_styles: false };
```

The declarations, in summary:

```typescript
declare module 'quikdown' {
  interface FencePlugin {
    render: (content: string, language: string) => string | undefined;
    reverse?: (element: HTMLElement) => {
      fence: string;
      lang: string;
      content: string;
    } | null;
  }

  interface QuikdownOptions {
    inline_styles?: boolean;
    fence_plugin?: FencePlugin;
    bidirectional?: boolean;
    lazy_linefeeds?: boolean;
    allow_unsafe_urls?: boolean;
    allow_unsafe_html?: boolean | string[] | Record<string, 1>;
    allow_images?: boolean;
    heading_ids?: boolean;
    reference_links?: boolean;
    footnotes?: boolean;
    inline_math?: boolean;
    display_math?: boolean;
    decode_entities?: boolean;
  }
  
  interface QuikdownFunction {
    (markdown: string, options?: QuikdownOptions): string;
    configure(options: QuikdownOptions): (markdown: string) => string;
    emitStyles(prefix?: string, theme?: 'light' | 'dark'): string;
    version: string;
  }
  
  const quikdown: QuikdownFunction;
  export default quikdown;
}
```