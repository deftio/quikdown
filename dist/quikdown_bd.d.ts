/**
 * quikdown_bd — Bidirectional markdown ↔ HTML converter.
 */

import { QuikdownOptions } from './quikdown.js';

export interface ToMarkdownOptions {
    /** Preserve whitespace formatting. (Accepted for compatibility; not used.) */
    preserveWhitespace?: boolean;
    /** Fence plugin; its `reverse` handler converts custom fences back to markdown. */
    fence_plugin?: QuikdownOptions['fence_plugin'];
    /**
     * The allow_unsafe_html used to render. When set, text that looks like a tag
     * is written back as `\<…` so it stays text when rendered again. Default: false.
     */
    allow_unsafe_html?: QuikdownOptions['allow_unsafe_html'];
    /**
     * The inline_math option used to render. When set, a text dollar that
     * would read back as a math delimiter is escaped (`\$`). Default: false.
     */
    inline_math?: boolean;
    /**
     * The display_math option used to render. When set, a text `$$` that
     * would open a display block is escaped (`\$\$`), so it stays text.
     * Default: false.
     */
    display_math?: boolean;
}

/**
 * Parse markdown to HTML with bidirectional data-qd attributes.
 * @param markdown  The markdown source text.
 * @param options   Configuration options (bidirectional is always true).
 * @returns Rendered HTML string with data-qd attributes.
 */
declare function quikdown_bd(markdown: string, options?: QuikdownOptions): string;

declare namespace quikdown_bd {
    /**
     * Convert HTML back to markdown using data-qd attributes.
     * @param htmlOrElement  HTML string or DOM Element.
     * @param options        Conversion options.
     * @returns Markdown string.
     */
    function toMarkdown(htmlOrElement: string | Element, options?: ToMarkdownOptions): string;
    /** Emit CSS rules for quikdown element classes. */
    function emitStyles(prefix?: string, theme?: 'light' | 'dark'): string;
    /** Create a pre-configured parser with baked-in options. */
    function configure(options: QuikdownOptions): (markdown: string) => string;
    /** Semantic version string. */
    const version: string;
}

export default quikdown_bd;
