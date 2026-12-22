/**
 * @jest-environment jsdom
 *
 * Blockquotes with several paragraphs (issue #63).
 *
 * A blank quoted line (`>` alone) splits a blockquote into paragraphs.
 * Each paragraph is wrapped in its own <p> inside the quote, so the HTML
 * is balanced. A quote with no blank line still renders its text bare,
 * as before. Covered here through quikdown, quikdown_bd (including the
 * HTML → markdown round-trip) and the editor bundle, which inlines the
 * parser.
 */
import quikdown from '../dist/quikdown.esm.js';
import quikdown_bd from '../dist/quikdown_bd.esm.js';
import quikdown_ast_html from '../dist/quikdown_ast_html.esm.js';
import QuikdownEditor from '../dist/quikdown_edit.esm.js';

// Drop class, style and data-qd attributes so the structure is easy to read.
const bare = (html) => html.replace(/ (?:class|style|data-qd)="[^"]*"/g, '');

/** True when every <p>, <blockquote> and <div> is closed in order. */
function balanced(html) {
    const stack = [];
    for (const [, close, name] of html.matchAll(/<(\/?)(p|blockquote|div)\b[^>]*>/g)) {
        if (!close) stack.push(name);
        else if (stack.pop() !== name) return false;
    }
    return stack.length === 0;
}

const ISSUE_DOC = '> **Aside: Title**\n>\n> First paragraph.\n>\n> Second paragraph.';
const ISSUE_HTML = '<blockquote><p><strong>Aside: Title</strong></p><p>First paragraph.</p><p>Second paragraph.</p></blockquote>';

describe('quikdown: blockquote paragraphs (#63)', () => {
    test('the input from the issue renders balanced paragraphs', () => {
        expect(bare(quikdown(ISSUE_DOC))).toBe(ISSUE_HTML);
        expect(bare(quikdown(ISSUE_DOC, { inline_styles: true }))).toBe(ISSUE_HTML);
        expect(bare(quikdown(ISSUE_DOC, { lazy_linefeeds: true }))).toBe(ISSUE_HTML);
    });

    test('matches the AST renderer for the same input', () => {
        expect(bare(quikdown(ISSUE_DOC))).toBe(bare(quikdown_ast_html(ISSUE_DOC)));
    });

    test('lines within a paragraph stay together', () => {
        expect(bare(quikdown('> a\n> b\n>\n> c'))).toBe('<blockquote><p>a\nb</p><p>c</p></blockquote>');
        expect(bare(quikdown('> a\n> b\n>\n> c', { lazy_linefeeds: true })))
            .toBe('<blockquote><p>a<br>b</p><p>c</p></blockquote>');
    });

    test('several blank quoted lines count as one break', () => {
        expect(bare(quikdown('> a\n>\n>\n> b'))).toBe('<blockquote><p>a</p><p>b</p></blockquote>');
    });

    test('a blank line before the first or after the last line is dropped', () => {
        expect(bare(quikdown('>\n> a'))).toBe('<blockquote>a</blockquote>');
        expect(bare(quikdown('> a\n>'))).toBe('<blockquote>a</blockquote>');
        expect(bare(quikdown('> a\n>', { lazy_linefeeds: true }))).toBe('<blockquote>a</blockquote>');
        expect(bare(quikdown('>\n> a\n>\n> b\n>'))).toBe('<blockquote><p>a</p><p>b</p></blockquote>');
    });

    test('a quote with no blank line is unchanged', () => {
        expect(bare(quikdown('> a'))).toBe('<blockquote>a</blockquote>');
        expect(bare(quikdown('> a\n> b'))).toBe('<blockquote>a\nb</blockquote>');
        expect(bare(quikdown('> a\n> > b\n> c'))).toBe('<blockquote>a\n<blockquote>b</blockquote>c</blockquote>');
    });

    test('a nested quote between paragraphs', () => {
        const html = bare(quikdown('> a\n>\n> > b\n>\n> c'));
        expect(html).toBe('<blockquote><p>a</p><blockquote>b</blockquote><p>c</p></blockquote>');
    });

    test('paragraphs inside a nested quote', () => {
        const html = bare(quikdown('> outer\n> > b1\n> >\n> > b2'));
        expect(html).toBe('<blockquote>outer\n<blockquote><p>b1</p><p>b2</p></blockquote></blockquote>');
    });

    test('a nested quote followed by a paragraph without a blank line', () => {
        const html = bare(quikdown('> a\n>\n> > b\n> c'));
        expect(html).toBe('<blockquote><p>a</p><blockquote>b</blockquote><p>c</p></blockquote>');
    });

    test('two nested quotes separated by a blank outer line', () => {
        const html = bare(quikdown('> > a\n>\n> > b'));
        expect(html).toBe('<blockquote><blockquote>a</blockquote><blockquote>b</blockquote></blockquote>');
    });

    test('surrounding paragraphs are not affected', () => {
        const html = bare(quikdown('before\n\n' + ISSUE_DOC + '\n\nafter'));
        expect(html).toBe('<p>before</p>' + ISSUE_HTML + '<p>after</p>');
    });

    test('lazy continuation joins the paragraph it follows', () => {
        expect(bare(quikdown('> a\n>\n> b\nc'))).toBe('<blockquote><p>a</p><p>b\nc</p></blockquote>');
    });

    test('output is balanced for a range of inputs', () => {
        const docs = [
            ISSUE_DOC,
            '> a\n>\n> > b\n> >\n> > c\n>\n> d',
            '> > > deep\n> >\n> > mid\n>\n> top',
            '> [!TIP]\n> a\n>\n> b',
            'x\n\n> a\n>\n> b\n\n> c\n>\n> d\n\ny',
        ];
        for (const doc of docs) {
            expect(balanced(quikdown(doc))).toBe(true);
            expect(balanced(quikdown(doc, { lazy_linefeeds: true }))).toBe(true);
            expect(balanced(quikdown(doc, { inline_styles: true }))).toBe(true);
        }
    });
});

describe('quikdown: GFM alerts with paragraphs (#63)', () => {
    test('paragraphs in an alert are wrapped', () => {
        const html = quikdown('> [!NOTE]\n> a\n>\n> b');
        expect(html).toBe('<div class="quikdown-alert quikdown-alert-note"><p class="quikdown-alert-title">Note</p><p>a</p><p>b</p></div>');
    });

    test('with inline styles', () => {
        const html = quikdown('> [!WARNING]\n> a\n>\n> b', { inline_styles: true });
        expect(bare(html)).toBe('<div><p>Warning</p><p>a</p><p>b</p></div>');
        expect(html).toMatch(/^<div style="[^"]+"><p style="[^"]+">Warning<\/p>/);
    });

    test('a one-paragraph alert is unchanged', () => {
        expect(bare(quikdown('> [!TIP]\n> a\n> b'))).toBe('<div><p>Tip</p>a\nb</div>');
    });

    test('an alert holding a nested quote', () => {
        expect(bare(quikdown('> [!NOTE]\n> a\n> > q'))).toBe('<div><p>Note</p>a\n<blockquote>q</blockquote></div>');
    });
});

describe('quikdown_bd: blockquote paragraphs (#63)', () => {
    test('renders the same structure as quikdown', () => {
        expect(bare(quikdown_bd(ISSUE_DOC))).toBe(ISSUE_HTML);
    });

    test('toMarkdown writes the blank quoted lines back', () => {
        expect(quikdown_bd.toMarkdown(quikdown_bd(ISSUE_DOC))).toBe(ISSUE_DOC);
    });

    test('the round-trip is stable', () => {
        let md = ISSUE_DOC;
        for (let i = 0; i < 3; i++) md = quikdown_bd.toMarkdown(quikdown_bd(md));
        expect(md).toBe(ISSUE_DOC);
    });

    test('a nested quote between paragraphs round-trips', () => {
        const doc = '> a\n>\n> > b\n>\n> c';
        expect(quikdown_bd.toMarkdown(quikdown_bd(doc))).toBe(doc);
    });

    test('a one-paragraph quote round-trips as before', () => {
        expect(quikdown_bd.toMarkdown(quikdown_bd('> a\n> b'))).toBe('> a\n> b');
    });
});

describe('editor: blockquote paragraphs (#63)', () => {
    let host;
    let ed;

    beforeAll(() => {
        Object.defineProperty(window, 'matchMedia', {
            writable: true,
            value: jest.fn().mockImplementation(query => ({
                matches: false, media: query,
                addEventListener: jest.fn(), removeEventListener: jest.fn()
            })),
        });
    });

    beforeEach(() => {
        host = document.createElement('div');
        document.body.appendChild(host);
    });

    afterEach(() => {
        if (ed) ed.destroy();
        ed = null;
        host.remove();
    });

    async function preview(markdown, options = {}) {
        ed = new QuikdownEditor(host, { showToolbar: false, mode: 'preview', ...options });
        await ed.initPromise;
        await ed.setMarkdown(markdown);
        return ed.previewPanel;
    }

    test('the preview shows one <p> per paragraph inside the quote', async () => {
        const panel = await preview(ISSUE_DOC);
        const paras = panel.querySelectorAll('blockquote > p');
        expect([...paras].map(p => p.textContent)).toEqual(['Aside: Title', 'First paragraph.', 'Second paragraph.']);
        expect(balanced(panel.innerHTML)).toBe(true);
    });

    test('nested quotes, alerts, and blank lines at the edges', async () => {
        const panel = await preview('>\n> a\n>\n> > b\n> >\n> > c\n>\n> d\n>\n\n> [!NOTE]\n> e\n>\n> f\n\n> g\n> > h\n> i');
        const outer = panel.querySelector('blockquote');
        expect([...outer.children].map(el => el.tagName)).toEqual(['P', 'BLOCKQUOTE', 'P']);
        expect(outer.querySelectorAll('blockquote > p').length).toBe(4);
        const alert = panel.querySelector('.quikdown-alert');
        expect([...alert.querySelectorAll('p')].map(p => p.textContent)).toEqual(['Note', 'e', 'f']);
        expect(balanced(panel.innerHTML)).toBe(true);
    });

    test('with inline styles and lazy linefeeds', async () => {
        const panel = await preview('> [!CAUTION]\n> a\n> b\n>\n> c', { inline_styles: true, lazy_linefeeds: true });
        const ps = panel.querySelectorAll('div > p');
        expect([...ps].map(p => p.innerHTML.replace(/<br[^>]*>/g, '|'))).toEqual(['Caution', 'a|b', 'c']);
    });
});
