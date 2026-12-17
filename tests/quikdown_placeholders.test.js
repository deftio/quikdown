/**
 * @jest-environment jsdom
 */

// The parser sets code, escapes and HTML aside as placeholders delimited by
// § (§CB0§, §IC0§, …) and puts them back in one pass each. Text that holds
// § or looks like a placeholder must stay text, and the number of blocks
// must not make rendering slow.

import quikdown from '../dist/quikdown.esm.js';
import quikdown_bd from '../dist/quikdown_bd.esm.js';

describe('placeholder text written by the user', () => {
    const cases = [
        ['§CB0§ and `x`\n\n```\ncode\n```', '<p>§CB0§ and <code class="quikdown-code">x</code></p><pre class="quikdown-pre"><code>code</code></pre>'],
        ['a §IC0§ b `c`', '<p>a §IC0§ b <code class="quikdown-code">c</code></p>'],
        ['x \\* §BE0§', '<p>x * §BE0§</p>'],
        ['x §B0§\n\n> q', '<p>x §B0§</p><blockquote class="quikdown-blockquote">q</blockquote>'],
        ['§N§ §P§ §NL§ §MA0§ $x$', '<p>§N§ §P§ §NL§ §MA0§ <span class="quikdown-math">\\(x\\)</span></p>'],
        ['# Section § 2', '<h1 class="quikdown-h1">Section § 2</h1>'],
    ];
    test.each(cases)('%j stays text', (md, html) => {
        expect(quikdown(md, { inline_math: true })).toBe(html);
    });

    test('safe HTML tags and HTML blocks with § nearby', () => {
        const opts = { allow_unsafe_html: ['b'] };
        expect(quikdown('§HT0§ <b>x</b>', opts)).toBe('<p>§HT0§ <b>x</b></p>');
    });

    test('§ in code reaches the fence plugin as §, and output keeps it', () => {
        const seen = [];
        const plugin = { render: (code, lang) => { seen.push([code, lang]); return `<div>${code}</div>`; } };
        const html = quikdown('```§lang\n§CB0§ and §\n```\n\n`§IC0§`', { fence_plugin: plugin });
        expect(seen).toEqual([['§CB0§ and §', '§lang']]);
        expect(html).toBe('<div>§CB0§ and §</div><p><code class="quikdown-code">§IC0§</code></p>');
    });

    test('every block is rendered once, in document order', () => {
        const seen = [];
        const plugin = { render: (code) => { seen.push(code); return `<i>${code}</i>`; } };
        quikdown('```a\n1\n```\n\ntext\n\n```b\n2\n```\n\n$$\n3\n$$', { fence_plugin: plugin, display_math: true });
        expect(seen).toEqual(['1', '2', '3']);
    });

    test('a private-use character in the input is not mistaken for §', () => {
        const md = ' §  `§`';
        expect(quikdown(md)).toBe('<p> §  <code class="quikdown-code">§</code></p>');
    });

    test('§ survives a bidirectional round-trip', () => {
        const md = 'See §CB0§ and § 4.\n\n```js\nconst s = "§";\n```\n\n- item §IC1§';
        expect(quikdown_bd.toMarkdown(quikdown_bd(md))).toBe(md);
    });
});

describe('placeholder restore time is linear in the number of placeholders', () => {
    const time = (md, opts) => {
        const t = Date.now();
        quikdown(md, opts);
        return Date.now() - t;
    };
    test.each([
        ['fences', '```\nc\n```\n'.repeat(40000), {}],
        ['display math blocks', '$$\nx\n$$\n'.repeat(40000), { display_math: true }],
        ['inline code', '`a` '.repeat(40000), {}],
        ['backslash escapes', '\\* '.repeat(80000), {}],
    ])('%s', (_, md, opts) => {
        // 20-80 ms in one pass (a few times that under coverage and parallel
        // test workers); v1.3.7's replace per placeholder took 5-6 s here
        expect(time(md, opts)).toBeLessThan(1500);
    });
});
