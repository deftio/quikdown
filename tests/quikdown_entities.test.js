/**
 * @file quikdown_entities.test.js — character references (decode_entities)
 * and attribute escaping of link and image values (v1.3.4).
 *
 * Character references in markdown (&amp; &copy; &#169;) show as the
 * character, as in CommonMark; `decode_entities: false` shows them
 * literally. A reference must never become markup, in any mode.
 *
 * `show` returns what a browser displays (textContent); `elements` lists
 * the elements a browser builds, so "no <script>" is checked on the DOM.
 */
import { JSDOM } from 'jsdom';
import quikdown from '../dist/quikdown.esm.js';
import quikdown_bd from '../dist/quikdown_bd.esm.js';
import quikdown_ast_html from '../dist/quikdown_ast_html.esm.js';

const parse = (html) => new JSDOM(`<body>${html}</body>`).window.document.body;
const show = (html) => parse(html).textContent;
const elements = (html) => [...parse(html).querySelectorAll('*')].map(e => e.tagName.toLowerCase());
const handlers = (html) => [...parse(html).querySelectorAll('*')]
    .flatMap(e => [...e.attributes].filter(a => /^on/i.test(a.name)).map(a => `${e.tagName}.${a.name}`));

const SAFE = { allow_unsafe_html: ['b', 'span', 'p', 'div', 'a', 'img'] };
const MODES = [['off', {}], ['whitelist', SAFE], ['true', { allow_unsafe_html: true }]];

describe('decode_entities (default true)', () => {
    const md = 'See **[Docs &amp; Guide](https://x.y/)** &copy; &#169; &#xA9; &mdash;';

    test.each(MODES)('references show as characters (%s)', (_, opts) => {
        expect(show(quikdown(md, opts))).toBe('See Docs & Guide © © © —');
    });

    test('decode_entities: false shows them literally in off and whitelist modes', () => {
        for (const opts of [{}, SAFE]) {
            expect(show(quikdown(md, { ...opts, decode_entities: false }))).toBe('See Docs &amp; Guide &copy; &#169; &#xA9; &mdash;');
        }
    });

    test('a bare & and unknown names are shown as typed', () => {
        expect(show(quikdown('AT&T, a & b, &bogus; &; &#; &#x;'))).toBe('AT&T, a & b, &bogus; &; &#; &#x;');
    });

    test.each(MODES.slice(0, 2))('a reference never becomes markup (%s)', (_, opts) => {
        for (const ref of ['&lt;script&gt;alert(1)&lt;/script&gt;', '&#60;img src=x onerror=alert(1)&#62;', '&#x3C;b&#x3E;x&#x3C;/b&#x3E;']) {
            for (const render of [quikdown, quikdown_bd, quikdown_ast_html]) {
                const html = render(ref, opts);
                expect(elements(html)).toEqual(['p']);
                expect(handlers(html)).toEqual([]);
            }
        }
        expect(show(quikdown('&lt;script&gt;', opts))).toBe('<script>');
    });

    test('code spans and code blocks keep references literal', () => {
        expect(show(quikdown('`&amp;` and\n\n```\n&copy;\n```'))).toBe('&amp; and&copy;');
        expect(show(quikdown_ast_html('`&amp;`'))).toBe('&amp;');
    });

    test('\\& shows a literal ampersand before a reference', () => {
        expect(show(quikdown('\\&amp; and \\&copy;'))).toBe('&amp; and &copy;');
    });

    test('references in headings, alt text, titles, footnotes and reference links', () => {
        const html = quikdown('# Tom &amp; Jerry &copy;\n\n![a &amp; b](i.png "T &amp; J")\n\nNote[^1] [r][d]\n\n[^1]: x &amp; y\n[d]: https://x.y/?a=1&amp;b=2 "R &amp; S"',
            { heading_ids: true, footnotes: true, reference_links: true });
        const body = parse(html);
        expect(body.querySelector('h1').id).toBe('tom-jerry');
        expect(body.querySelector('h1').textContent).toBe('Tom & Jerry ©');
        expect(body.querySelector('img').getAttribute('alt')).toBe('a & b');
        expect(body.querySelector('img').getAttribute('title')).toBe('T & J');
        const ref = [...body.querySelectorAll('a')].find(a => a.textContent === 'r');
        expect(ref.getAttribute('href')).toBe('https://x.y/?a=1&b=2');
        expect(ref.getAttribute('title')).toBe('R & S');
        expect(body.querySelector('section li').textContent).toContain('x & y');
    });

    test('quikdown_ast_html matches quikdown()', () => {
        for (const src of ['Tom &amp; Jerry &copy; &lt;b&gt;', '[a](https://x.y/?a=1&amp;b=2 "T &amp; J")', '![a &amp; b](i.png)']) {
            expect(quikdown_ast_html(src)).toBe(quikdown(src));
            expect(quikdown_ast_html(src, { decode_entities: false })).toBe(quikdown(src, { decode_entities: false }));
        }
    });
});

describe('URLs with references', () => {
    test('&amp; in a query string is the & the author meant', () => {
        const a = parse(quikdown('[a](https://x.y/?a=1&amp;b=2) https://x.y/?c=3&amp;d=4')).querySelectorAll('a');
        expect(a[0].getAttribute('href')).toBe('https://x.y/?a=1&b=2');
        expect(a[1].getAttribute('href')).toBe('https://x.y/?c=3&d=4');
    });

    test.each([
        '[x](&#106;avascript:alert(1))',
        '[x](&#x6A;avascript:alert(1))',
        '[x](javascript&colon;alert(1))',
        '[x](java&Tab;script:alert(1))',
        '![x](&#106;avascript:alert(1))',
        '[x][d]\n\n[d]: &#106;avascript:alert(1)',
    ])('scheme hidden by references is blocked: %s', (md) => {
        // quikdown_ast_html has no reference links, so it only takes inline ones
        const renders = md.includes('[d]:') ? [quikdown, quikdown_bd] : [quikdown, quikdown_bd, quikdown_ast_html];
        for (const render of renders) {
            const el = parse(render(md, { reference_links: true })).querySelector('a, img');
            const url = el.getAttribute('href') ?? el.getAttribute('src');
            expect(url).toBe('#');
        }
    });

    test('link titles may contain & and the <url> form takes a title', () => {
        const a = parse(quikdown('[a](https://x.y "Tom & Jerry") [b](<https://x.y/p q> "T")')).querySelectorAll('a');
        expect([a[0].getAttribute('href'), a[0].getAttribute('title')]).toEqual(['https://x.y', 'Tom & Jerry']);
        expect([a[1].getAttribute('href'), a[1].getAttribute('title')]).toEqual(['https://x.y/p q', 'T']);
    });
});

describe('whitelisted tags inside link and image values cannot break out of the attribute', () => {
    // Before 1.3.4 the alt text, src and href were written into the
    // attribute without escaping their quotes, so a whitelisted tag's
    // quoted attribute ended the attribute and added an event handler.
    test.each([
        ['image alt', '![<b title=" onerror=alert(1) x">y</b>](zz)'],
        ['image src', '![a](<b title=" onerror=alert(1) x">)'],
        ['link href', '[a](<b title=" onmouseover=alert(1) x">)'],
        ['link text', '[<span title=" onclick=alert(1) ">y</span>](https://u.v)'],
    ])('%s', (_, md) => {
        for (const render of [quikdown, quikdown_bd]) {
            expect(handlers(render(md, SAFE))).toEqual([]);
        }
    });

    // Before 1.3.5 a comment passed through whole up to "-->", but a
    // browser ends it earlier at "--!>", "<!-->" or "<!--->", so the
    // rest ran as HTML even with only <b> whitelisted.
    test.each([
        'text <!-- x --!><img src=x onerror=alert(1)> -->',
        '<!-- x --!>\n<img src=x onerror=alert(1)>\n-->',
        '<!--><img src=x onerror=alert(1)>-->',
        '<!---><img src=x onerror=alert(1)>-->',
        '<!-- a --!> <img src=x onerror=alert(1)> <!-- b -->',
    ])('a comment that a browser ends early stays text: %s', (md) => {
        for (const render of [quikdown, quikdown_bd]) {
            for (const opts of [{ allow_unsafe_html: ['b'] }, SAFE]) {
                const html = render(md, opts);
                expect(handlers(html)).toEqual([]);
                if (!opts.allow_unsafe_html.includes('img')) expect(elements(html).filter(t => t === 'img')).toEqual([]);
            }
        }
    });

    test('well-formed comments still pass through in whitelist mode', () => {
        expect(quikdown('<!-- note --><b>x</b>', SAFE)).toBe('<!-- note --><b>x</b>');
        expect(quikdown('a <!----> b', SAFE)).toBe('<p>a <!----> b</p>');
    });

    test('alt text is plain text', () => {
        expect(parse(quikdown('![<b>bold</b> logo](l.png)', SAFE)).querySelector('img').getAttribute('alt')).toBe('bold logo');
    });

    test('bidirectional attributes are escaped once', () => {
        const a = parse(quikdown_bd('[Docs &amp; Guide](https://x.y)')).querySelector('a');
        expect(a.getAttribute('data-qd-text')).toBe('Docs & Guide');
        const img = parse(quikdown_bd('![a & b](i.png "T & J")')).querySelector('img');
        expect([img.getAttribute('data-qd-alt'), img.getAttribute('data-qd-title')]).toEqual(['a & b', 'T & J']);
    });
});

describe('toMarkdown keeps text as text', () => {
    const cycle = (md, opts, n = 3) => {
        const out = [];
        for (let i = 0; i < n; i++) {
            md = quikdown_bd.toMarkdown(quikdown_bd(md, opts), opts).trim();
            out.push(md);
        }
        return out;
    };

    test('text "<b>" from &lt;b&gt; stays text after round trips, with a whitelist', () => {
        const runs = cycle('Tom &amp; Jerry &copy; &lt;b&gt;x&lt;/b&gt;', SAFE);
        expect(runs[0]).toBe('Tom & Jerry © \\<b>x\\</b>');
        expect(new Set(runs).size).toBe(1);
        expect(elements(quikdown_bd(runs[2], SAFE))).toEqual(['p']);
        expect(show(quikdown_bd(runs[2], SAFE))).toBe('Tom & Jerry © <b>x</b>');
    });

    test('literal "&amp;" text (from \\&amp;) stays literal', () => {
        const runs = cycle('\\&amp; and &amp;amp;', {});
        expect(new Set(runs).size).toBe(1);
        expect(show(quikdown_bd(runs[2]))).toBe('&amp; and &amp;');
    });

    test('with HTML off, a raw < in the source is written back as the author wrote it', () => {
        // a raw "<b>" can only ever show as text in this mode, so no \< is needed
        expect(cycle('use the <b> tag &amp; more', {})).toEqual(['use the <b> tag & more', 'use the <b> tag & more', 'use the <b> tag & more']);
    });

    test('code keeps its text unescaped', () => {
        expect(cycle('`<b> &amp;`\n\n```\n<b> &amp;\n```', {})[0]).toBe('`<b> &amp;`\n\n```\n<b> &amp;\n```');
    });

    test('table cells, task items and footnotes are escaped too', () => {
        const md = '| a |\n|---|\n| &lt;b&gt; |\n\n- [ ] &lt;i&gt;\n\nx[^1]\n\n[^1]: &lt;u&gt;';
        const runs = cycle(md, { ...SAFE, footnotes: true });
        expect(runs[0]).toContain('| \\<b> |');
        expect(runs[0]).toContain('- [ ] \\<i>');
        expect(runs[0]).toContain('[^1]: \\<u>');
        expect(new Set(runs).size).toBe(1);
    });
});
