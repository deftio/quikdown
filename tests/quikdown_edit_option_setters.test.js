/**
 * @jest-environment jsdom
 *
 * Runtime setters for rendering options (issue #60: setFootnotes,
 * setReferenceLinks) and the editor side of dollar math (issue #61:
 * the inline_math and display_math options and setters, typesetting,
 * the fetch policy and the round-trip).
 *
 * An option change is not an edit: the markdown stays the same, so the
 * undo history is not touched and onChange is not called.
 */
import QuikdownEditor from '../dist/quikdown_edit.esm.js';

beforeAll(() => {
    Object.defineProperty(window, 'matchMedia', {
        writable: true,
        value: jest.fn().mockImplementation(query => ({
            matches: false, media: query,
            addEventListener: jest.fn(), removeEventListener: jest.fn()
        })),
    });
});

let host;
let ed;

async function make(options = {}, markdown = null) {
    ed = new QuikdownEditor(host, { showToolbar: false, mode: 'preview', ...options });
    await ed.initPromise;
    if (markdown !== null) await ed.setMarkdown(markdown);
    return ed;
}

beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
});

afterEach(() => {
    if (ed) ed.destroy();
    ed = null;
    host.remove();
    delete window.MathJax;
    delete window.mathJaxLoading;
    jest.restoreAllMocks();
    jest.useRealTimers();
});

const FOOTNOTE_DOC = 'Text with a note[^1].\n\n[^1]: The note.';
const REF_DOC = 'See [the site][home].\n\n[home]: https://example.com';

describe('setFootnotes / getFootnotes (#60)', () => {
    test('default is off; the getter reports the option', async () => {
        await make({}, FOOTNOTE_DOC);
        expect(ed.getFootnotes()).toBe(false);
        expect(ed.previewPanel.querySelector('section')).toBeNull();
        ed.destroy();
        await make({ footnotes: true }, FOOTNOTE_DOC);
        expect(ed.getFootnotes()).toBe(true);
    });

    test('turning footnotes on and off re-renders the preview', async () => {
        await make({}, FOOTNOTE_DOC);
        ed.setFootnotes(true);
        expect(ed.getFootnotes()).toBe(true);
        expect(ed.previewPanel.querySelector('sup a[href="#fn-1"]')).not.toBeNull();
        expect(ed.previewPanel.querySelector('section li#fn-1').textContent).toContain('The note.');
        expect(ed.getHTML()).toContain('id="fn-1"');

        ed.setFootnotes(false);
        expect(ed.getFootnotes()).toBe(false);
        expect(ed.previewPanel.querySelector('section')).toBeNull();
        expect(ed.previewPanel.textContent).toContain('[^1]');
    });

    test('is not an edit: no onChange, no undo entry; onRender still fires', async () => {
        const onChange = jest.fn();
        const onRender = jest.fn();
        await make({ onChange, onRender, showUndoRedo: true }, FOOTNOTE_DOC);
        onChange.mockClear();
        onRender.mockClear();
        const undoDepth = ed._undoStack.length;

        ed.setFootnotes(true);

        expect(onChange).not.toHaveBeenCalled();
        expect(ed._undoStack.length).toBe(undoDepth);
        expect(ed.getMarkdown()).toBe(FOOTNOTE_DOC);
        expect(onRender).toHaveBeenCalledTimes(1);
        expect(onRender).toHaveBeenCalledWith(ed.previewPanel);
    });

    test('setting the current value does nothing', async () => {
        const onRender = jest.fn();
        await make({ onRender, footnotes: true }, FOOTNOTE_DOC);
        onRender.mockClear();
        ed.setFootnotes(true);
        ed.setFootnotes(1); // coerced to true
        expect(onRender).not.toHaveBeenCalled();
    });

    test('in source mode the preview is rendered on the next switch', async () => {
        await make({ mode: 'source' }, FOOTNOTE_DOC);
        ed.setFootnotes(true);
        expect(ed._previewFresh).toBe(false);
        ed.setMode('preview');
        expect(ed.previewPanel.querySelector('section li#fn-1')).not.toBeNull();
    });

    test('an edit still waiting on the debounce is applied first, as an edit', async () => {
        const onChange = jest.fn();
        await make({ mode: 'split', onChange, debounceDelay: 1000 }, FOOTNOTE_DOC);
        onChange.mockClear();
        ed.sourceTextarea.value = FOOTNOTE_DOC + '\n\nMore text[^1].';
        ed.sourceTextarea.dispatchEvent(new Event('input', { bubbles: true }));
        expect(onChange).not.toHaveBeenCalled();

        ed.setFootnotes(true);

        expect(onChange).toHaveBeenCalledTimes(1);
        expect(onChange.mock.calls[0][2]).toEqual({ source: 'user' });
        expect(ed.getMarkdown()).toContain('More text[^1].');
        // Both references link to the one note
        expect(ed.previewPanel.querySelectorAll('sup a[href="#fn-1"]').length).toBe(2);
        expect(ed.previewPanel.textContent).toContain('More text');
    });

    test('editing in the preview after the change keeps the footnote markdown', async () => {
        await make({}, FOOTNOTE_DOC);
        ed.setFootnotes(true);
        ed.updateFromHTML();
        expect(ed.getMarkdown()).toBe(FOOTNOTE_DOC);
    });

    test('an empty document renders the placeholder', async () => {
        await make({}, '');
        ed.setFootnotes(true);
        expect(ed.getHTML()).toBe('');
        expect(ed.previewPanel.textContent).toContain('Start typing');
    });

    test('does nothing after destroy', async () => {
        await make({}, FOOTNOTE_DOC);
        ed.destroy();
        expect(() => ed.setFootnotes(true)).not.toThrow();
        ed = null;
    });
});

describe('setReferenceLinks / getReferenceLinks (#60)', () => {
    test('turning reference links on and off re-renders the preview, not as an edit', async () => {
        const onChange = jest.fn();
        await make({ onChange }, REF_DOC);
        onChange.mockClear();
        const siteLink = () => [...ed.previewPanel.querySelectorAll('a')].find(a => a.textContent === 'the site');
        expect(ed.getReferenceLinks()).toBe(false);
        expect(siteLink()).toBeUndefined();

        ed.setReferenceLinks(true);
        expect(ed.getReferenceLinks()).toBe(true);
        expect(siteLink().getAttribute('href')).toBe('https://example.com');

        ed.setReferenceLinks(true); // unchanged: no work
        ed.setReferenceLinks(false);
        expect(ed.getReferenceLinks()).toBe(false);
        expect(siteLink()).toBeUndefined();
        expect(onChange).not.toHaveBeenCalled();
        expect(ed.getMarkdown()).toBe(REF_DOC);
    });
});

describe('existing setters are unchanged (1.3.x keeps their behaviour)', () => {
    test('setLazyLinefeeds still fires onChange', async () => {
        const onChange = jest.fn();
        await make({ onChange }, 'a\nb');
        onChange.mockClear();
        ed.setLazyLinefeeds(true);
        expect(onChange).toHaveBeenCalledTimes(1);
        expect(onChange.mock.calls[0][2]).toEqual({ source: 'api' });
    });

    test('setAllowUnsafeHTML still fires onChange', async () => {
        const onChange = jest.fn();
        await make({ onChange }, 'a <b>b</b>');
        onChange.mockClear();
        ed.setAllowUnsafeHTML(true);
        expect(onChange).toHaveBeenCalledTimes(1);
    });
});

const MATH_DOC = 'The area is $A = \\pi r^2$ and $$e$$ stays text.\n\n$$\n\\sum_{n=1}^{\\infty} \\frac{1}{n^2}\n$$\n\nIt costs $5 and $10.';
const BOTH = { inline_math: true, display_math: true };

describe('settings change after pending edits are applied (#60)', () => {
    test('a pending preview edit is read back under the old math setting', async () => {
        const doc = 'Escaped \\$x\\$ and $y$.';
        await make({ inline_math: true, allowExternalFetch: false, debounceDelay: 1000 }, doc);
        // A preview edit waiting on the debounce timer
        ed.previewPanel.querySelector('p').append(' More.');
        ed._pending = 'preview';
        ed.setInlineMath(false);
        // Read back with inline_math still on: the text dollars stay escaped
        expect(ed.getMarkdown()).toBe('Escaped \\$x\\$ and $y$. More.');
        expect(ed.getInlineMath()).toBe(false);
        expect(ed.previewPanel.querySelector('span.quikdown-math')).toBeNull();
    });

    test('flush runs before the option changes, for every setter', async () => {
        await make({}, FOOTNOTE_DOC);
        const seen = [];
        jest.spyOn(ed, 'flush').mockImplementation(function () { seen.push({ ...this.options }); });
        ed.setFootnotes(true);
        ed.setReferenceLinks(true);
        ed.setInlineMath(true);
        ed.setDisplayMath(true);
        expect(seen.map(o => [o.footnotes, o.reference_links, o.inline_math, o.display_math])).toEqual([
            [false, false, false, false],
            [true, false, false, false],
            [true, true, false, false],
            [true, true, true, false],
        ]);
    });
});

describe('dollar math in the editor (#61)', () => {
    test('off by default: dollars stay text', async () => {
        await make({}, MATH_DOC);
        expect(ed.getInlineMath()).toBe(false);
        expect(ed.getDisplayMath()).toBe(false);
        expect(ed.previewPanel.querySelector('span[data-qd="$"]')).toBeNull();
        expect(ed.previewPanel.querySelector('.math-display')).toBeNull();
        expect(ed.previewPanel.textContent).toContain('$A = \\pi r^2$');
    });

    test('inline_math renders spans as non-editable units; mid-sentence $$ stays text', async () => {
        await make({ ...BOTH, allowExternalFetch: false }, MATH_DOC);
        const spans = ed.previewPanel.querySelectorAll('span.quikdown-math');
        expect(spans).toHaveLength(1);
        expect(spans[0].getAttribute('data-qd')).toBe('$');
        expect(spans[0].getAttribute('data-qd-source')).toBe('A = \\pi r^2');
        expect(spans[0].textContent).toBe('\\(A = \\pi r^2\\)');
        expect(spans[0].contentEditable).toBe('false');
        expect(ed.previewPanel.textContent).toContain('and $$e$$ stays text');
        expect(ed.previewPanel.textContent).toContain('It costs $5 and $10.');
    });

    test('a $$ block keeps its line breaks for MathJax; a math fence is still one line', async () => {
        await make({ display_math: true, allowExternalFetch: false }, '$$\na &= b % note\n\nc &= d\n$$\n\n```math\na\nb\n```');
        const [block, fence] = ed.previewPanel.querySelectorAll('.math-display');
        expect(block.getAttribute('data-qd-fence')).toBe('$$');
        expect(block.textContent).toBe('$$a &= b % note\nc &= d$$');
        expect(fence.textContent).toBe('$$a b$$');
    });

    test('the markdown round-trips through the preview unchanged', async () => {
        await make({ ...BOTH, allowExternalFetch: false }, MATH_DOC);
        // Browsers put contenteditable="false" from renderMath into the
        // HTML; jsdom does not reflect the property, so set it as they do
        ed.previewPanel.querySelector('.math-display').setAttribute('contenteditable', 'false');
        ed.updateFromHTML();
        expect(ed.getMarkdown()).toBe(MATH_DOC);
    });

    test('the round-trip keeps the dollars after MathJax replaced the span content', async () => {
        await make({ inline_math: true, allowExternalFetch: false }, 'Inline $x^2$ here.');
        const span = ed.previewPanel.querySelector('span.quikdown-math');
        span.innerHTML = '<mjx-container><svg></svg></mjx-container>';
        ed.updateFromHTML();
        expect(ed.getMarkdown()).toBe('Inline $x^2$ here.');
    });

    test('math in table cells and with enableComplexFences off round-trips', async () => {
        const doc = '| a | b |\n| --- | --- |\n| $x_1$ | $|y|$ |\n\n$$\nE = mc^2\n$$';
        await make({ ...BOTH, enableComplexFences: false }, doc);
        expect(ed.previewPanel.querySelector('pre[data-qd-fence="$$"] code').textContent).toBe('E = mc^2');
        ed.updateFromHTML();
        expect(ed.getMarkdown()).toBe(doc);
    });

    test('literal dollars survive repeated preview edits', async () => {
        const doc = 'Escaped \\$x\\$, \\$**bold**\\$ and $5.';
        await make({ inline_math: true, allowExternalFetch: false }, doc);
        expect(ed.previewPanel.querySelector('span.quikdown-math')).toBeNull();
        expect(ed.previewPanel.textContent).toBe('Escaped $x$, $bold$ and $5.');
        for (let i = 0; i < 3; i++) {
            ed.updateFromHTML();
            expect(ed.getMarkdown()).toBe(doc);
            expect(ed.previewPanel.querySelector('span.quikdown-math')).toBeNull();
        }
    });

    test('setInlineMath and setDisplayMath toggle rendering independently, without an edit', async () => {
        const onChange = jest.fn();
        await make({ onChange, allowExternalFetch: false }, MATH_DOC);
        onChange.mockClear();
        ed.setInlineMath(true);
        expect(ed.getInlineMath()).toBe(true);
        expect(ed.previewPanel.querySelectorAll('span.quikdown-math')).toHaveLength(1);
        expect(ed.previewPanel.querySelector('.math-display')).toBeNull();
        ed.setDisplayMath(true);
        expect(ed.getDisplayMath()).toBe(true);
        expect(ed.previewPanel.querySelector('.math-display')).not.toBeNull();
        ed.setInlineMath(true);
        ed.setInlineMath(false);
        expect(ed.previewPanel.querySelector('span.quikdown-math')).toBeNull();
        expect(ed.previewPanel.querySelector('.math-display')).not.toBeNull();
        ed.setDisplayMath(false);
        expect(ed.previewPanel.querySelector('.math-display')).toBeNull();
        expect(onChange).not.toHaveBeenCalled();
        expect(ed.getMarkdown()).toBe(MATH_DOC);
    });

    test('inline spans are typeset with MathJax along with display math', async () => {
        const typesetPromise = jest.fn(() => Promise.resolve());
        window.MathJax = { typesetPromise };
        await make(BOTH, MATH_DOC);
        const typeset = typesetPromise.mock.calls.at(-1)[0];
        expect(typeset.filter(el => el.matches('span.quikdown-math'))).toHaveLength(1);
        expect(typeset.filter(el => el.matches('.math-display'))).toHaveLength(1);
    });

    test('inline math alone asks for MathJax', async () => {
        const load = jest.spyOn(QuikdownEditor.prototype, 'ensureMathJaxLoaded').mockImplementation(() => {});
        await make({ inline_math: true, enableComplexFences: false }, 'Just $x$ inline.');
        expect(load).toHaveBeenCalled();
    });

    test('a ready MathJax is not loaded again for inline math', async () => {
        window.MathJax = { typesetPromise: jest.fn(() => Promise.resolve()) };
        const load = jest.spyOn(QuikdownEditor.prototype, 'ensureMathJaxLoaded').mockImplementation(() => {});
        await make({ inline_math: true, enableComplexFences: false }, 'Just $x$ inline.');
        expect(load).not.toHaveBeenCalled();
        expect(window.MathJax.typesetPromise).toHaveBeenCalled();
    });
});

describe('math through the editor bundle (it carries its own parser copy)', () => {
    test('references, links, code and escapes with math on round-trip', async () => {
        const doc = [
            '# About $x$',
            '',
            'See [ref][$k$], [site](https://e.x/$p$) and $\\$5 + y$ or `$c$` \\$d\\$.',
            '',
            '    printf \'\\$5\' \\*',
            '',
            '[$k$]: https://example.com',
        ].join('\n');
        await make({ ...BOTH, reference_links: true, allowExternalFetch: false }, doc);
        const preview = ed.previewPanel;
        expect(preview.querySelector('a[href="https://example.com"]').textContent).toBe('ref');
        expect(preview.querySelector('a[href="https://e.x/$p$"]')).not.toBeNull();
        const sources = [...preview.querySelectorAll('span.quikdown-math')].map(el => el.getAttribute('data-qd-source'));
        expect(sources).toContain('\\$5 + y');
        expect(preview.querySelector('pre code').textContent).toBe("printf '\\$5' \\*");
        ed.updateFromHTML();
        expect(ed.getMarkdown()).toBe(doc);
    });
});

describe('MathJax fetch policy', () => {
    const scripts = () => [...document.head.querySelectorAll('script')].filter(s => /mathjax/i.test(s.src));
    // Earlier tests may have left a loader script behind
    beforeEach(() => scripts().forEach(s => s.remove()));
    afterEach(() => scripts().forEach(s => s.remove()));

    test('with allowExternalFetch off, no CDN request for display or inline math', async () => {
        await make({ ...BOTH, allowExternalFetch: false }, MATH_DOC);
        ed.ensureMathJaxLoaded();
        expect(scripts()).toHaveLength(0);
        expect(window.MathJax).toBeUndefined();
    });

    test('with fetch allowed, MathJax is requested with the ui/safe extension', async () => {
        await make({ display_math: true }, '$$\nx\n$$');
        expect(scripts()).toHaveLength(1);
        expect(window.MathJax.loader.load).toContain('ui/safe');
        // The protocol list is set in full: MathJax's default also allows file:
        expect(window.MathJax.options.safeOptions.safeProtocols).toEqual({ http: true, https: true, file: false, javascript: false, data: false });
    });
});
