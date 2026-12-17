/**
 * quikdown — A compact markdown-to-HTML parser with XSS protection.
 */

export interface FencePlugin {
    /** Render a fenced code block. Return undefined to fall back to default rendering. */
    render: (code: string, lang: string, meta?: { fence: '$$' }) => string | undefined;
    /** Reverse a rendered fence element back to source (for bidirectional mode). */
    reverse?: (element: Element) => { content: string; lang: string; fence: string };
}

export interface QuikdownOptions {
    /** Custom handler for fenced code blocks. */
    fence_plugin?: FencePlugin;
    /** Use inline styles instead of CSS classes. Default: false. */
    inline_styles?: boolean;
    /** Add data-qd attributes for HTML-to-markdown roundtrip. Default: false. */
    bidirectional?: boolean;
    /** Single newlines become <br> tags. Default: false. */
    lazy_linefeeds?: boolean;
    /**
     * HTML passthrough control. Default: false.
     * - false: all HTML is escaped (safe default)
     * - true: no escaping (trusted pipelines only)
     * - string[]: whitelist of allowed tag names
     * - Record<string, 1>: whitelist object
     */
    allow_unsafe_html?: boolean | string[] | Record<string, 1>;
    /** Allow javascript: and other potentially unsafe URLs. Default: false. */
    allow_unsafe_urls?: boolean;
    /**
     * Render images as <img>. Default: true.
     * When false, ![alt](src) renders as a link to the image instead, so no
     * resource is loaded until the reader clicks. Use for untrusted or
     * LLM-generated markdown where remote image loads can leak data.
     */
    allow_images?: boolean;
    /** Add id attributes to headings for in-page anchor links. Default: false. */
    heading_ids?: boolean;
    /** Enable reference-style links ([text][id], [id]). Default: false. */
    reference_links?: boolean;
    /** Enable footnotes ([^id] markers and [^id]: definitions). Default: false. */
    footnotes?: boolean;
    /**
     * Inline dollar math: `$…$` becomes `<span class="quikdown-math">\(…\)</span>`.
     * The opening `$` is not followed by whitespace and the closing `$` is not
     * preceded by whitespace or followed by a digit, so "$5 and $10" stays text.
     * `$$…$$` inside a sentence stays text. `\$` is a literal dollar.
     * Default: false.
     */
    inline_math?: boolean;
    /**
     * Display math blocks: `$$` on its own line, the TeX, then `$$` on its own
     * line (or `$$TeX$$` alone on a line) becomes a fenced block with lang
     * `math`, passed to `fence_plugin` as `render(tex, 'math', { fence: '$$' })`.
     * With this option or inline_math, `\$` is a literal dollar.
     * Default: false.
     */
    display_math?: boolean;
    /**
     * Character references in the markdown (`&amp;`, `&copy;`, `&#169;`) show as
     * the character, as in CommonMark. Set to `false` to show them literally
     * (`&amp;` displays as "&amp;"). References never produce markup either way.
     * Code spans and code blocks always show them literally. Default: true.
     */
    decode_entities?: boolean;
}

/**
 * Parse markdown to HTML.
 * @param markdown  The markdown source text.
 * @param options   Configuration options.
 * @returns Rendered HTML string.
 */
declare function quikdown(markdown: string, options?: QuikdownOptions): string;

declare namespace quikdown {
    /** Emit CSS rules for quikdown element classes. */
    function emitStyles(prefix?: string, theme?: 'light' | 'dark'): string;
    /** Create a pre-configured parser with baked-in options. */
    function configure(options: QuikdownOptions): (markdown: string) => string;
    /** Semantic version string. */
    const version: string;
}

export default quikdown;
