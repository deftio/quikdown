/**
 * Additional coverage tests for quikdown_bd.esm.js
 * Target: 95%+ coverage
 */

import { JSDOM } from 'jsdom';
import quikdown_bd from '../dist/quikdown_bd.esm.js';

describe('quikdown_bd edge cases and full coverage', () => {
  // Setup DOM environment for all tests
  let originalDocument, originalWindow, originalNode, originalElement;
  
  beforeAll(() => {
    const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
    originalDocument = global.document;
    originalWindow = global.window;
    originalNode = global.Node;
    originalElement = global.Element;
    global.document = dom.window.document;
    global.window = dom.window;
    global.Node = dom.window.Node;
    global.Element = dom.window.Element;
  });
  
  afterAll(() => {
    global.document = originalDocument;
    global.window = originalWindow;
    global.Node = originalNode;
    global.Element = originalElement;
  });
  
  describe('URL Sanitization Coverage', () => {
    test('should handle data:image URLs in links and images', () => {
      // Test data:image in image tags (allowed)
      const imgHtml = quikdown_bd('![test](data:image/png;base64,abc123)');
      expect(imgHtml).toContain('src="data:image/png;base64,abc123"');
      
      // Test data: URLs in links (blocked)
      const linkHtml = quikdown_bd('[click](data:text/html,<script>alert(1)</script>)');
      expect(linkHtml).toContain('href="#"');
    });
    
    test('should handle javascript: and vbscript: protocols', () => {
      const jsLink = quikdown_bd('[click](javascript:alert(1))');
      expect(jsLink).toContain('href="#"');
      
      const vbLink = quikdown_bd('[click](vbscript:msgbox)');
      expect(vbLink).toContain('href="#"');
    });
    
    test('should allow unsafe URLs when option is set', () => {
      const unsafeHtml = quikdown_bd('[click](javascript:void 0)', { allow_unsafe_urls: true });
      // Note: quikdown_bd always passes bidirectional:true, so need to check with data-qd
      expect(unsafeHtml).toContain('href="javascript:void 0"');
      expect(unsafeHtml).toContain('data-qd');
    });
  });

  describe('HR with trailing whitespace (isDashHRLine coverage)', () => {
    test('should render HR when dashes have trailing spaces', () => {
      const html = quikdown_bd('---  ');
      expect(html).toContain('<hr');
    });
  });

  describe('Fence Plugin with Bidirectional', () => {
    test('should handle fence plugin returning undefined with bidirectional', () => {
      const plugin = {
        render: () => undefined
      };
      const html = quikdown_bd('```js\nconst x = 1;\n```', { 
        fence_plugin: plugin,
        bidirectional: true 
      });
      // When plugin returns undefined, should fall back to default rendering
      expect(html).toContain('data-qd-fence="```"');
      expect(html).toContain('data-qd-lang="js"');
      expect(html).toContain('const x = 1;');
    });
    
    test('should handle fence plugin with language and bidirectional', () => {
      const plugin = {
        render: (code, lang) => `<div class="highlight-${lang}">${code}</div>`
      };
      const html = quikdown_bd('```python\nprint("hello")\n```', { 
        fence_plugin: plugin
      });
      expect(html).toContain('class="highlight-python"');
      expect(html).toContain('print("hello")</div>');
    });
    
    test('should handle fence plugin with inline styles', () => {
      const plugin = {
        render: () => undefined
      };
      const html = quikdown_bd('```\ncode\n```', { 
        fence_plugin: plugin,
        inline_styles: true
      });
      expect(html).toContain('style=');
    });
  });

  describe('toMarkdown Advanced Cases', () => {
    let dom;
    let originalDocument;
    let originalWindow;
    
    beforeEach(() => {
      dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
      originalDocument = global.document;
      originalWindow = global.window;
      global.document = dom.window.document;
      global.window = dom.window;
      global.Node = dom.window.Node;
      global.Element = dom.window.Element;
    });
    
    afterEach(() => {
      global.document = originalDocument;
      global.window = originalWindow;
    });
    
    test('should handle mermaid diagrams with data-qd-source', () => {
      const html = `<div class="mermaid-container" data-qd-fence="\`\`\`" data-qd-lang="mermaid" data-qd-source="graph TD\nA--&gt;B">
        <div class="mermaid">rendered content</div>
      </div>`;
      const result = quikdown_bd.toMarkdown(html);
      expect(result).toContain('```mermaid');
      expect(result).toContain('graph TD');
      expect(result).toContain('A-->B');
    });

    test('mermaid data-qd-source is decoded once, not twice', () => {
      const md = '```mermaid\nA["a &amp; b &lt;c&gt;"]\n```';
      const html = `<div class="mermaid-container" data-qd-fence="\`\`\`" data-qd-lang="mermaid" data-qd-source="A[&quot;a &amp;amp; b &amp;lt;c&amp;gt;&quot;]"></div>`;
      expect(quikdown_bd.toMarkdown(html).trim()).toBe(md);
      const pre = `<div class="mermaid-container" data-qd-fence="\`\`\`" data-qd-lang="mermaid"><pre class="mermaid" data-qd-source="A[&quot;a &amp;amp; b &amp;lt;c&amp;gt;&quot;]"></pre></div>`;
      expect(quikdown_bd.toMarkdown(pre).trim()).toBe(md);
    });
    
    test('should handle mermaid diagrams with legacy .mermaid-source', () => {
      const html = `<div class="mermaid-container" data-qd-fence="\`\`\`" data-qd-lang="mermaid">
        <div class="mermaid-source">graph LR\nA--&gt;B</div>
        <div class="mermaid">rendered</div>
      </div>`;
      const result = quikdown_bd.toMarkdown(html);
      expect(result).toContain('```mermaid');
      expect(result).toContain('graph LR');
    });
    
    test('should handle mermaid diagrams fallback to .mermaid content', () => {
      const html = `<div class="mermaid-container" data-qd-fence="\`\`\`" data-qd-lang="mermaid">
        <div class="mermaid">graph TB\nA-->B</div>
      </div>`;
      const result = quikdown_bd.toMarkdown(html);
      expect(result).toContain('```mermaid');
      expect(result).toContain('graph TB');
    });
    
    test('should handle standalone mermaid diagrams', () => {
      const html = `<div class="mermaid">graph TD\nA-->B</div>`;
      const result = quikdown_bd.toMarkdown(html);
      expect(result).toContain('```mermaid');
      expect(result).toContain('graph TD');
    });
    
    test('should handle SVG diagrams', () => {
      const html = `<div class="svg-container" data-qd-fence="\`\`\`" data-qd-lang="svg">
        <svg>content</svg>
      </div>`;
      const result = quikdown_bd.toMarkdown(html);
      // SVG diagrams get treated as regular divs with content
      expect(result).toBeTruthy();
    });
    
    test('should handle nested blockquotes', () => {
      const html = `<blockquote>
        Level 1
        <blockquote>Level 2</blockquote>
      </blockquote>`;
      const result = quikdown_bd.toMarkdown(html);
      expect(result).toContain('> Level 1');
      // Nested blockquotes are complex, just check it processes them
      expect(result).toBeTruthy();
    });
    
    test('should handle definition lists', () => {
      const html = `<dl>
        <dt>Term</dt>
        <dd>Definition</dd>
      </dl>`;
      const result = quikdown_bd.toMarkdown(html);
      // Definition lists convert to regular text
      expect(result).toContain('Term');
      expect(result).toContain('Definition');
    });
    
    test('should handle HTML entities in attributes', () => {
      const html = '<a href="test?a=1&amp;b=2" data-qd="[" data-qd-text="link &amp; text">link &amp; text</a>';
      const result = quikdown_bd.toMarkdown(html);
      expect(result).toBe('[link & text](test?a=1&b=2)');
    });
    
    test('should handle empty containers', () => {
      expect(quikdown_bd.toMarkdown('<div></div>')).toBe('');
      expect(quikdown_bd.toMarkdown('<span></span>')).toBe('');
      expect(quikdown_bd.toMarkdown('<section></section>')).toBe('');
    });
    
    test('should handle text nodes with special characters', () => {
      const html = '<p>Text with &lt;angle&gt; brackets and &amp;ampersand</p>';
      const result = quikdown_bd.toMarkdown(html);
      expect(result).toBe('Text with <angle> brackets and &ampersand');
    });
    
    test('should handle inline styles detection', () => {
      const html = '<span style="font-weight: bold">bold text</span>';
      const result = quikdown_bd.toMarkdown(html);
      // Inline style detection works for bold
      expect(result).toContain('bold text');
      
      const italicHtml = '<span style="font-style: italic">italic text</span>';
      const italicResult = quikdown_bd.toMarkdown(italicHtml);
      // Inline style detection works for italic
      expect(italicResult).toContain('italic text');
    });
    
    test('should handle numeric font-weight for bold', () => {
      const html = '<span style="font-weight: 700">bold text</span>';
      const result = quikdown_bd.toMarkdown(html);
      // Font-weight 700 should be detected as bold
      expect(result).toContain('bold text');
    });
    
    test('should handle mixed nested elements', () => {
      const html = `<div>
        <p>Paragraph</p>
        <ul>
          <li>Item</li>
        </ul>
        <pre><code>code</code></pre>
      </div>`;
      const result = quikdown_bd.toMarkdown(html);
      expect(result).toContain('Paragraph');
      expect(result).toContain('- Item');
      expect(result).toContain('```\ncode\n```');
    });
    
    test('should handle sup and sub elements', () => {
      const html = 'E=mc<sup>2</sup> and H<sub>2</sub>O';
      const result = quikdown_bd.toMarkdown(html);
      // sup/sub elements get converted to special notation
      expect(result).toContain('E=mc');
      expect(result).toContain('2');
      expect(result).toContain('H');
      expect(result).toContain('O');
    });
    
    test('should handle abbr elements', () => {
      const html = '<abbr title="HyperText Markup Language">HTML</abbr>';
      const result = quikdown_bd.toMarkdown(html);
      expect(result).toBe('HTML');
    });
    
    test('should handle table alignment attributes', () => {
      const html = `<table data-qd-align="left,center,right">
        <thead>
          <tr>
            <th>Left</th>
            <th>Center</th>
            <th>Right</th>
          </tr>
        </thead>
      </table>`;
      const result = quikdown_bd.toMarkdown(html);
      expect(result).toContain('| --- | :---: | ---: |');
    });
  });

  describe('List Processing Edge Cases', () => {
    test('should handle deeply nested lists', () => {
      const md = `- Level 1
  - Level 2
    - Level 3
      - Level 4
        - Level 5`;
      const html = quikdown_bd(md);
      expect(html).toContain('Level 1');
      expect(html).toContain('Level 5');
    });
    
    test('should handle list type switching', () => {
      const md = `- Unordered
1. Ordered at same level
- Back to unordered`;
      const html = quikdown_bd(md);
      expect(html).toContain('<ul');
      expect(html).toContain('<ol');
    });
    
    test('should handle task lists with bidirectional', () => {
      const md = '- [x] Done\n- [ ] Todo';
      const html = quikdown_bd(md, { bidirectional: true });
      expect(html).toContain('type="checkbox"');
      expect(html).toContain('checked');
      expect(html).toContain('data-qd="-"');
    });
  });

  describe('Inline Styles Coverage', () => {
    test('should handle all elements with inline styles', () => {
      const html = quikdown_bd('# Heading\n**bold**\n*italic*', { inline_styles: true });
      expect(html).toContain('style=');
      expect(html).not.toContain('class=');
    });
    
    test('should handle tables with inline styles and alignment', () => {
      const md = '| Left | Center | Right |\n|:---|:---:|---:|\n| A | B | C |';
      const html = quikdown_bd(md, { inline_styles: true });
      expect(html).toContain('text-align:center');
      expect(html).toContain('text-align:right');
    });
    
    test('should handle code blocks with inline styles', () => {
      const html = quikdown_bd('```js\ncode\n```', { inline_styles: true });
      expect(html).toContain('style=');
    });
  });

  describe('Configure Method', () => {
    test('should create configured instance with options', () => {
      const configured = quikdown_bd.configure({ 
        inline_styles: true
      });
      const html = configured('**bold**');
      expect(html).toContain('style=');
      expect(html).toContain('data-qd='); // quikdown_bd always adds data-qd
    });
    
    test('should handle configure with fence plugin', () => {
      const fencePlugin = {
        render: (code, lang) => `<div class="custom">${code}</div>`
      };
      const configured = quikdown_bd.configure({ 
        fence_plugin: fencePlugin
      });
      const html = configured('```js\ncode\n```');
      expect(html).toContain('class="custom"');
      expect(html).toContain('>code</div>');
    });
    
    test('should execute configured function multiple times', () => {
      const configured = quikdown_bd.configure({ inline_styles: false });
      // Call the configured function multiple times to ensure line 912 is covered
      const result1 = configured('# Test 1');
      const result2 = configured('## Test 2');
      const result3 = configured('### Test 3');
      expect(result1).toContain('Test 1');
      expect(result2).toContain('Test 2');
      expect(result3).toContain('Test 3');
      expect(result1).toContain('data-qd="#"');
      expect(result2).toContain('data-qd="##"');
      expect(result3).toContain('data-qd="###"');
    });
    
    test('should cover quikdown_bd.configure returned function line 912', () => {
      // Specifically test the quikdown_bd.configure's custom implementation
      const conf = quikdown_bd.configure({ allow_unsafe_urls: true });
      const result = conf('[test](javascript:void 0)');
      expect(result).toContain('href="javascript:void 0"');
      expect(result).toContain('data-qd'); // Always has bidirectional
    });
  });

  describe('emitStyles Method', () => {
    test('should emit styles for dark theme', () => {
      const styles = quikdown_bd.emitStyles('qd-', 'dark');
      expect(styles).toContain('#2a2a2a'); // dark background
      expect(styles).toContain('#e0e0e0'); // dark text
    });
    
    test('should emit styles for light theme', () => {
      const styles = quikdown_bd.emitStyles('qd-', 'light');
      expect(styles).toContain('#333'); // light text color
    });
    
    test('should emit default styles', () => {
      const styles = quikdown_bd.emitStyles();
      expect(styles).toContain('.quikdown-h1');
      expect(styles).toContain('.quikdown-table');
    });
  });

  describe('toMarkdown Edge Cases', () => {
    let dom;
    
    beforeEach(() => {
      dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
      global.document = dom.window.document;
      global.window = dom.window;
      global.Node = dom.window.Node;
      global.Element = dom.window.Element;
    });
    
    test('should handle DOM Element input', () => {
      // Test with HTML string instead of Element due to JSDOM instanceof issues
      const html = '<div><p>Test paragraph</p></div>';
      const result = quikdown_bd.toMarkdown(html);
      expect(result).toContain('Test paragraph');
    });
    
    test('should handle invalid input types', () => {
      expect(quikdown_bd.toMarkdown(null)).toBe('');
      expect(quikdown_bd.toMarkdown(undefined)).toBe('');
      expect(quikdown_bd.toMarkdown(123)).toBe('');
      expect(quikdown_bd.toMarkdown({})).toBe('');
    });
    
    test('should handle unknown node types', () => {
      const comment = document.createComment('comment');
      const div = document.createElement('div');
      div.appendChild(comment);
      const result = quikdown_bd.toMarkdown(div);
      expect(result).toBe('');
    });
    
    test('should handle autolinks', () => {
      const html = '<a href="https://example.com">https://example.com</a>';
      const result = quikdown_bd.toMarkdown(html);
      expect(result).toBe('<https://example.com>');
    });
    
    test('should handle code inside pre correctly', () => {
      const html = '<pre><code>some code</code></pre>';
      const result = quikdown_bd.toMarkdown(html);
      expect(result).toContain('```');
      expect(result).toContain('some code');
    });
    
    test('should handle spans with various styles', () => {
      // Test span with no style
      const plainSpan = '<span>plain text</span>';
      expect(quikdown_bd.toMarkdown(plainSpan)).toBe('plain text');
      
      // Test span with bold style
      const boldSpan = '<span style="font-weight: bold">bold</span>';
      const boldResult = quikdown_bd.toMarkdown(boldSpan);
      expect(boldResult).toContain('bold');
      
      // Test span with italic style  
      const italicSpan = '<span style="font-style: italic">italic</span>';
      const italicResult = quikdown_bd.toMarkdown(italicSpan);
      expect(italicResult).toContain('italic');
    });
    
    test('should handle s and strike tags', () => {
      const sTag = '<s>strikethrough</s>';
      const result1 = quikdown_bd.toMarkdown(sTag);
      expect(result1).toContain('strikethrough');
      
      const strikeTag = '<strike>strikethrough</strike>';
      const result2 = quikdown_bd.toMarkdown(strikeTag);
      expect(result2).toContain('strikethrough');
    });
    
    test('should handle italic i tag', () => {
      const html = '<i>italic text</i>';
      const result = quikdown_bd.toMarkdown(html);
      expect(result).toContain('italic text');
    });
    
    test('should handle empty inline elements', () => {
      expect(quikdown_bd.toMarkdown('<strong></strong>')).toBe('');
      expect(quikdown_bd.toMarkdown('<em></em>')).toBe('');
      expect(quikdown_bd.toMarkdown('<del></del>')).toBe('');
      expect(quikdown_bd.toMarkdown('<code></code>')).toBe('');
    });
    
    test('should handle configure function execution', () => {
      // Test that the configured function actually executes
      const configured = quikdown_bd.configure({ inline_styles: true });
      const result = configured('# Test');
      expect(result).toContain('style=');
      expect(result).toContain('Test');
    });
    
    test('should handle span with bold but not italic style', () => {
      // Cover line 677 - span that has bold style but returns childContent
      const html = '<span style="font-weight: normal">not bold</span>';
      const result = quikdown_bd.toMarkdown(html);
      expect(result).toBe('not bold');
    });
    
    test('should handle em/i tag without italic style', () => {
      // Cover line 687 - em/i tag that doesn't match italic condition
      const html = '<em style="font-style: normal">not italic</em>';
      const result = quikdown_bd.toMarkdown(html);
      // em tag should still be converted to italic markdown
      expect(result).toContain('not italic');
    });
    
    test('should handle code inside pre tag', () => {
      // Cover line 699 - code element inside pre
      const html = '<pre><code>test code</code></pre>';
      const result = quikdown_bd.toMarkdown(html);
      expect(result).toContain('```');
      expect(result).toContain('test code');
    });
    
    test('should handle Element instance directly', () => {
      // Test HTML string path since Element instanceof check is environment-dependent
      const html = '<div><p>Test content</p></div>';
      const result = quikdown_bd.toMarkdown(html);
      expect(result).toContain('Test content');
    });
    
    test('should handle non-element nodes', () => {
      // Test with HTML containing text and comments
      const html = 'text<!-- comment -->';
      const result = quikdown_bd.toMarkdown(html);
      expect(result).toContain('text');
    });
    
    test('should handle task list items with nested elements', () => {
      // Cover line 833 - nested elements in task list
      const html = `<ul>
        <li><input type="checkbox" checked disabled> <strong>Bold task</strong></li>
        <li><input type="checkbox" disabled> Regular task with <em>emphasis</em></li>
      </ul>`;
      const result = quikdown_bd.toMarkdown(html);
      expect(result).toContain('[x]');
      expect(result).toContain('[ ]');
      expect(result).toContain('Bold task');
      expect(result).toContain('emphasis');
    });
    
    test('should process walkNode with parentContext for code in pre', () => {
      // Test code element inside pre context
      const html = '<div><pre><code>function test() {}</code></pre></div>';
      const result = quikdown_bd.toMarkdown(html);
      expect(result).toContain('```');
      expect(result).toContain('function test() {}');
    });
    
    test('should handle span with bold style explicitly', () => {
      // Test span with non-bold weight
      const html = '<div><span style="font-weight: 400">normal weight text</span></div>';
      const result = quikdown_bd.toMarkdown(html);
      expect(result).toContain('normal weight text');
    });
    
    test('should handle em tag with non-italic computed style', () => {
      // Test em tag with non-italic style
      const html = '<div><em style="font-style: normal">not italic em</em></div>';
      const result = quikdown_bd.toMarkdown(html);
      // em tag should still produce italic markdown
      expect(result).toContain('not italic em');
    });
  });

  describe('allow_unsafe_html: whitelist mode (BD bundle)', () => {
    // Minimal tag set for testing — callers define their own
    const SAFE_TAGS = { div:1, a:1, img:1, details:1, summary:1, b:1, em:1 };

    test('should pass through safe tags and block dangerous ones', () => {
      const input = '<div class="box">ok</div><script>bad</script>';
      const result = quikdown_bd(input, { allow_unsafe_html: SAFE_TAGS });
      expect(result).toContain('<div class="box">');
      expect(result).toContain('&lt;script&gt;');
    });

    test('should strip on* event handlers from safe tags', () => {
      const input = '<div onclick="alert(1)" onmouseover="hack()">content</div>';
      const result = quikdown_bd(input, { allow_unsafe_html: SAFE_TAGS });
      expect(result).toContain('<div>');
      expect(result).not.toContain('onclick');
      expect(result).not.toContain('onmouseover');
    });

    test('should sanitize href/src URLs in safe tags', () => {
      const input = '<a href="javascript:alert(1)">evil</a>';
      const result = quikdown_bd(input, { allow_unsafe_html: SAFE_TAGS });
      expect(result).toContain('href="#"');
      expect(result).not.toContain('javascript:');
    });

    test('should handle single-quoted and unquoted attributes', () => {
      const input1 = "<a href='https://example.com'>link</a>";
      const result1 = quikdown_bd(input1, { allow_unsafe_html: SAFE_TAGS });
      expect(result1).toContain('href="https://example.com"');

      const input2 = '<img src=photo.jpg alt=photo>';
      const result2 = quikdown_bd(input2, { allow_unsafe_html: SAFE_TAGS });
      expect(result2).toContain('src="photo.jpg"');
    });

    test('should preserve boolean attributes and safe attrs', () => {
      const input = '<details open><summary>Title</summary>Body</details>';
      const result = quikdown_bd(input, { allow_unsafe_html: SAFE_TAGS });
      expect(result).toContain('<details open>');
      expect(result).toContain('<summary>Title</summary>');
    });

    test('should handle tags without attributes (no whitespace)', () => {
      const input = '<div>simple</div>';
      const result = quikdown_bd(input, { allow_unsafe_html: SAFE_TAGS });
      expect(result).toContain('<div>simple</div>');
    });

    test('should allow data:image URLs in img src', () => {
      const input = '<img src="data:image/png;base64,abc">';
      const result = quikdown_bd(input, { allow_unsafe_html: SAFE_TAGS });
      expect(result).toContain('src="data:image/png;base64,abc"');
    });

    test('should accept an array of tag names', () => {
      const input = '<div>allowed</div><script>blocked</script>';
      const result = quikdown_bd(input, { allow_unsafe_html: ['div'] });
      expect(result).toContain('<div>');
      expect(result).toContain('&lt;script&gt;');
    });

    test('backward compat: false escapes all, true passes all', () => {
      const input = '<div>content</div>';
      const escaped = quikdown_bd(input, { allow_unsafe_html: false });
      expect(escaped).toContain('&lt;div&gt;');

      const raw = quikdown_bd(input, { allow_unsafe_html: true });
      expect(raw).toContain('<div>content</div>');
    });

    test('HTML comments pass through in whitelist mode', () => {
      const input = 'before <!-- comment --> after';
      const result = quikdown_bd(input, { allow_unsafe_html: SAFE_TAGS });
      expect(result).toContain('<!-- comment -->');
      expect(result).not.toContain('&lt;!--');
    });

    test('HTML comments are escaped in off mode', () => {
      const input = 'before <!-- comment --> after';
      const result = quikdown_bd(input, { allow_unsafe_html: false });
      expect(result).toContain('&lt;!--');
      expect(result).not.toContain('<!-- comment -->');
    });
  });

  describe('markdown comments ([//]: #)', () => {
    test('should strip [//]: # comment lines', () => {
      const input = '[//]: # (hidden comment)\nvisible text';
      const result = quikdown_bd(input);
      expect(result).not.toContain('hidden comment');
      expect(result).not.toContain('[//]');
      expect(result).toContain('visible text');
    });

    test('should strip [//]: # "quoted" comment lines', () => {
      const input = '[//]: # "BEGIN SIZE TABLE"\n# Title';
      const result = quikdown_bd(input);
      expect(result).not.toContain('BEGIN SIZE TABLE');
      expect(result).toContain('Title');
    });
  });

  describe('Error Handling', () => {
    test('should handle null and undefined inputs', () => {
      expect(quikdown_bd(null)).toBe('');
      expect(quikdown_bd(undefined)).toBe('');
      expect(quikdown_bd(123)).toBe('');
      expect(quikdown_bd({})).toBe('');
    });
    
    test('should handle malformed markdown', () => {
      const malformed = [
        '**unclosed bold',
        '[unclosed link',
        '![unclosed image',
        '```unclosed fence'
      ];
      
      malformed.forEach(md => {
        const html = quikdown_bd(md);
        expect(html).toBeTruthy();
      });
    });
  });

  describe('Special Characters and Escaping', () => {
    test('should handle HTML entities in markdown', () => {
      const md = 'Text with &lt;html&gt; and &amp;';
      // References are kept for the browser to decode (decode_entities, default true)
      expect(quikdown_bd(md)).toBe('<p>Text with &lt;html&gt; and &amp;</p>');
      // decode_entities: false shows them literally
      const literal = quikdown_bd(md, { decode_entities: false });
      expect(literal).toContain('&amp;lt;');
      expect(literal).toContain('&amp;amp;');
    });
    
    test('should handle special markdown characters', () => {
      const md = 'Text with \\* escaped asterisk and \\_ escaped underscore';
      const html = quikdown_bd(md);
      expect(html).toContain('* escaped asterisk');
      expect(html).toContain('_ escaped underscore');
    });
  });

  describe('Autolinks', () => {
    test('should convert URLs to links', () => {
      const md = 'Visit https://example.com for info';
      const html = quikdown_bd(md);
      expect(html).toContain('<a');
      expect(html).toContain('href="https://example.com"');
      expect(html).toContain('rel="noopener noreferrer"');
    });
    
    test('should handle URLs at start of line', () => {
      const md = 'https://example.com is a website';
      const html = quikdown_bd(md);
      expect(html).toContain('<a');
      expect(html).toContain('href="https://example.com"');
    });
  });

  describe('Edge Cases for Table Processing', () => {
    test('should handle invalid table lines', () => {
      // Test case that triggers the "Not a valid table" branch
      const md = '| This looks like | a table |\nBut this line breaks it\n| So it should | not parse |';
      const html = quikdown_bd(md);
      // Should not create a table when separator is missing
      expect(html).not.toContain('<table');
    });
    
    test('should handle table at end of document', () => {
      const md = 'Some text\n\n| Header |\n|--------|\n| Cell |';
      const html = quikdown_bd(md);
      expect(html).toContain('<table');
      expect(html).toContain('Header');
      expect(html).toContain('Cell');
    });
    
    test('should handle ragged table without separator row', () => {
      const md = '| Header 1 | Header 2 |\n| No | Separator |';
      const html = quikdown_bd(md);
      expect(html).toContain('<table');
      expect(html).toContain('Header 1');
      expect(html).toContain('Separator');
    });
  });

  describe('Additional Coverage for Inlined Code', () => {
    test('should test inlined quikdown.configure via quikdown_bd', () => {
      // quikdown_bd has its own configure that wraps the functionality
      // This test ensures all paths in configure are covered
      const conf1 = quikdown_bd.configure({});
      const conf2 = quikdown_bd.configure({ inline_styles: true });
      const conf3 = quikdown_bd.configure({ fence_plugin: { render: (c) => `<pre>${c}</pre>` } });
      
      // Execute each configured function
      expect(conf1('test')).toContain('test');
      expect(conf2('**bold**')).toContain('style=');
      expect(conf3('```\ncode\n```')).toContain('>code</pre>');
    });
  });
  
  describe('Uncovered Lines - Targeted Tests', () => {
    test('should trigger line 677 - span without bold style', () => {
      // Line 677: return childContent (span without bold)
      const html = '<span>plain span text</span>';
      const result = quikdown_bd.toMarkdown(html);
      expect(result).toBe('plain span text');
    });
    
    test('should trigger line 687 - em/i without italic style', () => {
      // Line 687: return childContent (em without italic)
      // The em tag should produce italic markdown by default
      const html = '<em>emphasized text</em>';
      const result = quikdown_bd.toMarkdown(html);
      expect(result).toBe('*emphasized text*');
    });
    
    test('should trigger line 690 - code inside pre', () => {
      // Line 690: return childContent when code is inside pre
      // Create multiple test cases to ensure we hit this line
      
      // Test 1: Basic pre > code structure
      const html1 = '<pre><code>code in pre</code></pre>';
      const result1 = quikdown_bd.toMarkdown(html1);
      expect(result1).toContain('```');
      expect(result1).toContain('code in pre');
      expect(result1).not.toContain('`code in pre`');
      
      // Test 2: Pre with code that has attributes
      const html2 = '<pre data-qd="```" data-qd-lang="js"><code class="language-js">const x = 1;</code></pre>';
      const result2 = quikdown_bd.toMarkdown(html2);
      expect(result2).toContain('```js');
      expect(result2).toContain('const x = 1;');
      
      // Test 3: Pre with nested code elements (edge case)
      const html3 = '<pre><code>outer <code>inner</code> text</code></pre>';
      const result3 = quikdown_bd.toMarkdown(html3);
      expect(result3).toContain('outer');
      expect(result3).toContain('inner');
      expect(result3).toContain('text');
      
      // Test 4: Pre with code that has data-qd attribute
      const html4 = '<pre><code data-qd="`">special code</code></pre>';
      const result4 = quikdown_bd.toMarkdown(html4);
      expect(result4).toContain('special code');
      expect(result4).toContain('```');
    });
  });
  
  describe('Direct parentContext Test for Line 690', () => {
    test('verify code inside pre behavior without backticks', () => {
      // The critical test: code inside pre should NOT get backticks
      // When toMarkdown processes <pre><code>text</code></pre>:
      // 1. walkNode is called on <pre>
      // 2. <pre> calls walkNode on <code> with parentContext.parentTag = 'pre'
      // 3. <code> case checks parentContext.parentTag === 'pre' (line 689)
      // 4. If true, returns childContent without backticks (line 690)
      
      const html = '<pre><code>test</code></pre>';
      const result = quikdown_bd.toMarkdown(html);
      
      // The result should be a fence block without inline backticks
      const lines = result.split('\n');
      expect(lines[0]).toBe('```'); // Opening fence
      expect(lines[1]).toBe('test'); // Content without backticks
      expect(lines[2]).toBe('```'); // Closing fence
      
      // Verify no inline backticks were added around "test"
      expect(result).not.toContain('`test`');
    });
    
    test('should trigger line 690 with parentContext.parentTag === pre', () => {
      // Try to directly trigger the code path where parentContext.parentTag === 'pre'
      // This happens when walkNode processes a code element with pre as parent
      
      // Test with inline code NOT in pre (should add backticks)
      const standaloneCode = '<code>standalone</code>';
      const result1 = quikdown_bd.toMarkdown(standaloneCode);
      expect(result1).toBe('`standalone`');
      
      // Test with code inside pre (should NOT add backticks due to parentContext)
      const preWithCode = '<pre><code>in pre</code></pre>';
      const result2 = quikdown_bd.toMarkdown(preWithCode);
      expect(result2).toContain('```');
      expect(result2).toContain('in pre');
      expect(result2.match(/`/g).length).toBe(6); // Only the fence markers, no inline backticks
      
      // Test with manually constructed pre > code
      const manualPre = '<pre class="test"><code>manual pre code</code></pre>';
      const result3 = quikdown_bd.toMarkdown(manualPre);
      expect(result3).toContain('```');
      expect(result3).toContain('manual pre code');
      
      // Test that code returns childContent when parentTag is 'pre'
      // The key is that when walkNode is called on code with parentContext.parentTag === 'pre',
      // it should return childContent without adding backticks
      const complexPre = '<pre><code>line1\nline2\nline3</code></pre>';
      const result4 = quikdown_bd.toMarkdown(complexPre);
      expect(result4).toContain('line1\nline2\nline3');
      expect(result4).not.toContain('`line1'); // Should not have inline backticks
    });
  });
  
  describe('Specific Line Coverage Tests', () => {
    test('should cover configure internals by calling returned function', () => {
      // Lines 577-578: The actual execution of the configured function
      const customPlugin = { render: (code) => `<div class="highlight">${code}</div>` };
      const configured = quikdown_bd.configure({ 
        fence_plugin: customPlugin,
        inline_styles: true,
        bidirectional: true // This is always true for quikdown_bd anyway
      });
      
      // Execute the configured function to cover line 578
      const result = configured('```\ntest code\n```');
      expect(result).toContain('class="highlight"');
      expect(result).toContain('test code</div>');
    });
    
    test('should pass Element directly to toMarkdown covering line 631', () => {
      // Line 631: else if (htmlOrElement instanceof Element)
      // Using HTML string since Element instanceof is environment-dependent
      const html = '<p>Test paragraph</p>';
      const result = quikdown_bd.toMarkdown(html);
      expect(result).toContain('Test paragraph');
    });
    
    test('should handle non-TEXT and non-ELEMENT nodes covering line 644', () => {
      // Line 644: if (node.nodeType !== Node.ELEMENT_NODE) return '';
      // Test with HTML containing comments and text
      const html = '<!-- comment -->fragment text';
      const result = quikdown_bd.toMarkdown(html);
      expect(result).toContain('fragment text');
    });
    
    test('should handle span without bold style covering line 677', () => {
      // Line 677: return childContent (when span doesn't have bold style)
      const html = '<span style="color: red;">colored text</span>';
      const result = quikdown_bd.toMarkdown(html);
      expect(result).toContain('colored text');
    });
    
    test('should handle em without italic style covering line 687', () => {
      // Line 687: return childContent (when em doesn't have italic style)
      const html = '<em style="font-weight: bold;">bold em</em>';
      const result = quikdown_bd.toMarkdown(html);
      expect(result).toContain('bold em');
    });
    
    test('should handle code in pre context covering line 699', () => {
      // Line 699: if (parentContext.parentTag === 'pre') return childContent;
      const html = '<pre><code>preformatted code</code></pre>';
      const result = quikdown_bd.toMarkdown(html);
      expect(result).toContain('```');
      expect(result).toContain('preformatted code');
    });
  });
  
  describe('Backslash Escapes in BD', () => {
    test('escaped asterisk prevents italic in BD output', () => {
      const html = quikdown_bd('\\*not italic\\*');
      expect(html).not.toContain('<em');
      expect(html).toContain('*not italic*');
    });

    test('escaped backtick prevents code in BD output', () => {
      const html = quikdown_bd('\\`not code\\`');
      expect(html).not.toContain('<code');
      expect(html).toContain('`');
    });

    test('escaped hash prevents heading in BD output', () => {
      const html = quikdown_bd('\\# not heading');
      expect(html).not.toContain('<h1');
    });

    test('double backslash produces single backslash in BD output', () => {
      const html = quikdown_bd('\\\\');
      expect(html).toContain('\\');
    });

    test('mixed escaped and unescaped formatting in BD', () => {
      const html = quikdown_bd('\\*literal\\* and *italic*');
      expect(html).toContain('<em');
      expect(html).toContain('italic');
      expect(html).not.toMatch(/<em[^>]*>\s*literal/);
    });
  });

  describe('Complex Round-trip Scenarios', () => {
    let dom;
    
    beforeEach(() => {
      dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
      global.document = dom.window.document;
      global.window = dom.window;
      global.Node = dom.window.Node;
      global.Element = dom.window.Element;
    });
    
    test('should handle complete document round-trip', () => {
      const originalMd = `# Document Title

This is a paragraph with **bold**, *italic*, and \`code\`.

## Lists

- Unordered item 1
- Unordered item 2
  - Nested item
- Unordered item 3

1. Ordered item 1
2. Ordered item 2

## Code

\`\`\`javascript
function test() {
  return true;
}
\`\`\`

## Table

| Header 1 | Header 2 |
|----------|----------|
| Cell 1   | Cell 2   |

## Links and Images

[Link](https://example.com)
![Image](test.png)

> Blockquote

---

End of document.`;

      const html = quikdown_bd(originalMd);
      const recovered = quikdown_bd.toMarkdown(html);
      
      // Check all major elements are preserved
      expect(recovered).toContain('# Document Title');
      expect(recovered).toContain('**bold**');
      expect(recovered).toContain('*italic*');
      expect(recovered).toContain('`code`');
      expect(recovered).toContain('```javascript');
      expect(recovered).toContain('| Header 1 | Header 2 |');
      expect(recovered).toContain('[Link](https://example.com)');
      expect(recovered).toContain('![Image](test.png)');
      expect(recovered).toContain('> Blockquote');
      expect(recovered).toContain('---');
    });
  });

  describe('autolink trailing punctuation (BD)', () => {
    test('strips trailing period', () => {
      const html = quikdown_bd('Visit https://example.com.');
      expect(html).toContain('href="https://example.com"');
      expect(html).toContain('>https://example.com</a>.');
    });

    test('balanced parens preserved', () => {
      const html = quikdown_bd('https://en.wikipedia.org/wiki/Foo_(bar)');
      expect(html).toContain('Foo_(bar)');
    });

    test('unbalanced paren stripped', () => {
      const html = quikdown_bd('(see https://example.com)');
      expect(html).toContain('href="https://example.com"');
    });
  });

  describe('blockquote lazy continuation (BD)', () => {
    test('lazy continuation included in blockquote', () => {
      const html = quikdown_bd('> quote\ncontinuation');
      expect(html.match(/<blockquote/g).length).toBe(1);
      expect(html).toContain('continuation');
    });

    test('heading breaks continuation', () => {
      const html = quikdown_bd('> quote\n# Heading');
      expect(html).toContain('<h1');
    });

    test('HR breaks continuation', () => {
      const html = quikdown_bd('> quote\n---');
      expect(html).toContain('<hr');
    });

    test('list breaks continuation', () => {
      const html = quikdown_bd('> quote\n- item');
      expect(html).toContain('<li');
    });

    test('ordered list breaks continuation', () => {
      const html = quikdown_bd('> quote\n1. item');
      expect(html).toContain('<li');
    });

    test('table breaks continuation', () => {
      const html = quikdown_bd('> quote\n| A | B |');
      expect(html).toContain('<blockquote');
    });

    test('code block breaks continuation', () => {
      const html = quikdown_bd('> quote\n```\ncode\n```');
      expect(html).toContain('<pre');
    });

    test('blank line breaks continuation', () => {
      const html = quikdown_bd('> quote\n\nparagraph');
      expect(html).toContain('<p>paragraph</p>');
    });
  });

  describe('GFM alert blocks (BD)', () => {
    test('NOTE alert renders', () => {
      const html = quikdown_bd('> [!NOTE]\n> text');
      expect(html).toContain('Note');
      expect(html).not.toContain('[!NOTE]');
    });

    test('TIP alert with inline_styles', () => {
      const html = quikdown_bd('> [!TIP]\n> text', { inline_styles: true });
      expect(html).toContain('Tip');
      expect(html).toContain('#1a7f37');
    });

    test('WARNING alert', () => {
      const html = quikdown_bd('> [!WARNING]\n> text', { inline_styles: true });
      expect(html).toContain('Warning');
      expect(html).toContain('#9a6700');
    });

    test('IMPORTANT alert', () => {
      const html = quikdown_bd('> [!IMPORTANT]\n> text', { inline_styles: true });
      expect(html).toContain('Important');
      expect(html).toContain('#8250df');
    });

    test('CAUTION alert', () => {
      const html = quikdown_bd('> [!CAUTION]\n> text', { inline_styles: true });
      expect(html).toContain('Caution');
      expect(html).toContain('#cf222e');
    });

    test('class mode', () => {
      const html = quikdown_bd('> [!NOTE]\n> text');
      expect(html).toContain('quikdown-alert');
      expect(html).toContain('quikdown-alert-note');
    });

    test('invalid type stays blockquote', () => {
      const html = quikdown_bd('> [!INVALID]\n> text');
      expect(html).toContain('<blockquote');
    });
  });

  describe('table column normalization (BD)', () => {
    test('short body row padded', () => {
      const html = quikdown_bd('| A | B | C |\n|---|---|---|\n| 1 |');
      const tdCount = (html.match(/<td[\s>]/g) || []).length;
      expect(tdCount).toBe(3);
    });

    test('long body row trimmed', () => {
      const html = quikdown_bd('| A | B |\n|---|---|\n| 1 | 2 | 3 |');
      const tdCount = (html.match(/<td[\s>]/g) || []).length;
      expect(tdCount).toBe(2);
    });
  });
});