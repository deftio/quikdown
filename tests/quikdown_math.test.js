/**
 * @jest-environment jsdom
 *
 * Dollar math (issue #61): the `inline_math` and `display_math` options
 * of quikdown, quikdown_bd (including the HTML → markdown round-trip),
 * quikdown_ast and the modules built on it (JSON, YAML, AST → HTML).
 */
import quikdown from '../dist/quikdown.esm.js';
import quikdown_bd from '../dist/quikdown_bd.esm.js';
import quikdown_ast from '../dist/quikdown_ast.esm.js';
import quikdown_json from '../dist/quikdown_json.esm.js';
import quikdown_yaml from '../dist/quikdown_yaml.esm.js';
import quikdown_ast_html from '../dist/quikdown_ast_html.esm.js';

const I = { inline_math: true };
const D = { display_math: true };
const B = { inline_math: true, display_math: true };
const span = (tex) => `<span class="quikdown-math">\\(${tex}\\)</span>`;
const block = (tex) => `<pre class="quikdown-pre"><code class="language-math">${tex}</code></pre>`;

const SAMPLE = 'Inline $x^2$ and $$y$$ in prose.\n\n$$\n\\sum_{n=1}^{\\infty} \\frac{1}{n^2}\n$$\n\nCosts $5 and \\$6.';

describe('the four flag combinations', () => {
    test('both off: output is byte-identical to no options', () => {
        expect(quikdown(SAMPLE, { inline_math: false, display_math: false })).toBe(quikdown(SAMPLE));
        expect(quikdown(SAMPLE)).toBe('<p>Inline $x^2$ and $$y$$ in prose.</p><p>$$\n\\sum_{n=1}^{\\infty} \\frac{1}{n^2}\n$$</p><p>Costs $5 and \\$6.</p>');
    });

    test('inline only: $…$ is math, $$ blocks stay text', () => {
        const html = quikdown(SAMPLE, I);
        expect(html).toContain(span('x^2'));
        expect(html).toContain('and $$y$$ in prose');
        expect(html).toContain('<p>$$\n\\sum');
        expect(html).toContain('Costs $5 and $6.');
    });

    test('display only: $$ blocks are math, single dollars stay text and \\$ is a literal dollar', () => {
        const html = quikdown(SAMPLE, D);
        expect(html).toContain('Inline $x^2$ and $$y$$ in prose.');
        expect(html).toContain(block('\\sum_{n=1}^{\\infty} \\frac{1}{n^2}'));
        // \$ is a literal dollar with either math option, so text can hold $$
        expect(html).toContain('Costs $5 and $6.');
    });

    test('both on', () => {
        expect(quikdown(SAMPLE, B)).toBe(
            `<p>Inline ${span('x^2')} and $$y$$ in prose.</p>${block('\\sum_{n=1}^{\\infty} \\frac{1}{n^2}')}<p>Costs $5 and $6.</p>`
        );
    });
});

describe('inline math', () => {
    test('the issue example', () => {
        const md = "The area of a circle is $A = \\pi r^2$, and Euler's identity\n$e^{i\\pi} + 1 = 0$ links five constants.";
        const html = quikdown(md, I);
        expect(html).toContain(span('A = \\pi r^2'));
        expect(html).toContain(span('e^{i\\pi} + 1 = 0'));
    });

    test('contents are left alone: no emphasis inside math', () => {
        expect(quikdown('$a_1 * b_2$ and $x_1 * y_2$', I)).toBe(`<p>${span('a_1 * b_2')} and ${span('x_1 * y_2')}</p>`);
        expect(quikdown('$a_b_c$ and $**x**$', I)).toBe(`<p>${span('a_b_c')} and ${span('**x**')}</p>`);
    });

    test('math next to emphasis', () => {
        expect(quikdown('*$x$* and **$y$**', I))
            .toBe(`<p><em class="quikdown-em">${span('x')}</em> and <strong class="quikdown-strong">${span('y')}</strong></p>`);
    });

    test('prices stay text', () => {
        expect(quikdown('It costs $5 and $10.', I)).toBe('<p>It costs $5 and $10.</p>');
        expect(quikdown('From $5 to $10 per $x$.', I)).toBe(`<p>From $5 to $10 per ${span('x')}.</p>`);
    });

    test('whitespace and digit rules', () => {
        expect(quikdown('$ x$ and $x $ and $ x $', I)).toBe('<p>$ x$ and $x $ and $ x $</p>');
        expect(quikdown('$x$1', I)).toBe('<p>$x$1</p>');
        expect(quikdown('let $x$ be', I)).toBe(`<p>let ${span('x')} be</p>`);
    });

    test('$$…$$ in a sentence stays text, with display math on or off', () => {
        for (const options of [I, B]) {
            expect(quikdown('a $$x$$ b', options)).toBe('<p>a $$x$$ b</p>');
            expect(quikdown('see $$\\frac{1}{2}$$ here', options)).toBe('<p>see $$\\frac{1}{2}$$ here</p>');
        }
    });

    test('a run of dollars never opens or closes math', () => {
        expect(quikdown('$a$$b$ and $c$', I)).toBe(`<p>$a$$b$ and ${span('c')}</p>`);
        expect(quikdown('$$$x$$$', I)).toBe('<p>$$$x$$$</p>');
    });

    test('\\$ is a literal dollar, and cannot open or close math', () => {
        expect(quikdown('\\$x\\$ and \\$5', I)).toBe('<p>$x$ and $5</p>');
        expect(quikdown('\\$**bold**\\$', I)).toBe('<p>$<strong class="quikdown-strong">bold</strong>$</p>');
        expect(quikdown('\\$$x$', I)).toBe(`<p>$${span('x')}</p>`);
    });

    test('\\$ inside math is kept for TeX', () => {
        expect(quikdown('$\\$5 + \\`$', I)).toBe(`<p>${span('\\$5 + \\`')}</p>`);
    });

    test('code spans are protected first', () => {
        expect(quikdown('`$x$` and $y$', I)).toBe(`<p><code class="quikdown-code">$x$</code> and ${span('y')}</p>`);
        expect(quikdown('$a `b` c$', I)).toBe('<p>$a <code class="quikdown-code">b</code> c$</p>');
    });

    test('indented code is code', () => {
        expect(quikdown('Para.\n\n    $x$ and $y_1 * z$\n\nAfter $w$.', I)).toBe(
            '<p>Para.</p><pre class="quikdown-pre"><code class="quikdown-code">$x$ and $y_1 * z$</code></pre>' +
            `<p>After ${span('w')}.</p>`
        );
    });

    test('math does not cross a newline', () => {
        expect(quikdown('$a\nb$', I)).toBe('<p>$a\nb$</p>');
    });

    test('link destinations and URLs are not math', () => {
        expect(quikdown('[x](https://e.x/$item$/y) and $z$', I))
            .toBe(`<p><a class="quikdown-a" href="https://e.x/$item$/y" rel="noopener noreferrer">x</a> and ${span('z')}</p>`);
        expect(quikdown('[x](/p/$a$ "t $b$")', I)).toBe('<p><a class="quikdown-a" href="/p/$a$" title="t $b$">x</a></p>');
        expect(quikdown('see https://e.x/$a$/b and $z$', I))
            .toBe(`<p>see <a class="quikdown-a" href="https://e.x/$a$/b" rel="noopener noreferrer">https://e.x/$a$/b</a> and ${span('z')}</p>`);
        expect(quikdown('![a $x$ b]($s$.png)', I)).toBe('<p><img class="quikdown-img" src="$s$.png" alt="a $x$ b"></p>');
    });

    test('a URL inside TeX, as in \\href, is not a bare URL', () => {
        expect(quikdown('see $\\href{https://e.x}{y}$ here', I)).toBe(`<p>see ${span('\\href{https://e.x}{y}')} here</p>`);
        expect(quikdown_ast('see $\\href{https://e.x}{y}$', I).children[0].children[1]).toEqual({ type: 'math_inline', value: '\\href{https://e.x}{y}' });
    });

    test('math in link text is math', () => {
        expect(quikdown('[the $x$ link](https://e.x)', I)).toContain(`>the ${span('x')} link</a>`);
    });

    test('with HTML allowed, tags and their attributes are not math', () => {
        const html = quikdown('<a href="u$x$" title="$y$">t $z$</a>', { ...I, allow_unsafe_html: true });
        expect(html).toBe(`<p><a href="u$x$" title="$y$">t ${span('z')}</a></p>`);
        expect(quikdown('<b>$x$</b>', { ...I, allow_unsafe_html: ['b'] })).toBe(`<p><b>${span('x')}</b></p>`);
    });

    test('with HTML off, a < in prose does not hide math', () => {
        expect(quikdown('a < b and $x$ > c', I)).toBe(`<p>a &lt; b and ${span('x')} &gt; c</p>`);
    });

    test('HTML in the TeX is escaped', () => {
        expect(quikdown('a $<b>&"\'$ c', I)).toBe(`<p>a ${span('&lt;b&gt;&amp;&quot;&#39;')} c</p>`);
        expect(quikdown('$<script>alert(1)</script>$', I)).not.toContain('<script>');
    });

    test('in headings, lists, blockquotes, table cells and footnotes', () => {
        expect(quikdown('# Heading $x$', I)).toBe(`<h1 class="quikdown-h1">Heading ${span('x')}</h1>`);
        expect(quikdown('- item $x$', I)).toContain(`<li class="quikdown-li">item ${span('x')}</li>`);
        expect(quikdown('> quote $x$', I)).toContain(`quote ${span('x')}`);
        const table = quikdown('| a | b |\n|---|---|\n| $|x|$ | 2 |', I);
        expect(table).toContain(`<td class="quikdown-td">${span('|x|')}</td>`);
        expect(table.match(/<td/g)).toHaveLength(2);
        expect(quikdown('Note[^1].\n\n[^1]: With $x^2$.', { ...I, footnotes: true })).toContain(`With ${span('x^2')}.`);
    });

    test('heading ids use the TeX, not the placeholder', () => {
        expect(quikdown('# About $x$', { ...I, heading_ids: true })).toContain('id="about-x"');
    });

    test('inline_styles: no class; the \\(…\\) delimiters and bd metadata remain', () => {
        expect(quikdown('a $x$ b', { ...I, inline_styles: true })).toBe('<p>a <span>\\(x\\)</span> b</p>');
        expect(quikdown_bd('a $x$ b', { ...I, inline_styles: true }))
            .toBe('<p>a <span data-qd="$" data-qd-source="x">\\(x\\)</span> b</p>');
    });

    test('bidirectional output carries the marker and the source', () => {
        expect(quikdown('a $x<y$ b', { ...I, bidirectional: true }))
            .toBe('<p>a <span class="quikdown-math" data-qd="$" data-qd-source="x&lt;y">\\(x&lt;y\\)</span> b</p>');
    });

    test('long lines of dollars and unmatched delimiters stay text and scan quickly', () => {
        const dollars = '$'.repeat(20000);
        const unmatched = '$a '.repeat(20000).trim();
        const start = Date.now();
        expect(quikdown(dollars, B)).toBe(`<p>${dollars}</p>`);
        expect(quikdown(unmatched, B)).toBe(`<p>${unmatched}</p>`);
        expect(quikdown('$$\nx\n'.repeat(5000), B)).toContain(block('x'));
        expect(Date.now() - start).toBeLessThan(2000);
    });
});

describe('display math blocks', () => {
    test('$$ on its own lines', () => {
        expect(quikdown('$$\n\\sum_{n=1}^{\\infty} \\frac{1}{n^2} = \\frac{\\pi^2}{6}\n$$', D))
            .toBe(block('\\sum_{n=1}^{\\infty} \\frac{1}{n^2} = \\frac{\\pi^2}{6}'));
    });

    test('multi-line TeX keeps its lines; trailing spaces on the markers are fine', () => {
        expect(quikdown('Before.\n\n$$  \na &= b % note\nc &= d\n$$ \n\nAfter.', D))
            .toBe(`<p>Before.</p>${block('a &amp;= b % note\nc &amp;= d')}<p>After.</p>`);
    });

    test('$$TeX$$ alone on a line', () => {
        expect(quikdown('$$x^2$$', D)).toBe(block('x^2'));
    });

    test('a block directly after paragraph text', () => {
        expect(quikdown('Text\n$$\nx\n$$', D)).toContain(block('x'));
    });

    test('in a blockquote, with the > prefix on every line', () => {
        expect(quikdown('> $$\n> x\n> y\n> $$', D))
            .toBe(`<blockquote class="quikdown-blockquote">${block('x\ny')}</blockquote>`);
        expect(quikdown('> > $$\n> > x\n> > $$', D))
            .toBe(`<blockquote class="quikdown-blockquote"><blockquote class="quikdown-blockquote">${block('x')}</blockquote></blockquote>`);
        expect(quikdown('> $$x$$', D)).toBe(`<blockquote class="quikdown-blockquote">${block('x')}</blockquote>`);
        // A closing $$ outside the quote does not close a block inside it
        expect(quikdown('> $$\n> x\n$$', D)).not.toContain('language-math');
    });

    test('in a list item it stays text (not supported in this version)', () => {
        expect(quikdown('- item\n  $$\n  x\n  $$', D)).toBe('<ul class="quikdown-ul">\n<li class="quikdown-li">item $$ x $$</li>\n</ul>');
    });

    test('unclosed, empty or indented blocks stay text', () => {
        expect(quikdown('$$\nx', D)).toBe('<p>$$\nx</p>');
        expect(quikdown('$$\n\n$$', D)).toBe('<p>$$</p><p>$$</p>');
        expect(quikdown('$$ $$', D)).toBe('<p>$$ $$</p>');
        expect(quikdown('Para.\n\n    $$\n    x\n    $$', D)).toContain('<pre class="quikdown-pre"><code class="quikdown-code">$$\nx\n$$</code></pre>');
    });

    test('$$ inside a code fence is code', () => {
        expect(quikdown('```\n$$\nx\n$$\n```', D)).toBe('<pre class="quikdown-pre"><code>$$\nx\n$$</code></pre>');
    });

    test('blocks go to fence_plugin as lang "math", with the $$ source form', () => {
        const render = jest.fn((code, lang) => `<div class="m">${lang}:${code}</div>`);
        expect(quikdown('$$\nx^2\n$$', { ...D, fence_plugin: { render } })).toBe('<div class="m">math:x^2</div>');
        expect(render).toHaveBeenCalledWith('x^2', 'math', { fence: '$$' });
        // A math fence is called as before
        render.mockClear();
        quikdown('```math\nx\n```', { ...D, fence_plugin: { render } });
        expect(render.mock.calls[0]).toEqual(['x', 'math']);
    });

    test('a plugin that declines falls back to the math fence output', () => {
        expect(quikdown('$$\nx\n$$', { ...D, fence_plugin: { render: () => undefined } })).toBe(block('x'));
    });

    test('bidirectional output records the $$ fence', () => {
        expect(quikdown('$$\nx\n$$', { ...D, bidirectional: true }))
            .toBe('<pre class="quikdown-pre" data-qd-fence="$$" data-qd-lang="math"><code class="language-math">x</code></pre>');
    });
});

describe('quikdown_bd: round-trip', () => {
    const roundTrip = (md, options = B) => quikdown_bd.toMarkdown(quikdown_bd(md, options), options);

    test.each([
        'The area is $A = \\pi r^2$ and $$e$$ stays text.',
        '$$\n\\sum_{n=1}^{\\infty} \\frac{1}{n^2}\n$$',
        '$$\na &= b % comment\nc &= d\n$$',
        '> $$\n> x\n> $$',
        '# Heading $x$',
        '- item $x$\n- item $y_1$',
        '| a | b |\n| --- | --- |\n| $x_1$ | $|y|$ |',
        'It costs $5 and $10.',
        'Escaped \\$x\\$ stays escaped.',
        '\\$**bold**\\$ is text.',
        '$a<b$ and $c&d$',
        '[x](https://e.x/$item$/y) and $z$',
    ])('%j', (md) => {
        expect(roundTrip(md)).toBe(md);
    });

    test('a display block given as one line comes back as a block', () => {
        expect(roundTrip('$$x^2$$')).toBe('$$\nx^2\n$$');
    });

    test('text dollars that would read back as math are escaped, others are not', () => {
        const back = (html) => quikdown_bd.toMarkdown(html, I);
        expect(back('<p>$x$</p>')).toBe('\\$x\\$');
        expect(back('<p>$<strong>bold</strong>$</p>')).toBe('\\$**bold**\\$');
        expect(back('<p>costs $5 and $10</p>')).toBe('costs $5 and $10');
        // Next to a math span or another dollar: escaped, so no $$ run forms
        expect(back('<p>$<span data-qd="$" data-qd-source="x">\\(x\\)</span></p>')).toBe('\\$$x$');
        // A text $$ run stays, unless it starts a line and display math is on
        expect(back('<p>a $$x$$ b</p>')).toBe('a $$x$$ b');
        expect(back('<p>$$</p>')).toBe('$$');
        expect(quikdown_bd.toMarkdown('<p>$$x$$</p>', B)).toBe('\\$\\$x$$');
        // A lone $$ line opens nothing, so it is written as it is
        expect(quikdown_bd.toMarkdown('<blockquote><p>$$</p></blockquote>', B)).toBe('> $$');
        // Text $$ lines that would pair up into a block: the opener is escaped
        expect(quikdown_bd.toMarkdown('<p>$$</p><p>x</p><p>$$</p>', B)).toBe('\\$\\$\n\nx\n\n$$');
        expect(quikdown_bd('\\$\\$\n\nx\n\n$$', B)).not.toContain('language-math');
        // Dollars in code are code
        expect(back('<p><code>$x$</code></p>')).toBe('`$x$`');
        // A $ in a link text is text; the URL keeps its dollars
        expect(back('<p><a href="https://e.x/$a$">$b$</a></p>')).toBe('[\\$b\\$](https://e.x/$a$)');
        expect(back('<p><a href="https://e.x/$a$">https://e.x/$a$</a></p>')).toBe('<https://e.x/$a$>');
    });

    test('the escape pass keeps the parser reading text as text', () => {
        for (const md of ['\\$x\\$', '\\$**b**\\$', 'a \\$$x$ b', '\\$\\$y\\$\\$', 'x\\$ $y$ \\$z', '\\$\\$\nx\n\\$\\$', '> \\$\\$x\\$\\$']) {
            const html = quikdown_bd(md, B);
            const again = quikdown_bd(quikdown_bd.toMarkdown(html, B), B);
            expect(again).toBe(html);
        }
    });

    test('without inline_math, text dollars are written as they are', () => {
        expect(quikdown_bd.toMarkdown('<p>$x$</p>')).toBe('$x$');
        expect(quikdown_bd.toMarkdown('<p>$x$</p>', D)).toBe('$x$');
    });

    test('reference links with dollars in the text', () => {
        const md = 'See [a $b$][r].\n\n[r]: https://e.x';
        const html = quikdown_bd(md, { ...I, reference_links: true });
        expect(quikdown_bd.toMarkdown(html, { ...I, reference_links: true })).toBe(md);
    });

    test('footnote text keeps its math', () => {
        const md = 'Note[^1].\n\n[^1]: With $x^2$.';
        expect(roundTrip(md, { ...I, footnotes: true })).toBe(md);
    });

    test('a math span without data-qd-source uses its \\(…\\) text', () => {
        expect(quikdown_bd.toMarkdown('<p>a <span data-qd="$">\\(x^2\\)</span> b</p>', I)).toBe('a $x^2$ b');
        expect(quikdown_bd.toMarkdown('<table><thead><tr><th><span data-qd="$">\\(y\\)</span></th></tr></thead></table>', I))
            .toContain('| $y$ |');
    });

    test('other spans pass through', () => {
        expect(quikdown_bd.toMarkdown('<p>a <span class="x">b</span> c</p>', I)).toBe('a b c');
    });

    test('escaped dollars in math and math in heading ids', () => {
        const html = quikdown_bd('# Cost $\\$x$', { ...I, heading_ids: true });
        expect(html).toContain('id="cost-x"');
        expect(html).toContain('data-qd-source="\\$x"');
        expect(quikdown_bd.toMarkdown(html, I)).toBe('# Cost $\\$x$');
    });

    test('a $$ block stays $$ when a fence plugin reverse says ```', () => {
        const fence_plugin = {
            render: (code) => `<div class="m">${code}</div>`,
            reverse: (el) => ({ content: el.getAttribute('data-qd-source'), lang: 'math', fence: '```' }),
        };
        const html = quikdown_bd('$$\nx^2\n$$', { ...D, fence_plugin });
        expect(quikdown_bd.toMarkdown(html, { ...D, fence_plugin })).toBe('$$\nx^2\n$$');
        const pre = '<pre data-qd-fence="$$" data-qd-lang="math"><code>x^2</code></pre>';
        expect(quikdown_bd.toMarkdown(pre, { ...D, fence_plugin })).toBe('$$\nx^2\n$$');
        const other = '<pre data-qd-fence="~~~" data-qd-lang="js"><code>1</code></pre>';
        expect(quikdown_bd.toMarkdown(other, { fence_plugin: { reverse: () => ({ content: '1', fence: '```' }) } })).toBe('```js\n1\n```');
    });

    test('a $$ div with data-qd-source and no plugin', () => {
        expect(quikdown_bd.toMarkdown('<div data-qd-fence="$$" data-qd-lang="math" data-qd-source="x">X</div>')).toBe('$$\nx\n$$');
    });
});

describe('quikdown_ast: math', () => {
    test('off by default', () => {
        expect(JSON.stringify(quikdown_ast('a $x$ b\n\n$$\ny\n$$'))).not.toContain('math');
    });

    test('flags are independent', () => {
        expect(quikdown_ast('a $x$\n\n$$\ny\n$$', I).children.map(n => n.type)).toEqual(['paragraph', 'paragraph']);
        expect(quikdown_ast('a $x$\n\n$$\ny\n$$', I).children[0].children[1]).toEqual({ type: 'math_inline', value: 'x' });
        expect(quikdown_ast('a $x$\n\n$$\ny\n$$', D).children).toEqual([
            { type: 'paragraph', children: [{ type: 'text', value: 'a $x$' }] },
            { type: 'code_block', lang: 'math', content: 'y', fence: '$$' },
        ]);
    });

    test('inline math nodes', () => {
        expect(quikdown_ast('The area is $A = \\pi r^2$ and $$e$$.', I).children[0].children).toEqual([
            { type: 'text', value: 'The area is ' },
            { type: 'math_inline', value: 'A = \\pi r^2' },
            { type: 'text', value: ' and $$e$$.' },
        ]);
    });

    test('display blocks, also in blockquotes', () => {
        expect(quikdown_ast('$$\n\\sum x\n$$\n\n$$y^2$$', D).children).toEqual([
            { type: 'code_block', lang: 'math', content: '\\sum x', fence: '$$' },
            { type: 'code_block', lang: 'math', content: 'y^2', fence: '$$' },
        ]);
        expect(quikdown_ast('> $$\n> x\n> $$', D).children[0]).toEqual({
            type: 'blockquote',
            children: [{ type: 'code_block', lang: 'math', content: 'x', fence: '$$' }],
        });
    });

    test('a block ends the paragraph before it', () => {
        expect(quikdown_ast('Text\n$$\nx\n$$', D).children.map(n => n.type)).toEqual(['paragraph', 'code_block']);
    });

    test('code spans, escaped dollars and URLs', () => {
        expect(quikdown_ast('$a `b` c$', I).children[0].children).toEqual([
            { type: 'text', value: '$a ' },
            { type: 'code', value: 'b' },
            { type: 'text', value: ' c$' },
        ]);
        expect(quikdown_ast('\\$x\\$ and $\\$5$ and \\$$y$', I).children[0].children).toEqual([
            { type: 'text', value: '$x$ and ' },
            { type: 'math_inline', value: '\\$5' },
            { type: 'text', value: ' and $' },
            { type: 'math_inline', value: 'y' },
        ]);
        expect(quikdown_ast('a \\$ b').children[0].children).toEqual([{ type: 'text', value: 'a \\$ b' }]);
        expect(quikdown_ast('x $a https://e.x/$ y', I).children[0].children.some(n => n.type === 'math_inline')).toBe(false);
    });

    test('emphasis does not reach into math', () => {
        expect(quikdown_ast('$a * b$ and *c*', I).children[0].children).toEqual([
            { type: 'math_inline', value: 'a * b' },
            { type: 'text', value: ' and ' },
            { type: 'em', children: [{ type: 'text', value: 'c' }] },
        ]);
    });

    test('in headings and table cells', () => {
        expect(quikdown_ast('# H $x$', I).children[0].children).toEqual([
            { type: 'text', value: 'H ' },
            { type: 'math_inline', value: 'x' },
        ]);
        expect(quikdown_ast('| a |\n|---|\n| $y$ |', I).children[0].rows[0][0]).toEqual([{ type: 'math_inline', value: 'y' }]);
    });
});

// The parser and the AST family must agree on what is math. These inputs
// are checked against both: the math found in each output has to match.
describe('quikdown and quikdown_ast agree', () => {
    const SHARED = [
        'a $x$ b',
        'It costs $5 and $10.',
        '$ x$ and $x $ and $x$1',
        'a $$x$$ b and $a$$b$',
        '\\$x\\$ and $\\$5$',
        '$a\nb$',
        '$a `b` c$',
        '$$\nx\n$$',
        '$$x$$',
        '$$\nx',
        '$$\n\n$$',
        '> $$\n> x\n> $$',
        '- item\n  $$\n  x\n  $$',
        'Text\n$$\nx\n$$',
        'x $y$',
    ];
    test.each(SHARED)('%j', (md) => {
        const mathOf = (html) => (html.match(/\\\(.*?\\\)|language-math">[^<]*/g) || []).join('|');
        expect(mathOf(quikdown_ast_html(md, B))).toBe(mathOf(quikdown(md, B)));
    });
});

describe('quikdown_json / quikdown_yaml / quikdown_ast_html: math', () => {
    test('JSON carries the math nodes', () => {
        const json = JSON.parse(quikdown_json('a $x$\n\n$$\ny\n$$', B));
        expect(json.children[0].children[1]).toEqual({ type: 'math_inline', value: 'x' });
        expect(json.children[1]).toEqual({ type: 'code_block', lang: 'math', content: 'y', fence: '$$' });
        expect(quikdown_json('a $x$')).not.toContain('math_inline');
    });

    test('YAML carries the math nodes', () => {
        const yaml = quikdown_yaml('a $x$\n\n$$\ny\n$$', B);
        expect(yaml).toContain('type: math_inline');
        expect(yaml).toContain('lang: math');
        expect(yaml).toMatch(/fence: "?\$\$"?/);
    });

    test('AST → HTML renders inline math like the parser', () => {
        expect(quikdown_ast_html('a $x<y$ b', I)).toBe('<p>a <span class="quikdown-math">\\(x&lt;y\\)</span> b</p>');
        expect(quikdown_ast_html('a $x$ b', { ...I, inline_styles: true })).toBe('<p>a <span>\\(x\\)</span> b</p>');
        expect(quikdown_ast_html('$$\ny\n$$', D)).toBe('<pre class="quikdown-pre"><code class="language-math">y</code></pre>');
        expect(quikdown_ast_html({ type: 'document', children: [{ type: 'paragraph', children: [{ type: 'math_inline' }] }] }))
            .toBe('<p><span class="quikdown-math">\\(\\)</span></p>');
    });

    test('AST → HTML from YAML and JSON input keeps math', () => {
        expect(quikdown_ast_html(quikdown_yaml('a $x$', I))).toContain('<span class="quikdown-math">\\(x\\)</span>');
        expect(quikdown_ast_html(quikdown_json('a $x$', I))).toContain('<span class="quikdown-math">\\(x\\)</span>');
    });
});

// The JSON, YAML and AST → HTML bundles each carry their own copy of the
// AST parser, so the math rules are exercised through each of them too.
describe('math rules through every AST bundle', () => {
    const CORPUS = [
        '$$x$$', '$$ $$', '$$\nx\n$$', '$$\n\n$$', '$$\nx', 'Text\n$$\nx\n$$', '> $$\n> x\n> $$',
        'a $$x$$ b', 'a $ b and a $', '$a\\$b$ and \\$', '\\$$x$', '$a\nb$', '$a `b` c$',
        '$x $ and $x$1 and $x$$', 'x $y$', 'x $a https://e.x/$ y', 'an $open span',
    ];
    const expected = CORPUS.map(md => quikdown_ast(md, B));

    test('quikdown_json.parse gives the same AST as quikdown_ast', () => {
        CORPUS.forEach((md, i) => expect(quikdown_json.parse(md, B)).toEqual(expected[i]));
        CORPUS.forEach((md, i) => expect(JSON.parse(quikdown_json(md, B))).toEqual(expected[i]));
    });

    test('quikdown_yaml serialises the same AST as quikdown_ast', () => {
        CORPUS.forEach((md, i) => expect(quikdown_yaml(md, B)).toBe(quikdown_yaml.stringify(expected[i])));
    });

    test('quikdown_ast_html renders markdown the same as the AST it would parse', () => {
        CORPUS.forEach((md, i) => expect(quikdown_ast_html(md, B)).toBe(quikdown_ast_html(expected[i])));
    });
});

// Findings from the 2026-12-17 review of v1.3.8
describe('review fixes: math at feature boundaries', () => {
    test('a reference id with math resolves, and the definition survives a round-trip', () => {
        const R = { ...B, reference_links: true };
        const md = 'See [number][$x$].\n\n[$x$]: https://example.com';
        const html = quikdown_bd(md, R);
        expect(html).toContain('href="https://example.com"');
        expect(html).toContain('data-qd-ref="$x$"');
        expect(quikdown_bd.toMarkdown(html, R)).toBe(md);
        // Shortcut and collapsed forms, with math shown in the link text
        const short = quikdown('[$x$] and [$x$][]\n\n[$X$]: https://e.x', R);
        expect(short.match(/href="https:\/\/e\.x"/g)).toHaveLength(2);
        expect(short).toContain(`>${span('x')}</a>`);
    });

    test('a reference id with an escaped dollar, or another escape, resolves and round-trips', () => {
        const R = { ...B, reference_links: true };
        const cases = [
            'See [number][$\\$x$].\n\n[$\\$x$]: https://example.com',
            'See [number][a\\*b].\n\n[a\\*b]: https://example.com',
            'See [number][a&b].\n\n[a&b]: https://example.com',
            'See [number][a"b].\n\n[a"b]: https://example.com',
            'See [number][a<b].\n\n[a<b]: https://example.com',
        ];
        for (const md of cases) {
            const html = quikdown_bd(md, R);
            expect(html).toContain('href="https://example.com"');
            const back = quikdown_bd.toMarkdown(html, R);
            // The authored id and its definition come back as written
            expect(back).toBe(md);
            // And the link still resolves on the next render
            expect(quikdown_bd(back, R)).toBe(html);
            // The core parser resolves it too
            expect(quikdown(md, R)).toContain('href="https://example.com"');
        }
    });

    test('a display block cannot take in a code fence; core, AST and round-trip agree', () => {
        const md = '$$\nplain\n\n```text\nexample\n```\n\n$$\nx\n$$';
        const html = quikdown(md, B);
        expect(html).toBe('<p>$$\nplain</p><pre class="quikdown-pre"><code class="language-text">example</code></pre>' + block('x'));
        expect(html).not.toContain('§');
        expect(quikdown_ast_html(md, B)).toBe(html);
        expect(quikdown_bd.toMarkdown(quikdown_bd(md, B), B)).toBe(md);
    });

    test('an opener with no closer leaves the next $$ line free to open a block', () => {
        const md = '$$\n\n$$\nx\n$$';
        expect(quikdown(md, B)).toContain(block('x'));
        expect(quikdown_ast_html(md, B)).toContain(block('x'));
    });

    test('emphasis around math: the AST matches the core', () => {
        for (const md of ['*$a*b*c$*', '**$a**b$**', '_$a_b$_', '~~$a~~b$~~', '*a* $b*c$ *d*']) {
            expect(quikdown_ast_html(md, I)).toBe(quikdown(md, I).replace(/ class="quikdown-p"/g, ''));
        }
        expect(quikdown_ast('*$a*b*c$*', I).children[0].children).toEqual([
            { type: 'em', children: [{ type: 'math_inline', value: 'a*b*c' }] },
        ]);
    });

    test('quoted blocks: spacing after > does not matter, in the core, the AST and after a round-trip', () => {
        for (const md of ['> $$\n>x\n> $$', '>$$\n> x\n>$$', '> > $$\n>> x\n> >$$']) {
            const html = quikdown(md, B);
            expect(html).toContain(block('x'));
            expect(quikdown_ast_html(md, B)).toBe(html);
            const back = quikdown_bd.toMarkdown(quikdown_bd(md, B), B);
            expect(quikdown(back, B)).toBe(html);
        }
        // A line with fewer > markers ends the attempt
        expect(quikdown('> > $$\n> x\n> > $$', B)).not.toContain('language-math');
        // A deeper line is content, with its extra > kept
        expect(quikdown('> $$\n> > x\n> $$', B)).toContain(block('&gt; x'));
    });

    test('indented code keeps its backslashes, with math on or off', () => {
        const md = "Para.\n\n    printf '\\$5' \\* \\_";
        const expected = "<p>Para.</p><pre class=\"quikdown-pre\"><code class=\"quikdown-code\">printf &#39;\\$5&#39; \\* \\_</code></pre>";
        expect(quikdown(md, B)).toBe(expected);
        expect(quikdown(md)).toBe(expected);
        // Outside code the escapes still work
        expect(quikdown('\\* and \\$5', I)).toBe('<p>* and $5</p>');
    });

    test('a private-use character in the text survives toMarkdown', () => {
        const text = 'a \uE000 b \uE001 $x$';
        const back = quikdown_bd.toMarkdown(`<p>${text}</p>`, B);
        expect([...back].map(c => c.charCodeAt(0))).toEqual([...'a \uE000 b \uE001 \\$x\\$'].map(c => c.charCodeAt(0)));
        // In an attribute too
        const withAttr = quikdown_bd.toMarkdown('<p><a href="https://e.x/\uE000">$y$</a></p>', B);
        expect(withAttr).toBe('[\\$y\\$](https://e.x/\uE000)');
    });

    test('indented code at the start of the document keeps its indent', () => {
        const md = '    printf x\n    y';
        const back = quikdown_bd.toMarkdown(quikdown_bd(md));
        expect(back).toBe(md);
        const html = quikdown(back);
        expect(html.match(/<pre/g)).toHaveLength(1);
        expect(html).toContain('printf x\ny</code></pre>');
        expect(html).not.toContain('<p>');
        // Spaces that belong to the code's first line are kept too
        const nested = '      nested()\n    base()';
        const nestedBack = quikdown_bd.toMarkdown(quikdown_bd(nested));
        expect(nestedBack).toBe(nested);
        const code = new DOMParser().parseFromString(quikdown(nestedBack), 'text/html').querySelector('pre code');
        expect(code.textContent).toBe('  nested()\nbase()');
        // A first code line of only spaces (possible after a preview edit)
        expect(quikdown_bd.toMarkdown('<pre data-qd="    "><code>  \n  x</code></pre>')).toBe('      \n      x');
        // Blank text before the first block, as in formatted HTML, is not an indent
        expect(quikdown_bd.toMarkdown('\n    <p>x</p>')).toBe('x');
        expect(quikdown_bd.toMarkdown('\n    <pre data-qd="    "><code>c</code></pre>')).toBe('    c');
        // A fenced block at the start is unchanged
        expect(quikdown_bd.toMarkdown(quikdown_bd('```\nc\n```'))).toBe('```\nc\n```');
    });

    test('display math alone: literal $$ text stays text, real blocks stay math', () => {
        const literal = quikdown_bd.toMarkdown('<p>$$x$$</p>', D);
        const html = quikdown_bd(literal, D);
        expect(html).not.toContain('language-math');
        expect(new DOMParser().parseFromString(html, 'text/html').body.textContent).toBe('$$x$$');
        // A price and inline-looking dollars are not escaped: only $$ that would open a block
        expect(quikdown_bd.toMarkdown('<p>$x$ costs $5</p>', D)).toBe('$x$ costs $5');
        // A real display block keeps its TeX
        const md = 'Text.\n\n$$\nx^2\n$$';
        const block = quikdown_bd(md, D);
        expect(block).toContain('language-math');
        const back = quikdown_bd.toMarkdown(block, D);
        expect(back).toBe(md);
        expect(quikdown_bd(back, D)).toBe(block);
        // \$ is a literal dollar with display_math alone, in the parser and the AST
        expect(quikdown('\\$\\$x$$', D)).toBe('<p>$$x$$</p>');
        expect(quikdown_ast_html('\\$\\$x$$', D)).toBe('<p>$$x$$</p>');
        expect(quikdown('\\$5')).toBe('<p>\\$5</p>');
    });

    test('indented code round-trips as indented code', () => {
        for (const md of ['Text.\n\n    printf x\n    y', 'Text.\n\n    a\n\n    b']) {
            expect(quikdown_bd.toMarkdown(quikdown_bd(md))).toBe(md);
        }
        // A tab indent is recorded as four spaces, which reads the same
        expect(quikdown_bd.toMarkdown(quikdown_bd('Text.\n\n\tprintf x'))).toBe('Text.\n\n    printf x');
    });
});
