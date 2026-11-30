/**
 * @file quikdown_html_blocks.test.js — raw HTML blocks (#52)
 *
 * With allow_unsafe_html (true or a whitelist), a line that starts with a
 * block-level tag begins an HTML block (CommonMark §4.6) that runs to the
 * next blank line. Before 1.3.4 these were treated as paragraph text, so a
 * README header became <p><p align="center">…</p></p>, an indented line
 * inside it became a code block, and <details> was split by a blank line.
 *
 * `wellFormed` parses the output the way a browser does and serialises it
 * again: for valid HTML the two strings are identical, so any <p> nesting
 * or split element shows up as a mismatch.
 */
import { JSDOM } from 'jsdom';
import quikdown from '../dist/quikdown.esm.js';
import quikdown_bd from '../dist/quikdown_bd.esm.js';

const README_TAGS = ['p', 'img', 'a', 'h1', 'div', 'details', 'summary', 'br', 'picture', 'source', 'b', 'pre'];
const W = { allow_unsafe_html: README_TAGS };
const reparse = (html) => new JSDOM(`<body>${html}</body>`).window.document.body.innerHTML;
const wellFormed = (html) => expect(reparse(html)).toBe(html);

describe('HTML blocks in whitelist and trusted modes', () => {
    const README_HEADER = [
        '<p align="center">',
        '    <img src="logo.png" width="200" alt="logo">',
        '</p>',
        '',
        '<h1 align="center">myproj</h1>',
        '',
        '<p align="center"><a href="https://example.com/ci"><img src="https://img.shields.io/badge/ci-passing-green"></a></p>',
        '',
        '<picture>',
        '  <source media="(prefers-color-scheme: dark)" srcset="dark.png">',
        '  <img src="light.png">',
        '</picture>',
        '',
        '<details>',
        '<summary>Table of contents</summary>',
        '',
        '- [Install](#install)',
        '- [Usage](#usage)',
        '</details>',
        '',
        '## Install',
        '',
        'Run `npm i myproj`.',
    ].join('\n');

    test.each([['whitelist', W], ['true', { allow_unsafe_html: true }]])('a typical README header renders as valid HTML (%s)', (_, opts) => {
        const html = quikdown(README_HEADER, { ...opts, heading_ids: true });
        wellFormed(html);
        expect(html).not.toContain('<p><p');
        expect(html).not.toContain('<pre');
        expect(html).toContain('<p align="center">\n    <img src="logo.png" width="200" alt="logo">\n</p>');
        expect(html).toContain('<h1 align="center">myproj</h1>');
        expect(html).toMatch(/<details>\n<summary>Table of contents<\/summary><ul[^>]*>\n<li[^>]*><a[^>]*href="#install"/);
        expect(html).toContain('</ul></details>');
        expect(html).toContain('<h2 class="quikdown-h2" id="install">Install</h2>');
    });

    test('a blank line inside <details> keeps it one element and renders the markdown after it', () => {
        const html = quikdown('<details>\n<summary>More</summary>\n\nHidden **text**\n</details>', W);
        expect(html).toBe('<details>\n<summary>More</summary><p>Hidden <strong class="quikdown-strong">text</strong></p></details>');
        wellFormed(html);
    });

    test('markdown separated by blank lines inside a <div> is rendered', () => {
        const html = quikdown('<div align="center">\n\n# Title\n\n**bold**\n\n</div>', W);
        expect(html).toBe('<div align="center"><h1 class="quikdown-h1">Title</h1><p><strong class="quikdown-strong">bold</strong></p></div>');
        wellFormed(html);
    });

    test('lines inside a block are not parsed as headings, lists or indented code', () => {
        const html = quikdown('<div>\n# not a heading\n- not a list\n    not code\n</div>', W);
        expect(html).toBe('<div>\n# not a heading\n- not a list\n    not code\n</div>');
    });

    test('inline markdown still works on the lines of a block (unchanged behaviour)', () => {
        expect(quikdown('<div class="box">**bold** and [a](https://x.y)</div>', W))
            .toBe('<div class="box"><strong class="quikdown-strong">bold</strong> and <a class="quikdown-a" href="https://x.y" rel="noopener noreferrer">a</a></div>');
    });

    test('a block-level tag interrupts a paragraph; the paragraph before it is closed', () => {
        const html = quikdown('Some text\n<div>block</div>\n\nafter', W);
        expect(html).toBe('<p>Some text</p><div>block</div><p>after</p>');
    });

    test('a line holding only one tag starts a block after a blank line, but not inside a paragraph', () => {
        expect(quikdown('<img src="a.png">', W)).toBe('<img src="a.png">');
        expect(quikdown('</b>', { allow_unsafe_html: ['b'] })).toBe('</b>');
        expect(quikdown('text\n<img src="a.png">', W)).toBe('<p>text\n<img src="a.png"></p>');
    });

    test('inline tags at the start of a line stay in their paragraph', () => {
        expect(quikdown('<b>bold</b> and text', W)).toBe('<p><b>bold</b> and text</p>');
        expect(quikdown('<a href="https://x.y"><img src="a.png"></a> badge', W)).toBe('<p><a href="https://x.y"><img src="a.png"></a> badge</p>');
    });

    test('<pre> and comments stay raw until their closing marker, across blank lines', () => {
        expect(quikdown('<pre>\n**raw**\n\n    kept\n</pre>\n\nafter', W)).toBe('<pre>\n**raw**\n\n    kept\n</pre><p>after</p>');
        expect(quikdown('<!-- note\n\nstill a comment -->\ntext', W)).toBe('<!-- note\n\nstill a comment --><p>text</p>');
        expect(quikdown('<script>a()\n\nb()</script>', { allow_unsafe_html: true })).toBe('<script>a()\n\nb()</script>');
        expect(quikdown('<style>p{}</style>\n<textarea>\n\n</textarea>', { allow_unsafe_html: true })).toBe('<style>p{}</style><textarea>\n\n</textarea>');
    });

    test('an unclosed <pre> runs to the end of the document', () => {
        expect(quikdown('<pre>\nnever closed\n\nstill raw', W)).toBe('<pre>\nnever closed\n\nstill raw');
    });

    test('whitelist mode: tags that are not whitelisted neither start a block nor run', () => {
        const html = quikdown('<section>\n<script>x()</script><span>s</span>\n</section>', W);
        expect(html).toBe('<p>&lt;section&gt;\n&lt;script&gt;x()&lt;/script&gt;&lt;span&gt;s&lt;/span&gt;\n&lt;/section&gt;</p>');
        const inBlock = quikdown('<div>\n<script>x()</script>\n</div>', W);
        expect(inBlock).toBe('<div>\n&lt;script&gt;x()&lt;/script&gt;\n</div>');
    });

    test('blocks start at column 0 only; indented HTML is left to the other passes', () => {
        expect(quikdown('- item\n  <div>x</div>', W)).toMatch(/^<ul/);
    });

    test('lazy_linefeeds adds no <br> inside a block', () => {
        const html = quikdown('<p align="center">\n  <img src="l.png">\n</p>\n\nline one\nline two', { ...W, lazy_linefeeds: true });
        expect(html).toBe('<p align="center">\n  <img src="l.png">\n</p><p>line one<br class="quikdown-br">line two</p>');
    });

    test('default mode is unchanged: HTML is escaped and wrapped', () => {
        expect(quikdown('<div>\n\nx\n</div>')).toBe('<p>&lt;div&gt;</p><p>x\n&lt;/div&gt;</p>');
    });

    test('quikdown_bd gets the same structure', () => {
        const html = quikdown_bd('<details>\n<summary>S</summary>\n\nBody **b**\n</details>', W);
        expect(html).toBe('<details>\n<summary>S</summary><p>Body <strong class="quikdown-strong" data-qd="**">b</strong></p></details>');
        wellFormed(html);
    });
});

describe('code fence straight after a heading', () => {
    test('is not wrapped in <p>', () => {
        const html = quikdown('## H\n```js\nx\n```');
        expect(html).toBe('<h2 class="quikdown-h2">H</h2>\n<pre class="quikdown-pre"><code class="language-js">x</code></pre>');
        wellFormed(html);
    });
});

describe('paragraphs next to block elements', () => {
    test.each([
        ['heading then badge links', '# Title\n[![ci](https://x.y/b.svg)](https://x.y)', '<h1 class="quikdown-h1">Title</h1>\n<p><a class="quikdown-a" href="https://x.y" rel="noopener noreferrer"><img class="quikdown-img" src="https://x.y/b.svg" alt="ci"></a></p>'],
        ['heading then bold', '# A\n**b**', '<h1 class="quikdown-h1">A</h1>\n<p><strong class="quikdown-strong">b</strong></p>'],
        ['rule then link', '---\n[a](https://b.c)', '<hr class="quikdown-hr">\n<p><a class="quikdown-a" href="https://b.c" rel="noopener noreferrer">a</a></p>'],
        ['text between headings', '# A\ntext\n## B', '<h1 class="quikdown-h1">A</h1>\n<p>text\n</p><h2 class="quikdown-h2">B</h2>'],
    ])('%s gives balanced paragraphs', (_, md, expected) => {
        const html = quikdown(md);
        expect(html).toBe(expected);
        wellFormed(html);
    });

    test('a whitelisted block tag in the middle of a line closes the paragraph around it', () => {
        const html = quikdown('before <div>x</div> after', { allow_unsafe_html: ['div'] });
        expect(html).toBe('<p>before </p><div>x</div><p> after</p>');
        wellFormed(html);
    });

    test('tags nested inside a top-level block are left alone', () => {
        const html = quikdown('| a |\n|---|\n| **b** |');
        expect(html).not.toContain('<p>');
        wellFormed(html);
    });
});

describe('heading_ids slugs', () => {
    test.each([
        ['# Visual Studio Code - Open Source ("Code - OSS")', 'visual-studio-code-open-source-code-oss'],
        ['# Tom & Jerry', 'tom-jerry'],
        ["# It's <here>", 'its-here'],
        ['# Use `npm i`', 'use-npm-i'],
        ['# See [the docs](https://x.y/z)', 'see-the-docs'],
        ['# ![logo](l.png) Title', 'logo-title'],
        ['# 1\\. not a list \\`tick', '1-not-a-list-tick'],
        ['# **Bold** _it_', 'bold-it'],
    ])('%s → #%s', (md, id) => {
        expect(quikdown(md, { heading_ids: true })).toContain(` id="${id}"`);
    });

    test('quikdown_bd uses the same slugs', () => {
        expect(quikdown_bd('# Use `npm i` & go', { heading_ids: true })).toContain(' id="use-npm-i-go"');
    });
});
