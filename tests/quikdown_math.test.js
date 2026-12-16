/**
 * @jest-environment jsdom
 *
 * Dollar math (issue #61): the `math` option of quikdown, quikdown_bd
 * (including the HTML → markdown round-trip), quikdown_ast and the
 * modules built on it (JSON, YAML, AST → HTML).
 */
import quikdown from '../dist/quikdown.esm.js';
import quikdown_bd from '../dist/quikdown_bd.esm.js';
import quikdown_ast from '../dist/quikdown_ast.esm.js';
import quikdown_json from '../dist/quikdown_json.esm.js';
import quikdown_yaml from '../dist/quikdown_yaml.esm.js';
import quikdown_ast_html from '../dist/quikdown_ast_html.esm.js';

const M = { math: true };
const span = (tex) => `<span class="quikdown-math">\\(${tex}\\)</span>`;

describe('quikdown: math option off (default)', () => {
    const docs = [
        'The area is $A = \\pi r^2$.',
        '$$\nx^2\n$$',
        '$$x$$',
        'Escaped \\$5 stays as it was.',
        '$a_1 * b_2$ and *x*',
    ];

    test.each(docs)('output is unchanged by the new code: %j', (doc) => {
        expect(quikdown(doc)).toBe(quikdown(doc, { math: false }));
    });

    test('dollars are plain text', () => {
        expect(quikdown('The area is $A = \\pi r^2$.')).toBe('<p>The area is $A = \\pi r^2$.</p>');
        expect(quikdown('$$x$$')).toBe('<p>$$x$$</p>');
        // \$ is not an escape without the option
        expect(quikdown('a \\$ b')).toBe('<p>a \\$ b</p>');
    });
});

describe('quikdown: inline math', () => {
    test('the issue example', () => {
        const md = "The area of a circle is $A = \\pi r^2$, and Euler's identity\n$e^{i\\pi} + 1 = 0$ links five constants.";
        const html = quikdown(md, M);
        expect(html).toContain(span('A = \\pi r^2'));
        expect(html).toContain(span('e^{i\\pi} + 1 = 0'));
    });

    test('contents are left alone: no emphasis inside math', () => {
        expect(quikdown('$a_1 * b_2$ and $x_1 * y_2$', M))
            .toBe(`<p>${span('a_1 * b_2')} and ${span('x_1 * y_2')}</p>`);
        expect(quikdown('$a_b_c$ and $**x**$', M)).toBe(`<p>${span('a_b_c')} and ${span('**x**')}</p>`);
    });

    test('math next to emphasis', () => {
        expect(quikdown('*$x$* and **$y$**', M))
            .toBe(`<p><em class="quikdown-em">${span('x')}</em> and <strong class="quikdown-strong">${span('y')}</strong></p>`);
    });

    test('prices stay text', () => {
        expect(quikdown('It costs $5 and $10.', M)).toBe('<p>It costs $5 and $10.</p>');
        expect(quikdown('From $5 to $10 per $x$.', M)).toBe(`<p>From $5 to $10 per ${span('x')}.</p>`);
    });

    test('whitespace rules: no space after the opening or before the closing $', () => {
        expect(quikdown('$ x$ and $x $ and $ x $', M)).toBe('<p>$ x$ and $x $ and $ x $</p>');
    });

    test('a closing $ followed by a digit does not close', () => {
        expect(quikdown('$x$1', M)).toBe('<p>$x$1</p>');
    });

    test('a single character is math', () => {
        expect(quikdown('let $x$ be', M)).toBe(`<p>let ${span('x')} be</p>`);
    });

    test('\\$ is a literal dollar', () => {
        expect(quikdown('\\$x\\$ and \\$5', M)).toBe('<p>$x$ and $5</p>');
    });

    test('\\$ inside math is kept for TeX', () => {
        expect(quikdown('$\\$5 + \\`$', M)).toBe(`<p>${span('\\$5 + \\`')}</p>`);
    });

    test('code spans are protected first', () => {
        expect(quikdown('`$x$` and $y$', M)).toBe(`<p><code class="quikdown-code">$x$</code> and ${span('y')}</p>`);
        // A span that would take in a code span is not math
        expect(quikdown('$a `b` c$', M)).toBe('<p>$a <code class="quikdown-code">b</code> c$</p>');
    });

    test('math does not cross a newline', () => {
        expect(quikdown('$a\nb$', M)).toBe('<p>$a\nb$</p>');
    });

    test('$$…$$ inside a line is inline math', () => {
        expect(quikdown('$$a$$ and $$b$$', M)).toBe(`<p>${span('a')} and ${span('b')}</p>`);
        expect(quikdown('see $$\\frac{1}{2}$$ here', M)).toBe(`<p>see ${span('\\frac{1}{2}')} here</p>`);
    });

    test('empty or whitespace-only $$ $$ stays text', () => {
        expect(quikdown('a $$ $$ b', M)).toBe('<p>a $$ $$ b</p>');
    });

    test('HTML in the TeX is escaped', () => {
        expect(quikdown('a $<b>&"\'$ c', M)).toBe(`<p>a ${span('&lt;b&gt;&amp;&quot;&#39;')} c</p>`);
        expect(quikdown('$<script>alert(1)</script>$', M)).not.toContain('<script>');
    });

    test('in headings, lists, blockquotes and table cells', () => {
        expect(quikdown('# Heading $x$', M)).toBe(`<h1 class="quikdown-h1">Heading ${span('x')}</h1>`);
        expect(quikdown('- item $x$', M)).toContain(`<li class="quikdown-li">item ${span('x')}</li>`);
        expect(quikdown('> quote $x$', M)).toContain(`quote ${span('x')}`);
        // The | inside math does not split the cell
        const table = quikdown('| a | b |\n|---|---|\n| $|x|$ | 2 |', M);
        expect(table).toContain(`<td class="quikdown-td">${span('|x|')}</td>`);
        expect(table.match(/<td/g)).toHaveLength(2);
    });

    test('heading ids use the TeX, not the placeholder', () => {
        expect(quikdown('# About $x$', { ...M, heading_ids: true })).toContain('id="about-x"');
    });

    test('in link text and footnotes', () => {
        expect(quikdown('[the $x$ link](https://e.x)', M)).toContain(`>the ${span('x')} link</a>`);
        const html = quikdown('Note[^1].\n\n[^1]: With $x^2$.', { ...M, footnotes: true });
        expect(html).toContain(`With ${span('x^2')}.`);
    });

    test('inline_styles: no class; the \\(…\\) delimiters remain', () => {
        expect(quikdown('a $x$ b', { ...M, inline_styles: true })).toBe('<p>a <span>\\(x\\)</span> b</p>');
    });

    test('works with allow_unsafe_html', () => {
        expect(quikdown('<b>$x$</b>', { ...M, allow_unsafe_html: true })).toBe(`<p><b>${span('x')}</b></p>`);
    });

    test('bidirectional output carries the marker and the source', () => {
        expect(quikdown('a $x<y$ b', { ...M, bidirectional: true }))
            .toBe('<p>a <span class="quikdown-math" data-qd="$" data-qd-source="x&lt;y">\\(x&lt;y\\)</span> b</p>');
        expect(quikdown('a $$x$$ b', { ...M, bidirectional: true })).toContain('data-qd="$$"');
    });
});

describe('quikdown: display math blocks', () => {
    const block = (tex) => `<pre class="quikdown-pre"><code class="language-math">${tex}</code></pre>`;

    test('$$ on its own lines', () => {
        expect(quikdown('$$\n\\sum_{n=1}^{\\infty} \\frac{1}{n^2} = \\frac{\\pi^2}{6}\n$$', M))
            .toBe(block('\\sum_{n=1}^{\\infty} \\frac{1}{n^2} = \\frac{\\pi^2}{6}'));
    });

    test('multi-line TeX, surrounding paragraphs and trailing spaces on the markers', () => {
        const html = quikdown('Before.\n\n$$  \na &= b \\\\\nc &= d\n$$ \n\nAfter.', M);
        expect(html).toBe(`<p>Before.</p>${block('a &amp;= b \\\\\nc &amp;= d')}<p>After.</p>`);
    });

    test('$$TeX$$ alone on a line', () => {
        expect(quikdown('$$x^2$$', M)).toBe(block('x^2'));
    });

    test('a block directly after paragraph text', () => {
        expect(quikdown('Text\n$$\nx\n$$', M)).toContain(block('x'));
        expect(quikdown('Text\n$$\nx\n$$', M)).toMatch(/^<p>Text\n?<\/p>/);
    });

    test('unclosed or empty blocks stay text', () => {
        expect(quikdown('$$\nx', M)).toBe('<p>$$\nx</p>');
        expect(quikdown('$$\n\n$$', M)).toBe('<p>$$</p><p>$$</p>');
    });

    test('$$ inside a code fence is code', () => {
        expect(quikdown('```\n$$\nx\n$$\n```', M)).toBe('<pre class="quikdown-pre"><code>$$\nx\n$$</code></pre>');
    });

    test('blocks go to fence_plugin as lang "math"', () => {
        const render = jest.fn((code, lang) => `<div class="m">${lang}:${code}</div>`);
        expect(quikdown('$$\nx^2\n$$', { ...M, fence_plugin: { render } })).toBe('<div class="m">math:x^2</div>');
        expect(render).toHaveBeenCalledWith('x^2', 'math');
    });

    test('bidirectional output records the $$ fence', () => {
        expect(quikdown('$$\nx\n$$', { ...M, bidirectional: true }))
            .toBe('<pre class="quikdown-pre" data-qd-fence="$$" data-qd-lang="math"><code class="language-math">x</code></pre>');
    });
});

describe('quikdown_bd: round-trip', () => {
    const roundTrip = (md, options = M) => quikdown_bd.toMarkdown(quikdown_bd(md, options), options);

    test.each([
        'The area is $A = \\pi r^2$ and $$e^{i\\pi}$$ inline.',
        '$$\n\\sum_{n=1}^{\\infty} \\frac{1}{n^2}\n$$',
        '# Heading $x$',
        '- item $x$\n- item $y_1$',
        '| a | b |\n| --- | --- |\n| $x_1$ | $|y|$ |',
        'It costs $5 and $10.',
        'Escaped \\$x\\$ stays escaped.',
        '$a<b$ and $c&d$',
    ])('%j', (md) => {
        expect(roundTrip(md)).toBe(md);
    });

    test('escaped dollars in math and math in heading ids, through quikdown_bd', () => {
        const html = quikdown_bd('# Cost \\* $\\$x$', { ...M, heading_ids: true });
        expect(html).toContain('id="cost-x"');
        expect(html).toContain('data-qd-source="\\$x"');
        // (toMarkdown writes a lone \\* back as *, as before; the math is exact)
        expect(quikdown_bd.toMarkdown(html, M)).toMatch(/ \$\\\$x\$$/);
    });

    test('a display block given as one line comes back as a block', () => {
        expect(roundTrip('$$x^2$$')).toBe('$$\nx^2\n$$');
    });

    test('footnote text keeps its math', () => {
        const md = 'Note[^1].\n\n[^1]: With $x^2$.';
        expect(roundTrip(md, { ...M, footnotes: true })).toMatch(/\[\^1\]: With \$x\^2\$\.$/);
    });

    test('a math span without data-qd-source uses its \\(…\\) text', () => {
        expect(quikdown_bd.toMarkdown('<p>a <span data-qd="$">\\(x^2\\)</span> b</p>', M)).toBe('a $x^2$ b');
        expect(quikdown_bd.toMarkdown('<table><thead><tr><th><span data-qd="$$">\\(y\\)</span></th></tr></thead></table>', M))
            .toContain('| $$y$$ |');
    });

    test('other spans pass through', () => {
        expect(quikdown_bd.toMarkdown('<p>a <span class="x">b</span> c</p>', M)).toBe('a b c');
    });

    test('without the math option text dollars are not escaped', () => {
        expect(quikdown_bd.toMarkdown('<p>$x$</p>')).toBe('$x$');
        expect(quikdown_bd.toMarkdown('<p>$x$</p>', M)).toBe('\\$x\\$');
    });

    test('a $$ block stays $$ when a fence plugin reverse says ```', () => {
        const fence_plugin = {
            render: (code, lang) => `<div class="m">${code}</div>`,
            reverse: (el) => ({ content: el.getAttribute('data-qd-source'), lang: 'math', fence: '```' }),
        };
        const html = quikdown_bd('$$\nx^2\n$$', { ...M, fence_plugin });
        expect(quikdown_bd.toMarkdown(html, { ...M, fence_plugin })).toBe('$$\nx^2\n$$');
        // As a <pre> (the editor's preprocessed form) too
        const pre = '<pre data-qd-fence="$$" data-qd-lang="math"><code>x^2</code></pre>';
        expect(quikdown_bd.toMarkdown(pre, { ...M, fence_plugin })).toBe('$$\nx^2\n$$');
        // Other fences still follow the plugin
        const other = '<pre data-qd-fence="~~~" data-qd-lang="js"><code>1</code></pre>';
        expect(quikdown_bd.toMarkdown(other, { fence_plugin: { reverse: () => ({ content: '1', fence: '```' }) } })).toBe('```js\n1\n```');
    });

    test('a $$ div with data-qd-source and no plugin', () => {
        expect(quikdown_bd.toMarkdown('<div data-qd-fence="$$" data-qd-lang="math" data-qd-source="x">X</div>')).toBe('$$\nx\n$$');
    });
});

describe('quikdown_ast: math', () => {
    test('off by default', () => {
        const ast = quikdown_ast('a $x$ b\n\n$$\ny\n$$');
        expect(JSON.stringify(ast)).not.toContain('math');
    });

    test('inline math nodes', () => {
        const ast = quikdown_ast('The area is $A = \\pi r^2$ and $$e$$.', M);
        expect(ast.children[0].children).toEqual([
            { type: 'text', value: 'The area is ' },
            { type: 'math_inline', value: 'A = \\pi r^2' },
            { type: 'text', value: ' and ' },
            { type: 'math_inline', value: 'e' },
            { type: 'text', value: '.' },
        ]);
    });

    test('display blocks are math code blocks with the $$ fence', () => {
        expect(quikdown_ast('$$\n\\sum x\n$$\n\n$$y^2$$', M).children).toEqual([
            { type: 'code_block', lang: 'math', content: '\\sum x', fence: '$$' },
            { type: 'code_block', lang: 'math', content: 'y^2', fence: '$$' },
        ]);
    });

    test('a block ends the paragraph before it', () => {
        const ast = quikdown_ast('Text\n$$\nx\n$$', M);
        expect(ast.children.map(n => n.type)).toEqual(['paragraph', 'code_block']);
    });

    test('unclosed and empty blocks are paragraph text', () => {
        expect(quikdown_ast('$$\nx', M).children[0].type).toBe('paragraph');
        expect(quikdown_ast('$$ $$', M).children[0].type).toBe('paragraph');
        expect(quikdown_ast('$$\n\n$$', M).children.map(n => n.type)).toEqual(['paragraph', 'paragraph']);
    });

    test('the same rules as the parser for what is not math', () => {
        const text = (md) => quikdown_ast(md, M).children[0].children;
        expect(text('It costs $5 and $10.')).toEqual([{ type: 'text', value: 'It costs $5 and $10.' }]);
        expect(text('$ x$ and $x $ and $x$1')).toEqual([{ type: 'text', value: '$ x$ and $x $ and $x$1' }]);
        expect(text('$a\nb$')).toEqual([{ type: 'text', value: '$a\nb$' }]);
        expect(text('trailing $')).toEqual([{ type: 'text', value: 'trailing $' }]);
        expect(text('$x')).toEqual([{ type: 'text', value: '$x' }]);
        expect(text('a $$ $$ b and $$x')).toEqual([{ type: 'text', value: 'a $$ $$ b and $$x' }]);
    });

    test('code spans and escaped dollars', () => {
        expect(quikdown_ast('$a `b` c$', M).children[0].children).toEqual([
            { type: 'text', value: '$a ' },
            { type: 'code', value: 'b' },
            { type: 'text', value: ' c$' },
        ]);
        expect(quikdown_ast('\\$x\\$ and $\\$5$', M).children[0].children).toEqual([
            { type: 'text', value: '$x$ and ' },
            { type: 'math_inline', value: '\\$5' },
        ]);
        // Without the option a backslash stays text
        expect(quikdown_ast('a \\$ b').children[0].children).toEqual([{ type: 'text', value: 'a \\$ b' }]);
    });

    test('emphasis does not reach into math', () => {
        expect(quikdown_ast('$a * b$ and *c*', M).children[0].children).toEqual([
            { type: 'math_inline', value: 'a * b' },
            { type: 'text', value: ' and ' },
            { type: 'em', children: [{ type: 'text', value: 'c' }] },
        ]);
    });

    test('in headings and table cells', () => {
        expect(quikdown_ast('# H $x$', M).children[0].children).toEqual([
            { type: 'text', value: 'H ' },
            { type: 'math_inline', value: 'x' },
        ]);
        const table = quikdown_ast('| a |\n|---|\n| $y$ |', M).children[0];
        expect(table.rows[0][0]).toEqual([{ type: 'math_inline', value: 'y' }]);
    });
});

describe('quikdown_json / quikdown_yaml / quikdown_ast_html: math', () => {
    test('JSON carries the math nodes', () => {
        const json = JSON.parse(quikdown_json('a $x$\n\n$$\ny\n$$', M));
        expect(json.children[0].children[1]).toEqual({ type: 'math_inline', value: 'x' });
        expect(json.children[1]).toEqual({ type: 'code_block', lang: 'math', content: 'y', fence: '$$' });
        expect(quikdown_json('a $x$')).not.toContain('math_inline');
    });

    test('YAML carries the math nodes', () => {
        const yaml = quikdown_yaml('a $x$\n\n$$\ny\n$$', M);
        expect(yaml).toContain('type: math_inline');
        expect(yaml).toContain('lang: math');
        expect(yaml).toMatch(/fence: "?\$\$"?/);
    });

    test('AST → HTML renders inline math like the parser', () => {
        expect(quikdown_ast_html('a $x<y$ b', M)).toBe('<p>a <span class="quikdown-math">\\(x&lt;y\\)</span> b</p>');
        expect(quikdown_ast_html('a $x$ b', { ...M, inline_styles: true })).toBe('<p>a <span>\\(x\\)</span> b</p>');
        expect(quikdown_ast_html('$$\ny\n$$', M)).toBe('<pre class="quikdown-pre"><code class="language-math">y</code></pre>');
        expect(quikdown_ast_html({ type: 'document', children: [{ type: 'paragraph', children: [{ type: 'math_inline' }] }] }))
            .toBe('<p><span class="quikdown-math">\\(\\)</span></p>');
    });

    test('AST → HTML from YAML and JSON input keeps math', () => {
        const yaml = quikdown_yaml('a $x$', M);
        expect(quikdown_ast_html(yaml)).toContain('<span class="quikdown-math">\\(x\\)</span>');
        expect(quikdown_ast_html(quikdown_json('a $x$', M))).toContain('<span class="quikdown-math">\\(x\\)</span>');
    });
});

// The JSON, YAML and AST → HTML bundles each carry their own copy of the
// AST parser, so the math rules are exercised through each of them too.
describe('math rules through every AST bundle', () => {
    const CORPUS = [
        '$$x$$',                 // one-line display block
        '$$ $$',                 // empty one-line block: text
        '$$\nx\n$$',             // display block
        '$$\n\n$$',              // empty block: text
        '$$\nx',                 // unclosed block: text
        'Text\n$$\nx\n$$',       // a block ends the paragraph
        'a $$x$$ b',             // $$ inline
        'a $$x',                 // $$ unclosed
        'a $$ $$ b',             // empty $$: text
        'a $$x\ny$$ b',          // $$ across a newline: text
        'a $$x$y$$ b',           // $ inside $$: not math
        'a $ b and a $',         // $ before whitespace or at the end
        '$a\\$b$ and \\$',       // escaped dollar inside and outside
        '$a\nb$',                // newline: text
        '$a `b` c$',             // code span inside: text
        '$x $ and $x$1',         // closing rules
        'x $y$',                 // math
    ];

    const expected = CORPUS.map(md => quikdown_ast(md, M));

    test('quikdown_json.parse gives the same AST as quikdown_ast', () => {
        CORPUS.forEach((md, i) => expect(quikdown_json.parse(md, M)).toEqual(expected[i]));
        CORPUS.forEach((md, i) => expect(JSON.parse(quikdown_json(md, M))).toEqual(expected[i]));
    });

    test('quikdown_yaml serialises the same AST as quikdown_ast', () => {
        CORPUS.forEach((md, i) => expect(quikdown_yaml(md, M)).toBe(quikdown_yaml.stringify(expected[i])));
    });

    test('quikdown_ast_html renders markdown the same as the AST it would parse', () => {
        CORPUS.forEach((md, i) => expect(quikdown_ast_html(md, M)).toBe(quikdown_ast_html(expected[i])));
    });
});
