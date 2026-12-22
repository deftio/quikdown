# quikdown_bd - Bidirectional Markdown/HTML Conversion

## ⚠️ Important: Use quikdown_bd, not quikdown

**Bidirectional conversion is only available in the `quikdown_bd` module.** The regular `quikdown` module does NOT support HTML-to-Markdown conversion.

```javascript
// ✅ Correct - Use quikdown_bd for bidirectional support
import quikdown_bd from 'quikdown/bd';

// ❌ Wrong - Regular quikdown doesn't have bidirectional support
import quikdown from 'quikdown';
// quikdown.toMarkdown(html); // Error: toMarkdown is not a function
```

## Overview

`quikdown_bd` is a separate build of quikdown that provides bidirectional conversion between Markdown and HTML. It includes all the features of regular quikdown PLUS the ability to convert HTML back to Markdown, preserving the original structure and formatting.

**New in v1.0.5:** The core `quikdown` module now supports emitting `data-qd` attributes via the `bidirectional` option, though it doesn't include the `toMarkdown` function. The `quikdown_bd` module automatically enables this option and adds the HTML-to-Markdown conversion capability.

## Installation

```bash
npm install quikdown
```

Then import the bidirectional module:

```javascript
// ES6 modules
import quikdown_bd from 'quikdown/bd';

// CommonJS
const quikdown_bd = require('quikdown/bd');

// Browser (UMD)
<script src="https://unpkg.com/quikdown/dist/quikdown_bd.umd.min.js"></script>
```

## Basic Usage

### Forward Conversion (Markdown → HTML)

```javascript
const markdown = '**Hello** *world*!';
const html = quikdown_bd(markdown);
// Output: <p><strong class="quikdown-strong" data-qd="**">Hello</strong> <em class="quikdown-em" data-qd="*">world</em>!</p>
```

### Reverse Conversion (HTML → Markdown)

```javascript
const html = '<p><strong>Hello</strong> <em>world</em>!</p>';
const markdown = quikdown_bd.toMarkdown(html);
// Output: **Hello** *world*!
```

### Round-trip Conversion

```javascript
const originalMarkdown = '# Heading\n\n**Bold** and *italic* text.';
const html = quikdown_bd(originalMarkdown);
const recoveredMarkdown = quikdown_bd.toMarkdown(html);
// recoveredMarkdown ≈ originalMarkdown
```

## Key Features

### Data Attributes for Source Tracking

quikdown_bd adds `data-qd` attributes to HTML elements to track the original Markdown syntax:

```javascript
quikdown_bd('**bold**')
// <strong class="quikdown-strong" data-qd="**">bold</strong>

quikdown_bd('~~strike~~')
// <del class="quikdown-del" data-qd="~~">strike</del>
```

### Supported Elements

All standard Markdown elements are supported for bidirectional conversion:

- **Text Formatting**: bold, italic, strikethrough, inline code
- **Headings**: H1-H6 with optional trailing #'s
- **Lists**: Ordered, unordered, nested lists, task lists
- **Links & Images**: With title attributes
- **Code Blocks**: Fenced with ``` or ~~~, with language specification
- **Tables**: With alignment support
- **Blockquotes**: Single and nested, with several paragraphs (a blank quoted line is written as `>`), and with headings, rules and lists inside (v1.3.9+)
- **Horizontal Rules**: ---
- **Reference links and footnotes**: with `reference_links` / `footnotes`; definitions are written back at the end
- **Math**: `$…$` spans with `inline_math` and `$$` blocks with `display_math` (v1.3.8+), written back with their dollars

### Special Features

#### Task Lists
```javascript
const md = '- [ ] Unchecked\n- [x] Checked';
const html = quikdown_bd(md);
// Preserves checkbox state in round-trip conversion
```

#### Dollar Math
```javascript
const opts = { inline_math: true, display_math: true };
const md = 'Area $A = \\pi r^2$ costs $5. Shown as text: \\$x\\$.\n\n$$\nx^2\n$$';
const html = quikdown_bd(md, opts);
quikdown_bd.toMarkdown(html, opts) === md; // true
```

Pass `toMarkdown` the same math options used to render. A dollar shown as text that would read back as a math delimiter is then written escaped (`\$`), so it stays text however many times the preview is edited; prices and `$$` in a sentence are written as they are. An escape that was not needed (`\$5`) comes back as a plain `$5`, which renders the same.

#### Mermaid Diagrams
```javascript
const md = '```mermaid\ngraph TD\nA-->B\n```';
const html = quikdown_bd(md);
// Mermaid source is preserved for reverse conversion
```

## API Reference

### quikdown_bd(markdown, options)

Convert Markdown to HTML with bidirectional support.

**Parameters:**
- `markdown` (string): The Markdown source text
- `options` (object): Optional configuration
  - `fence_plugin` (FencePlugin): Custom renderer for fenced code blocks (object with `render` function)
  - `inline_styles` (boolean): Use inline styles instead of CSS classes
  - `allow_unsafe_urls` (boolean): Allow potentially unsafe URLs
  - `allow_unsafe_html` (boolean | string[] | object): HTML passthrough. `false` (default) escapes all HTML; `true` or a whitelist of tag names lets HTML through, and block-level tags start HTML blocks
  - `decode_entities` (boolean): Character references such as `&amp;` show as the character (default `true`); `false` shows them literally
  - `bidirectional` (boolean): Always `true` for quikdown_bd (automatically set)
  - `lazy_linefeeds` (boolean): Single newlines become `<br>` tags (v1.0.5+)

  All other `quikdown()` options (`allow_images`, `heading_ids`, `reference_links`, `footnotes`, `inline_math`, `display_math`) are accepted as well.

**Returns:** HTML string with data-qd attributes

**Note:** The `quikdown_bd` function automatically sets `bidirectional: true` internally, which adds the `data-qd` attributes needed for reverse conversion.

### quikdown_bd.toMarkdown(htmlOrElement, options)

Convert HTML back to Markdown.

**Parameters:**
- `htmlOrElement` (string | HTMLElement): HTML string or DOM element
- `options` (object): Optional
  - `fence_plugin` (FencePlugin): The plugin used to render. Its `reverse` handler, if present, turns plugin-rendered fences back into markdown
  - `allow_unsafe_html` (boolean | string[] | object): The value used to render. When set, text that looks like a tag (for example `<b>` shown from `&lt;b&gt;`) is written back as `\<b>` so it stays text when rendered again. Default `false`
  - `inline_math`, `display_math` (boolean): The values used to render (v1.3.8+). With `inline_math`, a text dollar that would read back as a math delimiter is written as `\$`; with `display_math`, a text `$$` at the start of a line is escaped so it does not open a block. Default `false`

Text that would read back as a character reference is written with a backslash (`\&amp;`), so it stays text.

**Returns:** Markdown string

### quikdown_bd.emitStyles(prefix, theme)

Generate CSS styles for quikdown elements.

**Parameters:**
- `prefix` (string): CSS class prefix (default: 'quikdown-')
- `theme` (string): 'light' or 'dark' (default: 'light')

**Returns:** CSS string

### quikdown_bd.configure(options)

Create a configured parser with preset options.

**Parameters:**
- `options` (object): Configuration to apply to all parsing

**Returns:** Configured parser function

## Browser vs Node.js Usage

### Browser
```javascript
// Works natively in browsers with DOM support
const html = quikdown_bd('# Hello');
const markdown = quikdown_bd.toMarkdown(html);
```

### Node.js
```javascript
// Requires a DOM implementation for toMarkdown
const { JSDOM } = require('jsdom');
global.document = new JSDOM().window.document;

const html = quikdown_bd('# Hello');
const markdown = quikdown_bd.toMarkdown(html);
```

## Limitations

### What Works Well
- quikdown-generated HTML converts back using its `data-qd` attributes
- Standard Markdown elements round-trip
- Nested structures are preserved
- Formatting preferences are maintained

### Known Limitations
1. **Custom HTML**: Non-quikdown HTML may not convert accurately
2. **Whitespace**: Some whitespace normalization occurs
3. **Mermaid**: Diagrams render but can't be edited as diagrams
4. **Complex Tables**: Very complex nested tables may lose formatting
5. **Inline HTML**: Raw HTML in Markdown is escaped by default. With `allow_unsafe_html`, pass the same value to `toMarkdown()` so escaped tag text stays text after a round trip

### Not Suitable For
- General HTML to Markdown conversion
- Preserving custom CSS or JavaScript
- Converting from other Markdown parsers
- Maintaining exact byte-for-byte equality

## Performance

- **Bundle Size**: ~30 KB minified (~11 KB gzipped)
- **Speed**: a 4 KB document renders in about 0.1 ms (Node 22, laptop)
- **Memory**: Minimal overhead with DOM walking approach
- **Round-trip**: about 1 ms for the same 4 KB document, render plus `toMarkdown()` (jsdom)

## Examples

### Live Editor
```javascript
// Create a live bidirectional editor
const editor = {
  markdown: document.getElementById('markdown-input'),
  html: document.getElementById('html-output'),
  
  updateHTML() {
    this.html.innerHTML = quikdown_bd(this.markdown.value);
  },
  
  updateMarkdown() {
    this.markdown.value = quikdown_bd.toMarkdown(this.html.innerHTML);
  }
};

// Two-way binding
editor.markdown.addEventListener('input', () => editor.updateHTML());
editor.html.addEventListener('input', () => editor.updateMarkdown());
```

### With Syntax Highlighting
```javascript
const options = {
  fence_plugin: {
    render: (code, lang) => {
      if (lang && window.hljs) {
        const highlighted = hljs.highlight(code, { language: lang }).value;
        return `<pre><code class="language-${lang}">${highlighted}</code></pre>`;
      }
    }
  }
};

const html = quikdown_bd(markdown, options);
```

## Migration from Regular quikdown

```javascript
// Before (one-way)
import quikdown from 'quikdown';
const html = quikdown(markdown);

// After (bidirectional)
import quikdown_bd from 'quikdown/bd';
const html = quikdown_bd(markdown);
const recoveredMarkdown = quikdown_bd.toMarkdown(html);
```

## Best Practices

1. **Use for quikdown content**: Best results with quikdown-generated HTML
2. **Preserve data attributes**: Don't remove data-qd attributes if you need reverse conversion
3. **Test round-trips**: Verify your content survives round-trip conversion
4. **Handle edge cases**: Plan for imperfect conversions with user-generated content
5. **Performance**: Use debouncing for live editors with large documents

## TypeScript Support

```typescript
import quikdown_bd from 'quikdown/bd';
import type { QuikdownOptions } from 'quikdown';

const options: QuikdownOptions = {
  inline_styles: true,
  fence_plugin: {
    render: (code: string, lang: string) => {
      return `<pre class="${lang}">${code}</pre>`;
    }
  }
};

const html: string = quikdown_bd(markdown, options);
const md: string = quikdown_bd.toMarkdown(html);
```

## Version

quikdown_bd uses the same version as core quikdown (`quikdown_bd.version`).

## License

BSD-2-Clause - Same as quikdown core